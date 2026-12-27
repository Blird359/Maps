import { describe, expect, it } from 'vitest';
import { bboxFromCorners, squarePoints } from '../src/area-geometry';

describe('sélection d’une zone carrée', () => {
  it('conserve un carré même avec un glissement diagonal inégal', () => {
    const [start, end] = squarePoints({ x: 20, y: 30 }, { x: 100, y: 70 });
    expect(start).toEqual({ x: 20, y: 30 });
    expect(end).toEqual({ x: 100, y: 110 });
    expect(Math.abs(end.x - start.x)).toBe(Math.abs(end.y - start.y));
  });

  it('normalise les coins dans l’ordre ouest, sud, est, nord', () => {
    expect(bboxFromCorners({ lon: 2.4, lat: 48.9 }, { lon: 2.2, lat: 48.7 }))
      .toEqual([2.2, 48.7, 2.4, 48.9]);
  });
});
