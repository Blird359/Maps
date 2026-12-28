/** « Ouvert à mon arrivée ? » : horaires OSM lus à l'heure d'arrivée prévue. */
import { openState, parseHours } from '../opening-hours';

export interface ArrivalNote { level: 'closed' | 'soon' | 'open' | 'unknown'; text: string }
const hm = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function arrivalNote(hours: string | undefined, seconds: number, now = new Date()): ArrivalNote {
  const at = new Date(now.getTime() + seconds * 1000);
  const state = openState(hours, at);
  if (!state) return { level: 'unknown', text: 'Ouverture à l’arrivée : inconnue (horaires absents ou non compris).' };
  if (!state.open) return { level: 'closed', text: `Attention : fermé à votre arrivée vers ${hm(at)}.` };
  // Encore ouvert une demi-heure après ?
  const later = openState(hours, new Date(at.getTime() + 30 * 60_000));
  if (parseHours(hours!) && later && !later.open) return { level: 'soon', text: `Ouvert à l’arrivée vers ${hm(at)}, mais ferme dans moins de 30 min.` };
  return { level: 'open', text: `Ouvert à votre arrivée vers ${hm(at)}.` };
}
