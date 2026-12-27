import { Marker } from 'maplibre-gl';
import { map, state } from './map';
import { h, toast } from './dom';
import { createCarElement } from './car-marker';
import { getPreferences, motionDuration } from './preferences';
import { smoothFix } from './location-utils';

export { smoothFix } from './location-utils';

export interface Fix { lon: number; lat: number; accuracy: number; speed: number | null; heading: number | null }
export type FollowMode = 'off' | 'follow' | 'compass';

let watchId: number | null = null;
let marker: Marker | null = null;
let accuracyMarker: Marker | null = null;
let zoomPending = false;
let compass: number | null = null;
let mode: FollowMode = 'off';
let displayedFix: Fix | null = null;
export let lastFix: Fix | null = null;

const listeners: ((f: Fix) => void)[] = [];
export const onFix = (fn: (f: Fix) => void) => listeners.push(fn);
let onMode: (m: FollowMode) => void = () => {};
export const onModeChange = (fn: (m: FollowMode) => void) => (onMode = fn);

const heading = () =>
  lastFix && lastFix.heading !== null && (lastFix.speed ?? 0) > 1.5 ? lastFix.heading : compass;

let vehicle: 'dot' | 'car' = 'dot';

export function setVehicleKind(kind: 'dot' | 'car') {
  if (vehicle === kind) return;
  vehicle = kind;
  marker?.remove();
  marker = null;
  if (lastFix) render();
}

function render() {
  const fix = displayedFix ?? lastFix;
  if (!fix) return;
  if (!marker) {
    const element = vehicle === 'car'
      ? createCarElement()
      : h('div', { className: 'me' }, h('div', { className: 'me-cone' }), h('div', { className: 'me-dot' }));
    marker = new Marker({ element, rotationAlignment: 'map', pitchAlignment: 'map' })
      .setLngLat([fix.lon, fix.lat]).addTo(map);
  }
  marker.setLngLat([fix.lon, fix.lat]);
  const bearing = heading();
  marker.setRotation(bearing ?? 0);
  if (vehicle === 'dot') marker.getElement().classList.toggle('has-heading', bearing !== null);
}

function renderAccuracy() {
  const fix = displayedFix ?? lastFix;
  if (!fix || !getPreferences().accuracyCircle || map.getZoom() < 14 || fix.accuracy <= 0) {
    accuracyMarker?.remove();
    accuracyMarker = null;
    return;
  }
  const metersPerPixel = 40_075_016.686 * Math.cos(fix.lat * Math.PI / 180) / (256 * 2 ** map.getZoom());
  const radius = Math.max(8, Math.min(220, fix.accuracy / metersPerPixel));
  if (!accuracyMarker) {
    const element = h('div', { className: 'accuracy-circle', 'aria-hidden': 'true' });
    accuracyMarker = new Marker({ element }).setLngLat([fix.lon, fix.lat]).addTo(map);
  }
  accuracyMarker.setLngLat([fix.lon, fix.lat]);
  const element = accuracyMarker.getElement();
  element.style.width = `${radius * 2}px`;
  element.style.height = `${radius * 2}px`;
}

function recenter(duration = 500, zoomIn = false) {
  const fix = displayedFix ?? lastFix;
  if (mode === 'off' || !fix) return;
  map.easeTo(
    { center: [fix.lon, fix.lat], ...(zoomIn ? { zoom: Math.max(map.getZoom(), 16) } : {}),
      ...(mode === 'compass' && state.is3d ? { pitch: 60 } : {}),
      bearing: mode === 'compass' ? heading() ?? map.getBearing() : map.getBearing(), duration: motionDuration(duration) },
    { follow: true },
  );
}

function setMode(next: FollowMode) {
  if (mode === next) return;
  mode = next;
  onMode(next);
}

function onOrientation(event: DeviceOrientationEvent & { webkitCompassHeading?: number }) {
  let value: number | null = null;
  if (typeof event.webkitCompassHeading === 'number') value = event.webkitCompassHeading;
  else if (event.absolute && event.alpha !== null) value = 360 - event.alpha;
  if (value === null) return;
  const next = (value + (screen.orientation?.angle ?? 0)) % 360;
  if (compass !== null && Math.abs(((next - compass + 540) % 360) - 180) < 3) return;
  compass = next;
  render();
  if (mode === 'compass' && !map.isZooming()) recenter(200);
}

async function startCompass() {
  const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
  if (!DOE) return;
  try {
    if (DOE.requestPermission && (await DOE.requestPermission()) !== 'granted') return;
  } catch { return; }
  window.addEventListener('deviceorientationabsolute', onOrientation as EventListener);
  window.addEventListener('deviceorientation', onOrientation as EventListener);
}

export function startWatching() {
  if (watchId !== null) return true;
  if (!('geolocation' in navigator) || !window.isSecureContext) {
    toast('Position indisponible : la géolocalisation exige HTTPS.');
    return false;
  }
  void startCompass();
  const preferences = getPreferences();
  watchId = navigator.geolocation.watchPosition(
    ({ coords }) => {
      const fix: Fix = { lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy,
        speed: coords.speed, heading: Number.isFinite(coords.heading) ? coords.heading : null };
      lastFix = fix;
      displayedFix = smoothFix(displayedFix, fix, getPreferences().smoothLocation);
      render();
      renderAccuracy();
      recenter(500, zoomPending);
      if (mode !== 'off') zoomPending = false;
      listeners.forEach((fn) => fn(fix));
    },
    (error) => {
      if (error.code === error.PERMISSION_DENIED) {
        stopWatching();
        toast('Accès à la position refusé. Autorisez-le dans les réglages du navigateur.', 6000);
      } else if (!lastFix) toast('Position introuvable pour le moment.');
    },
    { enableHighAccuracy: preferences.highAccuracy, maximumAge: preferences.highAccuracy ? 1000 : 5000, timeout: 20000 },
  );
  return true;
}

function stopWatching() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  setMode('off');
  void keepAwake('follow', false);
}

export function cycleFollow() {
  if (!startWatching()) return;
  setMode(mode === 'follow' ? 'compass' : 'follow');
  void keepAwake('follow', true);
  zoomPending = !lastFix;
  recenter(500, true);
}

export function follow(next: FollowMode) {
  if (next !== 'off' && !startWatching()) return;
  setMode(next);
  zoomPending = !lastFix;
  recenter(500, true);
}

export function bindFollowInterrupt() {
  const stop = (event: { originalEvent?: unknown }) => {
    if (event.originalEvent && mode !== 'off') { setMode('off'); void keepAwake('follow', false); }
  };
  map.on('dragstart', stop);
  map.on('rotatestart', stop);
  map.on('zoom', renderAccuracy);
  map.on('moveend', renderAccuracy);
  window.addEventListener('plans:preferences', renderAccuracy);
}

const reasons = new Set<string>();
let lock: WakeLockSentinel | null = null;
let pending = false;
async function refreshLock() {
  if (!reasons.size) { await lock?.release().catch(() => {}); lock = null; return; }
  if ((lock && !lock.released) || pending || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  pending = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch { }
  pending = false;
  if (!reasons.size) await refreshLock();
}
export function keepAwake(reason: string, on: boolean) {
  if (on) reasons.add(reason); else reasons.delete(reason);
  return refreshLock();
}
document.addEventListener('visibilitychange', () => void refreshLock());
