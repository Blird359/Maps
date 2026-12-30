/** Style de carte maison (schéma OpenMapTiles) : couleurs franches, routes rondes, peu à la fois. */
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { GLYPHS_URL, PLANET_TILEJSON } from './config';

export type MapTheme = 'vif' | 'doux' | 'sombre' | 'contraste';

interface Palette {
  land: string; water: string; waterText: string; park: string; wood: string; sand: string; urban: string; special: string;
  building: string; buildingLine: string; building3d: string;
  motorway: [string, string]; primary: [string, string]; secondary: [string, string]; minor: [string, string]; path: string;
  text: string; halo: string; poiText: string; boundary: string;
}

export const PALETTES: Record<MapTheme, Palette> = {
  vif: {
    land: '#f4f1ea', water: '#7ecbf2', waterText: '#0b5a8a', park: '#b9e4a6', wood: '#a5d991', sand: '#f8e7ad', urban: '#ece8df', special: '#f3e2e6',
    building: '#ded7ca', buildingLine: '#b9ad99', building3d: '#d8d0c2',
    motorway: ['#ffb43a', '#c56a00'], primary: ['#ffe066', '#c59a1d'], secondary: ['#fff2a8', '#c2a94c'], minor: ['#ffffff', '#b3ab9d'], path: '#a08c6e',
    text: '#252b33', halo: '#ffffff', poiText: '#3d4652', boundary: '#8d7aa8',
  },
  doux: {
    land: '#f7f7f5', water: '#a9d3ee', waterText: '#2b6288', park: '#cfe8c4', wood: '#c2e0b5', sand: '#f5ecc9', urban: '#f0efec', special: '#f4eaec',
    building: '#e6e4df', buildingLine: '#c5c1b8', building3d: '#e0ded8',
    motorway: ['#f9c96b', '#b98326'], primary: ['#fde9a9', '#b9a15c'], secondary: ['#ffffff', '#9ea5af'], minor: ['#ffffff', '#b9bdc4'], path: '#b0a794',
    text: '#333a44', halo: '#ffffff', poiText: '#55606d', boundary: '#a193b5',
  },
  sombre: {
    land: '#1b222c', water: '#0d4a75', waterText: '#8fd0ff', park: '#1d4636', wood: '#193d30', sand: '#453f2a', urban: '#202834', special: '#2b2933',
    building: '#2c3746', buildingLine: '#4a5a72', building3d: '#34415a',
    motorway: ['#f0a83c', '#6b4305'], primary: ['#b9a15a', '#453a12'], secondary: ['#8b9bb5', '#2a3444'], minor: ['#596980', '#0f141b'], path: '#7a8aa3',
    text: '#eef3fa', halo: '#111720', poiText: '#c6d2e3', boundary: '#8e7fc0',
  },
  contraste: {
    land: '#ffffff', water: '#2f9be8', waterText: '#003b66', park: '#7fd16b', wood: '#5fbf52', sand: '#ffe27a', urban: '#f1f1f1', special: '#ffd9e0',
    building: '#c9c9c9', buildingLine: '#555555', building3d: '#bdbdbd',
    motorway: ['#ff7a00', '#3d1d00'], primary: ['#ffd400', '#3d3300'], secondary: ['#fff27a', '#333333'], minor: ['#ffffff', '#4a4a4a'], path: '#4a3a1f',
    text: '#000000', halo: '#ffffff', poiText: '#111111', boundary: '#4b1f80',
  },
};

const SRC = 'openmaptiles';
const cls = (...c: string[]): ExpressionSpecification => ['match', ['get', 'class'], c, true, false];
const width = (stops: [number, number][], add = 0): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flatMap(([z, w]) => [z, w + (w > 0 ? add : 0)])] as ExpressionSpecification;
export const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']];

