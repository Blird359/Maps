import { describe, expect, it } from 'vitest';
import { pixelsPerUnit } from '../src/car-layer';
import { presetOf } from '../src/ui/layers';

describe('taille de la voiture à l’écran', () => {
  // Matrice en perspective : w augmente avec x (colonne-major).
  const m = (w: number) => [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, w];
  it('suit la distance à la caméra, ce qui permet de la compenser', () => {
    expect(pixelsPerUnit(m(1), [0, 0, 0], 200, 200, 0.01)).toBeCloseTo(200);
    expect(pixelsPerUnit(m(0.5), [0, 0, 0], 200, 200, 0.01)).toBeCloseTo(400);
  });
  it('ne dessine rien derrière la caméra', () => expect(pixelsPerUnit(m(-1), [0, 0, 0], 200, 200, 0.01)).toBeNull());
});

it('reconnaît le préréglage, sinon « manuel »', () => {
  expect(presetOf({ satellite: false, transit: false, hillshade: false })).toBe('explorer');
  expect(presetOf({ satellite: true, transit: false, hillshade: false })).toBe('satellite');
  expect(presetOf({ satellite: false, transit: true, hillshade: false })).toBe('transports');
  expect(presetOf({ satellite: true, transit: true, hillshade: false })).toBe('manuel');
});
