/** Zones hors ligne : on dessine un rectangle avec le doigt, puis on télécharge. */
import type { GeoJSONSource } from 'maplibre-gl';
import { el, mount } from '../fw/dom';
import { onCleanup, signal } from '../fw/signal';
import { map, onStyle, set3d, is3d, styleReady } from '../map';
import { deletePack, downloadPack, listPacks, updatePack, type Pack } from '../offline-packs';
import { downloadZone, evictZone } from '../offline-route';
import { deleteZone } from '../store';
import { estimate, type BBox } from '../tiles';
import { fetchTrails } from '../hike/trails';
import { dropTrails, keepTrails } from '../hike/store';
import { prefs } from '../prefs';
import { mapPadding } from '../padding';
import { actions, button, iconButton, note, row, status, toggle } from './ui';
import { go, router } from './nav';
import { toast } from '../dom';
import { haptic } from '../haptics';

type Rect = { x1: number; y1: number; x2: number; y2: number };
const mb = (bytes: number) => bytes < 1048576 ? 'moins de 1 Mo' : `${(bytes / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
const ring = ([w, s, e, n]: BBox) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
let visible = false;
const version = signal(0);

function outline() {
  if (!styleReady()) return;
  (map.getSource('packs') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: !visible ? [] : listPacks().map((p) => ({
    type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: ring(p.bbox) } })) });
}

async function remove(p: Pack) {
  if (!confirm(`Supprimer « ${p.name} » ?`)) return;
  await deletePack(p.id);
  dropTrails(p.id);
  if (p.zoneId) { await deleteZone(p.zoneId); evictZone(p.zoneId); }
  version.update((v) => v + 1);
  outline();
}

export function showOffline() {
  go({ name: 'offline', view: () => {
    visible = true;
    outline();
    onCleanup(() => { visible = false; outline(); });
    return {
      title: 'Cartes hors ligne', snap: 'half',
      body: [
        button('Sélectionner une zone', drawZone, { icon: 'box', kind: 'primary', wide: true }),
        () => {
          version();
          const packs = listPacks();
          return packs.length ? packs.map((p) => row('map', p.name,
            `${mb(p.bytes)} · ${new Date(p.createdAt).toLocaleDateString('fr-FR')}${p.zoneId ? ' · itinéraires inclus' : ''}`,
            () => map.fitBounds([[p.bbox[0], p.bbox[1]], [p.bbox[2], p.bbox[3]]], { padding: mapPadding() }),
            iconButton('trash', `Supprimer ${p.name}`, () => void remove(p))))
            : note('Aucune zone. Dessinez un rectangle sur la carte pour la consulter sans connexion.');
        },
      ],
    };
  } });
}

function drawZone() {
  go({ name: 'draw', view: () => {
    let rect: Rect | null = null;
    let withRoutes = true;
    let controller: AbortController | null = null;
    let busy = false;

    const box = el('div', { class: 'draw-box', hidden: true },
      ['tl', 'tr', 'bl', 'br'].map((c) => el('span', { class: `corner ${c}`, 'data-corner': c })));
    const surface = el('div', { class: 'draw-surface' }, box);
    const panel = el('div', { class: 'draw-panel' });

    const bbox = (): BBox => {
      const r = rect!;
      const a = map.unproject([Math.min(r.x1, r.x2), Math.min(r.y1, r.y2)]);
      const b = map.unproject([Math.max(r.x1, r.x2), Math.max(r.y1, r.y2)]);
      return [a.lng, b.lat, b.lng, a.lat];
    };
    const paint = () => {
      box.hidden = !rect;
      if (rect) Object.assign(box.style, { left: `${Math.min(rect.x1, rect.x2)}px`, top: `${Math.min(rect.y1, rect.y2)}px`,
        width: `${Math.abs(rect.x2 - rect.x1)}px`, height: `${Math.abs(rect.y2 - rect.y1)}px` });
    };
    const cancel = () => router.back();

    const describe = () => {
      const valid = rect && Math.abs(rect.x2 - rect.x1) > 30 && Math.abs(rect.y2 - rect.y1) > 30;
      if (!valid) return mount(panel, el('p', null, 'Dessinez un rectangle avec le doigt sur la zone à garder.'), actions(button('Annuler', cancel)));
      const e = estimate(bbox());
      mount(panel,
        status(e.ok ? `Environ ${mb(e.bytes)}, relief et sentiers compris` : 'Zone trop grande : réduisez le rectangle (50 Mo maximum).'),
        toggle('Inclure les itinéraires', withRoutes, (v) => (withRoutes = v), 'Pour calculer un trajet sans connexion (petites zones).'),
        actions(button('Annuler', cancel), button('Redessiner', () => { rect = null; paint(); describe(); }),
          button('Télécharger', () => void run(), { icon: 'download', kind: 'primary', props: { disabled: !e.ok } })));
    };

    const run = async () => {
      const area = bbox();
      busy = true;
      controller = new AbortController();
      const { signal: abort } = controller;
      const bar = el('progress', { max: 1, value: 0 });
      mount(panel, status('Téléchargement de la carte…'), bar, actions(button('Annuler', cancel)));
      try {
        const pack = await downloadPack(area, `Zone ${listPacks().length + 1}`, (done, total) => (bar.value = done / total), abort);
        if (prefs.trailSearch) {
          try {
            if (!keepTrails(pack.id, await fetchTrails(area, abort))) toast('Pas assez de place pour garder les sentiers.', 6000);
          } catch (e) { toast(`Carte enregistrée, mais sans les sentiers : ${(e as Error).message}`, 7000); }
        }
        if (withRoutes && !abort.aborted) {
          try { updatePack(pack.id, { zoneId: (await downloadZone(area, pack.name)).id }); }
          catch (e) { toast(`Carte enregistrée, mais sans itinéraires : ${(e as Error).message}`, 7000); }
        }
        version.update((v) => v + 1);
        haptic('success');
        toast('Zone disponible hors ligne.');
        // L'écran a pu être quitté pendant le téléchargement : ne pas reculer deux fois.
        if (router.name() === 'draw') router.back();
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        toast((e as Error).message, 7000);
        describe();
      } finally { busy = false; }
    };

    // Un glissé crée le rectangle, les coins le redimensionnent, l'intérieur le déplace.
    let drag: { kind: string; x: number; y: number; start: Rect } | null = null;
    const at = (e: PointerEvent) => { const b = surface.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    surface.onpointerdown = (e) => {
      if (busy) return;
      const p = at(e);
      const corner = (e.target as HTMLElement).dataset.corner;
      if (rect && corner) {
        const left = Math.min(rect.x1, rect.x2), right = Math.max(rect.x1, rect.x2);
        const top = Math.min(rect.y1, rect.y2), bottom = Math.max(rect.y1, rect.y2);
        drag = { kind: 'resize', ...p, start: { x1: corner.includes('l') ? right : left, y1: corner.includes('t') ? bottom : top, x2: p.x, y2: p.y } };
      } else if (rect && e.target === box) drag = { kind: 'move', ...p, start: { ...rect } };
      else drag = { kind: 'resize', ...p, start: { x1: p.x, y1: p.y, x2: p.x, y2: p.y } };
      surface.setPointerCapture(e.pointerId);
      haptic('tap');
    };
    surface.onpointermove = (e) => {
      if (!drag) return;
      const p = at(e), s = drag.start;
      rect = drag.kind === 'move'
        ? { x1: s.x1 + p.x - drag.x, y1: s.y1 + p.y - drag.y, x2: s.x2 + p.x - drag.x, y2: s.y2 + p.y - drag.y }
        : { x1: s.x1, y1: s.y1, x2: p.x, y2: p.y };
      paint();
    };
    surface.onpointerup = surface.onpointercancel = () => { if (drag) { drag = null; haptic('snap'); describe(); } };

    if (is3d) set3d(false, false);
    map.jumpTo({ pitch: 0, bearing: 0 });
    describe();
    onCleanup(() => controller?.abort());
    return { overlay: el('div', { class: 'draw' }, surface, panel) };
  } });
}

export function initOffline() {
  onStyle(() => {
    if (!map.getSource('packs')) {
      map.addSource('packs', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'packs', type: 'line', source: 'packs', paint: { 'line-color': '#1a73e8', 'line-width': 2.5, 'line-dasharray': [2, 1] } });
    }
    outline();
  });
}
