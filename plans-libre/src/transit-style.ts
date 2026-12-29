import type { LayerSpecification } from 'maplibre-gl';

/**
 * OpenMapTiles exposes the route relation colour on transportation_name features.
 * This is OSM route metadata, not a live GTFS feed; missing/invalid colours fall back
 * to the neutral transit purple.
 */
export const transitRouteColorLayer: LayerSpecification = {
  id: 'transit-route-colors',
  type: 'line',
  source: 'openmaptiles',
  'source-layer': 'transportation_name',
  minzoom: 11,
  filter: ['all', ['==', ['get', 'class'], 'transit'], ['has', 'route_1_colour']],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': ['to-color', ['get', 'route_1_colour'], '#8e24aa'],
    'line-opacity': 0.96,
    'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 14, 3.5, 18, 7],
  },
};
