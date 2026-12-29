/** Itinéraires calculés sur l'appareil à partir des routes OpenStreetMap d'une zone téléchargée. */
import { OVERPASS_URL } from './config';
import { distance as haversine, toMeters, type LngLat } from './geo';
import { elevations } from './hike/dem';
import { climb, resample } from './hike/stats';
import type { LonLat, Maneuver, Mode, Route, RouteOptions } from './routing';
import { listZones, saveZone, type OsmWay, type ZoneData } from './store';

export { haversine };

const MAX_WAYS = 80_000;
const MAX_SNAP_METERS = 500;

export const roadsQuery = ([west, south, east, north]: [number, number, number, number]) => {
  const box = `(${south},${west},${north},${east})`;
  return `[out:json][timeout:180];(way["highway"]${box};way["route"="ferry"]${box};node["highway"="traffic_signals"]${box};);out geom;`;
};

/** Télécharge les routes OSM d’une zone pour le routage local (connexion requise une fois). */
export async function downloadZone(bbox: [number, number, number, number], name: string): Promise<ZoneData> {
  let res: Response;
  try {
    res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: roadsQuery(bbox) }) });
  } catch {
    throw new Error('Overpass injoignable : connexion requise pour télécharger la zone.');
  }
  if (!res.ok) throw new Error(res.status === 429
    ? 'Serveur Overpass saturé, réessayez plus tard.'
    : 'Zone trop grande pour Overpass : réessayez une zone plus petite.');
  const json = (await res.json()) as { elements?: (OsmWay & { type?: string; lat?: number; lon?: number })[] };
  const all = json.elements ?? [];
  const ways = all.filter((w) => w.geometry && w.geometry.length > 1).map(({ id, tags, geometry }) => ({ id, tags, geometry }));
  if (!ways.length) throw new Error('Aucune route trouvée sur cette zone.');
  if (ways.length > MAX_WAYS) throw new Error(`Zone trop grande (${ways.length} routes) : téléchargez une zone plus petite.`);
  const signals = all.filter((e) => e.type === 'node' && e.lat !== undefined).map((e): [number, number] => [e.lon!, e.lat!]);
  const zone: ZoneData = { id: crypto.randomUUID(), name, bbox, ways, signals, createdAt: Date.now() };
  await saveZone(zone);
  return zone;
}

// ---------- Règles d'accès et vitesses ----------

/** Vitesses de référence en voiture (km/h), hors limitation connue. */
const CAR: Record<string, number> = {
  motorway: 105, motorway_link: 60, trunk: 85, trunk_link: 50, primary: 60, primary_link: 40, secondary: 50, secondary_link: 35,
  tertiary: 40, tertiary_link: 30, unclassified: 35, residential: 25, service: 15, living_street: 10, road: 25, track: 10,
};
const BIKE: Record<string, number> = {
  cycleway: 17, primary: 17, primary_link: 16, secondary: 17, secondary_link: 16, tertiary: 17, unclassified: 16, residential: 15,
  service: 13, living_street: 10, road: 15, track: 12, path: 11, bridleway: 8, footway: 6, pedestrian: 6, steps: 2,
};
const WALK: Record<string, number> = { steps: 2.5, path: 4.2, track: 4.5, bridleway: 4 };
const NO = new Set(['no', 'private', 'agricultural', 'forestry', 'delivery', 'military']);
const YES = new Set(['yes', 'designated', 'permissive', 'destination']);

export function maxSpeed(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const m = /^(\d+(?:\.\d+)?)\s*(mph)?/.exec(value);
  if (!m) return undefined;
  return Number(m[1]) * (m[2] ? 1.609344 : 1);
}

