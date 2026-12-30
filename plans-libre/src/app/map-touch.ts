/** Toucher la carte : lieu, station, ville ou point enregistré ; appui long : repère. */
import { adminAt, adminSubject, adminTwin } from '../admin';
import { categoryOf } from '../categories';
import { haptic } from '../haptics';
import { map } from '../map';
import { STATION_LAYER, stationAt } from '../map-rules/station-layer';
import { folders, openCluster } from '../places';
import { bestPoi, poiDetail } from '../poi';
import { placeRef, type WikiSubject } from '../wiki';
import type { App } from './context';

export function initMapTouch(app: App, openWiki: (subject: WikiSubject) => void) {
  let pressed = 0, timer: number | undefined, start = { x: 0, y: 0 };
  // La recherche est une page qui couvre la carte : on n'y touche pas.
  const free = () => app.router.name() !== 'search' && Date.now() - pressed > 800;

  map.on('click', (e) => {
    if (!free()) return;
    const { x, y } = e.point;
    const features = map.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]]);
    const hit = features.find((f) => f.source === 'places' || f.source === 'places-pins');
    if (hit?.properties.cluster) return void openCluster(hit.properties.cluster_id as number, (hit.geometry as unknown as { coordinates: [number, number] }).coordinates);
    const saved = hit && folders.find((f) => f.id === hit.properties.folder)?.features[hit.properties.index as number];
    if (saved && saved.geometry.type === 'Point') {
      const [lon, lat] = saved.geometry.coordinates as [number, number];
      haptic();
      return app.openPlace({ lon, lat, name: saved.properties.name, detail: saved.properties.description, spot: 'saved' });
    }
    const stop = features.find((f) => f.layer.id === STATION_LAYER);
    const station = stop && stationAt(stop.properties.index as number);
    if (station) { haptic(); return app.openPlace({ lon: station.lon, lat: station.lat, name: station.name }); }
    const area = features.find((f) => f.layer.id === 'admin-names');
    const found = area && adminAt(area.properties.index as number);
    if (found) { haptic(); return openWiki(adminSubject(found)); }
    const poi = bestPoi(features);
    if (poi) {
      haptic();
      const [lon, lat] = poi.at ?? [e.lngLat.lng, e.lngLat.lat];
      return app.openPlace({ lon, lat, name: poi.name, detail: poiDetail(poi), spot: 'poi',
        category: categoryOf({ amenity: poi.subclass, shop: poi.subclass, tourism: poi.subclass, leisure: poi.subclass })?.id });
    }
    const town = features.find((f) => f.sourceLayer === 'place');
    const name = town && String(town.properties['name:fr'] ?? town.properties.name ?? '');
    if (town && name && town.geometry.type === 'Point') {
      haptic();
      const twin = adminTwin(name);
      const [lon, lat] = town.geometry.coordinates as [number, number];
      openWiki(twin ? adminSubject(twin) : { name, resolve: () => placeRef(String(town.properties.name), lon, lat) });
    }
  });

  const drop = (lng: number, lat: number) => {
    if (!free()) return;
    pressed = Date.now();
    haptic('snap');
    app.openPlace({ lon: lng, lat, name: 'Repère placé' });
  };
  const cancel = () => clearTimeout(timer);
  map.on('touchstart', (e) => {
    cancel();
    if (e.originalEvent.touches.length !== 1) return;
    start = e.point;
    timer = window.setTimeout(() => drop(e.lngLat.lng, e.lngLat.lat), 500);
  });
  map.on('touchmove', (e) => { if (Math.hypot(e.point.x - start.x, e.point.y - start.y) > 10) cancel(); });
  for (const type of ['touchend', 'touchcancel', 'dragstart', 'zoomstart'] as const) map.on(type, cancel);
  map.on('contextmenu', (e) => drop(e.lngLat.lng, e.lngLat.lat));
}
