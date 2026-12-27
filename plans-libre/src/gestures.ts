import { map } from './map';
import { folders } from './places';
import { bestPoi, poiDetail } from './poi';
import { openFeature } from './ui-places';
import { showPlace } from './ui-place';

/** Appui long (tactile) ou clic droit : point libre. Toucher un point enregistré ou un lieu de la carte : sa fiche. */
export function initGestures() {
  let timer: number | undefined;
  let start = { x: 0, y: 0 };
  let last = 0;
  const drop = (lng: number, lat: number) => {
    if (document.body.classList.contains('guiding') || Date.now() - last < 800) return; // Android émet aussi « contextmenu »
    last = Date.now();
    showPlace({ lon: lng, lat, name: 'Point sur la carte' });
  };
  const cancel = () => clearTimeout(timer);
  map.on('touchstart', (e) => {
    cancel();
    if (e.originalEvent.touches.length !== 1) return;
    start = e.point;
    timer = window.setTimeout(() => drop(e.lngLat.lng, e.lngLat.lat), 550);
  });
  map.on('touchmove', (e) => { if (Math.hypot(e.point.x - start.x, e.point.y - start.y) > 10) cancel(); });
  map.on('touchend', cancel);
  map.on('touchcancel', cancel);
  map.on('dragstart', cancel);
  map.on('zoomstart', cancel);
  map.on('contextmenu', (e) => drop(e.lngLat.lng, e.lngLat.lat));
  map.on('click', (e) => {
    if (document.body.classList.contains('guiding') || Date.now() - last < 800) return;
    const { x, y } = e.point;
    // Zone tactile élargie : points enregistrés d’abord, puis commerces et autres POI de la carte.
    const features = map.queryRenderedFeatures([[x - 22, y - 22], [x + 22, y + 22]]);
    const hit = features.find((f) => f.source === 'places');
    const folder = hit && folders.find((f) => f.id === hit.properties.folder);
    if (hit && folder) {
      openFeature(folder, hit.properties.index as number, false);
      return;
    }
    const poi = bestPoi(features);
    if (poi) showPlace({ lon: e.lngLat.lng, lat: e.lngLat.lat, name: poi.name, detail: poiDetail(poi) });
  });
}
