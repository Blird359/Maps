import './style.css';
import { $, toast } from './dom';
import { ICONS, type IconName } from './icons';
import { createMap, map, set3d, state } from './map';
import { bindFollowInterrupt, cycleFollow, onModeChange } from './location';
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
import { ANIMATION_DURATION, SHEET_HEIGHT_OFFSET, TOAST_DURATION } from './config';
import { handleError } from './error-handler';
import { initI18n, t } from './i18n';
import { initAccessibility, announceToScreenReader } from './a11y';

// --- Initialisation de l'i18n et de l'a11y (avant le reste) ---
initI18n();
initAccessibility();

// --- Initialisation du thème et PWA ---
initTheme();
initPwa();

// --- Injection des icônes ---
injectIcons();

// --- Gestion du bouton thème ---
const syncThemeButton = () => {
  const dark = resolveMode(getTheme().mode) === 'dark';
  const icon = $('theme-icon');
  icon.innerHTML = dark ? ICONS.sun : ICONS.moon;
  icon.dataset.icon = dark ? 'sun' : 'moon';
  $('btn-theme').setAttribute('aria-label', t('common.cancel'));
  $('btn-theme').title = dark ? t('map.theme.light') : t('map.theme.dark');
};
syncThemeButton();

// --- Création de la carte avec gestion d'erreur ---
try {
  createMap('map');
} catch (e) {
  handleError({ module: 'carte', action: 'initialisation WebGL', originalError: e });
  toast(t('map.webgl.error'), TOAST_DURATION.error);
  announceToScreenReader(t('map.webgl.error'), 'assertive');
  throw e;
}

// --- Initialisation des modules ---
bindFollowInterrupt();
initPlaces();
initGestures();
initSearch();
initRouting();

// --- Binding des boutons ---
bindButtons();

// --- Sync initial ---
onModeChange((mode) => {
  const button = $('btn-locate');
  button.dataset.mode = mode;
  const label = mode === 'off' ? t('map.locate') : mode === 'follow' ? t('map.locate.follow') : t('map.locate.followHeading');
  button.setAttribute('aria-label', label);
  announceToScreenReader(label);
});
sync3dButton();

// --- Debug : exposition de la map ---
if (import.meta.env.DEV) {
  (window as unknown as { __map: unknown }).__map = map;
}

// --- ResizeObserver pour la feuille ---
setupSheetResizeObserver();

// --- Fonctions ---

function injectIcons() {
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const name = el.dataset.icon as IconName;
    if (name in ICONS) el.innerHTML = ICONS[name];
  });
}

function bindButtons() {
  $('btn-layers').onclick = showLayers;
  $('btn-places').onclick = showFolders;
  $('btn-settings').onclick = showSettings;
  $('btn-3d').onclick = () => {
    set3d(!state.is3d);
    sync3dButton();
    announceToScreenReader(state.is3d ? t('map.3d.disable') : t('map.3d.enable'));
  };
  $('btn-north').onclick = () => {
    map.easeTo({ bearing: 0, duration: ANIMATION_DURATION.quick });
    announceToScreenReader(t('map.north'));
  };
  $('btn-theme').onclick = () => {
    setThemeMode(resolveMode(getTheme().mode) === 'dark' ? 'light' : 'dark');
    syncThemeButton();
  };
  $('btn-locate').onclick = cycleFollow;
}

function setupSheetResizeObserver() {
  new ResizeObserver(([entry]) => {
    const height = entry!.target.getBoundingClientRect().height + SHEET_HEIGHT_OFFSET;
    document.documentElement.style.setProperty('--sheet-h', `${height}px`);
  }).observe($('sheet'));
}
