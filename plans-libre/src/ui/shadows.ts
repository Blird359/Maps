import type { GeoJSONSource } from 'maplibre-gl';
import type { Feature } from 'geojson';
import { h } from '../dom';
import { map, onStyle, styleReady } from '../map';
import { sunPosition } from '../hike/sun';
import { shadowRing } from '../daily/shadows';
import type { LngLat } from '../geo';
import { iconButton } from './kit';

let minutes: number | null = null; // null : ombres masquées
let panel: HTMLElement | null = null;
let label: HTMLElement;

const when = () => { const d = new Date(); d.setHours(0, minutes!, 0, 0); return d; };

function buildings(): Feature[] {
  const layer = map.getStyle().layers.find((l) => 'source-layer' in l && l['source-layer'] === 'building');
  if (!layer || !('source' in layer)) return [];
  const center = map.getCenter();
  const sun = sunPosition(when(), center.lat, center.lng);
  const seen = new Set<string>();
  const out: Feature[] = [];
  for (const f of map.querySourceFeatures(layer.source as string, { sourceLayer: 'building' })) {
    const height = Number(f.properties.render_height ?? 0);
    const g = f.geometry;
    for (const polygon of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) {
      const ring = polygon[0] as LngLat[];
      const key = `${ring[0]}|${ring.length}`;
      if (seen.has(key) || out.length >= 4000) continue;
      seen.add(key);
      const shadow = shadowRing(ring, height, sun);
      if (shadow) out.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [shadow] } });
    }
  }
  return out;
}

function paint() {
  if (!styleReady()) return;
  const shown = minutes !== null && map.getZoom() >= 14.5;
  const data = { type: 'FeatureCollection' as const, features: shown ? buildings() : [] };
  const source = map.getSource('shadows') as GeoJSONSource | undefined;
  if (source) source.setData(data);
  else {
    if (minutes === null) return;
    map.addSource('shadows', { type: 'geojson', data });
    const before = map.getStyle().layers.find((l) => 'source-layer' in l && l['source-layer'] === 'building')?.id;
    map.addLayer({ id: 'shadows', type: 'fill', source: 'shadows', paint: { 'fill-color': '#1c2440', 'fill-opacity': 0.35 } }, before);
  }
  if (minutes === null) return;
  const c = map.getCenter();
  const up = sunPosition(when(), c.lat, c.lng).altitude > 0;
  const time = when().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  label.textContent = map.getZoom() < 14.5 ? `${time} · zoomez pour voir les ombres` : up ? `Ombres à ${time}` : `${time} · soleil couché`;
}

export function toggleShadows(on: boolean) {
  if (!on) {
    minutes = null;
    panel?.remove();
    panel = null;
    return paint();
  }
  if (panel) return;
  const now = new Date();
  minutes = now.getHours() * 60 + now.getMinutes();
  const slider = h('input', { type: 'range', min: '0', max: '1439', step: '15', value: String(minutes), 'aria-label': 'Heure' });
  slider.oninput = () => { minutes = +slider.value; paint(); };
  label = h('b', {});
  panel = h('div', { className: 'shadow-bar' }, h('div', {}, label, iconButton('close', 'Masquer les ombres', () => toggleShadows(false))), slider,
    h('span', { className: 'muted', textContent: 'Indicatif : bâtiments seuls, sans arbres ni relief ; hauteurs parfois supposées par la carte.' }));
  document.body.append(panel);
  paint();
}
export const shadowsOn = () => minutes !== null;
export const initShadows = () => { onStyle(paint); map.on('moveend', () => { if (minutes !== null) paint(); }); };
