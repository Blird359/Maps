import { describe, expect, it } from 'vitest';
import { createPath, fork, navZoom } from '../src/path';
import { readLimit, toSpans } from '../src/speed-limit';
import { imageryAt } from '../src/layers';
import { parseHash } from '../src/map';
import type { LngLat } from '../src/geo';

// Une rue vers le nord, puis un virage vers l'est.
const bend: LngLat[] = [[0, 0], [0, 0.001], [0.001, 0.001]];

describe('suivi le long du tracé', () => {
  const path = createPath(bend);
  it('donne le point et le cap à une distance', () => {
    expect(path.total).toBeCloseTo(222, 0);
    expect(path.point(path.total / 2)[1]).toBeCloseTo(0.001, 6);
    expect(path.heading(30)).toBeCloseTo(0, 0);
    expect(path.heading(190)).toBeCloseTo(90, 0);
  });
  it('tourne progressivement dans le virage', () => {
    expect(path.heading(path.at[1]!)).toBeGreaterThan(20);
    expect(path.heading(path.at[1]!)).toBeLessThan(80);
  });
  it('projette une position, et reste du bon côté d’un aller-retour', () => {
    expect(path.project([0.0001, 0.0005]).off).toBeCloseTo(11, 0);
    const back = createPath([[0, 0], [0, 0.001], [0, 0]]);
    expect(back.project([0, 0.0005], 160).s).toBeGreaterThan(150);
    expect(back.project([0, 0.0005]).s).toBeLessThan(80);
  });
  it('trouve l’embranchement d’un autre itinéraire', () => {
    const other = createPath([[0, 0], [0, 0.001], [0, 0.002]]);
    expect(fork(path, other)!.main).toBeGreaterThan(80);
    expect(fork(path, path)).toBeNull();
  });
});

describe('zoom pendant le trajet', () => {
  it('s’éloigne avec la vitesse et revient avant une manœuvre', () => {
    expect(navZoom('auto', 5, 2000)).toBeGreaterThan(navZoom('auto', 33, 2000));
    expect(navZoom('auto', 33, 200)).toBe(17.5);
    expect(navZoom('pedestrian', 1, 30)).toBeGreaterThan(navZoom('pedestrian', 1, 500));
  });
});

describe('limitations de vitesse', () => {
  it('n’invente rien', () => {
    expect([readLimit(90), readLimit('unlimited'), readLimit(255), readLimit(0), readLimit(undefined)])
      .toEqual([90, 'libre', 'libre', null, null]);
    expect(toSpans([{ speed_limit: 50, begin_shape_index: 0, end_shape_index: 1 }, { speed_limit: 30 }], [0, 100, 200], 1))
      .toEqual([{ from: 100, to: 200, limit: 50 }]);
  });
});

describe('cartes', () => {
  it('choisit la photo nationale du lieu, sinon aucune', () => {
    expect(imageryAt([2.35, 48.85])?.def.id).toBe('ign-photo');
    expect(imageryAt([8.54, 47.37])?.def.id).toBe('swissimage');
    expect(imageryAt([-98, 39])?.def.id).toBe('usgs');
    expect(imageryAt([5, 23])).toBeUndefined();
  });
  it('lit un lien #zoom/lat/lon', () => {
    expect(parseHash('#15/28.46/-16.25')).toMatchObject({ zoom: 15, center: [-16.25, 28.46] });
    expect(parseHash('#abc')).toBeNull();
    expect(parseHash('')).toBeNull();
  });
});
