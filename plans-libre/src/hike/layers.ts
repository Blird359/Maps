/** Couches de randonnée : fond topographique IGN, courbes de niveau, pentes, sentiers balisés. */
import * as maplibregl from 'maplibre-gl';
import mlcontour from 'maplibre-contour';
import { bounds, zoneAt, FRANCE, SPAIN } from '../coverage';
import { OVERLAYS } from '../layers';
import { map, onStyle, styleReady } from '../map';
import { onPrefs, prefs } from '../prefs';
import { DEM_TILES, DEM_ZOOM, demUrl, decode, slopeImage } from './dem';

export const WAYMARKED = 'https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png';
const MTN = 'https://www.ign.es/wmts/mapa-raster?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=MTN&STYLE=default' +
  '&TILEMATRIXSET=GoogleMapsCompatible&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';

const plan = OVERLAYS.find((o) => o.id === 'ign-plan')!;
const TOPO = [
  { id: 'topo-es', zones: SPAIN, tiles: MTN, maxzoom: 18, attribution: 'Mapa raster CC BY 4.0 <a href="https://www.ign.es">ign.es</a>' },
  { id: 'topo-fr', zones: FRANCE, tiles: plan.tiles, maxzoom: plan.maxzoom, attribution: plan.attribution },
];
export const topoAvailable = () => TOPO.some((t) => zoneAt(t.zones, map.getCenter().toArray()));

let contours: InstanceType<typeof mlcontour.DemSource> | null = null;
function registerProtocols() {
  contours = new mlcontour.DemSource({ url: DEM_TILES, encoding: 'terrarium', maxzoom: DEM_ZOOM, worker: false });
  contours.setupMaplibre(maplibregl as never);
  maplibregl.addProtocol('slope', async ({ url }, abort) => {
    const [z, x, y] = url.split('//')[1]!.split('/').map(Number) as [number, number, number];
    const res = await fetch(demUrl(z, x, y), { signal: abort.signal });
    if (!res.ok) throw new Error(`relief ${res.status}`);
    const g = await decode(await res.blob());
    const canvas = new OffscreenCanvas(g.size, g.size);
    canvas.getContext('2d')!.putImageData(new ImageData(slopeImage(g, z, y), g.size, g.size), 0, 0);
    return { data: await (await canvas.convertToBlob()).arrayBuffer() };
  });
}

const drop = (layer: string, source = layer) => {
  if (map.getLayer(layer)) map.removeLayer(layer);
  if (source && map.getSource(source)) map.removeSource(source);
};
const below = (id: string) => (map.getLayer(id) ? id : undefined);

function syncTopo() {
  for (const t of TOPO) {
    const zone = prefs.topo ? zoneAt(t.zones, map.getCenter().toArray()) : undefined;
    for (const z of t.zones) {
      const id = `${t.id}-${z.id}`;
      if (z.id !== zone?.id) drop(id);
      else if (!map.getLayer(id)) {
        map.addSource(id, { type: 'raster', tiles: [t.tiles], tileSize: 256, maxzoom: t.maxzoom, bounds: bounds(z.ring), attribution: t.attribution });
        map.addLayer({ id, type: 'raster', source: id }, below('slopes') ?? below('contours'));
      }
    }
  }
}

export function applyHikeLayers() {
  if (!styleReady()) return;
  syncTopo();
  if (prefs.slopes && !map.getLayer('slopes')) {
    if (!map.getSource('slopes')) map.addSource('slopes', { type: 'raster', tiles: ['slope://{z}/{x}/{y}'], tileSize: 512, minzoom: 9, maxzoom: DEM_ZOOM });
    map.addLayer({ id: 'slopes', type: 'raster', source: 'slopes', minzoom: 9 }, below('contours') ?? below('waterway'));
  } else if (!prefs.slopes) drop('slopes');

  if (prefs.contours && !map.getLayer('contours') && contours) {
    map.addSource('contours', { type: 'vector', maxzoom: 15, tiles: [contours.contourProtocolUrl({
      thresholds: { 11: [100, 500], 12: [50, 250], 13: [20, 100], 15: [10, 50] },
    })] });
    map.addLayer({ id: 'contours', type: 'line', source: 'contours', 'source-layer': 'contours', minzoom: 11,
      paint: { 'line-color': '#9a7b4f', 'line-opacity': 0.55, 'line-width': ['match', ['get', 'level'], 1, 1.4, 0.6] } }, below('building'));
    map.addLayer({ id: 'contour-labels', type: 'symbol', source: 'contours', 'source-layer': 'contours', minzoom: 13, filter: ['>', ['get', 'level'], 0],
      layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'], 'text-font': ['Noto Sans Regular'], 'text-size': 10 },
      paint: { 'text-color': '#7a5c32', 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
  } else if (!prefs.contours && map.getLayer('contours')) {
    drop('contour-labels', '');
    drop('contours');
  }

  if (prefs.waymarked && prefs.hikeTrails && !map.getLayer('waymarked')) {
    map.addSource('waymarked', { type: 'raster', tiles: [WAYMARKED], tileSize: 256, minzoom: 9, maxzoom: 18,
      attribution: 'Sentiers : <a href="https://hiking.waymarkedtrails.org">Waymarked Trails</a> (CC BY-SA)' });
    map.addLayer({ id: 'waymarked', type: 'raster', source: 'waymarked', minzoom: 9 });
  } else if (!(prefs.waymarked && prefs.hikeTrails)) drop('waymarked');
}

export function initHikeLayers() {
  registerProtocols();
  onStyle(applyHikeLayers);
  onPrefs((key) => { if (['topo', 'slopes', 'contours', 'waymarked', 'hikeTrails'].includes(key)) applyHikeLayers(); });
  map.on('moveend', () => { if (styleReady()) syncTopo(); });
}
