import {
  AttributionControl, Map as MlMap, type FilterSpecification, NavigationControl, ScaleControl, setWorkerUrl, type IControl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { TERRAIN_TILEJSON } from './config';
import { bounds, zoneAt } from './coverage';
import { OVERLAYS } from './layers';
import { buildStyle } from './map-style';
import { isDark, onPrefs, prefs, resolveMapStyle, type Prefs } from './prefs';
import { settings, toast } from './dom';

setWorkerUrl(workerUrl);

export let map: MlMap;
let ready = false;
export let is3d = false;

const styleHooks: (() => void)[] = [];
/** Appelé après chaque (re)chargement de style, pour replacer nos couches. */
export const onStyle = (fn: () => void) => void styleHooks.push(fn);
export const styleReady = () => ready;

const LABELS = { petit: 0.85, normal: 1, grand: 1.3 } as const;
const style = () => buildStyle(resolveMapStyle(prefs.mapStyle, isDark()), LABELS[prefs.labelScale]);
let styleKey = '';
const currentKey = () => `${resolveMapStyle()}|${prefs.labelScale}`;

export function createMap(container: string) {
  const last = settings.get<{ center: [number, number]; zoom: number } | null>('view', null);
  styleKey = currentKey();
  map = new MlMap({
    container, style: style(),
    center: last?.center ?? [-4, 40], zoom: last?.zoom ?? 3.8,
    maxPitch: 70, attributionControl: false, hash: true,
  });
  map.addControl(new AttributionControl({
    compact: true,
    customAttribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org">OpenMapTiles</a> · données <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://mapterhorn.com/attribution">Mapterhorn</a>',
  }), 'bottom-left');
  applyControls();
  map.on('style.load', () => {
    ready = true;
    addSources();
    styleHooks.forEach((fn) => fn());
    applyLayers();
  });
  map.on('pitchend', (e) => {
    if (!(e as { originalEvent?: unknown }).originalEvent) return;
    if (map.getPitch() > 25 && !is3d) set3d(true, false);
    else if (map.getPitch() < 5 && is3d) set3d(false, false);
  });
  map.on('moveend', () => {
    settings.set('view', { center: map.getCenter().toArray(), zoom: map.getZoom() });
    syncSatellite();
  });
  let warned = 0;
  map.on('error', (e) => {
    console.warn(e.error?.message ?? e);
    if (navigator.onLine && Date.now() - warned > 30_000 && !map.areTilesLoaded()) {
      warned = Date.now();
      toast('Le fond de carte ne répond pas. Vérifiez la connexion.');
    }
  });
  onPrefs((key) => applyPref(key));
  return map;
}

let scale: IControl | null = null;
let zoom: IControl | null = null;
function applyControls() {
  if (prefs.scaleBar && !scale) map.addControl((scale = new ScaleControl({ unit: prefs.units === 'mi' ? 'imperial' : 'metric' })), 'bottom-left');
  else if (!prefs.scaleBar && scale) { map.removeControl(scale); scale = null; }
  if (prefs.zoomButtons && !zoom) map.addControl((zoom = new NavigationControl({ showCompass: false })), 'bottom-right');
  else if (!prefs.zoomButtons && zoom) { map.removeControl(zoom); zoom = null; }
  if (prefs.rotate) { map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); }
  else { map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.setBearing(0); }
}

function applyPref(key: keyof Prefs) {
  if (currentKey() !== styleKey) {
    styleKey = currentKey();
    ready = false;
    map.setStyle(style(), { diff: false });
  }
  if (['scaleBar', 'zoomButtons', 'rotate', 'units'].includes(key)) {
    if (key === 'units' && scale) { map.removeControl(scale); scale = null; }
    applyControls();
  }
  if (['satellite', 'transit', 'globe', 'hillshade', 'buildings3d', 'poi'].includes(key)) applyLayers();
}