/** Vitesses (km/h) dans le sens du tracé et dans l'autre ; 0 quand le passage est interdit. */
export function wayRules(tags: Record<string, string>, mode: Mode, o: RouteOptions = {}): { forward: number; backward: number } {
  const none = { forward: 0, backward: 0 };
  const hw = tags.highway ?? (tags.route === 'ferry' ? 'ferry' : '');
  if (['proposed', 'construction', 'raceway', 'abandoned', 'platform', 'elevator', 'corridor'].includes(hw) || tags.area === 'yes') return none;
  const keys = mode === 'auto' ? ['motorcar', 'motor_vehicle', 'vehicle'] : mode === 'bicycle' ? ['bicycle', 'vehicle'] : ['foot'];
  const specific = keys.map((k) => tags[k]).find((v) => v !== undefined);
  if (specific !== undefined ? NO.has(specific) : NO.has(tags.access ?? '')) return none;
  if (o.avoidFerries && hw === 'ferry') return none;
  if (mode === 'auto' && o.avoidTolls && tags.toll === 'yes') return none;

  let speed: number | undefined;
  if (hw === 'ferry') speed = mode === 'auto' && !YES.has(specific ?? '') ? undefined : 20;
  else if (mode === 'auto') {
    speed = CAR[hw];
    if (speed !== undefined && o.avoidHighways && hw.startsWith('motorway')) return none;
    const limit = maxSpeed(tags.maxspeed);
    // La limitation est un plafond : en ville on roule en moyenne nettement en dessous.
    if (speed !== undefined && limit) speed = limit <= 50 ? Math.min(speed, limit * 0.75) : limit * 0.9;
  } else if (mode === 'bicycle') {
    const allowed = YES.has(tags.bicycle ?? '');
    if ((hw === 'motorway' || hw === 'motorway_link' || hw === 'trunk' || hw === 'trunk_link') && !allowed) return none;
    speed = BIKE[hw];
  } else {
    if ((hw === 'motorway' || hw === 'motorway_link') || ((hw === 'trunk' || hw === 'trunk_link' || hw === 'cycleway') && !YES.has(tags.foot ?? '') && !YES.has(tags.sidewalk ?? '') && tags.sidewalk !== 'both')) return none;
    speed = WALK[hw] ?? 4.8;
  }
  if (!speed) return none;

  let forward = speed, backward = speed;
  if (mode === 'pedestrian') {
    if (tags['oneway:foot'] === 'yes') backward = 0;
  } else {
    const implied = tags.junction === 'roundabout' || hw === 'motorway';
    const oneway = tags.oneway ?? (implied ? 'yes' : undefined);
    const contraflow = mode === 'bicycle' && (tags['oneway:bicycle'] === 'no' || (tags.cycleway ?? '').startsWith('opposite'));
    if (!contraflow) {
      if (oneway === 'yes' || oneway === '1' || oneway === 'true') backward = 0;
      else if (oneway === '-1') forward = 0;
    }
  }
  return { forward, backward };
}

// ---------- Graphe ----------

export interface Edge { to: number; meters: number; time: number; name: string; round: boolean }
export interface Segment { a: number; b: number; forward?: Edge; backward?: Edge }
export interface Graph { nodes: LngLat[]; adj: Edge[][]; segments: Segment[]; degree: Uint8Array; component: Int32Array; fastest: number }

/** Attente moyenne ajoutée à un feu (secondes). */
const SIGNAL_SECONDS: Record<Mode, number> = { auto: 12, bicycle: 8, pedestrian: 6 };
const key = (lon: number, lat: number) => `${lon.toFixed(6)},${lat.toFixed(6)}`;

