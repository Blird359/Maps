import {
  AttributionControl, Map as MlMap, type FilterSpecification, NavigationControl, ScaleControl, setWorkerUrl, type IControl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { DEFAULT_MAP_VIEW, TERRAIN_TILEJSON } from './config';
import { bounds, zoneAt } from './coverage';
import { IMAGERY, imageryAt, WORLD, WORLD_FADE } from './layers';
import { buildStyle } from './map-style';
import { transitRouteCasingLayer, transitRouteColorLayer } from './transit-style';
import { isDark, onPrefs, prefs, resolveMapStyle, type Prefs } from './prefs';
import { settings, toast } from './dom';

setWorkerUrl(workerUrl);

export let map: MlMap;
let ready = false;
export let is3d = false;
/** Vrai lorsque l'application démarre sans vue partagée ni vue déjà mémorisée. */
export let initialViewIsDefault = false;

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
  // Un lien #zoom/lat/lon est lu une seule fois. MapLibre ne doit pas tenir l'URL à jour : revenir en
  // arrière pour fermer un panneau ramènerait la carte à l'endroit d'avant.
  const linked = parseHash(location.hash);
  initialViewIsDefault = !linked && !last;
  map = new MlMap({
    container, style: style(),
    center: linked?.center ?? last?.center ?? DEFAULT_MAP_VIEW.center, zoom: linked?.zoom ?? last?.zoom ?? DEFAULT_MAP_VIEW.zoom,
    bearing: linked?.bearing ?? 0, pitch: linked?.pitch ?? 0,
    maxPitch: 70, attributionControl: false,
  });
  if (linked) history.replaceState(history.state, '', location.pathname + location.search);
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

export function parseHash(hash: string) {
  const [zoom, lat, lon, bearing = 0, pitch = 0] = hash.replace(/^#/, '').split('/').map(Number);
  if (![zoom, lat, lon, bearing, pitch].every((n) => Number.isFinite(n)) || Math.abs(lat!) > 90) return null;
  return { zoom: zoom!, center: [lon!, lat!] as [number, number], bearing, pitch };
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

/**
 * Photos : une mosaïque satellite mondiale (Sentinel-2, 10 m par pixel) sous les photos aériennes
 * nationales. De près, là où seule la mosaïque existe, elle s'efface et laisse voir la carte.
 */
function syncSatellite() {
  if (!ready) return;
  if (prefs.satellite && !map.getLayer(WORLD.id)) {
    map.addSource(WORLD.id, { type: 'raster', tiles: [WORLD.tiles], tileSize: 256, maxzoom: WORLD.maxzoom, attribution: WORLD.attribution });
    map.addLayer({ id: WORLD.id, type: 'raster', source: WORLD.id, maxzoom: WORLD_FADE[1],
      paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], WORLD_FADE[0], 1, WORLD_FADE[1], 0] } }, 'boundary-local');
  } else if (!prefs.satellite) drop(WORLD.id);

  const here = prefs.satellite && map.getZoom() >= 6 ? imageryAt(map.getCenter().toArray()) : undefined;
  for (const def of IMAGERY) for (const z of def.zones) {
    const id = `${def.id}-${z.id}`;
    if (def !== here?.def || z !== here.zone) drop(id);
    else if (!map.getLayer(id)) {
      map.addSource(id, { type: 'raster', tiles: [def.tiles], tileSize: 256, maxzoom: def.maxzoom, bounds: bounds(z.ring), attribution: def.attribution });
      map.addLayer({ id, type: 'raster', source: id }, 'boundary-local');
    }
  }
}
function drop(id: string) {
  if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(id)) map.removeSource(id);
}

/** Mode « Transports » : voies ferrées, métro, tramway, gares, puis arrêts de bus de près. */
const TRANSIT = ['transit-rail', 'transit-route-casing', 'transit-route-colors', 'transit-bus', 'transit-stations'];
function syncTransit() {
  if (!prefs.transit) return TRANSIT.forEach((id) => { if (map.getLayer(id)) map.removeLayer(id); });
  if (map.getLayer('transit-rail')) return;
  const before = map.getLayer('road-name') ? 'road-name' : undefined;
  map.addLayer({ id: 'transit-rail', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation',
    filter: ['==', ['get', 'class'], 'rail'], layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#9aa4b2', 'line-opacity': 0.78,
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 12, 1.2, 18, 2.8], 'line-dasharray': [3, 2] } }, before);
  map.addLayer(transitRouteCasingLayer, before);
  map.addLayer(transitRouteColorLayer, before);
  map.addLayer({ id: 'transit-bus', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 16,
    filter: ['==', ['get', 'class'], 'bus'],
    paint: { 'circle-radius': 4, 'circle-stroke-width': 1.5, 'circle-stroke-color': '#fff', 'circle-color': '#00897b' } });
  // Icône et nom dans la même couche : les doublons proches d'une gare se masquent d'eux-mêmes.
  map.addLayer({ id: 'transit-stations', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 11,
    filter: ['match', ['get', 'class'], ['railway', 'ferry_terminal'], true, false],
    layout: { 'icon-image': ['match', ['get', 'class'], 'ferry_terminal', 'stop-ferry', 'stop-rail'], 'icon-padding': 14,
      'text-field': ['step', ['zoom'], '', 13.5, ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12,
      'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true, 'text-padding': 14 },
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
    // En mode Transports, les commerces s'effacent jusqu'à ce qu'on regarde une rue de près.
    map.setLayerZoomRange('poi', prefs.transit ? 16.5 : 14, 24);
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
