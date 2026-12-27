import { h, toast } from './dom';
import { BASEMAPS } from './config';
import { OVERLAYS } from './layers';
import { coveredBy, map, overlayState, setBasemap, setHillshade, setOverlay, state } from './map';
import { openPanel } from './panel';
import { deleteZone, listZones, type ZoneData } from './store';
import { downloadZone, evictZone } from './offline-route';
import { icon } from './ui-icons';

export async function showLayers() {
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

  let zones: ZoneData[] = [];
  try { zones = await listZones(); } catch { /* stockage indisponible */ }
  const download = h('button', { className: 'primary' }, icon('download'), h('span', { textContent: 'Télécharger la zone affichée' }));
  let busy = false;
  download.onclick = async () => {
    if (busy) return;
    busy = true;
    download.disabled = true;
    toast('Téléchargement de la zone (connexion requise)…');
    const b = map.getBounds();
    try {
      const zone = await downloadZone([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], `Zone ${zones.length + 1}`);
      zones.push(zone);
      toast(`${zone.ways.length} routes téléchargées. Itinéraires hors connexion disponibles.`, 6000);
      await showLayers();
    } catch (e) {
      toast((e as Error).message, 6000);
    } finally {
      busy = false;
      download.disabled = false;
    }
  };
  const zoneItems = zones.map((z) => h('li', {},
    h('div', { className: 'option' },
      h('span', { textContent: `${z.name} · ${z.ways.length} routes` }),
      h('button', { className: 'danger', onclick: async () => {
        await deleteZone(z.id);
        evictZone(z.id);
        await showLayers();
      } }, icon('trash'), h('span', { textContent: 'Supprimer' })),
    ),
  ));

  map.on('moveend', refresh);
  openPanel('Fonds et couches', [
    h('h3', { textContent: 'Fond de carte' }), h('div', { className: 'row' }, ...chips),
    h('h3', { textContent: 'Couches' }), h('ul', { className: 'list' }, ...rows,
      h('li', {}, h('label', { className: 'option' }, relief, h('span', { textContent: 'Ombrage du relief' })))),
    h('h3', { textContent: 'Hors connexion' }),
    h('div', { className: 'row' }, download),
    zones.length
      ? h('ul', { className: 'list' }, ...zoneItems)
      : h('p', { className: 'muted', textContent: 'Aucune zone téléchargée. Téléchargez la vue actuelle pour des itinéraires sans connexion.' }),
  ], () => map.off('moveend', refresh));
}
