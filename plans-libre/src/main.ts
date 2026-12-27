import './style.css';
import './ui-redesign.css';
import { $, toast } from './dom';
import { ICONS, type IconName } from './icons';
import { createMap, map, set3d, state } from './map';
import { bindFollowInterrupt, cycleFollow, onModeChange, setVehicleKind } from './location';
import { initPwa } from './pwa';
import { initPlaces } from './places';
import { initGestures } from './gestures';
import { showLayers } from './ui-layers';
import { showFolders } from './ui-places';
import { initSearch } from './ui-search';
import { initRouting } from './ui-route';
import { getTheme, initTheme, resolveMode, setThemeMode } from './theme';
import { showSettings } from './ui-settings';
import { sync3dButton } from './ui-controls';
import { applyPreferences, haptic, motionDuration } from './preferences';

initTheme();
applyPreferences();
initPwa();

document.querySelectorAll<HTMLElement>('[data-icon]').forEach((element) => {
  const name = element.dataset.icon as IconName;
  if (name in ICONS) element.innerHTML = ICONS[name];
});

const syncThemeButton = () => {
  const dark = resolveMode(getTheme().mode) === 'dark';
  const icon = $('theme-icon');
  icon.innerHTML = dark ? ICONS.sun : ICONS.moon;
  icon.dataset.icon = dark ? 'sun' : 'moon';
  $('btn-theme').setAttribute('aria-label', 'Changer de thème');
  $('btn-theme').title = dark ? 'Activer le mode clair' : 'Activer le mode sombre';
};
syncThemeButton();

try {
  createMap('map');
} catch (error) {
  console.error(error);
  toast('Cet appareil ne peut pas afficher la carte (WebGL indisponible).', 60_000);
  throw error;
}
bindFollowInterrupt();
initPlaces();
initGestures();
initSearch();
initRouting();
setVehicleKind(state.is3d ? 'car' : 'dot');
$('btn-layers').onclick = showLayers;
$('btn-places').onclick = showFolders;
$('btn-settings').onclick = showSettings;
$('btn-3d').onclick = () => {
  set3d(!state.is3d);
  setVehicleKind(state.is3d ? 'car' : 'dot');
  sync3dButton();
};
$('btn-north').onclick = () => map.easeTo({ bearing: 0, duration: motionDuration(350) });
$('btn-theme').onclick = () => {
  setThemeMode(resolveMode(getTheme().mode) === 'dark' ? 'light' : 'dark');
  syncThemeButton();
};
$('btn-locate').onclick = cycleFollow;
onModeChange((mode) => {
  const button = $('btn-locate');
  button.dataset.mode = mode;
  button.setAttribute('aria-label', mode === 'off' ? 'Ma position' : mode === 'follow' ? 'Suivre ma position' : 'Suivre ma position avec le cap');
});
sync3dButton();

document.addEventListener('pointerup', (event) => {
  if ((event.target as Element).closest('button')) haptic();
});
window.addEventListener('plans:preferences', applyPreferences);

(window as unknown as { __map: unknown }).__map = map;

new ResizeObserver(([entry]) => {
  const height = entry!.target.getBoundingClientRect().height + 10;
  document.documentElement.style.setProperty('--sheet-h', `${height}px`);
}).observe($('sheet'));
