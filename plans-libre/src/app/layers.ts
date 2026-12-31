/** Type de carte : trois choix d'un toucher, les réglages fins dessous. */
import { el } from '../fw/dom';
import { signal } from '../fw/signal';
import { is3d, set3d } from '../map';
import { prefs, setPref, type Prefs } from '../prefs';
import { chip, chips, modal, note } from './ui';
import { haptic } from '../haptics';
import { shadowsOn, toggleShadows } from './shadows';

export const PRESETS = {
  explorer: { label: 'Explorer', set: { satellite: false, transit: false, hillshade: false } },
  satellite: { label: 'Satellite', set: { satellite: true, transit: false, hillshade: false } },
  transports: { label: 'Transports', set: { satellite: false, transit: true, hillshade: false } },
};
type Id = keyof typeof PRESETS;
export const presetOf = (p: Pick<Prefs, 'satellite' | 'transit' | 'hillshade'>) =>
  (Object.keys(PRESETS) as Id[]).find((id) => Object.entries(PRESETS[id].set).every(([k, v]) => p[k as keyof typeof p] === v));

export function showLayers() {
  const version = signal(0);
  const changed = () => version.update((v) => v + 1);
  const option = (label: string, on: () => boolean, set: (v: boolean) => void) =>
    chip(label, () => { set(!on()); changed(); }, { pressed: () => (version(), on()) });
  const pref = (label: string, key: 'satellite' | 'transit' | 'hillshade' | 'buildings3d' | 'globe') => option(label, () => prefs[key], (v) => setPref(key, v));

  modal('Type de carte',
    el('div', { class: 'presets' }, (Object.keys(PRESETS) as Id[]).map((id) => el('button', { type: 'button', class: 'preset',
      'aria-pressed': () => (version(), String(presetOf(prefs) === id)),
      onclick: () => { haptic('tap'); for (const [k, v] of Object.entries(PRESETS[id].set)) setPref(k as keyof Prefs, v); changed(); } },
      el('span', { class: `preview ${id}` }), el('span', null, PRESETS[id].label)))),
    () => (version(), prefs.transit ? note('Lignes aux couleurs du réseau (bus en zoomant). Touchez une station pour les prochains passages.')
      : prefs.satellite ? note('Monde entier en vue large. Photos détaillées en France, en Espagne, en Suisse et aux États-Unis.') : null),
    chips(pref('Relief', 'hillshade'), option('Vue 3D', () => is3d, set3d), pref('Bâtiments en relief', 'buildings3d'), pref('Terre ronde', 'globe'),
      option('Soleil et ombres', shadowsOn, toggleShadows)));
}
