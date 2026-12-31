/** Toucher la carte : lieu, station, ville ou point enregistré ; appui long : repère. */
import { adminAt, adminSubject, adminTwin } from '../admin';
import { categoryOf } from '../categories';
import { haptic } from '../haptics';
import { map } from '../map';
import { transitClick } from './transit';
import { showDirections } from './directions';
import { folders, openCluster } from '../places';
import { bestPoi, poiDetail } from '../poi';
import { placeRef, type WikiSubject } from '../wiki';
import type { App } from './context';
import { openFeature } from './saved';

export function initMapTouch(app: App, openWiki: (subject: WikiSubject) => void) {
  let pressed = 0, timer: number | undefined, start = { x: 0, y: 0 };
  // Pendant un itinéraire, un guidage ou un dessin, toucher la carte sert à autre chose.
  const free = () => ['home', 'place', 'results', 'saved', 'hike', 'wiki'].includes(app.router.name()) && Date.now() - pressed > 800;

  map.on('click', (e) => {
    if (!free() || transitClick(e)) return;
    const { x, y } = e.point;
    const features = map.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]]);
    const hit = features.find((f) => f.source === 'places' || f.source === 'places-pins');
    if (hit?.properties.cluster) return void openCluster(hit.properties.cluster_id as number, (hit.geometry as unknown as { coordinates: [number, number] }).coordinates);
    const saved = hit && folders.find((f) => f.id === hit.properties.folder)?.features[hit.properties.index as number];
    if (saved) {
      haptic();
      return openFeature(hit!.properties.folder as string, hit!.properties.index as number);
    }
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
      return openWiki(twin ? adminSubject(twin) : { name, resolve: () => placeRef(String(town.properties.name), lon, lat), go: () => showDirections({ lon, lat, name }) });
    }
    // Carte nue : masquer ou rendre les boutons.
    if (app.router.name() === 'home') app.toggleImmersive();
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