/** Les intersections partagent les nœuds OSM : mêmes coordonnées, même nœud. */
export function buildGraph(ways: OsmWay[], mode: Mode, options: RouteOptions = {}, signals: LngLat[] = []): Graph {
  const nodes: LngLat[] = [];
  const adj: Edge[][] = [];
  const segments: Segment[] = [];
  const index = new Map<string, number>();
  const lights = new Set(signals.map(([lon, lat]) => key(lon, lat)));
  const parent: number[] = [];
  const neighbours: number[] = [];
  const root = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; } return i; };
  const nodeId = (lon: number, lat: number) => {
    const k = key(lon, lat);
    let id = index.get(k);
    if (id === undefined) {
      id = nodes.length;
      nodes.push([lon, lat]);
      index.set(k, id);
      adj.push([]);
      parent.push(id);
      neighbours.push(0);
    }
    return id;
  };
  let fastest = 5;
  for (const w of ways) {
    const tags = w.tags ?? {};
    const rules = wayRules(tags, mode, options);
    if ((!rules.forward && !rules.backward) || !w.geometry) continue;
    fastest = Math.max(fastest, rules.forward / 3.6, rules.backward / 3.6);
    const name = tags.name ?? tags.ref ?? '';
    const round = tags.junction === 'roundabout' || tags.junction === 'circular';
    const g = w.geometry;
    for (let i = 0; i + 1 < g.length; i++) {
      const a = nodeId(g[i]!.lon, g[i]!.lat);
      const b = nodeId(g[i + 1]!.lon, g[i + 1]!.lat);
      if (a === b) continue;
      const meters = haversine(nodes[a]!, nodes[b]!);
      const edge = (to: number, kmh: number): Edge | undefined => {
        if (!kmh) return undefined;
        const wait = lights.has(key(...nodes[to]!)) ? SIGNAL_SECONDS[mode] : 0;
        return { to, meters, time: meters / (kmh / 3.6) + wait, name, round };
      };
      const segment: Segment = { a, b, forward: edge(b, rules.forward), backward: edge(a, rules.backward) };
      if (segment.forward) adj[a]!.push(segment.forward);
      if (segment.backward) adj[b]!.push(segment.backward);
      segments.push(segment);
      neighbours[a]!++;
      neighbours[b]!++;
      parent[root(a)] = root(b);
    }
  }
  return { nodes, adj, segments, fastest, degree: Uint8Array.from(neighbours, (n) => Math.min(255, n)),
    component: Int32Array.from(nodes, (_, i) => root(i)) };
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

/** Point posé sur le segment le plus proche : fraction `t` entre ses deux nœuds. */
interface Snap { segment: Segment; t: number; at: LngLat; off: number }

/** Le plus proche segment de chaque réseau (les îlots isolés ne doivent pas capturer le départ). */
function snaps(graph: Graph, p: LngLat): Map<number, Snap> {
  const out = new Map<number, Snap>();
  for (const segment of graph.segments) {
    const a = toMeters(p, graph.nodes[segment.a]!), b = toMeters(p, graph.nodes[segment.b]!);
    const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / len)) : 0;
    const off = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    const id = graph.component[segment.a]!;
    if (off > MAX_SNAP_METERS || off >= (out.get(id)?.off ?? Infinity)) continue;
    const from = graph.nodes[segment.a]!, to = graph.nodes[segment.b]!;
    out.set(id, { segment, t, off, at: [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t] });
  }
  return out;
}

export interface Path {
  coords: LngLat[]; meters: number; seconds: number;
  /** Arête empruntée entre `coords[i]` et `coords[i + 1]`. */
  edges: Edge[]; times: number[]; degrees: number[];
  used: Set<Edge>;
}
export type Penalty = (e: Edge) => number;

