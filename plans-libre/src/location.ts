import { Marker, type GeoJSONSource } from 'maplibre-gl';
import { map, onStyle, is3d } from './map';
import { createCarLayer, type CarState } from './car-layer';
import { createFilter, type Estimate } from './position-filter';
import { circle, distance, metersPerPixel, type LngLat } from './geo';
import { prefs, onPrefs } from './prefs';
import { h, settings, toast } from './dom';

export type Fix = Estimate;
export type FollowMode = 'off' | 'follow' | 'compass';

let watchId: number | null = null;
let filter = createFilter();
let marker: Marker | null = null;
let shown: LngLat | null = null; // position affichée, animée vers l'estimation
let shownHeading = 0;
let compass: number | null = null;
let mode: FollowMode = 'off';
let frame = 0;
let driving = false;
let snap: ((p: LngLat) => LngLat) | null = null;
export let lastFix: Fix | null = null;
export const lastKnown = () => settings.get<LngLat | null>('lastPosition', null);

const listeners: ((f: Fix) => void)[] = [];
export const onFix = (fn: (f: Fix) => void) => void listeners.push(fn);
const modeListeners: ((m: FollowMode) => void)[] = [];
export const onModeChange = (fn: (m: FollowMode) => void) => void modeListeners.push(fn);
export const followMode = () => mode;

/** Voiture pendant le guidage routier, et recalage visuel sur l'itinéraire. */
export function setDriving(on: boolean, snapper: ((p: LngLat) => LngLat) | null = null) {
  driving = on;
  snap = snapper;
  animate();
}

const targetHeading = () =>
  lastFix && lastFix.heading !== null && lastFix.speed > 1.5 ? lastFix.heading : (prefs.compass ? compass : null) ?? lastFix?.heading ?? null;

// Vue de loin, un simple point : la voiture couvrirait des quartiers entiers (et le globe déforme le modèle).
export const CAR_MIN_ZOOM = 13;
const useCar = () => prefs.vehicle === 'voiture' && (driving || prefs.alwaysCar) && map.getZoom() >= CAR_MIN_ZOOM;
const TINTS = { modele: null, bleu: [0.1, 0.45, 0.91], rouge: [0.85, 0.19, 0.15], blanc: [0.95, 0.96, 0.98], noir: [0.14, 0.15, 0.17] } as const;
const SIZES = { petit: 46, normal: 64, grand: 86 } as const;

function carState(): CarState | null {
  if (!shown || !useCar()) return null;
  const tint = TINTS[prefs.carColor];
  return { lon: shown[0], lat: shown[1], heading: shownHeading, pixels: SIZES[prefs.carSize], tint: tint ? [...tint] : null };
}

function drawAccuracy() {
  const source = map.getSource('accuracy') as GeoJSONSource | undefined;
  if (!source || !shown || !lastFix) return;
  // Le cercle n'apparaît que lorsqu'on a assez zoomé pour qu'il dépasse le point.
  const visible = prefs.accuracyCircle && lastFix.accuracy / metersPerPixel(shown[1], map.getZoom()) > 18;
  source.setData({ type: 'FeatureCollection', features: visible ? [{ type: 'Feature', properties: {},
    geometry: { type: 'Polygon', coordinates: [circle(shown, lastFix.accuracy)] } }] : [] });
}

function render() {
  if (!shown) return;
  if (!marker) {
    const el = h('div', { className: 'me', 'aria-label': 'Ma position' }, h('div', { className: 'me-cone' }), h('div', { className: 'me-dot' }));
    marker = new Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(shown).addTo(map);
  }
  const car = useCar();
  marker.setLngLat(shown).setRotation(shownHeading);
  const el = marker.getElement();
  el.classList.toggle('has-heading', !car && targetHeading() !== null);
  el.classList.toggle('arrow', driving && prefs.vehicle === 'fleche');
  el.classList.toggle('hidden-by-car', car);
  el.classList.toggle('stale', !lastFix);
  drawAccuracy();
  map.triggerRepaint();
}

let previous = 0;
function step(now: number) {
  frame = 0;
  const raw = prefs.prediction && lastFix ? filter.predict(Date.now()) : lastFix ? [lastFix.lon, lastFix.lat] as LngLat : null;
  if (!raw) return;
  const goal = snap ? snap(raw) : raw;
  const dt = Math.min(100, now - (previous || now - 16));
  previous = now;
  const k = prefs.smoothing && shown && distance(shown, goal) < 500 ? 1 - Math.exp(-dt / 220) : 1;
  shown = shown ? [shown[0] + (goal[0] - shown[0]) * k, shown[1] + (goal[1] - shown[1]) * k] : goal;
  const heading = targetHeading();
  if (heading !== null) shownHeading = (shownHeading + (((heading - shownHeading + 540) % 360) - 180) * Math.max(k, 0.15) + 360) % 360;
  render();
  if (mode !== 'off' && !map.isZooming() && !map.isMoving()) {
    map.jumpTo({ center: shown, ...(mode === 'compass' ? { bearing: shownHeading } : {}) }, { follow: true });
  }
  const moving = lastFix!.speed > 1.5 && Date.now() - lastFix!.time < 2500;
  const turning = heading !== null && Math.abs(((heading - shownHeading + 540) % 360) - 180) > 1;
  if (moving || turning || distance(shown, goal) > 0.3) animate();
}
function animate() {
  if (!frame) frame = requestAnimationFrame(step);
}

