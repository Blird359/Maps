import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { buildStyle, PALETTES, type MapTheme } from '../src/map-style';
import { transitRouteCasingLayer, transitRouteColorLayer } from '../src/transit-style';
import { modelMatrix, multiply } from '../src/car-layer';
import { countTiles, estimate, MAX_TILES, tilesFor } from '../src/tiles';
import { routeRequest } from '../src/routing';

describe('styles de carte', () => {
  it.each(Object.keys(PALETTES) as MapTheme[])('%s est un style MapLibre valide, routes bordées', (theme) => {
    const style = buildStyle(theme);
    expect(validateStyleMin(style)).toEqual([]);
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf('case-motorway')).toBeLessThan(ids.indexOf('road-minor'));
  });
  it('valide la couche des lignes de transport avec couleur OSM et repli', () => {
    const style = buildStyle('vif');
    style.layers.push(transitRouteCasingLayer, transitRouteColorLayer);
    expect(validateStyleMin(style)).toEqual([]);
    expect(transitRouteColorLayer).toMatchObject({ filter: ['==', ['get', 'class'], 'transit'] });
    expect(transitRouteCasingLayer).toMatchObject({ id: 'transit-route-casing', type: 'line' });
  });
});

describe('voiture 3D', () => {
  const forward = (heading: number) => multiply(modelMatrix(0, 0, 0, 1, heading), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1]).slice(12, 15);
  it('pointe vers le cap (Mercator : y vers le sud)', () => {
    expect(forward(0)[1]).toBeCloseTo(-1);
    expect(forward(90)[0]).toBeCloseTo(1);
  });
});

describe('zone hors ligne', () => {
  it('compte les tuiles et refuse au-delà des limites d’OpenFreeMap', () => {
    const town: [number, number, number, number] = [-16.3, 28.44, -16.22, 28.5];
    expect(tilesFor(town)).toHaveLength(countTiles(town));
    expect(estimate(town).ok).toBe(true);
    const country: [number, number, number, number] = [-9, 36, 3, 44];
    expect(countTiles(country)).toBeGreaterThan(MAX_TILES);
    expect(estimate(country).ok).toBe(false);
    expect(tilesFor(country)).toEqual([]);
  });
});

describe('options d’itinéraire', () => {
  it('n’envoie les évitements que s’ils sont demandés', () => {
    const a = { lon: 0, lat: 0 };
    expect(routeRequest(a, a, 'auto')).not.toHaveProperty('costing_options');
    expect(routeRequest(a, a, 'auto', { avoidTolls: true })).toMatchObject({ costing_options: { auto: { use_tolls: 0 } } });
  });
});
