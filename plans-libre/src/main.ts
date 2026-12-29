import './style.css';
import { $, h, toast } from './dom';
import { initAppearance, onPrefs, prefs, setPref } from './prefs';
import { createMap, map, set3d, is3d, on3d } from './map';
import { cycleFollow, initLocation, lastFix, onModeChange, startWatching } from './location';
import { drawCar, showCar } from './ui/car';
import { initShadows } from './ui/shadows';
import { showLayers } from './ui/layers';
import { initTrips } from './ui/trips';
import { initPwa } from './pwa';
import { folders, initPlaces } from './places';
import { initPoiLayer } from './poi-layer';
import { bestPoi, poiDetail } from './poi';
import { CATEGORIES, categoryOf } from './categories';
import { icon, iconSvg, type IconName } from './ui/icons';
import { dialog } from './ui/kit';
import { closeSheet, initSheet } from './ui/sheet';
import { back, current, onHome, reset } from './ui/nav-stack';
import { catBadge, initSearch, openSearch } from './ui/search';
import { onDirections, showPlace } from './ui/place';
import { showResults } from './ui/results';
import { initDirections, showDirections } from './ui/directions';
import { openFeature, showSaved } from './ui/saved';
import { initOffline, showOffline } from './ui/offline';
import { showSettings } from './ui/settings';
import { haptic } from './ui/haptics';
import { initHikeLayers } from './hike/layers';
import { initTrailMap } from './ui/trail-map';
import { initFollow } from './ui/follow';
import { showHike } from './ui/hike';
import { adminAt, adminSubject, initAdmin } from './admin';
import { initMonuments } from './monuments';
import { showWiki } from './ui/wiki-card';

initAppearance();
initPwa();
document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => (el.innerHTML = iconSvg(el.dataset.icon as IconName)));

try {
  createMap('map');
} catch (e) {
  console.error(e);
  toast('Cet appareil ne peut pas afficher la carte (WebGL indisponible).', 60_000);
  throw e;
}
initSheet();
initPoiLayer();
initPlaces();
initDirections();
initOffline();
initLocation();
initHikeLayers();
initTrailMap();
initFollow();
initShadows();
initAdmin();
initMonuments((m) => { if (free()) { haptic(); showWiki({ name: m.name, wikidata: m.id, go: () => showDirections({ lon: m.lon, lat: m.lat, name: m.name }) }); } });
initTrips();

onHome(() => { closeSheet(); $('search-label').textContent = 'Rechercher ici'; tab('explore'); });
initSearch({ place: (p) => showPlace(p), category: showResults });
onDirections(showDirections);

// Barre de recherche et catégories.
$('search-open').onclick = () => openSearch();
$('btn-settings').onclick = () => showSettings();
const chip = (id: string) => CATEGORIES.find((c) => c.id === id)!;
const transitChip = h('button', { type: 'button', className: 'chip transit-chip', 'aria-pressed': String(prefs.transit),
  onclick: () => { haptic(); setPref('transit', !prefs.transit); } },
  icon('route'), h('span', { textContent: 'Transports' }));
onPrefs((key) => { if (key === 'transit') transitChip.setAttribute('aria-pressed', String(prefs.transit)); });

$('categories').replaceChildren(
  h('button', { type: 'button', className: 'chip', onclick: () => { haptic(); showHike(); } }, icon('walk'), h('span', { textContent: 'Randonnée' })),
  h('button', { type: 'button', className: 'chip', onclick: () => { haptic(); showAround(); } }, icon('pin'), h('span', { textContent: 'Autour de moi' })),
  transitChip,
  h('button', { type: 'button', className: 'chip', onclick: () => { haptic(); showCar(); } }, icon('car'), h('span', { textContent: 'Ma voiture' })),
  ...['restaurant', 'courses', 'parking', 'carburant', 'chaussures', 'cafe', 'pharmacie', 'hotel'].map((id) =>
    h('button', { type: 'button', className: 'chip', onclick: () => { haptic(); showResults(chip(id)); } }, catBadge(chip(id)), h('span', { textContent: chip(id).label }))),
  h('button', { type: 'button', className: 'chip', onclick: () => openSearch() }, icon('more'), h('span', { textContent: 'Plus' })));

