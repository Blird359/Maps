import polyline from '@mapbox/polyline';
import { DEFAULT_VALHALLA_URL } from './config';
import { settings } from './dom';

export type Mode = 'pedestrian' | 'bicycle' | 'auto';
export const MODES: { id: Mode; label: string }[] = [
  { id: 'pedestrian', label: 'À pied' }, { id: 'bicycle', label: 'À vélo' }, { id: 'auto', label: 'En voiture' },
];
export interface LonLat { lon: number; lat: number; type?: string }
export interface Maneuver { instruction: string; type: number; index: number; time: number }
export interface Route { coords: [number, number][]; meters: number; seconds: number; maneuvers: Maneuver[]; mode: Mode;
  /** Secondes prévues à chaque sommet, et correction appliquée (voir eta.ts). */
  times?: number[]; factor?: number;
  /** Calculé sur l'appareil, sans connexion. */
  offline?: boolean }

export const valhallaUrl = () => settings.get('valhalla', '') || DEFAULT_VALHALLA_URL;

interface ValhallaResponse {
  alternates?: ValhallaResponse[];
  trip?: {
    summary: { length: number; time: number };
    legs: { shape: string; maneuvers: { instruction: string; type: number; time: number; begin_shape_index: number }[] }[];
  };
  error?: string;
}

export function parseRoute(data: ValhallaResponse, mode: Mode): Route {
  if (!data.trip?.legs[0]) throw new Error('Aucun itinéraire trouvé.');
  const coords: [number, number][] = [];
  const maneuvers: Maneuver[] = [];
  // Avec un arrêt, le serveur renvoie un tronçon par étape : on les met bout à bout.
  for (const leg of data.trip.legs) {
    const offset = coords.length;
    coords.push(...polyline.decode(leg.shape, 6).map(([lat, lon]) => [lon, lat] as [number, number]));
    maneuvers.push(...leg.maneuvers.map((m) => ({ instruction: m.instruction, type: m.type, index: offset + m.begin_shape_index, time: m.time })));
  }
  return { mode, coords, meters: data.trip.summary.length * 1000, seconds: data.trip.summary.time, maneuvers };
}

let nextSlot = 0;

export interface RouteOptions { avoidTolls?: boolean; avoidHighways?: boolean; avoidFerries?: boolean; alternates?: number; via?: LonLat[];
  /** Préférer sentiers et chemins, y compris de montagne (boucles de randonnée). */
  trails?: boolean }

export function routeRequest(from: LonLat, to: LonLat, mode: Mode, o: RouteOptions = {}) {
  const costing: Record<string, number> = {};
  if (o.avoidFerries) costing.use_ferry = 0;
  if (mode === 'auto' && o.avoidTolls) costing.use_tolls = 0;
  if (mode === 'auto' && o.avoidHighways) costing.use_highways = 0;
  if (o.trails && mode === 'pedestrian') Object.assign(costing, { use_tracks: 1, use_hills: 0.8, walkway_factor: 0.8, max_hiking_difficulty: 4 });
  if (o.trails && mode === 'bicycle') Object.assign(costing, { use_roads: 0.2, use_hills: 0.7 });
  return {
    locations: [from, ...(o.via ?? []), to].map(({ lat, lon, type }) => ({ lat, lon, ...(type ? { type } : {}) })),
    costing: mode,
    ...(Object.keys(costing).length ? { costing_options: { [mode]: costing } } : {}),
    ...(o.alternates ? { alternates: o.alternates } : {}),
    directions_options: { language: 'fr-FR', units: 'kilometers' },
  };
}

/** Itinéraire principal suivi des variantes proposées par le serveur. */
export async function fetchRoutes(from: LonLat, to: LonLat, mode: Mode, options: RouteOptions = {}, signal?: AbortSignal): Promise<Route[]> {
  // Au plus une requête par seconde, pour respecter les serveurs publics.
  const wait = Math.max(0, nextSlot - Date.now());
  nextSlot = Date.now() + wait + 1100;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  signal?.throwIfAborted();
  const url = new URL('route', valhallaUrl().replace(/\/?$/, '/'));
  url.searchParams.set('json', JSON.stringify(routeRequest(from, to, mode, options)));
  // Réseau très faible : on abandonne au bout de 12 s pour passer au calcul sur l'appareil.
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 12_000);
  const cancel = () => timeout.abort();
  signal?.addEventListener('abort', cancel);
  let res: Response;
  try { res = await fetch(url, { signal: timeout.signal }); }
  catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Le serveur d’itinéraires ne répond pas.');
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  if (res.status === 429) throw new Error('Serveur d’itinéraires saturé, réessayez dans un instant.');
  const data = (await res.json().catch(() => ({}))) as ValhallaResponse;
  if (!res.ok) throw new Error(res.status === 400 ? 'Aucun itinéraire possible entre ces deux points.' : 'Le serveur d’itinéraires ne répond pas.');
  return [parseRoute(data, mode), ...(data.alternates ?? []).map((a) => parseRoute(a, mode))];
}

export const formatDistance = (m: number, units: 'km' | 'mi' = 'km') => {
  const big = units === 'mi' ? m / 1609.344 : m / 1000;
  if (units === 'km' && m < 1000) return `${Math.max(0, Math.round(m / 10) * 10)} m`;
  if (units === 'mi' && big < 0.2) return `${Math.max(0, Math.round((m * 3.28084) / 10) * 10)} ft`;
  return `${big.toLocaleString('fr-FR', { maximumFractionDigits: big < 10 ? 1 : 0 })} ${units}`;
};
export const formatDuration = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
