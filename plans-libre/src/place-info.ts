import { OVERPASS_URL } from './config';

/** Infos complémentaires d’un lieu, lues dans les tags OpenStreetMap via Overpass. */
export interface PlaceInfo {
  description?: string;
  website?: string;
  phone?: string;
  openingHours?: string;
  cuisine?: string;
  address?: string;
  osm?: import('./filters/criteria').Osm;
}

interface OverpassElement { type?: string; id?: number; timestamp?: string; tags?: Record<string, string | undefined> }

const text = (v: string | undefined) => v?.trim() || undefined;

/** URL http(s) uniquement ; ajoute https:// quand le schéma manque (fréquent dans OSM). */
export function safeWebsite(v: string | undefined): string | undefined {
  const raw = text(v);
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return undefined; // schéma non http(s) : refusé
  return `https://${raw}`;
}

/** Téléphone exploitable dans un lien tel: (chiffres, +, espaces, parenthèses, points, tirets). */
export function safePhone(v: string | undefined): string | undefined {
  const raw = text(v);
  return raw && /^[+\d][\d\s().-]{2,}$/.test(raw) ? raw : undefined;
}

export function toPlaceInfo(tags: Record<string, string | undefined> | undefined): PlaceInfo | null {
  if (!tags) return null;
  const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:postcode'], tags['addr:city']]
    .filter((p): p is string => !!p?.trim()).join(' ');
  const info: PlaceInfo = {
    description: text(tags.description),
    website: safeWebsite(tags.website ?? tags['contact:website'] ?? tags.url),
    phone: safePhone(tags.phone ?? tags['contact:phone']),
    openingHours: text(tags.opening_hours),
    cuisine: text(tags.cuisine)?.replace(/;/g, ', '),
    address: address || undefined,
  };
  return Object.values(info).some(Boolean) ? info : null;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Élément le plus probable : nom identique (insensible aux accents), sinon le premier tagué. */
export function pickElement(elements: OverpassElement[], name?: string): OverpassElement | undefined {
  const target = name ? norm(name) : '';
  return elements.find((e) => target && e.tags?.name && norm(e.tags.name) === target)
    ?? elements.find((e) => e.tags && Object.keys(e.tags).length > 0);
}

const query = (lon: number, lat: number) =>
  `[out:json][timeout:10];(node(around:60,${lat},${lon})[name];way(around:60,${lat},${lon})[name];);out meta center 10;`;

const cache = new Map<string, Promise<PlaceInfo | null>>();

/** Requêtes limitées à 60 m autour du lieu consulté ; null hors connexion ou sans données. */
export function fetchPlaceInfo(lon: number, lat: number, name?: string): Promise<PlaceInfo | null> {
  const key = `${lon.toFixed(5)},${lat.toFixed(5)},${name ?? ''}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = (async () => {
      const res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: query(lon, lat) }) });
      if (!res.ok) return null;
      const data = (await res.json()) as { elements?: OverpassElement[] };
      const el = pickElement(data.elements ?? [], name);
      const info = toPlaceInfo(el?.tags);
      // Le rattachement à OpenStreetMap n'est fait que sur un nom identique, pour ne pas mélanger deux lieux.
      const same = !!name && !!el?.tags?.name && norm(el.tags.name) === norm(name);
      if (!same || !el?.type || !el.id) return info;
      return { ...info, osm: { type: el.type as 'node', id: el.id, date: el.timestamp, tags: el.tags! } };
    })().catch(() => null);
    cache.set(key, pending);
  }
  return pending;
}
