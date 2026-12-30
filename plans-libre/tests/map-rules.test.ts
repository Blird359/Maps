import { describe, expect, it } from 'vitest';
import { key, samePlace } from '../src/map-rules/entities';
import { mergeStations, type StationInput } from '../src/map-rules/stations';
import { poiFilter } from '../src/map-rules/density';

// 0,001° de latitude ≈ 111 m
const at = (name: string, m: number, extra: Partial<StationInput> = {}): StationInput => ({ name, lon: 2.37, lat: 48.84 + m / 111_320, kind: 'rail', ...extra });

describe('même lieu', () => {
  it('ignore accents, parenthèses et mots génériques', () => {
    expect(key('Gare de Saint-Lazare (RER E)')).toBe(key('Saint Lazare'));
    expect(key('Gare')).toBe('gare');
  });
  it('ne confond pas deux lieux proches de noms différents', () => {
    expect(samePlace(at('Bastille', 0), at('Ledru-Rollin', 200), { exact: 300, partial: 300 })).toBe(false);
  });
});

describe('stations', () => {
  it('réunit quais, lignes et variantes de nom en un point, avec l’identifiant des horaires', () => {
    const merged = mergeStations([at('Gare de Lyon', 0), at('Paris Gare de Lyon', 180), at('Gare de Lyon (Métro 1)', 90),
      at('Gare de Lyon - Van Gogh', 500, { kind: 'bus' }), at('Gare de Lyon', 60, { id: 'x:1' })]);
    expect(merged).toHaveLength(2); // la gare, et l'arrêt de bus qui porte un autre nom
    expect(merged[0]).toMatchObject({ kind: 'rail', id: 'x:1', count: 4 });
    expect(merged[0]!.radius).toBeGreaterThanOrEqual(120);
  });
  it('rejoint des quais éloignés par un quai intermédiaire', () => {
    expect(mergeStations([at('Châtelet', 0), at('Châtelet', 800), at('Châtelet', 400)])).toHaveLength(1);
  });
  it('garde séparées deux stations voisines', () => {
    expect(mergeStations([at('Bastille', 0), at('Ledru-Rollin', 200), at('Bréguet-Sabin', 400)])).toHaveLength(3);
  });
});

describe('densité', () => {
  it('exclut les transports et les noms déjà montrés ailleurs', () => {
    const f = JSON.stringify(poiFilter('beaucoup', ['Musée du Louvre']));
    expect(f).toContain('railway');
    expect(f).toContain('Musée du Louvre');
  });
});

import { mergeLabels } from '../src/map-rules/labels';
describe('noms sur la carte', () => {
  it('n’écrit pas « Paris » une seconde fois', () => {
    const paris = { name: 'Paris', lon: 2.35, lat: 48.86 };
    const { drawn, matched } = mergeLabels([paris, { name: 'Essonne', lon: 2.2, lat: 48.5 }], [{ name: 'Paris', lon: 2.352, lat: 48.857 }]);
    expect(drawn.map((a) => a.name)).toEqual(['Essonne']);
    expect(matched.get('paris')).toBe(paris);
  });
});
