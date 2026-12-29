/** Arrêt sur le trajet : lieux proches du tracé, classés par détour ajouté. */
import { OVERPASS_URL } from '../config';
import { CATEGORIES } from '../categories';
import { toPlaces } from '../nearby';
import { fetchRoutes, type LonLat, type Mode, type Route, type RouteOptions } from '../routing';
import { toMeters, type LngLat } from '../geo';
import type { Place } from '../place';

export const STOP_KINDS = ['carburant', 'toilettes', 'boulangerie'];
export interface Stop { place: Place; offRoute: number; along: number; extra: number; exact: boolean }

const SPEEDS: Record<Mode, number> = { auto: 11, bicycle: 4, pedestrian: 1.2 }; // m/s, pour l'estimation
const RADIUS: Record<Mode, number> = { auto: 600, bicycle: 300, pedestrian: 200 };

/** Au plus `max` points, extrémités comprises. */
export function thin(coords: LngLat[], max = 80): LngLat[] {
  if (coords.length <= max) return coords;
  return Array.from({ length: max }, (_, i) => coords[Math.round((i * (coords.length - 1)) / (max - 1))]!);
}

/** Distance au tracé et position le long du tracé, en mètres. */
export function project(p: LngLat, coords: LngLat[]): { off: number; along: number } {
  let best = { off: Infinity, along: 0 }, travelled = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = toMeters(p, coords[i - 1]!), b = toMeters(p, coords[i]!);
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    const t = length ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (length * length))) : 0;
    const off = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    if (off < best.off) best = { off, along: travelled + t * length };
    travelled += length;
  }
  return best;
}

export function stopsQuery(kind: string, coords: LngLat[], radius: number) {
  const cat = CATEGORIES.find((c) => c.id === kind)!;
  const around = `(around:${radius},${thin(coords).map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join(',')})`;
  return `[out:json][timeout:25];(${cat.tags.map(([k, v]) => `nwr["${k}"="${v}"]${around};`).join('')});out center meta 100;`;
}

export function rankStops(places: Place[], coords: LngLat[], mode: Mode): Stop[] {
  return places.map((place) => {
    const { off, along } = project([place.lon, place.lat], coords);
    return { place, offRoute: off, along, extra: (2 * off) / SPEEDS[mode], exact: false };
  }).sort((a, b) => a.extra - b.extra || a.along - b.along);
}

export async function findStops(kind: string, route: Route, signal?: AbortSignal): Promise<Stop[]> {
  const res = await fetch(OVERPASS_URL, { method: 'POST', signal, body: new URLSearchParams({ data: stopsQuery(kind, route.coords, RADIUS[route.mode]) }) })
    .catch(() => { throw new Error('Recherche indisponible : vérifiez la connexion.'); });
  if (!res.ok) throw new Error('Serveur de recherche saturé, réessayez dans un instant.');
  const cat = CATEGORIES.find((c) => c.id === kind)!;
  const elements = ((await res.json()) as { elements?: Parameters<typeof toPlaces>[0] }).elements ?? [];
  return rankStops(toPlaces(elements, cat, route.coords[0]!), route.coords, route.mode).slice(0, 12);
}

/** Remplace l'estimation des premiers arrêts par le temps ajouté calculé par le serveur d'itinéraires. */
export async function refineStops(stops: Stop[], from: LonLat, to: LonLat, route: Route, options: RouteOptions, signal?: AbortSignal, count = 4): Promise<Stop[]> {
  const out = [...stops];
  for (let i = 0; i < Math.min(count, out.length); i++) {
    try {
      const [detour] = await fetchRoutes(from, to, route.mode, { ...options, via: [out[i]!.place] }, signal);
      // Comparaison sans la correction de rythme, appliquée ensuite au détour seul.
      const factor = route.factor ?? 1;
      out[i] = { ...out[i]!, extra: Math.max(0, detour!.seconds - route.seconds / factor) * factor, exact: true };
    } catch { if (signal?.aborted) break; }
  }
  // Les détours calculés d'abord, puis les estimations.
  return out.sort((a, b) => Number(b.exact) - Number(a.exact) || a.extra - b.extra);
}
