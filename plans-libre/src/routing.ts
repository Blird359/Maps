import polyline from '@mapbox/polyline';
import { DEFAULT_VALHALLA_URL } from './config';
import { settings } from './dom';

export type Mode = 'pedestrian' | 'bicycle' | 'auto';
export const MODES: { id: Mode; label: string }[] = [
  { id: 'pedestrian', label: 'À pied' }, { id: 'bicycle', label: 'À vélo' }, { id: 'auto', label: 'En voiture' },
];
export interface LonLat { lon: number; lat: number }
export interface Maneuver { instruction: string; type: number; index: number; time: number }
export interface Route { coords: [number, number][]; meters: number; seconds: number; maneuvers: Maneuver[]; mode: Mode }

export const valhallaUrl = () => settings.get('valhalla', '') || DEFAULT_VALHALLA_URL;

interface ValhallaResponse {
  trip?: {
    summary: { length: number; time: number };
    legs: { shape: string; maneuvers: { instruction: string; type: number; time: number; begin_shape_index: number }[] }[];
  };
  error?: string;
}

export function parseRoute(data: ValhallaResponse, mode: Mode): Route {
  const leg = data.trip?.legs[0];
  if (!data.trip || !leg) throw new Error('Aucun itinéraire trouvé.');
  return {
    mode,
    coords: polyline.decode(leg.shape, 6).map(([lat, lon]) => [lon, lat] as [number, number]),
    meters: data.trip.summary.length * 1000,
    seconds: data.trip.summary.time,
    maneuvers: leg.maneuvers.map((m) => ({ instruction: m.instruction, type: m.type, index: m.begin_shape_index, time: m.time })),
  };
}

let nextSlot = 0;

export async function fetchRoute(from: LonLat, to: LonLat, mode: Mode, signal?: AbortSignal): Promise<Route> {
  // Au plus une requête par seconde, pour respecter les serveurs publics.
  const wait = Math.max(0, nextSlot - Date.now());
  nextSlot = Date.now() + wait + 1100;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  signal?.throwIfAborted();
  const url = new URL('route', valhallaUrl().replace(/\/?$/, '/'));
  url.searchParams.set('json', JSON.stringify({
    locations: [{ lat: from.lat, lon: from.lon }, { lat: to.lat, lon: to.lon }],
    costing: mode,
    directions_options: { language: 'fr-FR', units: 'kilometers' },
  }));
  const res = await fetch(url, { signal });
  if (res.status === 429) throw new Error('Serveur d’itinéraires saturé, réessayez dans un instant.');
  const data = (await res.json().catch(() => ({}))) as ValhallaResponse;
  if (!res.ok) throw new Error(res.status === 400 ? 'Aucun itinéraire possible entre ces deux points.' : 'Le serveur d’itinéraires ne répond pas.');
  return parseRoute(data, mode);
}

export const formatDistance = (m: number) =>
  m < 1000 ? `${Math.max(0, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: m < 10_000 ? 1 : 0 })} km`;
export const formatDuration = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
