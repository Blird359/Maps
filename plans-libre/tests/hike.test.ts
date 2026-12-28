import { describe, expect, it } from 'vitest';
import { climb, difficulty, hikeSeconds, lineLength, resample } from '../src/hike/stats';
import { sunPosition, sunTimes } from '../src/hike/sun';
import { createOffTrack, locate } from '../src/hike/follow';
import { stitch, toTrails } from '../src/hike/trails';
import { slopeImage, terrarium, tileAt } from '../src/hike/dem';
import { demTilesFor } from '../src/tiles';
import type { LngLat } from '../src/geo';

const line: LngLat[] = [[0, 0], [0, 0.01]];

describe('calculs d’un sentier', () => {
  it('rééchantillonne en gardant les deux bouts', () => {
    const points = resample(line, 100);
    expect(points[0]!.d).toBe(0);
    expect(points.at(-1)!.d).toBeCloseTo(lineLength(line), 0);
  });
  it('ignore le bruit du relief et n’invente pas de dénivelé', () => {
    expect(climb([100, 102, 99, 101, 150, 120])).toEqual({ up: 50, down: 30 });
    expect(climb([100, null, 120])).toBeNull();
  });
  it('durée DIN 33466', () => expect(hikeSeconds(8000, 600, 0)).toBe(3 * 3600));
  it('difficulté : la pire, partielle ou inconnue', () => {
    expect(difficulty(['hiking', 'mountain_hiking', undefined])).toEqual({ label: 'T2 · randonnée en montagne', partial: true });
    expect(difficulty([undefined])).toBeNull();
  });
});

describe('soleil', () => {
  it('coucher à Santa Cruz fin décembre vers 18 h 12 UTC', () => {
    const { sunset } = sunTimes(new Date(Date.UTC(2026, 11, 28, 12)), 28.46, -16.25)!;
    const minutes = sunset.getUTCHours() * 60 + sunset.getUTCMinutes();
    expect(Math.abs(minutes - (18 * 60 + 12))).toBeLessThan(8);
  });
  it('nuit polaire : inconnu', () => expect(sunTimes(new Date(Date.UTC(2026, 11, 21, 12)), 80, 0)).toBeNull());
  it('à midi, le soleil est au sud', () => expect(sunPosition(new Date(Date.UTC(2026, 11, 28, 13, 6)), 28.46, -16.25).azimuth).toBeCloseTo(180, -1));
});

describe('écart au tracé', () => {
  it('mesure l’écart et le reste à parcourir', () => {
    const r = locate([line], [0.001, 0.005]);
    expect(r.off).toBeCloseTo(111, -1);
    expect(r.remaining).toBeCloseTo(r.total / 2, -1);
  });
  it('n’alerte pas quand le GPS est imprécis, ni au premier écart', () => {
    const track = createOffTrack();
    for (let i = 0; i < 5; i++) expect(track(60, 40).alert).toBe(false);
    expect(track(90, 5).alert).toBe(false);
    track(90, 5);
    expect(track(90, 5)).toEqual({ alert: true, entered: true });
    expect(track(50, 5).alert).toBe(true);
    expect(track(10, 5).alert).toBe(false);
  });
});

describe('sentiers et relief', () => {
  it('recolle les tronçons retournés', () => {
    expect(stitch([[[0, 0], [1, 0]], [[2, 0], [1, 0]]])).toEqual([[[0, 0], [1, 0], [2, 0]]]);
  });
  it('lit les relations et leur cotation', () => {
    const [t] = toTrails([
      { type: 'relation', id: 1, tags: { name: 'PR-TF 1' }, members: [{ type: 'way', ref: 5, geometry: [{ lat: 28, lon: -16 }, { lat: 28.1, lon: -16 }] }] },
      { type: 'way', id: 5, tags: { sac_scale: 'hiking' } }]);
    expect(t).toMatchObject({ name: 'PR-TF 1', sac: ['hiking'] });
  });
  it('décode l’altitude et colore les pentes raides seulement', () => {
    const size = 8, grid = (step: number) => {
      const data = new Uint8ClampedArray(size * size * 4);
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const v = 32768 + i * step;
        data.set([Math.floor(v / 256), v % 256, 0, 255], (j * size + i) * 4);
      }
      return { size, data };
    };
    expect(terrarium(grid(10), 3, 0)).toBe(30);
    const pixel = (step: number) => slopeImage(grid(step), 20, 2 ** 19)[(3 * size + 3) * 4 + 3];
    expect(pixel(0)).toBe(0);
    expect(pixel(10)).toBe(150);
  });
  it('trouve la tuile d’un point et celles d’une zone', () => {
    expect(tileAt([0, 0], 1)).toMatchObject({ x: 1, y: 1 });
    expect(demTilesFor([-16.3, 28.4, -16.2, 28.5]).every((t) => t.z >= 8 && t.z <= 12)).toBe(true);
  });
});
