import { describe, expect, it } from 'vitest';
import { arrivalNote } from '../src/daily/arrival';
import { elapsed } from '../src/daily/car';
import { project, rankStops, stopsQuery, thin } from '../src/daily/stops';
import { parseRoute, routeRequest } from '../src/routing';
import type { LngLat } from '../src/geo';

const monday = (h: number, m = 0) => new Date(2026, 11, 28, h, m);

describe('ouvert à mon arrivée', () => {
  const hours = 'Mo-Fr 09:00-18:00';
  it('tient compte du temps de trajet', () => {
    expect(arrivalNote(hours, 3600, monday(17, 30)).level).toBe('closed');
    expect(arrivalNote(hours, 600, monday(17, 30)).level).toBe('soon');
    expect(arrivalNote(hours, 600, monday(10)).level).toBe('open');
  });
  it('dit quand c’est inconnu', () => {
    expect(arrivalNote(undefined, 60).level).toBe('unknown');
    expect(arrivalNote('sur rendez-vous', 60).level).toBe('unknown');
  });
});

describe('arrêt sur le trajet', () => {
  const line: LngLat[] = [[0, 0], [0.01, 0]];
  it('projette un lieu sur le tracé', () => {
    const p = project([0.005, 0.001], line);
    expect(p.off).toBeCloseTo(110.5, 0);
    expect(p.along).toBeCloseTo(556.6, 0);
  });
  it('classe par détour et limite la requête', () => {
    const at = (name: string, lat: number) => ({ name, lon: 0.005, lat });
    expect(rankStops([at('loin', 0.003), at('près', 0.0002)], line, 'auto').map((s) => s.place.name)).toEqual(['près', 'loin']);
    expect(thin(Array.from({ length: 500 }, (_, i): LngLat => [i, 0]), 80)).toHaveLength(80);
    expect(stopsQuery('carburant', line, 600)).toContain('nwr["amenity"="fuel"](around:600,0.00000,0.00000,0.00000,0.01000)');
  });
  it('passe par l’arrêt et assemble les tronçons', () => {
    expect(routeRequest({ lon: 0, lat: 0 }, { lon: 2, lat: 0 }, 'auto', { via: [{ lon: 1, lat: 0 }] }).locations.map((l) => l.lon)).toEqual([0, 1, 2]);
    const leg = { shape: '??_ibE_ibE', maneuvers: [{ instruction: 'a', type: 1, time: 1, begin_shape_index: 1 }] };
    const r = parseRoute({ trip: { summary: { length: 1, time: 2 }, legs: [leg, leg] } }, 'auto');
    expect(r.coords).toHaveLength(4);
    expect(r.maneuvers.map((m) => m.index)).toEqual([1, 3]);
  });
});

it('temps de stationnement', () => {
  expect(elapsed(0, 5 * 60_000)).toBe('5 min');
  expect(elapsed(0, 80 * 60_000)).toBe('1 h 20');
  expect(elapsed(0, 26 * 3_600_000)).toBe('1 j 2 h');
});
