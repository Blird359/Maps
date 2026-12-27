import { Marker } from 'maplibre-gl';
import { map, state } from './map';
import { h, toast } from './dom';
import { createCarElement } from './car-marker';

export interface Fix { lon: number; lat: number; accuracy: number; speed: number | null; heading: number | null }
export type FollowMode = 'off' | 'follow' | 'compass';

let watchId: number | null = null;
let marker: Marker | null = null;
let zoomPending = false;
let compass: number | null = null;
let mode: FollowMode = 'off';
export let lastFix: Fix | null = null;

const listeners: ((f: Fix) => void)[] = [];
export const onFix = (fn: (f: Fix) => void) => listeners.push(fn);
let onMode: (m: FollowMode) => void = () => {};
export const onModeChange = (fn: (m: FollowMode) => void) => (onMode = fn);

const heading = () =>
  lastFix && lastFix.heading !== null && (lastFix.speed ?? 0) > 1.5 ? lastFix.heading : compass;

let vehicle: 'dot' | 'car' = 'dot';

/** Voiture pendant le guidage en voiture, point de position sinon. */
export function setVehicleKind(kind: 'dot' | 'car') {
  if (vehicle === kind) return;
  vehicle = kind;
  marker?.remove();
  marker = null;
  if (lastFix) render();
}

function render() {
  if (!lastFix) return;
  if (!marker) {
    const el = vehicle === 'car'
      ? createCarElement()
      : h('div', { className: 'me' }, h('div', { className: 'me-cone' }), h('div', { className: 'me-dot' }));
    marker = new Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' })
      .setLngLat([lastFix.lon, lastFix.lat]).addTo(map);
  }
  marker.setLngLat([lastFix.lon, lastFix.lat]);
  const b = heading();
  marker.setRotation(b ?? 0);
  if (vehicle === 'dot') marker.getElement().classList.toggle('has-heading', b !== null);
}

/** zoomIn : seulement à l'activation, pour laisser l'utilisateur dézoomer ensuite. */
function recenter(duration = 500, zoomIn = false) {
  if (mode === 'off' || !lastFix) return;
  map.easeTo(
    { center: [lastFix.lon, lastFix.lat], ...(zoomIn ? { zoom: Math.max(map.getZoom(), 16) } : {}),
      ...(mode === 'compass' && state.is3d ? { pitch: 60 } : {}),
      bearing: mode === 'compass' ? heading() ?? map.getBearing() : map.getBearing(), duration },
    { follow: true },
  );
}

function setMode(m: FollowMode) {
  if (mode === m) return;
  mode = m;
  onMode(m);
}

function onOrientation(e: DeviceOrientationEvent & { webkitCompassHeading?: number }) {
  let value: number | null = null;
  if (typeof e.webkitCompassHeading === 'number') value = e.webkitCompassHeading;
  else if (e.absolute && e.alpha !== null) value = 360 - e.alpha;
  if (value === null) return;
  const next = (value + (screen.orientation?.angle ?? 0)) % 360;
  if (compass !== null && Math.abs(((next - compass + 540) % 360) - 180) < 3) return;
  compass = next;
  render();
  if (mode === 'compass' && !map.isZooming()) recenter(200);
}

/** iOS exige que la permission boussole soit demandée pendant un geste de l'utilisateur. */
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
  watchId = navigator.geolocation.watchPosition(
    ({ coords }) => {
      lastFix = { lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy,
        speed: coords.speed, heading: Number.isFinite(coords.heading) ? coords.heading : null };
      render();
      recenter(500, zoomPending);
      if (mode !== 'off') zoomPending = false;
      listeners.forEach((fn) => fn(lastFix!));
    },
    (err) => {
      if (err.code === err.PERMISSION_DENIED) {
        stopWatching();
        toast('Accès à la position refusé. Autorisez-le dans les réglages du navigateur.', 6000);
      } else if (!lastFix) toast('Position introuvable pour le moment.');
    },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
  );
  return true;
}

function stopWatching() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  setMode('off');
  void keepAwake('follow', false);
}

/** Bouton position : arrêt du suivi → suivi → suivi avec cap → suivi. */
export function cycleFollow() {
  if (!startWatching()) return;
  setMode(mode === 'follow' ? 'compass' : 'follow');
  void keepAwake('follow', true);
  zoomPending = !lastFix;
  recenter(500, true);
}

export function follow(m: FollowMode) {
  if (m !== 'off' && !startWatching()) return;
  setMode(m);
  zoomPending = !lastFix;
  recenter(500, true);
}

export function bindFollowInterrupt() {
  const stop = (e: { originalEvent?: unknown }) => {
    if (e.originalEvent && mode !== 'off') { setMode('off'); void keepAwake('follow', false); }
  };
  map.on('dragstart', stop);
  map.on('rotatestart', stop);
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
