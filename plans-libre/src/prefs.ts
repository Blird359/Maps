import { settings } from './dom';

export interface Prefs {
  theme: 'auto' | 'light' | 'dark';
  mapStyle: 'auto' | 'vif' | 'doux' | 'sombre' | 'contraste';
  accent: 'bleu' | 'vert' | 'violet' | 'orange' | 'rose';
  uiScale: 'petit' | 'normal' | 'grand';
  labelScale: 'petit' | 'normal' | 'grand';
  animations: boolean;
  haptics: boolean;
  buildings3d: boolean;
  hillshade: boolean;
  satellite: boolean;
  transit: boolean;
  globe: boolean;
  poi: 'aucun' | 'peu' | 'beaucoup';
  scaleBar: boolean;
  zoomButtons: boolean;
  rotate: boolean;
  accuracyCircle: boolean;
  smoothing: boolean;
  prediction: boolean;
  compass: boolean;
  keepAwake: boolean;
  voice: boolean;
  units: 'km' | 'mi';
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
  vehicle: 'voiture' | 'fleche';
  alwaysCar: boolean;
  carColor: 'modele' | 'bleu' | 'rouge' | 'blanc' | 'noir';
  carSize: 'petit' | 'normal' | 'grand';
  autoZoom: boolean;
  navPitch: boolean;
  history: boolean;
  reviews: boolean;
  photos: boolean;
  details: boolean;
  externalLinks: boolean;
  topo: boolean;
  slopes: boolean;
  contourLines: boolean;
  speedLimit: boolean;
  adminNames: boolean;
  monuments: boolean;
  trailSearch: boolean;
  alertSound: boolean;
  routeSearch: boolean;
  transitOnline: boolean;
}

export const DEFAULTS: Prefs = {
  theme: 'auto', mapStyle: 'auto', accent: 'bleu', uiScale: 'normal', labelScale: 'normal',
  animations: true, haptics: true,
  buildings3d: true, hillshade: false, satellite: false, transit: false, globe: true, poi: 'beaucoup', scaleBar: false, zoomButtons: false, rotate: true,
  accuracyCircle: true, smoothing: true, prediction: true, compass: true, keepAwake: true,
  voice: true, units: 'km', avoidTolls: false, avoidHighways: false, avoidFerries: false,
  vehicle: 'voiture', alwaysCar: false, carColor: 'modele', carSize: 'normal', autoZoom: true, navPitch: true,
  history: true, reviews: true, photos: true, details: true, externalLinks: true,
  topo: false, slopes: false, contourLines: false, speedLimit: true, adminNames: true, monuments: true, trailSearch: true, alertSound: true, routeSearch: true, transitOnline: true,
};

export const prefs: Prefs = { ...DEFAULTS, ...settings.get<Partial<Prefs>>('prefs', {}) };

type Listener = (key: keyof Prefs) => void;
const listeners: Listener[] = [];
export const onPrefs = (fn: Listener) => void listeners.push(fn);

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  if (prefs[key] === value) return;
  prefs[key] = value;
  settings.set('prefs', prefs);
  listeners.forEach((fn) => fn(key));
}

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
export const isDark = (theme = prefs.theme, system = darkQuery()?.matches ?? false) =>
  theme === 'auto' ? system : theme === 'dark';

export const resolveMapStyle = (style = prefs.mapStyle, dark = isDark()): 'vif' | 'doux' | 'sombre' | 'contraste' =>
  style === 'auto' ? (dark ? 'sombre' : 'vif') : style;

/** Applique thème, couleur et tailles sur <html>. */
export function applyAppearance() {
  const root = document.documentElement;
  const dark = isDark();
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.accent = prefs.accent;
  root.dataset.scale = prefs.uiScale;
  root.classList.toggle('no-anim', !prefs.animations);
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute('media');
    m.content = dark ? '#1c2128' : '#ffffff';
  });
}

export function initAppearance() {
  applyAppearance();
  darkQuery()?.addEventListener('change', () => {
    applyAppearance();
    listeners.forEach((fn) => fn('theme'));
  });
  onPrefs(applyAppearance);
}
