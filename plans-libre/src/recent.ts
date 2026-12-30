/** Historique des lieux choisis, partagé par l'ancienne et la nouvelle interface. */
import { settings } from './dom';
import { prefs } from './prefs';
import type { Place } from './place';

export const recent = () => settings.get<Place[]>('recent', []);
export const clearRecent = () => settings.set('recent', []);
export function remember(p: Place) {
  if (!prefs.history) return;
  settings.set('recent', [p, ...recent().filter((r) => r.name !== p.name || r.lat !== p.lat)].slice(0, 12));
}