// Peu de routes à la fois, chacune bien ronde : une famille n'arrive que quand elle devient utile.
const ROADS = [
  { id: 'path', classes: ['path', 'track'], min: 15.5, stops: [[15.5, 1.2], [20, 6]] },
  { id: 'service', classes: ['service'], min: 15, stops: [[15, 2], [17, 7], [20, 20]] },
  { id: 'minor', classes: ['minor'], min: 13.5, stops: [[13.5, 1.8], [16, 9], [20, 30]] },
  { id: 'tertiary', classes: ['tertiary'], min: 12, stops: [[12, 1.4], [14, 5], [17, 16], [20, 40]] },
  { id: 'secondary', classes: ['secondary'], min: 11.5, stops: [[11.5, 1.5], [14, 6], [17, 18], [20, 42]] },
  { id: 'primary', classes: ['primary', 'trunk'], min: 10, stops: [[10, 1.4], [12, 3.8], [14, 10], [17, 24], [20, 52]] },
  { id: 'motorway', classes: ['motorway'], min: 6, stops: [[6, 0.9], [10, 3.8], [14, 12], [17, 26], [20, 56]] },
] as const;

export function buildStyle(theme: MapTheme, labelScale = 1): StyleSpecification {
  const p = PALETTES[theme];
  const colors = (id: string): [string, string] =>
    id === 'motorway' || id === 'primary' ? p[id] : id === 'secondary' || id === 'tertiary' ? p.secondary : p.minor;
  const fill = (id: string, layer: string, color: string, filter?: ExpressionSpecification): LayerSpecification =>
    ({ id, type: 'fill', source: SRC, 'source-layer': layer, ...(filter ? { filter } : {}), paint: { 'fill-color': color } });
  const round = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  // Vues de loin, forêts et parcs font des taches : ils n'apparaissent qu'en approchant.
  const green = (id: string, layer: string, color: string, filter?: ExpressionSpecification): LayerSpecification =>
    ({ id, type: 'fill', source: SRC, 'source-layer': layer, minzoom: 9, ...(filter ? { filter } : {}),
      paint: { 'fill-color': color, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 11, 1] } });
  // Ce qui passe sous terre reste discret.
  const tunnel = (opacity = 1): ExpressionSpecification => ['case', ['==', ['get', 'brunnel'], 'tunnel'], opacity * 0.3, opacity];
  // Les trottoirs et allées piétonnes quadrillent la ville : traits fins et pâles, de très près.
  const footway: ExpressionSpecification = ['match', ['get', 'subclass'], ['footway', 'pedestrian', 'corridor', 'platform'], true, false];

  const casings: LayerSpecification[] = [];
  const roads: LayerSpecification[] = [];
  for (const r of ROADS) {
    const filter = cls(...r.classes);
    const stops = r.stops as unknown as [number, number][];
    if (r.id === 'path') {
      roads.push({ id: 'road-footway', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 16.5, filter: ['all', filter, footway],
        layout: round, paint: { 'line-color': p.path, 'line-width': width([[16.5, 0.6], [20, 2.5]]), 'line-opacity': theme === 'contraste' ? 1 : tunnel(0.35) } });
      roads.push({ id: 'road-path', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: r.min, filter: ['all', filter, ['!', footway]],
        paint: { 'line-color': p.path, 'line-width': width(stops), 'line-dasharray': [2, 1.5], 'line-opacity': tunnel() } });
      continue;
    }
    const [inner, edge] = colors(r.id);
    casings.push({ id: `case-${r.id}`, type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: r.min, filter, layout: round,
      paint: { 'line-color': edge, 'line-width': width(stops, theme === 'contraste' ? 3.5 : 2.5), 'line-opacity': tunnel() } });
    roads.push({ id: `road-${r.id}`, type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: r.min, filter, layout: round,
      paint: { 'line-color': inner, 'line-width': width(stops), 'line-opacity': tunnel() } });
  }
  const size = (a: number, za: number, b: number, zb: number): ExpressionSpecification =>
    ['interpolate', ['linear'], ['zoom'], za, a * labelScale, zb, b * labelScale];
  const textPaint = (color = p.text) => ({ 'text-color': color, 'text-halo-color': p.halo, 'text-halo-width': 1.6 });
  const places = (id: string, classes: string[], minzoom: number, maxzoom: number, s: ExpressionSpecification, bold = true): LayerSpecification =>
    ({ id, type: 'symbol', source: SRC, 'source-layer': 'place', minzoom, maxzoom, filter: cls(...classes),
      layout: { 'text-field': NAME, 'text-font': [bold ? 'Noto Sans Bold' : 'Noto Sans Regular'], 'text-size': s, 'text-max-width': 8 },
      paint: textPaint() });

  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: { [SRC]: { type: 'vector', url: PLANET_TILEJSON } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': p.land } },
      fill('urban', 'landuse', p.urban, cls('residential', 'suburb', 'neighbourhood')),
      fill('special', 'landuse', p.special, cls('hospital', 'school', 'university', 'college')),
      green('wood', 'landcover', p.wood, cls('wood', 'forest')),
      green('grass', 'landcover', p.park, cls('grass')),
      fill('sand', 'landcover', p.sand, cls('sand')),
      green('park', 'park', p.park),
      fill('water', 'water', p.water),
      { id: 'waterway', type: 'line', source: SRC, 'source-layer': 'waterway', paint: { 'line-color': p.water, 'line-width': width([[10, 0.8], [16, 5]]) } },
      { id: 'aeroway', type: 'line', source: SRC, 'source-layer': 'aeroway', minzoom: 11, paint: { 'line-color': p.buildingLine, 'line-width': width([[11, 1], [16, 24]]) } },
      { id: 'building', type: 'fill', source: SRC, 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-color': p.building, 'fill-outline-color': theme === 'contraste' ? p.buildingLine : p.building } },
      { id: 'building-line', type: 'line', source: SRC, 'source-layer': 'building', minzoom: 15,
        paint: { 'line-color': p.buildingLine, 'line-width': 1, 'line-opacity': theme === 'contraste' ? 1 : 0.4 } },
      ...casings,
      ...roads,
      { id: 'rail', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 13, filter: cls('rail'),
        paint: { 'line-color': p.path, 'line-opacity': tunnel(0.75), 'line-width': width([[11, 0.7], [18, 2.2]]), 'line-dasharray': [3, 2] } },
      { id: 'ferry', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 9, filter: cls('ferry'),
        paint: { 'line-color': p.waterText, 'line-opacity': 0.6, 'line-width': 1.2, 'line-dasharray': [3, 3] } },
      // Vu du monde : les pays seuls. Les régions puis les départements viennent en approchant.
      ...([['boundary-local', 6, 7], ['boundary-region', 4, 4.5], ['boundary', 2, 0]] as const).map(([id, level, minzoom]): LayerSpecification => (
        { id, type: 'line', source: SRC, 'source-layer': 'boundary', minzoom,
          filter: ['all', level === 2 ? ['<=', ['get', 'admin_level'], 2] : ['==', ['get', 'admin_level'], level], ['!=', ['get', 'maritime'], 1]],
          paint: { 'line-color': p.boundary, 'line-width': width(level === 2 ? [[2, 0.9], [12, 2.5]] : [[4, 0.6], [12, 1.6]]), 'line-dasharray': [3, 2] } })),
      { id: 'building-3d', type: 'fill-extrusion', source: SRC, 'source-layer': 'building', minzoom: 15, layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': p.building3d, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.9 } },
      { id: 'road-name', type: 'symbol', source: SRC, 'source-layer': 'transportation_name', minzoom: 12.5,
        layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': size(11, 13, 15, 18) }, paint: textPaint() },
      { id: 'water-name', type: 'symbol', source: SRC, 'source-layer': 'water_name',
        layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': 13 * labelScale }, paint: textPaint(p.waterText) },
      { id: 'house', type: 'symbol', source: SRC, 'source-layer': 'housenumber', minzoom: 17,
        layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10 * labelScale }, paint: textPaint(p.poiText) },
      places('place-local', ['suburb', 'neighbourhood', 'hamlet'], 11.5, 17, size(11, 11.5, 14, 16), false),
      places('place-village', ['village'], 10, 16, size(11, 10, 16, 15)),
      places('place-town', ['town'], 8, 15, size(12, 8, 19, 14)),
      places('place-city', ['city'], 4, 14, size(13, 4, 24, 12)),
      places('place-country', ['country'], 1, 7, size(12, 2, 18, 6)),
    ],
  };
}
