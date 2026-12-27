import {
  AttributionControl, Map as MlMap, NavigationControl, ScaleControl, setWorkerUrl,
  type LayerSpecification,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { STYLES, TERRAIN_TILEJSON, type BasemapId } from './config';
import { bounds, zoneAt } from './coverage';
import { OVERLAYS } from './layers';
import { settings, toast } from './dom';
import { getPreferences, motionDuration } from './preferences';

setWorkerUrl(workerUrl);

export interface LayerState { on: boolean; opacity: number }
export const state = {
  basemap: settings.get<BasemapId>('basemap', 'auto'),
  is3d: settings.get('is3d', false),
  overlays: settings.get<Record<string, LayerState>>('overlays', {}),
  hillshade: settings.get('hillshade', false),
};
export const overlayState = (id: string): LayerState => (state.overlays[id] ??= { on: false, opacity: 1 });

const dark = matchMedia('(prefers-color-scheme: dark)');
const styleUrl = () => STYLES[state.basemap === 'auto' ? (dark.matches ? 'dark' : 'liberty') : state.basemap];
const darkActive = () => state.basemap === 'dark' || (state.basemap === 'auto' && dark.matches);

function enhanceDarkStyle() {
  if (!darkActive()) return;
  const set = (id: string, name: 'background-color' | 'fill-color' | 'line-color' | 'line-dasharray' | 'text-color' | 'text-halo-color', value: string | number | number[]) => {
    try { map.setPaintProperty(id, name, value as never); } catch { }
  };
  for (const layer of map.getStyle().layers ?? []) {
    const sourceLayer = (layer as { 'source-layer'?: string })['source-layer'];
    if (layer.type === 'background') set(layer.id, 'background-color', '#10161d');
    if (layer.type === 'fill' && sourceLayer === 'water') set(layer.id, 'fill-color', '#172c3b');
    if (layer.type === 'fill' && sourceLayer === 'building') set(layer.id, 'fill-color', '#26313b');
    if (layer.type === 'line') {
      const road = sourceLayer === 'transportation' || /road|transportation/i.test(layer.id);
      const boundary = sourceLayer === 'boundary' || /boundary/i.test(layer.id);
      if (road) {
        const major = /major|motorway|trunk|primary|route/i.test(layer.id);
        set(layer.id, 'line-color', major ? '#c2ccd4' : '#7f8d99');
      }
      if (boundary) {
        set(layer.id, 'line-color', '#71808e');
        set(layer.id, 'line-dasharray', [2, 2]);
      }
    }
    if (layer.type === 'symbol') {
      set(layer.id, 'text-color', '#e1e7ec');
      set(layer.id, 'text-halo-color', '#10161d');
    }
  }
}

const styleHooks: (() => void)[] = [];
/** Appelé après chaque (re)chargement de style, pour replacer nos couches. */
export const onStyle = (fn: () => void) => styleHooks.push(fn);

export let map: MlMap;
let ready = false;

export function createMap(container: string) {
  const last = settings.get<{ center: [number, number]; zoom: number } | null>('view', null);
  map = new MlMap({
    container,
    style: styleUrl(),
    center: last?.center ?? [-4, 40],
    zoom: last?.zoom ?? 3.8,
    pitch: state.is3d ? 60 : 0,
    maxPitch: 75,
    attributionControl: false,
    hash: true,
    locale: {
      'NavigationControl.ResetBearing': 'Remettre le nord en haut',
      'AttributionControl.ToggleAttribution': 'Attributions',
    },
  });
  map.addControl(new AttributionControl({
    compact: false,
    customAttribution: '<a href="https://mapterhorn.com/attribution">Mapterhorn</a>',
  }), 'bottom-left');
  map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
  map.addControl(new NavigationControl({ showZoom: matchMedia('(pointer: fine)').matches, visualizePitch: true }), 'top-left');

  map.on('style.load', () => {
    ready = true;
    addLayers();
    enhanceDarkStyle();
    styleHooks.forEach((fn) => fn());
  });
  map.on('moveend', () => {
    settings.set('view', { center: map.getCenter().toArray(), zoom: map.getZoom() });
    syncOverlays();
  });
  let warned = 0;
  map.on('error', (e) => {
    console.warn(e.error?.message ?? e);
    if (navigator.onLine && Date.now() - warned > 30_000 && !ready) {
      warned = Date.now();
      toast('Le fond de carte ne répond pas. Vérifiez la connexion.');
    }
  });
  dark.addEventListener('change', () => { if (state.basemap === 'auto') reloadStyle(); });
  window.addEventListener('plans:preferences', () => {
    if (ready) { addLayers(); apply3d(); }
  });
  return map;
}

function reloadStyle() {
  ready = false;
  map.setStyle(styleUrl(), { diff: false });
}

export function setBasemap(id: BasemapId) {
  state.basemap = id;
  settings.set('basemap', id);
  reloadStyle();
}

const extrusionIds = () =>
  (map.getStyle().layers ?? []).filter((l) => l.type === 'fill-extrusion').map((l) => l.id);

/** Premier calque à garder au-dessus des images : bâtiments 3D puis libellés. */
const anchor = () => map.getStyle().layers?.find((l) => l.type === 'fill-extrusion' || l.type === 'symbol')?.id;

function addLayers() {
  if (!map.getSource('terrain-dem')) {
    map.addSource('terrain-dem', { type: 'raster-dem', url: TERRAIN_TILEJSON, encoding: 'terrarium', tileSize: 512 });
    map.addSource('hillshade-dem', { type: 'raster-dem', url: TERRAIN_TILEJSON, encoding: 'terrarium', tileSize: 512 });
  }
  const style = map.getStyle();
  if (!extrusionIds().length && style.sources.openmaptiles && getPreferences().buildings3d) {
    const buildings: LayerSpecification = {
      id: 'buildings-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14,
      paint: {
        'fill-extrusion-color': darkActive() ? '#46535f' : '#dcd8d0',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.85,
      },
    };
    map.addLayer(buildings, map.getStyle().layers?.find((l) => l.type === 'symbol')?.id);
  }
  syncOverlays();
  syncHillshade();
  apply3d();
}

export const coveredBy = (id: string) => {
  const def = OVERLAYS.find((o) => o.id === id)!;
  return zoneAt(def.zones, map.getCenter().toArray());
};

/** Une couche nationale n'est ajoutée (donc demandée au serveur) que là où elle couvre. */
export function syncOverlays() {
  if (!ready) return;
  for (const def of OVERLAYS) {
    const s = overlayState(def.id);
    const zone = s.on ? coveredBy(def.id) : undefined;
    for (const z of def.zones) {
      const id = `${def.id}-${z.id}`;
      const exists = !!map.getLayer(id);
      if (z.id === zone?.id) {
        if (!map.getSource(id)) {
          map.addSource(id, {
            type: 'raster', tiles: [def.tiles], tileSize: 256, maxzoom: def.maxzoom,
            bounds: bounds(z.ring), attribution: def.attribution,
          });
        }
        if (!exists) map.addLayer({ id, type: 'raster', source: id }, anchor());
        map.setPaintProperty(id, 'raster-opacity', s.opacity);
      } else if (exists) {
        map.removeLayer(id);
        map.removeSource(id);
      }
    }
  }
}

export function setOverlay(id: string, patch: Partial<LayerState>) {
  Object.assign(overlayState(id), patch);
  settings.set('overlays', state.overlays);
  syncOverlays();
}

export function setHillshade(on: boolean) {
  state.hillshade = on;
  settings.set('hillshade', on);
  syncHillshade();
}

function syncHillshade() {
  if (!ready) return;
  if (state.hillshade && !map.getLayer('hillshade')) {
    map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade-dem',
      paint: { 'hillshade-exaggeration': 0.35 } }, anchor());
  } else if (!state.hillshade && map.getLayer('hillshade')) map.removeLayer('hillshade');
}

function apply3d() {
  map.setTerrain(state.is3d ? { source: 'terrain-dem', exaggeration: 1.2 } : null);
  for (const id of extrusionIds()) {
    map.setLayoutProperty(id, 'visibility', state.is3d && getPreferences().buildings3d ? 'visible' : 'none');
  }
}

export function set3d(on: boolean) {
  state.is3d = on;
  settings.set('is3d', on);
  if (ready) apply3d();
  map.easeTo({ pitch: on ? 60 : 0, duration: motionDuration(700) });
  window.dispatchEvent(new CustomEvent('plans:3d', { detail: on }));
}
