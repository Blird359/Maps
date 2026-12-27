import { h } from './dom';
import { BASEMAPS } from './config';
import { OVERLAYS } from './layers';
import { coveredBy, map, overlayState, setBasemap, setHillshade, setOverlay, state } from './map';
import { openPanel } from './panel';

export function showLayers() {
  const chips = BASEMAPS.map((b) => h('button', {
    textContent: b.label, 'aria-pressed': String(state.basemap === b.id),
    onclick: () => { setBasemap(b.id); chips.forEach((c, i) => c.setAttribute('aria-pressed', String(BASEMAPS[i]!.id === b.id))); },
  }));

  const statuses: (() => void)[] = [];
  const rows = OVERLAYS.map((def) => {
    const s = overlayState(def.id);
    const check = h('input', { type: 'checkbox', checked: s.on });
    const note = h('span', { className: 'muted' });
    const range = h('input', { type: 'range', min: '0.1', max: '1', step: '0.05', value: String(s.opacity),
      'aria-label': `Opacité : ${def.label}` });
    const update = () => {
      note.textContent = coveredBy(def.id) ? '' : s.on ? 'En attente : hors de la zone couverte' : 'Hors de la zone couverte';
      range.hidden = !s.on;
    };
    check.onchange = () => { setOverlay(def.id, { on: check.checked }); update(); };
    range.oninput = () => setOverlay(def.id, { opacity: Number(range.value) });
    statuses.push(update);
    update();
    return h('li', {}, h('label', { className: 'option' }, check, h('span', { textContent: def.label })), note, range);
  });

  const relief = h('input', { type: 'checkbox', checked: state.hillshade, onchange: () => setHillshade(relief.checked) });
  const refresh = () => statuses.forEach((fn) => fn());
  map.on('moveend', refresh);
  openPanel('Fonds et couches', [
    h('h3', { textContent: 'Fond de carte' }), h('div', { className: 'row' }, ...chips),
    h('h3', { textContent: 'Couches' }), h('ul', { className: 'list' }, ...rows,
      h('li', {}, h('label', { className: 'option' }, relief, h('span', { textContent: 'Ombrage du relief' })))),
  ], () => map.off('moveend', refresh));
}
