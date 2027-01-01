/** Interface principale (`index.html`) ; l'ancienne reste disponible dans `old.html`. */
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/space-grotesk/latin-ext-700.css';
import './style.css';
import { initAdmin } from '../admin';
import { initHikeLayers } from '../hike/layers';
import { toast } from '../dom';
import { signal } from '../fw/signal';
import { cycleFollow, followMode, initLocation, onModeChange } from '../location';
import { createMap, is3d, map, on3d, set3d } from '../map';
import { initStationLayer } from '../map-rules/station-layer';
import { initMonuments } from '../monuments';
import { initPlaces } from '../places';
import { initPoiLayer } from '../poi-layer';
import { initAppearance } from '../prefs';
import { initPwa } from '../pwa';
import { initMapTouch } from './map-touch';
import { drawCar } from './car';
import { initDirections, showDirections } from './directions';
import { initGuidance } from './guidance';
import { setApp } from './nav';
import { initOffline } from './offline';
import { initRouteMap } from './route-map';
import { initSession } from './session';
import { initShadows } from './shadows';
import { initTrailMap } from './trail-map';
import { initTransit } from './transit';
import { initTrips } from './trips';
import { createShell } from './shell';
import { wikiScreen } from './wiki';

initAppearance();
initPwa();
try {
  createMap('map');
} catch (e) {
  console.error(e);
  toast('Cet appareil ne peut pas afficher la carte (WebGL indisponible).', 60_000);
  throw e;
}

const mode = signal(followMode());
const view3d = signal(is3d);
const bearing = signal(map.getBearing());
const tilted = signal(map.getPitch() >= 1);
onModeChange((m) => mode.set(m));
on3d((on) => view3d.set(on));
map.on('rotate', () => bearing.set(map.getBearing()));
map.on('pitch', () => tilted.set(map.getPitch() >= 1));

const app = createShell(document.getElementById('app')!, {
  locate: cycleFollow,
  toggle3d: () => set3d(!is3d),
  north: () => map.easeTo({ bearing: 0, pitch: is3d ? 55 : 0, duration: 350 }),
  mode, is3d: view3d, bearing, tilted,
});
setApp(app);
const openWiki = (subject: Parameters<typeof wikiScreen>[1]) => app.router.push({ name: 'wiki', view: wikiScreen(app, subject) });

initPoiLayer();
initPlaces();
initLocation();
initAdmin();
initMonuments((m) => {
  if (['home', 'place', 'results', 'saved', 'hike', 'wiki'].includes(app.router.name()))
    openWiki({ name: m.name, wikidata: m.id, go: () => showDirections({ lon: m.lon, lat: m.lat, name: m.name }) });
});
initStationLayer();
initHikeLayers();
initTransit();
initDirections();
initGuidance();
initSession();
initOffline();
initTrips();
initTrailMap();
initRouteMap();
initShadows();
drawCar();
initMapTouch(app, openWiki);

(window as unknown as { __map: unknown }).__map = map;
