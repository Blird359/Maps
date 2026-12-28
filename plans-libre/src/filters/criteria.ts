/** Filtres précis : trois états, sources datées, contradictions signalées. Rien n'est deviné. */
export type State = 'oui' | 'non' | 'verifier';
export interface Claim { source: string; state: State; date?: string; raw?: string }
export interface Osm { type: 'node' | 'way' | 'relation'; id: number; date?: string; tags: Record<string, string | undefined> }

export interface Criterion {
  id: string; label: string; question: string; key: string;
  read: (value: string) => State;
}

const yesNo = (yes: string[], no: string[]) => (v: string): State =>
  yes.includes(v) ? 'oui' : no.includes(v) ? 'non' : 'verifier';

export const CRITERIA: Criterion[] = [
  { id: 'fauteuil', label: 'Fauteuil roulant', question: 'Accessible en fauteuil roulant ?', key: 'wheelchair', read: yesNo(['yes', 'designated'], ['no']) },
  { id: 'terrasse', label: 'Terrasse', question: 'Il y a une terrasse ?', key: 'outdoor_seating', read: yesNo(['yes', 'terrace', 'sidewalk', 'patio', 'garden', 'street', 'pedestrian_zone', 'balcony', 'rooftop'], ['no']) },
  { id: 'chiens', label: 'Chiens', question: 'Les chiens sont admis ?', key: 'dog', read: yesNo(['yes', 'leashed', 'unleashed'], ['no']) },
  { id: 'vegetarien', label: 'Végétarien', question: 'Il y a des plats végétariens ?', key: 'diet:vegetarian', read: yesNo(['yes', 'only'], ['no']) },
];

export const LABELS: Record<State, string> = { oui: 'Oui', non: 'Non', verifier: 'À vérifier' };

export function claimsFor(c: Criterion, tags: Record<string, string | undefined> | undefined, date?: string): Claim[] {
  const raw = tags?.[c.key];
  return raw ? [{ source: 'OpenStreetMap', state: c.read(raw), date, raw }] : [];
}

/** Des sources qui disent Oui et Non donnent « À vérifier ». Une valeur floue ne contredit personne. */
export function combine(claims: Claim[]): { state: State; conflict: boolean } {
  const yes = claims.some((c) => c.state === 'oui'), no = claims.some((c) => c.state === 'non');
  return { state: yes === no ? 'verifier' : yes ? 'oui' : 'non', conflict: yes && no };
}

/** « Oui » d'abord, puis « À vérifier » (ordre de départ conservé) ; les « Non » sont mis à part. */
export function rank<T>(items: T[], states: (item: T) => State[]): { yes: T[]; unknown: T[]; no: T[] } {
  const out = { yes: [] as T[], unknown: [] as T[], no: [] as T[] };
  for (const item of items) {
    const s = states(item);
    (s.includes('non') ? out.no : s.every((x) => x === 'oui') ? out.yes : out.unknown).push(item);
  }
  return out;
}
