/** Mode balade : boucle à pied ou à vélo d'une durée choisie. */
import { fromMeters, type LngLat } from '../geo';
import { fetchRoutes, type LonLat, type Route } from '../routing';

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
