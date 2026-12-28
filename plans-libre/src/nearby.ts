import { OVERPASS_URL } from './config';
import { categoryOf, type Category } from './categories';
import { distance, type LngLat } from './geo';
import type { Place } from './place';

interface Element { type: string; id: number; timestamp?: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

export const nearbyQuery = (cat: Category, [w, s, e, n]: [number, number, number, number]) =>
  `[out:json][timeout:20];(${cat.tags.map(([k, v]) => `nwr["${k}"="${v}"](${s},${w},${n},${e});`).join('')});out center meta 200;`;

export function toPlaces(elements: Element[], cat: Category, from: LngLat): Place[] {
  return elements.flatMap((el) => {
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    if (lat === undefined || lon === undefined) return [];
    const tags = el.tags ?? {};
    if (tags.access === 'private') return [];
    const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
    return [{ lon, lat, name: tags.name ?? tags.brand ?? cat.label.replace(/s$/, ''), category: categoryOf(tags)?.id ?? cat.id,
      detail: [street, tags['addr:city']].filter(Boolean).join(', ') || undefined, tags,
      osm: { type: el.type as 'node' | 'way' | 'relation', id: el.id, date: el.timestamp, tags } }];
  }).sort((a, b) => distance(from, [a.lon, a.lat]) - distance(from, [b.lon, b.lat]));
}

export async function searchNearby(cat: Category, bbox: [number, number, number, number], from: LngLat, signal: AbortSignal): Promise<Place[]> {
  let res: Response;
  try {
    res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: nearbyQuery(cat, bbox) }), signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Recherche indisponible : vérifiez la connexion.');
  }
  if (!res.ok) throw new Error(res.status === 429 || res.status === 504 ? 'Serveur saturé, réessayez dans un instant.' : 'La recherche ne répond pas.');
  return toPlaces(((await res.json()) as { elements?: Element[] }).elements ?? [], cat, from);
}