/** A* d'un point posé sur la voirie à un autre. `penalty` rallonge artificiellement certaines arêtes. */
function search(graph: Graph, from: Snap, to: Snap, penalty?: Penalty): Path | null {
  const n = graph.nodes.length;
  const cost = new Float64Array(n + 1).fill(Infinity);
  const prev = new Int32Array(n + 1).fill(-1);
  const via: (Edge | undefined)[] = new Array(n + 1);
  const done = new Uint8Array(n + 1);
  const heap = new MinHeap();
  const GOAL = n;
  const part = (e: Edge, f: number): Edge => ({ ...e, meters: e.meters * f, time: e.time * f });
  const guess = (u: number) => (u === GOAL ? 0 : haversine(graph.nodes[u]!, to.at) / graph.fastest);
  const relax = (v: number, c: number, parent: number, edge: Edge) => {
    if (c >= cost[v]!) return;
    cost[v] = c; prev[v] = parent; via[v] = edge;
    heap.push(c + guess(v), v);
  };
  const s = from.segment, g = to.segment;
  // Depuis le point de départ vers les deux bouts de son segment, selon les sens permis.
  if (s.forward) relax(s.b, s.forward.time * (1 - from.t), -1, part(s.forward, 1 - from.t));
  if (s.backward) relax(s.a, s.backward.time * from.t, -1, part(s.backward, from.t));
  // Départ et arrivée sur le même segment.
  if (s === g) {
    const e = to.t >= from.t ? s.forward : s.backward;
    if (e) relax(GOAL, e.time * Math.abs(to.t - from.t), -1, part(e, Math.abs(to.t - from.t)));
  }
  while (heap.size) {
    const [, u] = heap.pop()!;
    if (done[u]) continue;
    done[u] = 1;
    if (u === GOAL) break;
    if (u === g.a && g.forward) relax(GOAL, cost[u]! + g.forward.time * to.t, u, part(g.forward, to.t));
    if (u === g.b && g.backward) relax(GOAL, cost[u]! + g.backward.time * (1 - to.t), u, part(g.backward, 1 - to.t));
    for (const e of graph.adj[u]!) relax(e.to, cost[u]! + e.time * (penalty?.(e) ?? 1), u, e);
  }
  if (!Number.isFinite(cost[GOAL]!)) return null;

  const ids: number[] = [];
  for (let u = prev[GOAL]!; u !== -1; u = prev[u]!) ids.push(u);
  ids.reverse();
  const path: Path = { coords: [from.at], meters: 0, seconds: 0, edges: [], times: [0], degrees: [0], used: new Set() };
  const add = (point: LngLat, edge: Edge, degree: number) => {
    if (haversine(path.coords[path.coords.length - 1]!, point) < 0.05) return;
    path.coords.push(point);
    path.edges.push(edge);
    path.meters += edge.meters;
    path.seconds += edge.time;
    path.times.push(path.seconds);
    path.degrees.push(degree);
  };
  for (const id of ids) {
    add(graph.nodes[id]!, via[id]!, graph.degree[id]!);
    path.used.add(via[id]!);
  }
  add(to.at, via[GOAL]!, 0);
  return path;
}

export function findPath(graph: Graph, from: LngLat, to: LngLat, penalty?: Penalty): Path | null {
  const starts = snaps(graph, from), goals = snaps(graph, to);
  // Réseaux joignables des deux côtés, du plus proche au plus éloigné.
  const shared = [...starts.keys()].filter((id) => goals.has(id))
    .sort((a, b) => starts.get(a)!.off + goals.get(a)!.off - starts.get(b)!.off - goals.get(b)!.off);
  for (const id of shared.slice(0, 3)) {
    const path = search(graph, starts.get(id)!, goals.get(id)!, penalty);
    if (path) return path;
  }
  return null;
}

// ---------- Consignes ----------

function bearing(a: LngLat, b: LngLat): number {
  const [x, y] = toMeters(a, b);
  return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
}
const turnOf = (before: number, after: number) => ((after - before + 540) % 360) - 180;
const ordinal = (n: number) => (n === 1 ? '1re' : `${n}e`);

/**
 * Consignes en français. Avec le détail des arêtes : noms de rue, ronds-points, et virages annoncés
 * seulement là où il y a un choix. Sans (tracé simple) : aux virages marqués, espacés d’au moins 40 m.
 * La durée de chaque consigne est celle du tronçon qui la suit.
 */
