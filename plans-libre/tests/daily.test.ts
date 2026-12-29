import { describe, expect, it } from 'vitest';
import { arrivalNote } from '../src/daily/arrival';
import { elapsed } from '../src/daily/car';
import { project, rankStops, stopsQuery, thin } from '../src/daily/stops';
import { parseRoute, routeRequest } from '../src/routing';
import { LOOP_BEARINGS, loopRadius, waypoints } from '../src/daily/loop';
import { addPoint, tripFeature, tripLength } from '../src/daily/trips';
import { shadowRing } from '../src/daily/shadows';
import { toGpx } from '../src/exporters';
import { distance } from '../src/geo';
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

describe('balade, carnet, ombres', () => {
  it('place les points de la boucle sur un cercle passant par le départ', () => {
    const points = waypoints([0, 0], 1000, 0);
    expect(distance([0, 0], points[1]!)).toBeCloseTo(2000, -2);
    expect(loopRadius(60, 'bicycle')).toBeGreaterThan(loopRadius(60, 'pedestrian'));
    expect(LOOP_BEARINGS).toEqual([0, 90, 180, 270]);
  });
  it('filtre les points imprécis ou immobiles et exporte en GPX', () => {
    const trip = { id: 'a', start: 0, end: 0, points: [] as [number, number][] };
    expect(addPoint(trip, { lon: 0, lat: 0, accuracy: 5, time: 1 })).toBe(true);
    expect(addPoint(trip, { lon: 0, lat: 0.00002, accuracy: 5, time: 2 })).toBe(false);
    expect(addPoint(trip, { lon: 0, lat: 0.01, accuracy: 200, time: 3 })).toBe(false);
    expect(addPoint(trip, { lon: 0, lat: 0.001, accuracy: 5, time: 4 })).toBe(true);
    expect(tripLength(trip)).toBeCloseTo(111, 0);
    expect(toGpx([tripFeature(trip)])).toContain('<trkpt lat="0.001" lon="0">');
  });
  it('projette l’ombre à l’opposé du soleil', () => {
    const ring: LngLat[] = [[0, 0], [0.0001, 0], [0.0001, 0.0001], [0, 0.0001], [0, 0]];
    const shadow = shadowRing(ring, 10, { azimuth: 180, altitude: 45 })!;
    expect(Math.max(...shadow.map((p) => p[1]))).toBeCloseTo(0.0001 + 10 / 110_540, 6);
    expect(shadowRing(ring, 10, { azimuth: 180, altitude: -2 })).toBeNull();
  });
});
