import { describe, expect, it } from 'vitest';
import { mockRoute } from '../scripts/mocks.mjs';
import { formatDistance, formatDuration, parseRoute } from '../src/routing';
import { createTracker } from '../src/guidance';
import { toPlace } from '../src/photon';

const route = parseRoute(mockRoute([{ lon: -16.2518, lat: 28.4636 }, { lon: -16.248, lat: 28.467 }]), 'pedestrian');

describe('itinéraire', () => {
  it('décode la forme Valhalla (précision 6) en [lon, lat]', () => {
    expect(route.coords[0]).toEqual([-16.2518, 28.4636]);
    expect(route.coords).toHaveLength(3);
  });
  it('formate distances et durées', () => {
    expect([formatDistance(84), formatDistance(1540), formatDuration(20), formatDuration(3900)])
      .toEqual(['80 m', '1,5 km', '1 min', '1 h 05']);
  });
});

describe('guidage', () => {
  const track = createTracker(route);
  it('annonce la prochaine manœuvre', () => {
    const p = track([-16.2518, 28.464]);
    expect(p.instruction).toContain('Tournez à droite');
    expect(p.toManeuver).toBeGreaterThan(200);
    expect(p.offRoute).toBeLessThan(2);
  });
  it('estime le temps restant avec les durées propres à chaque portion', () => {
    const midpoint: [number, number] = [route.coords[0]![0], (route.coords[0]![1] + route.coords[1]![1]) / 2];
    expect(track(midpoint).seconds).toBeCloseTo(340, 0);
  });
  it('détecte la sortie de l’itinéraire', () => expect(track([-16.2538, 28.464]).offRoute).toBeGreaterThan(100));
  it('détecte l’arrivée', () => expect(track([-16.248, 28.467]).arrived).toBe(true));
});

it('construit une fiche de lieu à partir de Photon', () => {
  expect(toPlace({ geometry: { coordinates: [1, 2] }, properties: { street: 'Rue A', housenumber: '3', city: 'Lyon', country: 'France' } }))
    .toEqual({ lon: 1, lat: 2, name: 'Rue A 3', detail: 'Lyon, France' });
});
