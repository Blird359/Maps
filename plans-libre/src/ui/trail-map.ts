/** Tracé du sentier choisi ou suivi. */
import { LngLatBounds, type GeoJSONSource } from 'maplibre-gl';
import { map, onStyle, styleReady } from '../map';
import { prefs } from '../prefs';
import type { LngLat } from '../geo';
import { sheetPadding } from './sheet';

let shown: LngLat[][] = [];
function paint() {
  if (!styleReady()) return;
  const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: shown } };
  const source = map.getSource('trail') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  map.addSource('trail', { type: 'geojson', data });
  const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  map.addLayer({ id: 'trail-casing', type: 'line', source: 'trail', layout, paint: { 'line-color': '#fff', 'line-width': 8 } });
  map.addLayer({ id: 'trail', type: 'line', source: 'trail', layout, paint: { 'line-color': '#c2185b', 'line-width': 4.5 } });
}
export function drawTrail(lines: LngLat[][]) { shown = lines; paint(); }
// Sentiers trouvés autour : traits fins, une couleur par sentier, référence écrite le long.
export const TRAIL_COLORS = ['#2e7d32', '#c62828', '#1565c0', '#ef6c00', '#6a1b9a', '#00838f'];
let found: { lines: LngLat[][]; ref: string }[] = [];
function paintFound() {
  if (!styleReady()) return;
  const data = { type: 'FeatureCollection' as const, features: found.map((t, index) => ({ type: 'Feature' as const,
    properties: { index, ref: t.ref, color: TRAIL_COLORS[index % TRAIL_COLORS.length]! }, geometry: { type: 'MultiLineString' as const, coordinates: t.lines } })) };
  const source = map.getSource('trails') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  if (!found.length) return;
  map.addSource('trails', { type: 'geojson', data });
  const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  const width = (w: number) => ['interpolate', ['linear'], ['zoom'], 11, w * 0.6, 17, w * 1.4] as never;
  map.addLayer({ id: 'trails-casing', type: 'line', source: 'trails', layout, paint: { 'line-color': '#fff', 'line-width': width(5), 'line-opacity': 0.85 } });
  map.addLayer({ id: 'trails', type: 'line', source: 'trails', layout, paint: { 'line-color': ['get', 'color'], 'line-width': width(2.6) } });
  map.addLayer({ id: 'trails-ref', type: 'symbol', source: 'trails', minzoom: 13,
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 11 },
    paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#fff', 'text-halo-width': 2 } });
}
export function drawTrails(list: typeof found) { found = list; paintFound(); }
export function trailAt(p: { x: number; y: number }): number | undefined {
  if (!map.getLayer('trails')) return undefined;
  return map.queryRenderedFeatures([[p.x - 10, p.y - 10], [p.x + 10, p.y + 10]], { layers: ['trails'] })[0]?.properties.index as number | undefined;
}

export function fitTrail(lines: LngLat[][]) {
  const b = new LngLatBounds();
  lines.flat().forEach((c) => b.extend(c));
  if (!b.isEmpty()) map.fitBounds(b, { padding: sheetPadding(), maxZoom: 16, duration: prefs.animations ? 600 : 0 });
}
export const initTrailMap = () => onStyle(() => { paint(); paintFound(); });
