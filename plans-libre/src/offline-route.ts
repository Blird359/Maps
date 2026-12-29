import { OVERPASS_URL } from './config';
import type { LonLat, Maneuver, Mode, Route } from './routing';
import { listZones, saveZone, type OsmWay, type ZoneData } from './store';

const MAX_WAYS = 10_000;
const MAX_SNAP_METERS = 500;

/** Télécharge les routes OSM d’une zone pour le routage local (connexion requise une fois). */
export async function downloadZone(bbox: [number, number, number, number], name: string): Promise<ZoneData> {
  const [west, south, east, north] = bbox;
  const data = `[out:json][timeout:120];way["highway"](${south},${west},${north},${east});out geom;`;
  let res: Response;
  try {
    res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data }) });
  } catch {
    throw new Error('Overpass injoignable : connexion requise pour télécharger la zone.');
  }
  if (!res.ok) throw new Error(res.status === 429
    ? 'Serveur Overpass saturé, réessayez plus tard.'
    : 'Zone trop grande pour Overpass : réessayez une zone plus petite.');
  const json = (await res.json()) as { elements?: OsmWay[] };
  const ways = (json.elements ?? []).filter((w) => w.geometry && w.geometry.length > 1);
  if (!ways.length) throw new Error('Aucune route trouvée sur cette zone.');
  if (ways.length > MAX_WAYS) throw new Error(`Zone trop grande (${ways.length} routes) : téléchargez une zone plus petite.`);
  const zone: ZoneData = { id: crypto.randomUUID(), name, bbox, ways, createdAt: Date.now() };
  await saveZone(zone);
  return zone;
}

// ---------- Graphe routier local ----------

export interface Edge { to: number; meters: number; time: number }
export interface Graph { nodes: [number, number][]; adj: Edge[][] }

/** Vitesses de référence (km/h) par type de route et par mode. */
const SPEEDS: Record<Mode, Record<string, number>> = {
  auto: { motorway: 110, trunk: 100, primary: 80, secondary: 70, tertiary: 50, unclassified: 40, residential: 30, service: 20, living_street: 10, track: 15 },
  bicycle: { primary: 20, secondary: 18, tertiary: 18, unclassified: 18, residential: 18, service: 15, track: 15, living_street: 12 },
  pedestrian: { residential: 5, service: 5, track: 4, living_street: 5, steps: 3 },
};
const DEFAULT_SPEED: Record<Mode, number> = { auto: 30, bicycle: 15, pedestrian: 5 };
const EXCLUDED: Record<Mode, Set<string>> = {
  auto: new Set(['footway', 'path', 'steps', 'cycleway', 'pedestrian', 'bridleway']),
  bicycle: new Set(['motorway', 'footway', 'steps', 'bridleway']),
  pedestrian: new Set(['motorway', 'trunk', 'cycleway']),
};

export function haversine(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b[1] - a[1]) * rad / 2) ** 2
    + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Graphe non orienté sauf routes à sens unique ; les intersections partagent leurs nœuds OSM. */
export function buildGraph(ways: OsmWay[], mode: Mode): Graph {
  const nodes: [number, number][] = [];
  const adj: Edge[][] = [];
  const index = new Map<string, number>();
  const nodeId = (lon: number, lat: number) => {
    const k = `${lon.toFixed(6)},${lat.toFixed(6)}`;
    let id = index.get(k);
    if (id === undefined) {
      id = nodes.length;
      nodes.push([lon, lat]);
      index.set(k, id);
      adj.push([]);
    }
    return id;
  };
  for (const w of ways) {
    const highway = w.tags?.highway ?? '';
    if (EXCLUDED[mode].has(highway) || !w.geometry) continue;
    const oneway = w.tags?.oneway === 'yes' || w.tags?.oneway === '1';
    const speed = SPEEDS[mode][highway] ?? DEFAULT_SPEED[mode];
    const g = w.geometry;
    for (let i = 0; i + 1 < g.length; i++) {
      const a = nodeId(g[i]!.lon, g[i]!.lat);
      const b = nodeId(g[i + 1]!.lon, g[i + 1]!.lat);
      if (a === b) continue;
      const meters = haversine(nodes[a]!, nodes[b]!);
      const time = meters / (speed / 3.6);
      adj[a]!.push({ to: b, meters, time });
      if (!oneway) adj[b]!.push({ to: a, meters, time });
    }
  }
  return { nodes, adj };
}

class MinHeap {
  private items: [number, number][] = [];
  get size() { return this.items.length; }
  push(priority: number, node: number) {
    this.items.push([priority, node]);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p]![0] <= this.items[i]![0]) break;
      [this.items[p], this.items[i]] = [this.items[i]!, this.items[p]!];
      i = p;
    }
  }
  pop(): [number, number] | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length && last) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        if (l < this.items.length && this.items[l]![0] < this.items[smallest]![0]) smallest = l;
        if (r < this.items.length && this.items[r]![0] < this.items[smallest]![0]) smallest = r;
        if (smallest === i) break;
        [this.items[smallest], this.items[i]] = [this.items[i]!, this.items[smallest]!];
        i = smallest;
      }
    }
    return top;
  }
}

