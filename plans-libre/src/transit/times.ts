/**
 * Arrêts et horaires : API publique Transitous (MOTIS), qui rassemble les horaires publiés par les
 * réseaux. Gratuite et sans clé, réservée aux projets libres non commerciaux ; le navigateur
 * s'identifie par son en-tête Referer. https://transitous.org/api/
 */
import { TRANSITOUS_URL } from '../config';
import { distance } from '../geo';
import { lineColor, textOn, type BBox } from './lines';

/** `radius` : distance (m) à couvrir autour de `id` pour avoir les passages de tous les points réunis. */
export interface TransitStop { id: string; name: string; lon: number; lat: number; radius?: number }
export interface Departure {
  line: string; headsign: string; mode: string; color: string; textColor: string;
  time: Date; scheduled: Date; realTime: boolean; cancelled: boolean; track?: string; agency: string;
}
interface ApiPlace {
  name: string; stopId?: string; parentId?: string; lat: number; lon: number;
  departure?: string; scheduledDeparture?: string; track?: string; cancelled?: boolean;
}
export interface ApiStopTime {
  place: ApiPlace; mode: string; realTime: boolean; headsign: string; agencyName?: string;
  routeShortName?: string; displayName?: string; routeColor?: string; routeTextColor?: string;
  cancelled?: boolean; tripCancelled?: boolean;
}

async function get<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const url = new URL(path, TRANSITOUS_URL.replace(/\/?$/, '/'));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let res: Response;
  try { res = await fetch(url, { signal }); }
  catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Horaires indisponibles : vérifiez la connexion.');
  }
  if (!res.ok) throw new Error(res.status === 429 ? 'Trop de demandes d’horaires, réessayez dans un instant.' : 'Le service d’horaires ne répond pas.');
  return (await res.json()) as T;
}

/** Les quais d'une même station sont réunis. */
export function toStops(places: ApiPlace[]): TransitStop[] {
  const out = new Map<string, TransitStop>();
  for (const p of places) {
    const id = p.parentId ?? p.stopId;
    if (id && !out.has(id)) out.set(id, { id, name: p.name, lon: p.lon, lat: p.lat });
  }
  return [...out.values()];
}

const plain = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Un seul point par arrêt : même nom à moins de 300 m (métro, bus des deux trottoirs…), ou presque au même endroit. */
export function mergeStops(stops: TransitStop[]): TransitStop[] {
  const groups: TransitStop[][] = [];
  for (const s of stops) {
    const group = groups.find(([first]) => {
      const d = distance([first!.lon, first!.lat], [s.lon, s.lat]);
      return d < 30 || (d < 300 && plain(first!.name) === plain(s.name));
    });
    if (group) group.push(s);
    else groups.push([s]);
  }
  return groups.map((group) => {
    const first = group[0]!;
    const far = Math.max(...group.map((s) => distance([first.lon, first.lat], [s.lon, s.lat])));
    const mean = (k: 'lon' | 'lat') => group.reduce((sum, s) => sum + s[k], 0) / group.length;
    return { id: first.id, name: first.name, lon: mean('lon'), lat: mean('lat'), radius: Math.max(120, Math.ceil(far) + 40) };
  });
}

export const fetchStops = async ([w, s, e, n]: BBox, signal?: AbortSignal) =>
  mergeStops(toStops(await get<ApiPlace[]>('api/v6/map/stops', { min: `${s},${w}`, max: `${n},${e}`, language: 'fr' }, signal)));

export function toDepartures(stopTimes: ApiStopTime[]): Departure[] {
  return stopTimes.flatMap((t) => {
    const at = t.place.departure ?? t.place.scheduledDeparture;
    if (!at) return [];
    const line = t.routeShortName || t.displayName || '?';
    const color = lineColor(t.routeColor, `${t.mode}:${line}`);
    return [{ line, headsign: t.headsign, mode: t.mode, color,
      textColor: t.routeTextColor && t.routeColor ? lineColor(t.routeTextColor, '') : textOn(color),
      time: new Date(at), scheduled: new Date(t.place.scheduledDeparture ?? at), realTime: t.realTime,
      cancelled: !!(t.cancelled || t.tripCancelled || t.place.cancelled), track: t.place.track, agency: t.agencyName ?? '' }];
  }).sort((a, b) => a.time.getTime() - b.time.getTime());
}

export async function fetchDepartures(stopId: string, signal?: AbortSignal, radius = 120): Promise<Departure[]> {
  const data = await get<{ stopTimes?: ApiStopTime[] }>('api/v6/stoptimes', { stopId, n: '40', radius: String(radius), language: 'fr' }, signal);
  return toDepartures(data.stopTimes ?? []);
}

/** Une ligne par direction, avec ses prochains passages. */
export function groupDepartures(list: Departure[], per = 3): Departure[][] {
  const groups = new Map<string, Departure[]>();
  for (const d of list) {
    const key = `${d.line}|${d.headsign}|${d.mode}`;
    const group = groups.get(key) ?? [];
    if (group.length < per) group.push(d);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function waitLabel(d: Departure, now = Date.now()) {
  const min = Math.round((d.time.getTime() - now) / 60_000);
  if (d.cancelled) return 'supprimé';
  if (min <= 0) return 'maintenant';
  return min < 60 ? `${min} min` : d.time.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
