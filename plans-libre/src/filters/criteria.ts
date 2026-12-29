/** Filtres précis : trois états, lus dans les données OpenStreetMap datées. Rien n'est deviné. */
export type State = 'oui' | 'non' | 'verifier';
export interface Claim { state: State; date?: string; raw?: string }
export interface Osm { type: 'node' | 'way' | 'relation'; id: number; date?: string; tags: Record<string, string | undefined> }

export interface Criterion {
  id: string; label: string; key: string;
  read: (value: string) => State;
}

const yesNo = (yes: string[], no: string[]) => (v: string): State =>
  yes.includes(v) ? 'oui' : no.includes(v) ? 'non' : 'verifier';

export const CRITERIA: Criterion[] = [
  { id: 'fauteuil', label: 'Fauteuil roulant', key: 'wheelchair', read: yesNo(['yes', 'designated'], ['no']) },
  { id: 'chiens', label: 'Chiens', key: 'dog', read: yesNo(['yes', 'leashed', 'unleashed'], ['no']) },
  { id: 'vegetarien', label: 'Végétarien', key: 'diet:vegetarian', read: yesNo(['yes', 'only'], ['no']) },
];

export const LABELS: Record<State, string> = { oui: 'Oui', non: 'Non', verifier: 'À vérifier' };

export function evaluate(p: { tags?: Record<string, string | undefined>; osm?: Osm }, c: Criterion): Claim {
  const raw = (p.osm?.tags ?? p.tags)?.[c.key];
  return raw ? { state: c.read(raw), date: p.osm?.date, raw } : { state: 'verifier' };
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
