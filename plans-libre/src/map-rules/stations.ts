/** Une station = un point, même si elle a plusieurs quais, lignes, entrées ou sources. */
import { cluster, key, metres, samePlace, type Entity } from './entities';

export type StationKind = 'rail' | 'tram' | 'ferry' | 'bus';
export interface StationInput extends Entity { kind: StationKind; id?: string; radius?: number }
export interface Station extends Entity { kind: StationKind; id?: string; radius: number; count: number }

const WEIGHT: Record<StationKind, number> = { rail: 0, ferry: 1, tram: 2, bus: 3 };

const same = (a: StationInput, b: StationInput) => {
  // Deux noms différents au même endroit ne sont la même station que s'ils sont presque superposés.
  if (metres(a, b) < 25) return true;
  // La tolérance stricte vaut pour les arrêts de bus de la carte ; ceux du service d’horaires ne disent pas leur mode.
  const bus = (a.kind === 'bus' && !a.id) || (b.kind === 'bus' && !b.id);
  return samePlace(a, b, bus ? { exact: 250, partial: 80 } : { exact: 450, partial: 250 });
};

export function mergeStations(input: StationInput[]): Station[] {
  const sorted = [...input].filter((s) => key(s.name)).sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind] || Number(!a.id) - Number(!b.id) || a.name.length - b.name.length);
  return cluster(sorted, same).map((group) => {
    const best = group.reduce((x, y) => (WEIGHT[y.kind] < WEIGHT[x.kind] ? y : x));
    const main = group.filter((s) => s.kind === best.kind);
    const lon = main.reduce((t, s) => t + s.lon, 0) / main.length;
    const lat = main.reduce((t, s) => t + s.lat, 0) / main.length;
    const center = { name: best.name, lon, lat };
    // Identifiant des horaires : celui d'un membre qui en a un, avec un rayon couvrant tous les autres.
    const timed = group.find((s) => s.id);
    const far = Math.max(0, ...group.map((s) => metres(timed ?? center, s)));
    return { ...center, kind: best.kind, id: timed?.id, radius: Math.max(120, Math.ceil(far) + 40), count: group.length };
  });
}
