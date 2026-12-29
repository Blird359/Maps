/** Choix du fond de carte : trois préréglages, ou « Manuel » pour tout régler. */
import { h } from '../dom';
import { is3d, set3d } from '../map';
import { prefs, setPref, type Prefs } from '../prefs';
import { dialog, segmented } from './kit';
import { shadowsOn, toggleShadows } from './shadows';
import { haptic } from './haptics';

export type Preset = 'explorer' | 'satellite' | 'transports';
export const PRESETS: Record<Preset, { label: string; set: Pick<Prefs, 'satellite' | 'transit' | 'hillshade'> }> = {
  explorer: { label: 'Explorer', set: { satellite: false, transit: false, hillshade: false } },
  satellite: { label: 'Satellite', set: { satellite: true, transit: false, hillshade: false } },
  transports: { label: 'Transports', set: { satellite: false, transit: true, hillshade: false } },
};

/** Préréglage correspondant aux réglages actuels, ou « manuel » s'ils n'en suivent aucun. */
export const presetOf = (p: Pick<Prefs, 'satellite' | 'transit' | 'hillshade'>): Preset | 'manuel' =>
  (Object.keys(PRESETS) as Preset[]).find((id) => Object.entries(PRESETS[id].set).every(([k, v]) => p[k as keyof typeof p] === v)) ?? 'manuel';


export function showLayers() {
  let manual = presetOf(prefs) === 'manuel';
  const content = h('div', {});

  const card = (id: Preset | 'manuel', label: string, active: boolean, onClick: () => void) =>
    h('button', { type: 'button', className: 'preset', 'aria-pressed': String(active), onclick: () => { haptic('tap'); onClick(); render(); } },
      h('span', { className: `preview ${id}` }), h('span', { textContent: label }));

  const tile = (label: string, on: boolean, change: (v: boolean) => void) =>
    h('button', { type: 'button', className: 'chip', textContent: label, 'aria-pressed': String(on),
      onclick: () => { haptic('tap'); change(!on); render(); } });

  const pref = (label: string, key: 'satellite' | 'transit' | 'hillshade' | 'buildings3d' | 'globe') =>
    tile(label, prefs[key], (v) => setPref(key, v));

  const render = () => {
    const active = manual ? 'manuel' : presetOf(prefs);
    content.replaceChildren(
      h('div', { className: 'presets' },
        ...(Object.keys(PRESETS) as Preset[]).map((id) => card(id, PRESETS[id].label, active === id, () => {
          manual = false;
          for (const [k, v] of Object.entries(PRESETS[id].set)) setPref(k as keyof Prefs, v);
        })),
        card('manuel', 'Manuel', active === 'manuel', () => { manual = true; })),
      ...(active === 'satellite' ? [h('p', { className: 'muted pad', textContent: 'Monde entier en vue large. Photos détaillées en France, en Espagne, en Suisse et aux États-Unis ; ailleurs, la carte reprend quand on s’approche.' })] : []),
      ...(active === 'transports' ? [h('p', { className: 'muted pad', textContent: 'Trains, métro et tramway avec la couleur OpenStreetMap lorsqu’elle est renseignée ; arrêts de bus de près. Pas encore d’horaires ni de temps réel.' })] : []),
      ...(manual || active === 'manuel' ? [
        h('div', { className: 'chips tiles' },
          pref('Satellite', 'satellite'), pref('Transports', 'transit'), pref('Relief', 'hillshade'),
          tile('Vue 3D', is3d, (v) => set3d(v)), pref('Bâtiments en relief', 'buildings3d'), pref('Terre ronde', 'globe'),
          tile('Soleil et ombres', shadowsOn(), toggleShadows)),
        segmented('Couleurs', [['auto', 'Auto'], ['vif', 'Vif'], ['doux', 'Doux'], ['sombre', 'Sombre'], ['contraste', 'Contraste']], prefs.mapStyle, (v) => setPref('mapStyle', v)),
        segmented('Lieux affichés', [['aucun', 'Aucun'], ['peu', 'Peu'], ['beaucoup', 'Beaucoup']], prefs.poi, (v) => setPref('poi', v)),
      ] : []));
  };
  render();
  dialog('Type de carte', content);
}
