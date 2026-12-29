import type { LayerSpecification } from 'maplibre-gl';

/**
 * OpenMapTiles exposes the route relation colour on transportation_name features.
 * This is OSM route metadata, not a live GTFS feed; missing/invalid colours fall back
 * to the neutral transit purple.
 */
export const transitRouteCasingLayer: LayerSpecification = {
  id: 'transit-route-casing',
  type: 'line',
  source: 'openmaptiles',
  'source-layer': 'transportation_name',
  minzoom: 11,
  filter: ['==', ['get', 'class'], 'transit'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': '#111827',
    'line-opacity': 0.62,
    'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 14, 2.5, 18, 4],
  },
};

export const transitRouteColorLayer: LayerSpecification = {
  id: 'transit-route-colors',
  type: 'line',
  source: 'openmaptiles',
  'source-layer': 'transportation_name',
  minzoom: 11,
  filter: ['==', ['get', 'class'], 'transit'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': ['to-color', ['get', 'route_1_colour'], '#8e24aa'],
    'line-opacity': 0.88,
    'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 14, 1.5, 18, 2.8],
  },
};
