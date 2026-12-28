/** Zones hors ligne : on dessine un rectangle avec le doigt, puis on télécharge. */
import type { GeoJSONSource } from 'maplibre-gl';
import { $, h, toast } from '../dom';
import { map, onStyle, set3d, is3d } from '../map';
import { deletePack, downloadPack, listPacks, updatePack, type Pack } from '../offline-packs';
import { downloadZone, evictZone } from '../offline-route';
import { deleteZone } from '../store';
import { estimate, type BBox } from '../tiles';
import { button, iconButton, row, toggle } from './kit';
import { openSheet, closeSheet, sheetPadding } from './sheet';
import { back, current, push } from './nav-stack';
import { haptic } from './haptics';
import { prefs } from '../prefs';
import { fetchTrails } from '../hike/trails';
import { dropTrails, keepTrails } from '../hike/store';

type Rect = { x1: number; y1: number; x2: number; y2: number };
const mb = (bytes: number) => bytes < 1048576 ? 'moins de 1 Mo' : `${(bytes / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
const ring = ([w, s, e, n]: BBox) => [[w, s], [e, s], [e, n], [w, n], [w, s]];

function outline() {
  const source = map.getSource('packs') as GeoJSONSource | undefined;
  source?.setData({ type: 'FeatureCollection', features: current() !== 'offline' ? [] : listPacks().map((p) => ({
    type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: ring(p.bbox) } })) });
}

function list() {
  const packs = listPacks();
  const remove = async (p: Pack) => {
    if (!confirm(`Supprimer « ${p.name} » ?`)) return;
    await deletePack(p.id);
    dropTrails(p.id);
    if (p.zoneId) { await deleteZone(p.zoneId); evictZone(p.zoneId); }
    list();
  };
  outline();
  openSheet([
    button('Sélectionner une zone', draw, { icon: 'box', kind: 'primary wide' }),
    ...(packs.length ? packs.map((p) => row('map', p.name, `${mb(p.bytes)} · ${new Date(p.createdAt).toLocaleDateString('fr-FR')}${p.zoneId ? ' · itinéraires inclus' : ''}`,
      () => map.fitBounds([[p.bbox[0], p.bbox[1]], [p.bbox[2], p.bbox[3]]], { padding: sheetPadding() }),
      iconButton('trash', `Supprimer ${p.name}`, () => void remove(p))))
      : [h('p', { className: 'muted pad', textContent: 'Aucune zone. Dessinez un rectangle sur la carte pour la consulter sans connexion.' })]),
  ], { snap: 'half', header: h('div', { className: 'place-head' }, h('h2', { textContent: 'Cartes hors ligne' }), iconButton('close', 'Fermer', back, 'round')) });
}

function draw() {
  const layer = $('draw');
  let rect: Rect | null = null;
  let withRoutes = false;
  let controller: AbortController | null = null;
  let busy = false;

  const box = h('div', { className: 'draw-box', hidden: true },
    ...['tl', 'tr', 'bl', 'br'].map((c) => h('span', { className: `corner ${c}`, 'data-corner': c })));
  const surface = h('div', { className: 'draw-surface' }, box);
  const panel = h('div', { className: 'draw-panel' });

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

  const describe = () => {
    const valid = rect && Math.abs(rect.x2 - rect.x1) > 30 && Math.abs(rect.y2 - rect.y1) > 30;
    if (!valid) {
      panel.replaceChildren(h('p', { textContent: 'Dessinez un rectangle avec le doigt sur la zone à garder.' }),
        h('div', { className: 'chips' }, button('Annuler', back)));
      return;
    }
    const e = estimate(bbox());
    const download = button('Télécharger', () => void run(), { icon: 'download', kind: 'primary' });
    download.disabled = !e.ok;
    panel.replaceChildren(
      h('p', { role: 'status', textContent: e.ok ? `Environ ${mb(e.bytes)}, relief et sentiers compris` : 'Zone trop grande : réduisez le rectangle (50 Mo maximum).' }),
      toggle('Inclure les itinéraires', withRoutes, (v) => (withRoutes = v), 'Pour calculer un trajet sans connexion (petites zones).'),
      h('div', { className: 'chips' }, button('Annuler', back), button('Redessiner', () => { rect = null; paint(); describe(); }), download));
  };

  const run = async () => {
    const area = bbox();
    busy = true;
    controller = new AbortController();
    const bar = h('progress', { max: 1, value: 0 });
    panel.replaceChildren(h('p', { role: 'status', textContent: 'Téléchargement de la carte…' }), bar,
      h('div', { className: 'chips' }, button('Annuler', () => { controller!.abort(); back(); })));
    try {
      const pack = await downloadPack(area, `Zone ${listPacks().length + 1}`, (done, total) => (bar.value = done / total), controller.signal);
      if (prefs.trailSearch) {
        try {
          if (!keepTrails(pack.id, await fetchTrails(area, controller.signal))) toast('Pas assez de place pour garder les sentiers.', 6000);
        } catch (e) { toast(`Carte enregistrée, mais sans les sentiers : ${(e as Error).message}`, 7000); }
      }
      if (withRoutes) {
        try {
          const zone = await downloadZone(area, pack.name);
          updatePack(pack.id, { zoneId: zone.id });
        } catch (e) { toast(`Carte enregistrée, mais sans itinéraires : ${(e as Error).message}`, 7000); }
      }
      haptic('success');
      toast('Zone disponible hors ligne.');
      back();
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      toast((e as Error).message, 7000);
      describe();
    } finally { busy = false; }
  };

  // Tracé : un glissé crée le rectangle, les coins le redimensionnent, l'intérieur le déplace.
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

  push({
    name: 'draw',
    show: () => {
      closeSheet();
      if (is3d) set3d(false, false);
      map.jumpTo({ pitch: 0, bearing: 0 });
      layer.replaceChildren(surface, panel);
      layer.hidden = false;
      describe();
    },
    hide: () => { controller?.abort(); layer.hidden = true; layer.replaceChildren(); },
  });
}

export function initOffline() {
  onStyle(() => {
    map.addSource('packs', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'packs', type: 'line', source: 'packs', paint: { 'line-color': '#1a73e8', 'line-width': 2.5, 'line-dasharray': [2, 1] } });
    outline();
  });
}

export const showOffline = () => push({ name: 'offline', show: list, hide: () => setTimeout(outline) });