function setMode(m: FollowMode) {
  if (mode === m) return;
  mode = m;
  void keepAwake('follow', m !== 'off' && prefs.keepAwake);
  modeListeners.forEach((fn) => fn(m));
}

let zoomPending = false;
function center(zoomIn: boolean) {
  const at = shown ?? (lastFix ? [lastFix.lon, lastFix.lat] as LngLat : null);
  if (mode === 'off' || !at) return;
  map.easeTo({ center: at, ...(zoomIn ? { zoom: Math.max(map.getZoom(), driving ? 17 : 16) } : {}),
    ...(mode === 'compass' ? { bearing: shownHeading, ...(is3d ? { pitch: 55 } : {}) } : {}),
    duration: prefs.animations ? 600 : 0 }, { follow: true });
}

function onOrientation(e: DeviceOrientationEvent & { webkitCompassHeading?: number }) {
  let value: number | null = null;
  if (typeof e.webkitCompassHeading === 'number') value = e.webkitCompassHeading;
  else if (e.absolute && e.alpha !== null) value = 360 - e.alpha;
  if (value === null || !prefs.compass) return;
  const next = (value + (screen.orientation?.angle ?? 0)) % 360;
  if (compass !== null && Math.abs(((next - compass + 540) % 360) - 180) < 3) return;
  compass = next;
  animate();
}

/** iOS exige que la permission boussole soit demandée pendant un geste. */
let compassStarted = false;
async function startCompass() {
  const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
  if (!DOE || compassStarted || !prefs.compass) return;
  try {
    if (DOE.requestPermission && (await DOE.requestPermission()) !== 'granted') return;
  } catch { return; }
  compassStarted = true;
  window.addEventListener('deviceorientationabsolute', onOrientation as EventListener);
  window.addEventListener('deviceorientation', onOrientation as EventListener);
}

function accept(pos: GeolocationPosition) {
  const c = pos.coords;
  lastFix = filter.push({ lon: c.longitude, lat: c.latitude, accuracy: c.accuracy, speed: c.speed,
    heading: c.heading !== null && Number.isFinite(c.heading) ? c.heading : null, time: Date.now() });
  settings.set('lastPosition', [lastFix.lon, lastFix.lat]);
  if (!shown) shown = [lastFix.lon, lastFix.lat];
  if (zoomPending) { zoomPending = false; center(true); }
  render();
  animate();
  listeners.forEach((fn) => fn(lastFix!));
}

export function startWatching() {
  if (watchId !== null) return true;
  if (!('geolocation' in navigator) || !window.isSecureContext) {
    toast('Position indisponible : la géolocalisation exige HTTPS.');
    return false;
  }
  watchId = navigator.geolocation.watchPosition(accept, (err) => {
    if (err.code === err.PERMISSION_DENIED) {
      stopWatching();
      toast('Accès à la position refusé. Autorisez-le dans les réglages du navigateur.', 6000);
    } else if (!lastFix) toast('Position introuvable pour le moment.');
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  // Première estimation rapide (Wi-Fi / antennes) en attendant le GPS.
  navigator.geolocation.getCurrentPosition((p) => { if (!lastFix) accept(p); }, () => {}, { maximumAge: 120_000, timeout: 5000 });
  return true;
}

function stopWatching() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  filter = createFilter();
  setMode('off');
}

/** Bouton position : suivi → suivi orienté → suivi. */
export function cycleFollow() {
  void startCompass();
  follow(mode === 'follow' ? 'compass' : 'follow');
}

export function follow(m: FollowMode) {
  if (m !== 'off' && !startWatching()) return;
  setMode(m);
  zoomPending = !lastFix;
  if (m === 'follow' && map.getBearing() && prefs.compass) map.easeTo({ bearing: 0, duration: 300 });
  center(true);
}

export function initLocation() {
  map.on('zoomend', () => render());
  onStyle(() => {
    map.addSource('accuracy', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'accuracy-fill', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.16 } });
    map.addLayer({ id: 'accuracy-line', type: 'line', source: 'accuracy', paint: { 'line-color': '#1a73e8', 'line-opacity': 0.55, 'line-width': 1.5 } });
    map.addLayer(createCarLayer(carState));
    drawAccuracy();
  });
  map.on('zoom', drawAccuracy);
  const stop = (e: { originalEvent?: unknown }) => { if (e.originalEvent) setMode('off'); };
  map.on('dragstart', stop);
  map.on('rotatestart', stop);
  onPrefs(() => { render(); animate(); });
  // Dernière position connue : affichée en gris tout de suite, avant le premier signal.
  const last = lastKnown();
  if (last) { shown = last; render(); }
  // Autorisation déjà accordée : la position s'affiche sans rien toucher.
  void navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') startWatching(); }).catch(() => {});
}

// Écran maintenu allumé tant qu'au moins une raison (suivi, guidage) est active.
const reasons = new Set<string>();
let lock: WakeLockSentinel | null = null;
let pending = false;
async function refreshLock() {
  if (!reasons.size) { await lock?.release().catch(() => {}); lock = null; return; }
  if ((lock && !lock.released) || pending || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  pending = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* économie d'énergie */ }
  pending = false;
  if (!reasons.size) await refreshLock();
}
export function keepAwake(reason: string, on: boolean) {
  if (on) reasons.add(reason); else reasons.delete(reason);
  return refreshLock();
}
document.addEventListener('visibilitychange', () => void refreshLock());
