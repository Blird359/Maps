/** Mode « Transports » : lignes en couleur, arrêts et prochains passages. */
import type { GeoJSONSource, MapMouseEvent } from 'maplibre-gl';
import { h, toast } from '../dom';
import { map, onStyle, styleReady } from '../map';
import { onPrefs, prefs } from '../prefs';
import { fetchNetwork, MODE_LABEL, textOn, type BBox, type Line, type Network } from '../transit/lines';
import { fetchDepartures, fetchStops, groupDepartures, waitLabel, type TransitStop } from '../transit/times';
import { button, dialog, row } from './kit';
import { haptic } from './haptics';

const MIN_LINES = 10.5, MIN_BUS = 13.5, MIN_STOPS = 13.5;
let network: Network = { lines: [], segments: [] };
let stops: TransitStop[] = [];
let linesArea: { box: BBox; buses: boolean } | null = null;
let stopsArea: BBox | null = null;
let selected: string | null = null;
let lineRequest: AbortController | null = null;
let stopRequest: AbortController | null = null;
let timer: number | undefined;
let chip: HTMLButtonElement | null = null;
let lastError = 0;
let retryAfter = 0; // après un échec, on ne relance pas les serveurs à chaque geste

const active = () => prefs.transit && prefs.transitOnline;
const inside = (a: BBox, b: BBox) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
function view(margin: number): BBox {
  const b = map.getBounds();
  const x = (b.getEast() - b.getWest()) * margin, y = (b.getNorth() - b.getSouth()) * margin;
  return [b.getWest() - x, b.getSouth() - y, b.getEast() + x, b.getNorth() + y];
}
const fail = (e: unknown) => {
  if ((e as Error).name === 'AbortError') return;
  retryAfter = Date.now() + 30_000;
  if (Date.now() - lastError < 30_000) return;
  lastError = Date.now();
  toast((e as Error).message, 5000);
};

function paint() {
  if (!styleReady()) return;
  const lines = { type: 'FeatureCollection' as const, features: (active() ? network.segments : []).map((s) => ({
    type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: s.coords },
    properties: { id: s.line.id, ref: s.line.ref, color: s.line.color, offset: s.offset, bus: s.line.mode === 'bus' || s.line.mode === 'trolleybus' } })) };
  const points = { type: 'FeatureCollection' as const, features: (active() && map.getZoom() >= MIN_STOPS ? stops : []).map((s, index) => ({
    type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] }, properties: { index, name: s.name } })) };
  const source = map.getSource('gtfs-lines') as GeoJSONSource | undefined;
  if (source) {
    source.setData(lines);
    (map.getSource('gtfs-stops') as GeoJSONSource).setData(points);
  } else if (active()) {
    map.addSource('gtfs-lines', { type: 'geojson', data: lines });
    map.addSource('gtfs-stops', { type: 'geojson', data: points });
    const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
    const width = ['interpolate', ['linear'], ['zoom'], 10, ['case', ['get', 'bus'], 1, 2.5], 16, ['case', ['get', 'bus'], 3, 6]] as never;
    const offset = ['interpolate', ['linear'], ['zoom'], 10, ['*', ['get', 'offset'], 2.5], 16, ['*', ['get', 'offset'], 6]] as never;
    const before = map.getLayer('road-name') ? 'road-name' : undefined;
    map.addLayer({ id: 'gtfs-lines', type: 'line', source: 'gtfs-lines', layout,
      paint: { 'line-color': ['get', 'color'], 'line-width': width, 'line-offset': offset } }, before);
    map.addLayer({ id: 'gtfs-refs', type: 'symbol', source: 'gtfs-lines', minzoom: 13,
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 280, 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 11 },
      paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#fff', 'text-halo-width': 2 } });
    map.addLayer({ id: 'gtfs-stops', type: 'circle', source: 'gtfs-stops',
      paint: { 'circle-color': '#fff', 'circle-stroke-color': '#1f2329', 'circle-stroke-width': 2,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 13.5, 3.5, 17, 7] } });
  }
  if (map.getLayer('gtfs-lines'))
    map.setPaintProperty('gtfs-lines', 'line-opacity', selected ? ['case', ['==', ['get', 'id'], selected], 1, 0.15] : 0.95);
}

function showChip() {
  const on = active() && network.lines.length > 0 && map.getZoom() >= MIN_LINES;
  if (!on) { chip?.remove(); chip = null; return; }
  if (!chip) {
    chip = h('button', { type: 'button', className: 'transit-chip', onclick: showLines });
    document.body.append(chip);
  }
  const one = selected && network.lines.find((l) => l.id === selected);
  chip.textContent = one ? `Ligne ${one.ref} · tout revoir` : `${network.lines.length} ligne${network.lines.length > 1 ? 's' : ''} ici`;
}