/** Services utiles autour de soi. */
function showAround() {
  const d = dialog('Autour de moi', h('div', { className: 'cat-grid' }, ...['eau', 'toilettes', 'banc', 'defibrillateur', 'recharge', 'refuge'].map((id) =>
    h('button', { type: 'button', onclick: () => {
      d.close();
      if (lastFix) map.jumpTo({ center: [lastFix.lon, lastFix.lat], zoom: Math.max(14, map.getZoom()) });
      showResults(chip(id));
    } }, catBadge(chip(id)), h('span', { textContent: chip(id).label })))));
  startWatching();
}

// Barre d'onglets.
function tab(name: string) {
  document.querySelectorAll<HTMLElement>('#tabbar button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.tab === name)));
}
const TABS: Record<string, () => void> = { explore: () => {}, saved: showSaved, offline: showOffline };
document.querySelectorAll<HTMLButtonElement>('#tabbar button').forEach((b) => (b.onclick = () => {
  haptic();
  const name = b.dataset.tab!;
  if (name === 'settings') return showSettings();
  if (name === current()) return void reset();
  void reset().then(() => { tab(name); TABS[name]!(); });
}));
tab('explore');
drawCar();

// Boutons flottants.
$('btn-locate').onclick = () => { haptic(); cycleFollow(); };
onModeChange((mode) => {
  const b = $('btn-locate');
  b.dataset.mode = mode;
  b.innerHTML = iconSvg(mode === 'compass' ? 'compassMode' : 'locate');
  b.setAttribute('aria-label', mode === 'off' ? 'Ma position' : mode === 'follow' ? 'Suivre avec le cap' : 'Ne plus suivre le cap');
});
$('btn-directions').onclick = () => { haptic(); openSearch({ title: 'Où allez-vous ?', pick: (p) => { if (p === 'me') back(); else showDirections(p); } }); };
$('btn-3d').onclick = () => { haptic(); set3d(!is3d); };
on3d((on) => { $('btn-3d').textContent = on ? '2D' : '3D'; $('btn-3d').setAttribute('aria-pressed', String(on)); });
const compass = $('btn-compass');
const needle = () => {
  const bearing = map.getBearing();
  compass.hidden = Math.abs(bearing) < 0.5 && map.getPitch() < 1;
  compass.style.setProperty('--bearing', `${-bearing}deg`);
};
map.on('rotate', needle);
map.on('pitch', needle);
compass.onclick = () => { haptic(); map.easeTo({ bearing: 0, pitch: is3d ? 55 : 0, duration: 350 }); };
$('btn-layers').onclick = () => { haptic(); showLayers(); };

// Toucher la carte : lieu, point enregistré ; appui long : repère.
const free = () => ['home', 'place', 'saved', 'results', 'hike', 'wiki'].includes(current());
map.on('click', (e) => {
  if (!free() || Date.now() - pressed < 800) return;
  const { x, y } = e.point;
  const features = map.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]]);
  const hit = features.find((f) => f.source === 'places');
  if (hit && folders.some((f) => f.id === hit.properties.folder)) return openFeature(hit.properties.folder as string, hit.properties.index as number);
  const area = features.find((f) => f.layer.id === 'admin-names');
  const found = area && adminAt(area.properties.index as number);
  if (found) { haptic(); return showWiki(adminSubject(found)); }
  const poi = bestPoi(features);
  if (poi) {
    haptic();
    const [lon, lat] = poi.at ?? [e.lngLat.lng, e.lngLat.lat];
    showPlace({ lon, lat, name: poi.name, detail: poiDetail(poi), spot: 'poi',
      category: categoryOf({ amenity: poi.subclass, shop: poi.subclass, tourism: poi.subclass, leisure: poi.subclass })?.id });
  } else if (current() === 'home') document.body.classList.toggle('immersive'); // masque les boutons
});
let pressed = 0, timer: number | undefined, start = { x: 0, y: 0 };
const drop = (lng: number, lat: number) => {
  if (!free() || Date.now() - pressed < 800) return;
  pressed = Date.now();
  haptic('snap');
  showPlace({ lon: lng, lat, name: 'Repère placé' });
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

(window as unknown as { __map: unknown }).__map = map;
