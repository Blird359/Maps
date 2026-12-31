/** Tracés d'itinéraires sur la carte : le choisi en bleu, les autres en gris avec leur écart. */
import { Marker, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl';
import { el } from '../fw/dom';
import { map, onStyle, styleReady } from '../map';
import { createPath, fork } from '../path';
import type { Route } from '../routing';

let routes: Route[] = [];
let chosen = 0;
let labels: Marker[] = [];

function paint() {
  if (!styleReady()) return;
  const data = { type: 'FeatureCollection' as const, features: routes.map((r, index) => ({ type: 'Feature' as const,
    properties: { index, main: index === chosen }, geometry: { type: 'LineString' as const, coordinates: r.coords } }))
    .sort((a, b) => Number(a.properties.main) - Number(b.properties.main)) };
  const source = map.getSource('route') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  if (!routes.length) return;
  map.addSource('route', { type: 'geojson', data });
  const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  const before = map.getLayer('road-name') ? 'road-name' : undefined;
  map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout,
    paint: { 'line-color': ['case', ['get', 'main'], '#0b3f91', '#6d7787'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 8, 18, 20] } }, before);
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout,
    paint: { 'line-color': ['case', ['get', 'main'], '#2f86ff', '#b6c0d0'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5, 18, 14] } }, before);
}

export function drawRoutes(list: Route[], index: number, pick: (index: number) => void) {
  routes = list;
  chosen = index;
  paint();
  labels.forEach((m) => m.remove());
  labels = [];
  const main = list[index];
  if (!main || list.length < 2) return;
  const path = createPath(main.coords);
  list.forEach((r, i) => {
    if (i === index) return;
    const other = createPath(r.coords);
    const split = fork(path, other);
    if (!split) return;
    const minutes = Math.round((r.seconds - main.seconds) / 60);
    const node = el('button', { type: 'button', class: 'alt-label', onclick: (e: Event) => { e.stopPropagation(); pick(i); } },
      minutes ? `${minutes > 0 ? '+' : '−'}${Math.abs(minutes)} min` : 'même durée');
    labels.push(new Marker({ element: node }).setLngLat(other.point(Math.min(other.total, split.other + Math.min(600, other.total / 8)))).addTo(map));
  });
}

export const clearRoutes = () => drawRoutes([], 0, () => {});

/** Autre itinéraire touché : là où les tracés se superposent, il gagne sur le choisi. */
export function alternativeAt(e: MapMouseEvent): number | undefined {
  if (!map.getLayer('route')) return undefined;
  return map.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ['route'] })
    .map((f) => f.properties.index as number).find((i) => i !== chosen);
}

export const initRouteMap = () => onStyle(paint);