const badge = (ref: string, color: string, text = textOn(color)) => {
  const el = h('span', { className: 'line-badge', textContent: ref });
  el.style.background = color;
  el.style.color = text;
  return el;
};

function showLines() {
  if (selected) { selected = null; paint(); showChip(); return; }
  const pick = (l: Line) => { d.close(); selected = l.id; haptic('tap'); paint(); showChip(); };
  const d = dialog('Lignes dans ce secteur',
    ...network.lines.map((l) => h('button', { type: 'button', className: 'row transit-row', onclick: () => pick(l) },
      badge(l.ref, l.color), h('span', { className: 'row-text' }, h('span', { className: 'row-title', textContent: l.name }),
        h('span', { className: 'muted', textContent: MODE_LABEL[l.mode] ?? l.mode })))),
    map.getZoom() < MIN_BUS ? h('p', { className: 'muted pad', textContent: 'Zoomez pour voir aussi les bus.' }) : null,
    h('p', { className: 'muted pad', textContent: 'Tracés et couleurs : OpenStreetMap.' }));
}

export function showDepartures(stop: TransitStop) {
  const list = h('div', {}, h('p', { className: 'muted pad', role: 'status', textContent: 'Chargement des horaires…' }));
  const controller = new AbortController();
  const source = h('p', { className: 'muted pad' }, 'Horaires : ',
    h('a', { href: 'https://transitous.org/sources/', target: '_blank', rel: 'noopener', textContent: 'Transitous et les réseaux' }), '.');
  const load = async () => {
    try {
      const departures = await fetchDepartures(stop.id, controller.signal);
      if (!departures.length) return list.replaceChildren(h('p', { className: 'muted pad', textContent: 'Aucun passage prévu connu pour cet arrêt.' }));
      list.replaceChildren(...groupDepartures(departures).map((group) => {
        const first = group[0]!;
        const delay = Math.round((first.time.getTime() - first.scheduled.getTime()) / 60_000);
        const status = first.cancelled ? 'supprimé' : !first.realTime ? 'horaire théorique' : delay ? `en direct, ${delay > 0 ? '+' : ''}${delay} min` : 'en direct, à l’heure';
        return h('div', { className: 'row transit-row' }, badge(first.line, first.color, first.textColor),
          h('span', { className: 'row-text' }, h('span', { className: 'row-title', textContent: first.headsign }),
            h('span', { className: 'muted', textContent: [status, first.track ? `voie ${first.track}` : null].filter(Boolean).join(' · ') })),
          h('span', { className: 'waits' }, ...group.map((d) => h('span', { textContent: waitLabel(d), className: d.cancelled ? 'cancelled' : d.realTime ? 'live' : '' }))));
      }));
    } catch (e) {
      if (!controller.signal.aborted) list.replaceChildren(h('p', { className: 'muted pad', role: 'status', textContent: (e as Error).message }));
    }
  };
  dialog(stop.name, list, h('div', { className: 'chips' }, button('Actualiser', () => void load(), { icon: 'history' })), source);
  void load();
}

/** Arrêt touché sur la carte : ouvre ses horaires et renvoie true. */
export function transitClick(e: MapMouseEvent): boolean {
  if (!active() || !map.getLayer('gtfs-stops')) return false;
  const hit = map.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ['gtfs-stops'] })[0];
  const stop = hit && stops[hit.properties.index as number];
  if (!stop) return false;
  haptic();
  showDepartures(stop);
  return true;
}

async function refresh() {
  if (!active() || !styleReady()) { paint(); return showChip(); }
  if (Date.now() < retryAfter) return;
  const zoom = map.getZoom();
  if (zoom >= MIN_LINES) {
    const buses = zoom >= MIN_BUS;
    if (!linesArea || linesArea.buses !== buses || !inside(view(0), linesArea.box)) {
      lineRequest?.abort();
      lineRequest = new AbortController();
      const box = view(0.3);
      try {
        network = await fetchNetwork(box, buses, lineRequest.signal);
        linesArea = { box, buses };
        if (!network.lines.some((l) => l.id === selected)) selected = null;
      } catch (e) { fail(e); }
    }
  }
  if (zoom >= MIN_STOPS && (!stopsArea || !inside(view(0), stopsArea))) {
    stopRequest?.abort();
    stopRequest = new AbortController();
    const box = view(0.3);
    try {
      stops = await fetchStops(box, stopRequest.signal);
      stopsArea = box;
    } catch (e) { fail(e); }
  }
  paint();
  showChip();
}
const later = () => { clearTimeout(timer); timer = window.setTimeout(() => void refresh(), 600); };

export function initTransit() {
  onStyle(() => { paint(); later(); });
  map.on('moveend', () => { if (active()) later(); });
  onPrefs((key) => { if (key === 'transit' || key === 'transitOnline') later(); });
}