export function buildManeuvers(coords: LngLat[], seconds: number, path?: Pick<Path, 'edges' | 'degrees' | 'times'>): Maneuver[] {
  if (coords.length < 2) return [];
  const at = [0];
  for (let i = 1; i < coords.length; i++) at.push(at[i - 1]! + haversine(coords[i - 1]!, coords[i]!));
  const total = at[at.length - 1]!;
  const first = path?.edges[0]?.name;
  const maneuvers: Maneuver[] = [{ instruction: first ? `Partez sur ${first}` : 'Départ', type: 1, index: 0, time: 0 }];
  /** Cap sur une quinzaine de mètres : un petit décrochement ne fait pas un virage. */
  const heading = (i: number, step: 1 | -1) => {
    let j = i;
    do { j += step; } while (coords[j + step] && Math.abs(at[j]! - at[i]!) < 15);
    return step > 0 ? bearing(coords[i]!, coords[j]!) : bearing(coords[j]!, coords[i]!);
  };
  let last = 0;
  for (let i = 1; i + 1 < coords.length; i++) {
    const before = path?.edges[i - 1], after = path?.edges[i];
    if (after?.round && !before?.round) {
      let exits = 0, j = i;
      while (j + 1 < coords.length && path!.edges[j]?.round) { j++; if (path!.degrees[j]! > 2) exits++; }
      const onto = path!.edges[j]?.name;
      maneuvers.push({ instruction: `Au rond-point, prenez la ${ordinal(Math.max(1, exits))} sortie${onto ? ` sur ${onto}` : ''}`, type: 26, index: i, time: 0 });
      last = j;
      i = j;
      continue;
    }
    if (before?.round) continue;
    const delta = turnOf(heading(i, -1), heading(i, 1));
    const d = Math.abs(delta);
    const dir = delta > 0 ? 'droite' : 'gauche';
    if (path) {
      const renamed = !!after!.name && after!.name !== before!.name;
      const choice = path.degrees[i]! > 2;
      if (!(choice && (d >= 35 || (renamed && d >= 20))) && !(d >= 100 && at[i]! - at[last]! >= 25)) continue;
    } else if (at[i]! - at[last]! < 40 || d < 25) continue;
    const onto = after?.name ? ` sur ${after.name}` : '';
    const instruction = d < 60 ? `Tournez légèrement à ${dir}${onto}` : d < 150 ? `Tournez à ${dir}${onto}` : 'Faites demi-tour';
    maneuvers.push({ instruction, type: 10, index: i, time: 0 });
    last = i;
  }
  maneuvers.push({ instruction: 'Vous êtes arrivé à destination', type: 4, index: coords.length - 1, time: 0 });
  const elapsed = (i: number) => path?.times[i] ?? (total ? (seconds * at[i]!) / total : 0);
  maneuvers.forEach((m, k) => (m.time = maneuvers[k + 1] ? elapsed(maneuvers[k + 1]!.index) - elapsed(m.index) : 0));
  return maneuvers;
}

// ---------- Itinéraire hors connexion ----------

const graphCache = new Map<string, Graph>();

export function evictZone(id: string) {
  for (const k of [...graphCache.keys()]) if (k.includes(id)) graphCache.delete(k);
}

const contains = (z: ZoneData, p: LonLat) =>
  p.lon >= z.bbox[0] && p.lon <= z.bbox[2] && p.lat >= z.bbox[1] && p.lat <= z.bbox[3];
const overlaps = (a: ZoneData, b: ZoneData) =>
  a.bbox[0] <= b.bbox[2] && a.bbox[2] >= b.bbox[0] && a.bbox[1] <= b.bbox[3] && a.bbox[3] >= b.bbox[1];

/** La zone qui contient tous les points, sinon l'assemblage des zones voisines qui les couvrent. */
export function selectZones(zones: ZoneData[], points: LonLat[]): ZoneData[] {
  const whole = zones.find((z) => points.every((p) => contains(z, p)));
  if (whole) return [whole];
  if (!points.every((p) => zones.some((z) => contains(z, p)))) return [];
  const picked = zones.filter((z) => contains(z, points[0]!));
  for (let grown = true; grown;) {
    grown = false;
    for (const z of zones) if (!picked.includes(z) && picked.some((p) => overlaps(p, z))) { picked.push(z); grown = true; }
  }
  return points.every((p) => picked.some((z) => contains(z, p))) ? picked : [];
}

