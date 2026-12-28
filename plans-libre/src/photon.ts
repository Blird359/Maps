import { PHOTON_URL } from './config';
import { categoryOf } from './categories';
import type { Place } from './place';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

export function toPlace({ geometry, properties: p }: PhotonFeature): Place {
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const name = p.name || street || p.city || 'Lieu sans nom';
  const detail = [p.name ? street : '', [p.postcode, p.city].filter(Boolean).join(' '), p.state, p.country]
    .filter((x) => x && x !== name);
  return { lon: geometry.coordinates[0], lat: geometry.coordinates[1], name, detail: [...new Set(detail)].join(', '),
    category: p.osm_key && p.osm_value ? categoryOf({ [p.osm_key]: p.osm_value })?.id : undefined };
}

export async function photon(query: string, near: { lng: number; lat: number }, zoom: number, signal: AbortSignal): Promise<Place[]> {
  const url = new URL('api/', PHOTON_URL.replace(/\/?$/, '/'));
  url.searchParams.set('q', query);
  url.searchParams.set('lang', 'fr');
  url.searchParams.set('limit', '8');
  // Priorité aux résultats proches de la vue (arrondie à ~1 km), pas de la position exacte.
  if (zoom >= 8) {
    url.searchParams.set('lat', near.lat.toFixed(2));
    url.searchParams.set('lon', near.lng.toFixed(2));
  }
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(res.status === 429 ? 'Trop de recherches, patientez un instant.' : 'La recherche ne répond pas.');
  return ((await res.json()) as { features: PhotonFeature[] }).features.map(toPlace);
}