function nearest(graph: Graph, p: [number, number]): number {
  let best = -1;
  let bestD = MAX_SNAP_METERS;
  graph.nodes.forEach((q, i) => {
    const d = haversine(p, q);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

/** Dijkstra entre les nœuds les plus proches du départ et de l’arrivée. */
export function findPath(graph: Graph, from: [number, number], to: [number, number]): { coords: [number, number][]; meters: number; seconds: number } | null {
  const start = nearest(graph, from);
  const goal = nearest(graph, to);
  if (start < 0 || goal < 0) return null;
  const n = graph.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const heap = new MinHeap();
  dist[start] = 0;
  heap.push(0, start);
  while (heap.size) {
    const [d, u] = heap.pop()!;
    if (done[u]) continue;
    done[u] = 1;
    if (u === goal) break;
    for (const e of graph.adj[u]!) {
      const alt = d + e.time;
      if (alt < dist[e.to]!) {
        dist[e.to] = alt;
        prev[e.to] = u;
        heap.push(alt, e.to);
      }
    }
  }
  if (!Number.isFinite(dist[goal]!)) return null;
  const ids: number[] = [];
  for (let u = goal; u !== -1; u = prev[u]!) ids.push(u);
  ids.reverse();
  const coords = ids.map((id) => graph.nodes[id]!);
  let meters = 0;
  for (let i = 1; i < coords.length; i++) meters += haversine(coords[i - 1]!, coords[i]!);
  return { coords, meters, seconds: dist[goal]! };
}

function bearing(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad)
    - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Consignes en français simplifiées aux virages marqués (espacées d’au moins 40 m). */
export function buildManeuvers(coords: [number, number][], seconds: number): Maneuver[] {
  if (coords.length < 2) return [];
  const at = [0];
  for (let i = 1; i < coords.length; i++) at.push(at[i - 1]! + haversine(coords[i - 1]!, coords[i]!));
  const total = at[at.length - 1]!;
  const maneuvers: Maneuver[] = [{ instruction: 'Départ', type: 1, index: 0, time: 0 }];
  let lastIndex = 0;
  for (let i = 1; i + 1 < coords.length; i++) {
    if (at[i]! - at[lastIndex]! < 40) continue;
    const delta = ((bearing(coords[i]!, coords[i + 1]!) - bearing(coords[i - 1]!, coords[i]!) + 540) % 360) - 180;
    const d = Math.abs(delta);
    if (d < 25) continue;
    const dir = delta > 0 ? 'droite' : 'gauche';
    const instruction = d < 60 ? `Tournez légèrement à ${dir}` : d < 150 ? `Tournez à ${dir}` : 'Faites demi-tour';
    // La durée appartient au segment qui commence à la manœuvre précédente.
    maneuvers[maneuvers.length - 1]!.time = total ? (seconds * (at[i]! - at[lastIndex]!)) / total : 0;
    maneuvers.push({ instruction, type: 10, index: i, time: 0 });
    lastIndex = i;
  }
  maneuvers[maneuvers.length - 1]!.time = total ? (seconds * (total - at[lastIndex]!)) / total : 0;
  maneuvers.push({ instruction: 'Vous êtes arrivé à destination', type: 4, index: coords.length - 1, time: 0 });
  return maneuvers;
}

// ---------- Itinéraire hors connexion ----------

const graphCache = new Map<string, Graph>();

export function evictZone(id: string) {
  for (const k of [...graphCache.keys()]) if (k.startsWith(`${id}:`)) graphCache.delete(k);
}

const contains = (z: ZoneData, p: LonLat) =>
  p.lon >= z.bbox[0] && p.lon <= z.bbox[2] && p.lat >= z.bbox[1] && p.lat <= z.bbox[3];

/** Calcule l’itinéraire localement à partir d’une zone téléchargée qui couvre les deux points. */
export async function computeOfflineRoute(from: LonLat, to: LonLat, mode: Mode): Promise<Route> {
  let zones: ZoneData[];
  try { zones = await listZones(); } catch { throw new Error('Stockage local indisponible.'); }
  const zone = zones.find((z) => contains(z, from) && contains(z, to));
  if (!zone) throw new Error('Zone hors connexion requise : dessinez-la dans « Hors ligne ».');
  const key = `${zone.id}:${mode}`;
  const graph = graphCache.get(key) ?? buildGraph(zone.ways, mode);
  graphCache.set(key, graph);
  const path = findPath(graph, [from.lon, from.lat], [to.lon, to.lat]);
  if (!path) throw new Error('Aucun chemin hors connexion entre ces deux points.');
  return { coords: path.coords, meters: path.meters, seconds: path.seconds, maneuvers: buildManeuvers(path.coords, path.seconds), mode };
}
