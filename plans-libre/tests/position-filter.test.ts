import { describe, expect, it } from 'vitest';
import { createFilter, type Measure } from '../src/position-filter';
import { distance } from '../src/geo';

const at = (lat: number, time: number, extra: Partial<Measure> = {}): Measure =>
  ({ lon: -16.25, lat, accuracy: 10, speed: null, heading: null, time, ...extra });

describe('filtre de position', () => {
  it('ne bouge presque pas quand le GPS tremble à l’arrêt', () => {
    const f = createFilter();
    f.push(at(28.46, 0));
    let last = f.push(at(28.46, 0));
    for (let i = 1; i <= 20; i++) last = f.push(at(28.46 + (i % 2 ? 4e-5 : -4e-5), i * 1000, { speed: 0 }));
    expect(distance([-16.25, 28.46], [last.lon, last.lat])).toBeLessThan(3);
  });
  it('ignore un saut isolé mais accepte un déplacement qui se confirme', () => {
    const f = createFilter();
    f.push(at(28.46, 0));
    const jump = f.push(at(28.47, 1000, { accuracy: 60 }));
    expect(jump.lat).toBeCloseTo(28.46, 5);
    let last = jump;
    for (let i = 2; i < 6; i++) last = f.push(at(28.47, i * 1000, { accuracy: 60 }));
    expect(last.lat).toBeCloseTo(28.47, 4);
  });
  it('anticipe le mouvement entre deux mesures, deux secondes au plus', () => {
    const f = createFilter();
    f.push(at(28.46, 0, { speed: 20, heading: 0 }));
    const e = f.push(at(28.46018, 1000, { speed: 20, heading: 0 }));
    const soon = f.predict(2000)!, late = f.predict(60_000)!;
    expect(distance([e.lon, e.lat], soon)).toBeCloseTo(20, 0);
    expect(distance([e.lon, e.lat], late)).toBeCloseTo(40, 0);
  });
});