export async function offlineGraph(points: LonLat[], mode: Mode, options: RouteOptions = {}): Promise<Graph> {
  let zones: ZoneData[];
  try { zones = await listZones(); } catch { throw new Error('Stockage local indisponible.'); }
  const picked = selectZones(zones, points);
  if (!picked.length) throw new Error('Zone hors connexion requise : dessinez-la dans « Hors ligne ».');
  const cacheKey = [picked.map((z) => z.id).sort().join('+'), mode, options.avoidTolls, options.avoidHighways, options.avoidFerries].join(':');
  let graph = graphCache.get(cacheKey);
  if (!graph) {
    const ways = new Map(picked.flatMap((z) => z.ways).map((w) => [w.id, w]));
    graph = buildGraph([...ways.values()], mode, options, picked.flatMap((z) => z.signals ?? []));
    graphCache.clear(); // un seul graphe en mémoire : un téléphone en a peu
    graphCache.set(cacheKey, graph);
  }
  return graph;
}

/** Met bout à bout les tronçons entre étapes. */
export function joinPaths(parts: Path[]): Path {
  return parts.reduce((a, b) => ({
    coords: [...a.coords, ...b.coords.slice(1)], meters: a.meters + b.meters, seconds: a.seconds + b.seconds,
    edges: [...a.edges, ...b.edges], times: [...a.times, ...b.times.slice(1).map((t) => t + a.seconds)],
    degrees: [...a.degrees, ...b.degrees.slice(1)], used: new Set([...a.used, ...b.used]),
  }));
}

/** Allonge les durées à pied et à vélo selon la montée, quand le relief a été gardé avec la zone. */
async function withRelief(route: Route): Promise<Route> {
  if (route.mode === 'auto' || typeof createImageBitmap !== 'function') return route;
  const eles = await elevations(resample(route.coords, 60, 300).map((p) => p.at)).catch(() => []);
  const up = climb(eles)?.up;
  if (!up || !route.seconds) return route;
  // À pied : 1 h de plus pour 600 m de montée ; à vélo pour 700 m.
  const factor = 1 + ((up / (route.mode === 'pedestrian' ? 600 : 700)) * 3600) / route.seconds;
  return { ...route, seconds: route.seconds * factor, times: route.times?.map((t) => t * factor),
    maneuvers: route.maneuvers.map((m) => ({ ...m, time: m.time * factor })) };
}

export async function toRoute(path: Path, mode: Mode): Promise<Route> {
  return withRelief({ coords: path.coords, meters: path.meters, seconds: path.seconds, times: path.times,
    maneuvers: buildManeuvers(path.coords, path.seconds, path), mode, offline: true });
}

/** Part commune (en mètres) d'un chemin avec des arêtes déjà prises. */
const shared = (path: Path, used: Set<Edge>) =>
  path.edges.reduce((s, e) => s + (used.has(e) ? e.meters : 0), 0) / (path.meters || 1);

/** Itinéraire principal, puis jusqu'à deux variantes vraiment différentes (sans arrêt). */
export async function computeOfflineRoutes(from: LonLat, to: LonLat, mode: Mode, options: RouteOptions = {}): Promise<Route[]> {
  const points = [from, ...(options.via ?? []), to];
  const graph = await offlineGraph(points, mode, options);
  const legs = points.slice(1).map((p, i) => findPath(graph, [points[i]!.lon, points[i]!.lat], [p.lon, p.lat]));
  if (legs.some((l) => !l)) throw new Error('Aucun chemin hors connexion entre ces deux points.');
  const best = joinPaths(legs as Path[]);
  const found = [best];
  if (!options.via?.length && options.alternates) {
    const used = new Set(best.used);
    for (let i = 0; i < options.alternates; i++) {
      const other = findPath(graph, [from.lon, from.lat], [to.lon, to.lat], (e) => (used.has(e) ? 1.6 : 1));
      if (!other) break;
      if (found.every((f) => shared(other, f.used) < 0.75) && other.seconds < best.seconds * 1.5) found.push(other);
      other.used.forEach((e) => used.add(e));
    }
  }
  return Promise.all(found.map((p) => toRoute(p, mode)));
}

export async function computeOfflineRoute(from: LonLat, to: LonLat, mode: Mode, options: RouteOptions = {}): Promise<Route> {
  return (await computeOfflineRoutes(from, to, mode, { ...options, alternates: 0 }))[0]!;
}
