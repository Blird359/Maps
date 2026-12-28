/** Réponses données sur place. Elles restent sur l'appareil. */
import { settings } from '../dom';
import type { Place } from '../place';
import { claimsFor, combine, type Claim, type Criterion } from './criteria';

export interface Answer { state: 'oui' | 'non'; date: string }
type All = Record<string, Record<string, Answer>>;

export const placeKey = (p: Place) => (p.osm ? `${p.osm.type}/${p.osm.id}` : `${p.lat.toFixed(5)},${p.lon.toFixed(5)},${p.name}`);
const all = () => settings.get<All>('answers', {});
export const answersFor = (p: Place) => all()[placeKey(p)] ?? {};

export function setAnswer(p: Place, criterion: string, state: Answer['state'] | null) {
  const data = all(), key = placeKey(p), entry = { ...data[key] };
  if (state) entry[criterion] = { state, date: new Date().toISOString() };
  else delete entry[criterion];
  data[key] = entry;
  settings.set('answers', data);
}

export function evaluate(p: Place, c: Criterion): { claims: Claim[]; state: ReturnType<typeof combine> } {
  const claims = claimsFor(c, p.osm?.tags ?? p.tags, p.osm?.date);
  const mine = answersFor(p)[c.id];
  if (mine) claims.push({ source: 'Votre réponse', state: mine.state, date: mine.date });
  return { claims, state: combine(claims) };
}
