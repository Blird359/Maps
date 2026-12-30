/**
 * « Est-ce la même chose ? » — une seule règle pour les stations, les monuments et les noms de villes,
 * quelle que soit la source (fond de carte, OpenStreetMap, Wikidata, Transitous).
 */
import { distance } from '../geo';

export interface Entity { name: string; lon: number; lat: number }

/** Mots qui disent le genre du lieu, pas lequel. */
const GENERIC = new Set(['gare', 'station', 'metro', 'rer', 'tram', 'tramway', 'bus', 'arret', 'halte', 'sncf', 'ratp',
  'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'a', 'au', 'aux', 'en', 'sur']);

export function words(name: string): string[] {
  const all = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\(.*?\)/g, ' ')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const kept = all.filter((w) => !GENERIC.has(w));
  return kept.length ? kept : all;
}
export const key = (name: string) => words(name).join(' ');

/** Le plus court est entièrement contenu dans le plus long : « Lyon » ⊂ « Paris Gare de Lyon ». */
export function contains(a: string, b: string) {
  const [small, big] = [words(a), words(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  return small.length > 0 && small.every((w) => big.includes(w));
}

export const metres = (a: Entity, b: Entity) => distance([a.lon, a.lat], [b.lon, b.lat]);

export function samePlace(a: Entity, b: Entity, { exact = 300, partial = 0 } = {}) {
  const d = metres(a, b);
  if (d > Math.max(exact, partial)) return false;
  if (key(a.name) === key(b.name)) return d <= exact;
  return d <= partial && contains(a.name, b.name);
}

/** Réunit les éléments identiques ; le premier de chaque groupe (le plus prioritaire) le représente. */
export function cluster<T extends Entity>(items: T[], same: (a: T, b: T) => boolean): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    // Comparé à tous les membres : deux quais éloignés se rejoignent par un troisième.
    const found = groups.filter((g) => g.some((x) => same(x, item)));
    if (!found.length) { groups.push([item]); continue; }
    const [first, ...others] = found;
    first!.push(item);
    for (const other of others) { first!.push(...other); groups.splice(groups.indexOf(other), 1); }
  }
  return groups;
}
