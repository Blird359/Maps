import { OVERPASS_URL } from './config';
import type { Place } from './ui-place';

export interface CategoryDefinition {
  id: string;
  label: string;
  icon: string;
  filters: [string, string][];
}

export const CATEGORIES: CategoryDefinition[] = [
  { id: 'restaurant', label: 'Restaurants', icon: 'restaurant', filters: [['amenity', 'restaurant']] },
  { id: 'cafe', label: 'Cafés', icon: 'cafe', filters: [['amenity', 'cafe']] },
  { id: 'parking', label: 'Parkings', icon: 'parking', filters: [['amenity', 'parking']] },
  { id: 'shoes', label: 'Chaussures', icon: 'shoes', filters: [['shop', 'shoes']] },
  { id: 'supermarket', label: 'Supermarchés', icon: 'shopping', filters: [['shop', 'supermarket']] },
  { id: 'pharmacy', label: 'Pharmacies', icon: 'pharmacy', filters: [['amenity', 'pharmacy']] },
  { id: 'hotel', label: 'Hôtels', icon: 'hotel', filters: [['tourism', 'hotel']] },
  { id: 'attraction', label: 'À visiter', icon: 'attraction', filters: [['tourism', 'attraction'], ['tourism', 'museum']] },
];

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
}

export function categoryRadius(zoom: number): number {
  if (zoom >= 15) return 1_200;
  if (zoom >= 13) return 2_500;
  if (zoom >= 11) return 5_000;
  return 8_000;
}

export function categoryQuery(category: CategoryDefinition, near: { lng: number; lat: number }, zoom: number): string {
  const lat = near.lat.toFixed(2);
  const lon = near.lng.toFixed(2);
  const radius = categoryRadius(zoom);
  const selectors = category.filters
    .map(([key, value]) => `nwr(around:${radius},${lat},${lon})["${key}"="${value}"]`)
    .join(';');
  return `[out:json][timeout:25];(${selectors});out tags center 40;`;
}

function placeFromElement(element: OverpassElement, category: CategoryDefinition): Place | null {
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const tags = element.tags ?? {};
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  const city = [tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(' ');
  const detail = [street, city, tags.cuisine?.replace(/;/g, ', '), tags.brand, category.label]
    .filter((part): part is string => !!part?.trim() && part !== tags.name)
    .join(' · ');
  return {
    lon,
    lat,
    name: tags.name?.trim() || category.label,
    detail: detail || `OpenStreetMap · ${element.type} ${element.id}`,
    category: category.label,
    osmType: element.type,
    osmId: element.id,
  };
}

export async function searchCategory(
  category: CategoryDefinition,
  near: { lng: number; lat: number },
  zoom: number,
  signal: AbortSignal,
): Promise<Place[]> {
  let response: Response;
  try {
    response = await fetch(OVERPASS_URL, {
      method: 'POST',
      body: new URLSearchParams({ data: categoryQuery(category, near, zoom) }),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new Error('Le serveur de catégories est injoignable. Réessayez plus tard.');
  }
  if (!response.ok) {
    throw new Error(response.status === 429
      ? 'Trop de recherches, patientez un instant.'
      : 'Cette zone est trop grande. Zoomez ou rapprochez la vue.');
  }
  const data = await response.json() as { elements?: OverpassElement[] };
  return (data.elements ?? []).flatMap((element) => {
    const place = placeFromElement(element, category);
    return place ? [place] : [];
  });
}
