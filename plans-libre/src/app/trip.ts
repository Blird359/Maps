/** Calcul d'itinéraire et messages à partager, sans rien d'affiché. */
import { computeOfflineRoutes } from '../offline-route';
import { calibrate } from '../eta';
import { prefs } from '../prefs';
import { fetchRoutes, formatDistance, formatDuration, type LonLat, type Mode, type Route } from '../routing';
import type { Place } from '../place';

export const routeOptions = () => ({ avoidTolls: prefs.avoidTolls, avoidHighways: prefs.avoidHighways, avoidFerries: prefs.avoidFerries });

/** En ligne, sinon calculé sur l'appareil ; les durées suivent le rythme observé. */
export async function computeRoutes(from: LonLat, to: LonLat, mode: Mode, stop: Place | null, signal?: AbortSignal): Promise<Route[]> {
  const request = { ...routeOptions(), ...(stop ? { via: [stop] } : { alternates: 2 }) };
  let found: Route[];
  if (navigator.onLine) {
    try { found = await fetchRoutes(from, to, mode, request, signal); }
    catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      // Serveur injoignable : une zone téléchargée peut encore répondre.
      try { found = await computeOfflineRoutes(from, to, mode, request); } catch { throw e; }
    }
  } else found = await computeOfflineRoutes(from, to, mode, request);
  return found.map((r) => calibrate(r));
}

export const clock = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const arrival = (seconds: number) => clock(new Date(Date.now() + seconds * 1000));
export const etaMessage = (name: string, seconds: number, meters: number) =>
  `J’arrive à ${name} vers ${arrival(seconds)} (encore ${formatDuration(seconds)}, ${formatDistance(meters, prefs.units)}).`;
