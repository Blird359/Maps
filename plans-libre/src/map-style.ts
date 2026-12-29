/** Style de carte maison (schéma OpenMapTiles) : teintes calmes, et le détail apparaît au fil du zoom. */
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
    land: '#f5f4f1', water: '#b3d7ee', waterText: '#4a7896', park: '#d5ead0', wood: '#cbe3c5', sand: '#f4edd6', urban: '#f0efeb', special: '#f2ecec',
    building: '#e8e5df', buildingLine: '#dbd7cf', building3d: '#dfdbd3',
    motorway: ['#f8cd74', '#e2ab4a'], primary: ['#fbe4a6', '#e6cc86'], secondary: ['#ffffff', '#d6d3cc'], minor: ['#ffffff', '#dedbd4'], path: '#b9ae99',
    text: '#343a43', halo: '#fbfaf8', poiText: '#59626e', boundary: '#a8a3b8',
  },
  doux: {
    land: '#f7f7f5', water: '#c6deec', waterText: '#5c829b', park: '#e0eddb', wood: '#d8e8d2', sand: '#f4efdd', urban: '#f3f3f0', special: '#f4f0f0',
    building: '#ecebe7', buildingLine: '#e0ded9', building3d: '#e3e1dc',
    motorway: ['#f6dca6', '#ddc28c'], primary: ['#ffffff', '#cfccc4'], secondary: ['#ffffff', '#d8d6d0'], minor: ['#ffffff', '#e2e0da'], path: '#c2bbae',
    text: '#4a515b', halo: '#fafaf8', poiText: '#6b7480', boundary: '#bab7c4',
  },
  sombre: {
    land: '#1c1f24', water: '#121c27', waterText: '#5f7f9c', park: '#1e2925', wood: '#1d2723', sand: '#2a2822', urban: '#1f2228', special: '#222228',
    building: '#24282f', buildingLine: '#2c313a', building3d: '#2d333d',
    motorway: ['#8a744c', '#1c1f24'], primary: ['#565c68', '#1c1f24'], secondary: ['#444a55', '#1c1f24'], minor: ['#323741', '#1c1f24'], path: '#4a505b',
    text: '#c9ced6', halo: '#1c1f24', poiText: '#9aa3b0', boundary: '#575d6b',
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

// Chaque famille de routes arrive à son zoom, en filet, puis s'élargit.
const ROADS = [
  { id: 'path', classes: ['path', 'track'], min: 15, stops: [[15, 0.8], [20, 5]] },
  { id: 'service', classes: ['service'], min: 15.5, stops: [[15.5, 0.8], [17, 4], [20, 16]] },
  { id: 'minor', classes: ['minor'], min: 13, stops: [[13, 0.5], [15, 3], [17, 10], [20, 32]] },
  { id: 'tertiary', classes: ['tertiary'], min: 12, stops: [[12, 0.5], [14, 3.5], [17, 14], [20, 38]] },
  { id: 'secondary', classes: ['secondary'], min: 10.5, stops: [[10.5, 0.4], [13, 2], [14, 4.5], [17, 15], [20, 40]] },
  { id: 'primary', classes: ['primary', 'trunk'], min: 8, stops: [[8, 0.4], [12, 1.8], [14, 6], [17, 18], [20, 44]] },
  { id: 'motorway', classes: ['motorway'], min: 5, stops: [[5, 0.4], [10, 1.8], [14, 7], [17, 20], [20, 48]] },
] as const;

export function buildStyle(theme: MapTheme, labelScale = 1): StyleSpecification {
  const p = PALETTES[theme];
  const strong = theme === 'contraste';
  const colors = (id: string): [string, string] =>
    id === 'motorway' || id === 'primary' ? p[id] : id === 'secondary' || id === 'tertiary' ? p.secondary : p.minor;
  const fill = (id: string, layer: string, color: string, filter?: ExpressionSpecification): LayerSpecification =>
    ({ id, type: 'fill', source: SRC, 'source-layer': layer, ...(filter ? { filter } : {}), paint: { 'fill-color': color } });
  const round = { 'line-cap': 'round' as const, 'line-join': 'round' as const };

  const casings: LayerSpecification[] = [];
  const roads: LayerSpecification[] = [];
  for (const r of ROADS) {
    const filter = cls(...r.classes);
    const stops = r.stops as unknown as [number, number][];
    if (r.id === 'path') {
      roads.push({ id: 'road-path', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: r.min, filter,
        paint: { 'line-color': p.path, 'line-width': width(stops), 'line-dasharray': [2, 1.5] } });
      continue;
    }
    const [inner, edge] = colors(r.id);
    // En sombre, pas de liseré : les rues sont de simples traits gris.
    if (theme !== 'sombre') casings.push({ id: `case-${r.id}`, type: 'line', source: SRC, 'source-layer': 'transportation',
      minzoom: strong ? r.min : Math.max(r.min, 13), filter, layout: round,
      paint: { 'line-color': edge, 'line-width': width(stops, strong ? 3.5 : 1.4) } });
    roads.push({ id: `road-${r.id}`, type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: r.min, filter, layout: round,
      paint: { 'line-color': inner, 'line-width': width(stops) } });
  }
  const size = (a: number, za: number, b: number, zb: number): ExpressionSpecification =>
    ['interpolate', ['linear'], ['zoom'], za, a * labelScale, zb, b * labelScale];
  const textPaint = (color = p.text) => ({ 'text-color': color, 'text-halo-color': p.halo, 'text-halo-width': strong ? 1.8 : 1.2 });
  const rank: ExpressionSpecification = ['coalesce', ['get', 'rank'], 20];
  /** `padding` écarte les noms les uns des autres ; les plus importants passent en premier. */
  const places = (id: string, classes: string[], minzoom: number, maxzoom: number, s: ExpressionSpecification,
    { bold = false, padding = 14, color = p.text, caps = false } = {}): LayerSpecification =>
    ({ id, type: 'symbol', source: SRC, 'source-layer': 'place', minzoom, maxzoom, filter: cls(...classes),
      layout: { 'text-field': NAME, 'text-font': [bold ? 'Noto Sans Bold' : 'Noto Sans Regular'], 'text-size': s, 'text-max-width': 8,
        'text-padding': padding, 'symbol-sort-key': rank, ...(caps ? { 'text-transform': 'uppercase' as const, 'text-letter-spacing': 0.08 } : {}) },
      paint: textPaint(color) });

  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: { [SRC]: { type: 'vector', url: PLANET_TILEJSON } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': p.land } },
      fill('urban', 'landuse', p.urban, cls('residential', 'suburb', 'neighbourhood')),
      fill('special', 'landuse', p.special, cls('hospital', 'school', 'university', 'college')),
      fill('wood', 'landcover', p.wood, cls('wood', 'forest')),
      fill('grass', 'landcover', p.park, cls('grass')),
      fill('sand', 'landcover', p.sand, cls('sand')),
      fill('park', 'park', p.park),
      fill('water', 'water', p.water),
      { id: 'waterway', type: 'line', source: SRC, 'source-layer': 'waterway', paint: { 'line-color': p.water, 'line-width': width([[10, 0.8], [16, 5]]) } },
      { id: 'aeroway', type: 'line', source: SRC, 'source-layer': 'aeroway', minzoom: 11, paint: { 'line-color': p.buildingLine, 'line-width': width([[11, 1], [16, 24]]) } },
      { id: 'building', type: 'fill', source: SRC, 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': p.building, 'fill-outline-color': p.buildingLine } },
      { id: 'building-line', type: 'line', source: SRC, 'source-layer': 'building', minzoom: 15, paint: { 'line-color': p.buildingLine, 'line-width': 1 } },
      ...casings,
      ...roads,
      { id: 'rail', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 13, filter: cls('rail', 'transit'),
        paint: { 'line-color': p.path, 'line-width': width([[13, 0.6], [18, 2.5]]), 'line-opacity': 0.6 } },
      { id: 'ferry', type: 'line', source: SRC, 'source-layer': 'transportation', filter: cls('ferry'),
        paint: { 'line-color': p.waterText, 'line-width': 1.2, 'line-dasharray': [3, 3] } },
      // Frontières des pays seulement ; les régions n'apparaissent qu'en approchant, à peine visibles.
      { id: 'boundary-region', type: 'line', source: SRC, 'source-layer': 'boundary', minzoom: 6,
        filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': p.boundary, 'line-width': 0.7, 'line-opacity': 0.45, 'line-dasharray': [3, 3] } },
      { id: 'boundary', type: 'line', source: SRC, 'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': p.boundary, 'line-width': width([[2, 0.6], [12, 2]]), 'line-opacity': strong ? 1 : 0.8 } },
      { id: 'building-3d', type: 'fill-extrusion', source: SRC, 'source-layer': 'building', minzoom: 15, layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': p.building3d, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.9 } },
      { id: 'road-name', type: 'symbol', source: SRC, 'source-layer': 'transportation_name', minzoom: 14,
        layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': size(10.5, 14, 14, 18),
          'symbol-spacing': 400, 'text-padding': 6 }, paint: textPaint(p.poiText) },
      { id: 'water-name', type: 'symbol', source: SRC, 'source-layer': 'water_name',
        layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': 12 * labelScale, 'text-padding': 16 }, paint: textPaint(p.waterText) },
      { id: 'house', type: 'symbol', source: SRC, 'source-layer': 'housenumber', minzoom: 17,
        layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10 * labelScale }, paint: textPaint(p.poiText) },
      places('place-local', ['suburb', 'neighbourhood', 'hamlet'], 13, 17, size(10, 13, 12, 16), { color: p.poiText, caps: true, padding: 20 }),
      places('place-village', ['village'], 11, 16, size(11, 11, 14, 15)),
      places('place-town', ['town'], 9, 15, size(11.5, 9, 16, 14)),
      places('place-city', ['city'], 4, 14, size(12.5, 4, 20, 12), { bold: true, padding: 10 }),
      places('place-country', ['country'], 1, 7, size(10.5, 2, 14, 6), { color: p.poiText, caps: true, padding: 8 }),
    ],
  };
}
