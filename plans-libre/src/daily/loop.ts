/** Boucles à pied ou à vélo à partir d'un point choisi. */
import { distance, fromMeters, type LngLat } from '../geo';
import { fetchRoutes, type LonLat, type Route } from '../routing';
import { findPath, joinPaths, offlineGraph, toRoute, type Edge, type Graph, type Path } from '../offline-route';
import { elevations } from '../hike/dem';
import { climb, resample } from '../hike/stats';

export type LoopMode = 'pedestrian' | 'bicycle';
const SPEEDS: Record<LoopMode, number> = { pedestrian: 4.5 / 3.6, bicycle: 15 / 3.6 };
const DETOUR = 1.3; // les rues rallongent le cercle théorique

export const loopRadius = (minutes: number, mode: LoopMode) => (minutes * 60 * SPEEDS[mode]) / (DETOUR * 2 * Math.PI);

/** Trois points sur un cercle qui passe par le départ, dans la direction `bearing` (degrés). */
export function waypoints(start: LngLat, radius: number, bearing: number): LngLat[] {
  const at = (deg: number, o: LngLat) => fromMeters(o, [radius * Math.sin((deg * Math.PI) / 180), radius * Math.cos((deg * Math.PI) / 180)]);
  const center = at(bearing, start);
  return [90, 180, 270].map((turn) => at(bearing + 180 + turn, center));
}

export async function findLoop(start: LonLat, minutes: number, mode: LoopMode, bearing: number, signal?: AbortSignal): Promise<Route> {
  const request = async (radius: number) => {
    const via = waypoints([start.lon, start.lat], radius, bearing).map(([lon, lat]) => ({ lon, lat, type: 'through' }));
    return (await fetchRoutes(start, start, mode, { via }, signal))[0]!;
  };
  const radius = loopRadius(minutes, mode);
  const first = await request(radius);
  const ratio = (minutes * 60) / first.seconds;
  if (Math.abs(ratio - 1) <= 0.2) return first;
  // Un seul ajustement, pour ménager le serveur public.
  const second = await request(radius * Math.min(2, Math.max(0.4, ratio)));
  return Math.abs(second.seconds - minutes * 60) < Math.abs(first.seconds - minutes * 60) ? second : first;
}

// ---------- Plusieurs propositions de boucles ----------

export interface Loop { coords: LngLat[]; meters: number; seconds: number; up: number | null; repeated: number }
export interface LoopRequest { start: LonLat; meters: number; mode: LoopMode; trails: boolean; count?: number; turn?: number }

const segmentKeys = (coords: LngLat[]) => coords.slice(1).map((b, i) => {
  const a = coords[i]!;
  const p = `${a[0].toFixed(5)},${a[1].toFixed(5)}`, q = `${b[0].toFixed(5)},${b[1].toFixed(5)}`;
  return { key: p < q ? `${p}|${q}` : `${q}|${p}`, meters: distance(a, b) };
});

/** Part de la boucle parcourue sur un chemin déjà emprunté (aller-retour). */
export function repeatedShare(coords: LngLat[]) {
  const seen = new Set<string>();
  let again = 0, total = 0;
  for (const s of segmentKeys(coords)) {
    total += s.meters;
    if (seen.has(s.key)) again += s.meters; else seen.add(s.key);
  }
  return total ? again / total : 0;
}

/** Deux boucles qui partagent plus de 70 % de leurs chemins comptent pour une. */
export function sameLoop(a: LngLat[], b: LngLat[]) {
  const known = new Set(segmentKeys(a).map((s) => s.key));
  const other = segmentKeys(b);
  const total = other.reduce((s, x) => s + x.meters, 0);
  return total > 0 && other.reduce((s, x) => s + (known.has(x.key) ? x.meters : 0), 0) / total > 0.7;
}

export const loopScore = (l: Loop, target: number) => l.repeated * 2 + Math.abs(l.meters - target) / target;

async function online(r: LoopRequest, radius: number, bearing: number, signal?: AbortSignal) {
  const via = waypoints([r.start.lon, r.start.lat], radius, bearing).map(([lon, lat]) => ({ lon, lat, type: 'through' }));
  return (await fetchRoutes(r.start, r.start, r.mode, { via, trails: r.trails }, signal))[0]!;
}

async function offline(r: LoopRequest, radius: number, bearing: number, graph: Graph) {
  const points: LngLat[] = [[r.start.lon, r.start.lat], ...waypoints([r.start.lon, r.start.lat], radius, bearing), [r.start.lon, r.start.lat]];
  const used = new Set<Edge>();
  const parts: Path[] = [];
  for (let i = 1; i < points.length; i++) {
    // Les chemins déjà pris coûtent quatre fois plus : on revient par ailleurs.
    const part = findPath(graph, points[i - 1]!, points[i]!, (e) => (used.has(e) ? 4 : 1));
    if (!part) throw new Error('Pas de boucle possible dans la zone téléchargée.');
    part.used.forEach((e) => used.add(e));
    parts.push(part);
  }
  return toRoute(joinPaths(parts), r.mode);
}

/**
 * Propose des boucles partant dans des directions différentes, les meilleures d'abord. `found` est
 * appelé à chaque nouvelle boucle. Sans connexion, le calcul utilise la zone téléchargée.
 */
export async function proposeLoops(r: LoopRequest, found: (loops: Loop[]) => void, signal?: AbortSignal): Promise<Loop[]> {
  const count = r.count ?? 4;
  const turn = r.turn ?? Math.random() * 360;
  let graph: Graph | null = null;
  const local = async () => (graph ??= await offlineGraph([r.start], r.mode));
  const loops: Loop[] = [];
  let failure: Error | null = null;
  for (let i = 0; i < count; i++) {
    signal?.throwIfAborted();
    const bearing = (turn + (i * 360) / count) % 360;
    try {
      const compute = async (radius: number): Promise<Route> => {
        if (navigator.onLine) {
          try { return await online(r, radius, bearing, signal); }
          catch (e) {
            if (signal?.aborted) throw e;
            try { await local(); } catch { throw e; }
          }
        }
        return offline(r, radius, bearing, await local());
      };
      const radius = r.meters / (DETOUR * 2 * Math.PI);
      let route = await compute(radius);
      const ratio = r.meters / route.meters;
      if (Math.abs(ratio - 1) > 0.2) {
        const second = await compute(radius * Math.min(2, Math.max(0.4, ratio)));
        if (Math.abs(second.meters - r.meters) < Math.abs(route.meters - r.meters)) route = second;
      }
      if (loops.some((l) => sameLoop(l.coords, route.coords))) continue;
      const eles = await elevations(resample(route.coords, 60, 200).map((p) => p.at)).catch(() => []);
      loops.push({ coords: route.coords, meters: route.meters, seconds: route.seconds, up: climb(eles)?.up ?? null, repeated: repeatedShare(route.coords) });
      loops.sort((a, b) => loopScore(a, r.meters) - loopScore(b, r.meters));
      found([...loops]);
    } catch (e) {
      if (signal?.aborted) throw e;
      failure = e as Error;
    }
  }
  if (!loops.length) throw failure ?? new Error('Aucune boucle trouvée ici : essayez un autre départ.');
  return loops;
}