function addSources() {
  if (map.getSource('terrain-dem')) return;
  map.addSource('terrain-dem', { type: 'raster-dem', url: TERRAIN_TILEJSON, encoding: 'terrarium', tileSize: 512 });
  map.addSource('hillshade-dem', { type: 'raster-dem', url: TERRAIN_TILEJSON, encoding: 'terrarium', tileSize: 512 });
}

const SATELLITE = OVERLAYS.filter((o) => o.id !== 'ign-plan');
export const satelliteAvailable = () => SATELLITE.some((o) => zoneAt(o.zones, map.getCenter().toArray()));

/** Les photos aériennes ne sont demandées que là où elles existent ; elles restent sous les routes nommées. */
function syncSatellite() {
  if (!ready) return;
  for (const def of SATELLITE) {
    const zone = prefs.satellite ? zoneAt(def.zones, map.getCenter().toArray()) : undefined;
    for (const z of def.zones) {
      const id = `${def.id}-${z.id}`;
      if (z.id === zone?.id) {
        if (!map.getSource(id)) map.addSource(id, { type: 'raster', tiles: [def.tiles], tileSize: 256, maxzoom: def.maxzoom, bounds: bounds(z.ring), attribution: def.attribution });
        if (!map.getLayer(id)) map.addLayer({ id, type: 'raster', source: id }, 'boundary');
      } else if (map.getLayer(id)) {
        map.removeLayer(id);
        map.removeSource(id);
      }
    }
  }
}

/** Mode « Transports » : voies ferrées, métro, tramway et arrêts connus du fond de carte. */
const TRANSIT = ['transit-rail', 'transit-stops', 'transit-names'];
function syncTransit() {
  if (!prefs.transit) return TRANSIT.forEach((id) => { if (map.getLayer(id)) map.removeLayer(id); });
  if (map.getLayer('transit-rail')) return;
  const before = map.getLayer('road-name') ? 'road-name' : undefined;
  const stops: FilterSpecification = ['match', ['get', 'class'], ['railway', 'bus', 'ferry_terminal'], true, false];
  map.addLayer({ id: 'transit-rail', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation',
    filter: ['match', ['get', 'class'], ['rail', 'transit'], true, false], layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['match', ['get', 'class'], 'transit', '#8e24aa', '#1565c0'], 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 12, 3.5, 18, 8] } }, before);
  map.addLayer({ id: 'transit-stops', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 12, filter: stops,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 17, 8], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff',
      'circle-color': ['match', ['get', 'class'], 'bus', '#00897b', 'ferry_terminal', '#0277bd', '#1565c0'] } });
  map.addLayer({ id: 'transit-names', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 14, filter: stops,
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top' },
    paint: { 'text-color': '#0d47a1', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
}

export function applyLayers() {
  if (!ready) return;
  syncSatellite();
  map.setProjection({ type: prefs.globe ? 'globe' : 'mercator' });
  syncTransit();
  if (prefs.hillshade && !map.getLayer('hillshade'))
    map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade-dem', paint: { 'hillshade-exaggeration': 0.35 } }, 'building');
  else if (!prefs.hillshade && map.getLayer('hillshade')) map.removeLayer('hillshade');
  map.setLayoutProperty('building-3d', 'visibility', is3d && prefs.buildings3d ? 'visible' : 'none');
  map.setTerrain(is3d ? { source: 'terrain-dem', exaggeration: 1.2 } : null);
  if (map.getLayer('poi')) {
    map.setLayoutProperty('poi', 'visibility', prefs.poi === 'aucun' ? 'none' : 'visible');
    map.setFilter('poi', ['all', ['has', 'name'], ['<=', ['coalesce', ['get', 'rank'], 99], prefs.poi === 'peu' ? 8 : 60]]);
  }
}

const view3dListeners: ((on: boolean) => void)[] = [];
export const on3d = (fn: (on: boolean) => void) => void view3dListeners.push(fn);
export function set3d(on: boolean, move = true) {
  is3d = on;
  applyLayers();
  if (move) map.easeTo({ pitch: on ? 55 : 0, duration: prefs.animations ? 700 : 0 });
  view3dListeners.forEach((fn) => fn(on));
}
