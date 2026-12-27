import './style.css';
import { $, toast } from './dom';
import { ICONS } from './icons';
import { createMap, map, set3d, state } from './map';
import { bindFollowInterrupt, cycleFollow, onModeChange } from './location';
import { initPwa } from './pwa';
import { initPlaces } from './places';
import { initGestures } from './gestures';
import { showLayers } from './ui-layers';
import { showFolders } from './ui-places';
import { initSearch } from './ui-search';
import { initRouting } from './ui-route';
import { initTheme } from './theme';
import { showSettings } from './ui-settings';

initTheme();
initPwa();
$('btn-layers').innerHTML = ICONS.layers; // constantes internes uniquement
$('btn-locate').innerHTML = ICONS.locate;
$('btn-places').innerHTML = ICONS.places;
$('btn-settings').innerHTML = ICONS.settings;

try {
  createMap('map');
} catch (e) {
  console.error(e);
  toast('Cet appareil ne peut pas afficher la carte (WebGL indisponible).', 60_000);
  throw e;
}
bindFollowInterrupt();
initPlaces();
initGestures();
initSearch();
initRouting();
$('btn-layers').onclick = showLayers;
$('btn-places').onclick = showFolders;
$('btn-settings').onclick = showSettings;

const b3d = $('btn-3d');
b3d.onclick = () => {
  set3d(!state.is3d);
  b3d.textContent = state.is3d ? '2D' : '3D';
  b3d.setAttribute('aria-pressed', String(state.is3d));
};
$('btn-locate').onclick = cycleFollow;
onModeChange((m) => ($('btn-locate').dataset.mode = m));

// Accès pour les tests de bout en bout.
(window as unknown as { __map: unknown }).__map = map;

// Les attributions restent toujours au-dessus du panneau, quelle que soit sa hauteur.
new ResizeObserver(([entry]) => {
  const height = entry!.target.getBoundingClientRect().height + 10;
  document.documentElement.style.setProperty('--sheet-h', `${height}px`);
}).observe($('sheet'));
