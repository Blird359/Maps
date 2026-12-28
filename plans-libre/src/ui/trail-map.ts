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
export function fitTrail(lines: LngLat[][]) {
  const b = new LngLatBounds();
  lines.flat().forEach((c) => b.extend(c));
  if (!b.isEmpty()) map.fitBounds(b, { padding: sheetPadding(), maxZoom: 16, duration: prefs.animations ? 600 : 0 });
}
export const initTrailMap = () => onStyle(paint);
