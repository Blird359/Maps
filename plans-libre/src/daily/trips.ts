/** Carnet de trajets : enregistrés sur cet appareil, exportables en GPX. */
import { settings } from '../dom';
import { distance } from '../geo';
import type { PlaceFeature } from '../importers';

export interface Trip { id: string; start: number; end: number; points: [number, number][] }
export const trips = () => settings.get<Trip[]>('trips', []);

export function saveTrip(trip: Trip) {
  try {
    localStorage.setItem('plans.trips', JSON.stringify([trip, ...trips().filter((t) => t.id !== trip.id)]));
    return true;
  } catch { return false; }
}
export const deleteTrip = (id: string) => settings.set('trips', trips().filter((t) => t.id !== id));

/** Garde un point seulement s'il est assez précis et assez loin du précédent. */
export function addPoint(trip: Trip, fix: { lon: number; lat: number; accuracy: number; time: number }) {
  if (fix.accuracy > 50) return false;
  const p: [number, number] = [+fix.lon.toFixed(6), +fix.lat.toFixed(6)];
  const last = trip.points[trip.points.length - 1];
  if (last && distance(last, p) < Math.max(8, fix.accuracy / 2)) return false;
  trip.points.push(p);
  trip.end = fix.time;
  return true;
}

export const tripLength = (t: Trip) => t.points.slice(1).reduce((s, p, i) => s + distance(t.points[i]!, p), 0);
export const tripName = (t: Trip) => `Trajet du ${new Date(t.start).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;
export const tripFeature = (t: Trip): PlaceFeature =>
  ({ type: 'Feature', properties: { name: tripName(t) }, geometry: { type: 'LineString', coordinates: t.points } });
