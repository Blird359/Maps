/** Mode balade : boucles à pied ou à vélo, calculées sur le réseau routier. */
import { fromMeters, type LngLat } from '../geo';
import { fetchRoutes, type LonLat, type Route } from '../routing';

export type LoopMode = 'pedestrian' | 'bicycle';
const SPEEDS: Record<LoopMode, number> = { pedestrian: 4.5 / 3.6, bicycle: 15 / 3.6 };
const DETOUR = 1.3; // les rues rallongent le cercle théorique
export const LOOP_BEARINGS = [0, 90, 180, 270] as const;

export const loopRadius = (minutes: number, mode: LoopMode) => (minutes * 60 * SPEEDS[mode]) / (DETOUR * 2 * Math.PI);

/** Trois points sur un cercle qui passe par le départ, dans la direction `bearing` (degrés). */
export function waypoints(start: LngLat, radius: number, bearing: number): LngLat[] {
  const at = (deg: number, o: LngLat) => fromMeters(o, [radius * Math.sin((deg * Math.PI) / 180), radius * Math.cos((deg * Math.PI) / 180)]);
  const center = at(bearing, start);
  return [90, 180, 270].map((turn) => at(bearing + 180 + turn, center));
}

/**
 * Calcule plusieurs boucles avec des orientations différentes.
 * Les requêtes sont volontairement séquentielles pour respecter la limite du serveur public.
 * Les itinéraires impossibles dans une direction n'empêchent pas les autres propositions.
 */
export async function findLoops(start: LonLat, minutes: number, mode: LoopMode, signal?: AbortSignal): Promise<Route[]> {
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('Choisissez une durée valide.');
  if (!Number.isFinite(start.lon) || !Number.isFinite(start.lat) || Math.abs(start.lat) > 85) {
    throw new Error('Point de départ invalide pour la génération de boucle.');
  }
  const radius = loopRadius(minutes, mode);
  const routes: Route[] = [];
  let lastError: unknown;
  for (const bearing of LOOP_BEARINGS) {
    signal?.throwIfAborted();
    const via = waypoints([start.lon, start.lat], radius, bearing).map(([lon, lat]) => ({ lon, lat, type: 'through' }));
    try {
      const alternatives = await fetchRoutes(start, start, mode, { via }, signal);
      const route = alternatives[0];
      if (route && route.coords.length > 2 && route.meters > 0 && route.seconds > 0) routes.push(route);
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      lastError = error;
    }
  }
  if (!routes.length) throw lastError instanceof Error ? lastError : new Error('Aucune boucle praticable trouvée autour de ce départ.');
  return routes.sort((a, b) => Math.abs(a.seconds - minutes * 60) - Math.abs(b.seconds - minutes * 60)).slice(0, 3);
}

/** Compatibilité avec les appels existants : renvoie la meilleure proposition. */
export async function findLoop(start: LonLat, minutes: number, mode: LoopMode, _bearing = 0, signal?: AbortSignal): Promise<Route> {
  return (await findLoops(start, minutes, mode, signal))[0]!;
}
