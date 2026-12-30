/** Mode « Transports » : lignes en couleur, arrêts et prochains passages. */
import type { GeoJSONSource, MapMouseEvent } from 'maplibre-gl';
import { h, toast } from '../dom';
import { map, onStyle, styleReady } from '../map';
import { onPrefs, prefs } from '../prefs';
import { distance } from '../geo';
import { exitTitle, fetchExits, type Exit } from '../transit/exits';
import { fetchNetwork, MODE_LABEL, textOn, type BBox, type Line, type Network } from '../transit/lines';
import { fetchDepartures, fetchStops, groupDepartures, waitLabel, type TransitStop } from '../transit/times';
import { actions, badge, button, dialog, heading, infoRow, note, noteWith, row } from './kit';
import { haptic } from './haptics';

const MIN_LINES = 10.5, MIN_BUS = 13.5, MIN_STOPS = 13.5;
// Les sorties de métro : de près, un peu plus tôt en mode Transports.
const exitZoom = () => (prefs.transit ? 15.5 : 16.5);
let exits: Exit[] = [];
let exitsArea: BBox | null = null;
let exitRequest: AbortController | null = null;
let go: (to: { lon: number; lat: number; name: string }) => void = () => {};
let network: Network = { lines: [], segments: [] };
let stops: TransitStop[] = [];
let linesArea: { box: BBox; buses: boolean } | null = null;
let stopsArea: BBox | null = null;
let selected: string | null = null;
let lineRequest: AbortController | null = null;
let stopRequest: AbortController | null = null;
let timer: number | undefined;
let lineChip: HTMLButtonElement | null = null;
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
    map.addLayer({ id: 'gtfs-names', type: 'symbol', source: 'gtfs-stops', minzoom: 14.5,
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-padding': 12, 'text-max-width': 8 },
      paint: { 'text-color': '#0d47a1', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
  }
  hideDoubles(points.features.length > 0, lines.features.length > 0);
  if (map.getLayer('gtfs-lines'))
    map.setPaintProperty('gtfs-lines', 'line-opacity', selected ? ['case', ['==', ['get', 'id'], selected], 1, 0.15] : 0.95);
}

/** Nos arrêts réunis et nos lignes remplacent les points et tracés du fond de carte, pour ne rien montrer deux fois. */
function hideDoubles(stopsShown: boolean, linesShown: boolean) {
  for (const [hidden, ids] of [[stopsShown, ['transit-bus', 'transit-stations']], [linesShown, ['transit-route-casing', 'transit-route-colors']]] as const)
    for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', hidden ? 'none' : 'visible');
}

/** Petit carré bleu portant le numéro de la sortie. */
function exitBadge() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 40 });
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#003ca6';
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(3, 3, 34, 34, 9);
  g.fill();
  g.stroke();
  return g.getImageData(0, 0, 40, 40);
}

function paintExits() {
  if (!styleReady()) return;
  const data = { type: 'FeatureCollection' as const, features: (prefs.transitOnline && map.getZoom() >= exitZoom() ? exits : []).map((x, index) => ({
    type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [x.lon, x.lat] },
    properties: { index, ref: x.ref || '↑', label: x.name } })) };
  const source = map.getSource('exits') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  if (!data.features.length) return;
  const image = exitBadge();
  if (image && !map.hasImage('exit')) map.addImage('exit', image, { pixelRatio: 2 });
  map.addSource('exits', { type: 'geojson', data });
  map.addLayer({ id: 'exits', type: 'symbol', source: 'exits',
    layout: { 'icon-image': 'exit', 'icon-allow-overlap': true, 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true },
    paint: { 'text-color': '#fff' } });
  map.addLayer({ id: 'exit-names', type: 'symbol', source: 'exits', minzoom: 17.5,
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 1], 'text-max-width': 8 },
    paint: { 'text-color': '#003ca6', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
}

const exitSub = (x: Exit, extra?: string) =>
  [x.name, x.wheelchair === true ? 'accessible en fauteuil' : x.wheelchair === false ? 'non accessible en fauteuil' : null, extra].filter(Boolean).join(' · ');
const toExit = (x: Exit) => ({ lon: x.lon, lat: x.lat, name: [exitTitle(x), x.name].filter(Boolean).join(' · ') });

function showExit(x: Exit) {
  const d = dialog(exitTitle(x), note(exitSub(x) || 'Aucun détail connu dans OpenStreetMap.'),
    actions([button('Itinéraire', () => { d.close(); go(toExit(x)); }, { icon: 'directions', variant: 'primary' })]),
    note('Source : OpenStreetMap.'));
}

/** Les sorties à moins de 250 m d'un arrêt, sous ses horaires. */
async function stationExits(stop: TransitStop, into: HTMLElement, close: () => void, signal: AbortSignal) {
  const dy = 250 / 111_320, dx = dy / Math.cos((stop.lat * Math.PI) / 180);
  const at: [number, number] = [stop.lon, stop.lat];
  try {
    const near = (await fetchExits([stop.lon - dx, stop.lat - dy, stop.lon + dx, stop.lat + dy], signal))
      .map((x) => ({ x, m: distance(at, [x.lon, x.lat]) })).filter((n) => n.m <= 250)
      .sort((a, b) => a.x.ref.localeCompare(b.x.ref, 'fr', { numeric: true }) || a.m - b.m);
    if (!near.length) return;
    into.replaceChildren(heading('Sorties'), ...near.map(({ x, m }) =>
      row(badge(x.ref || '↑', '#003ca6', '#ffffff'), exitTitle(x), exitSub(x, `${Math.round(m / 10) * 10} m`), () => { close(); go(toExit(x)); })));
  } catch { /* les horaires restent affichés */ }
}

function showChip() {
  const on = active() && network.lines.length > 0 && map.getZoom() >= MIN_LINES;
  if (!on) { lineChip?.remove(); lineChip = null; return; }
  if (!lineChip) {
    lineChip = h('button', { type: 'button', className: 'transit-chip', onclick: showLines });
    document.body.append(lineChip);
  }
  const one = selected && network.lines.find((l) => l.id === selected);
  lineChip.textContent = one ? `Ligne ${one.ref} · tout revoir` : `${network.lines.length} ligne${network.lines.length > 1 ? 's' : ''} ici`;
}

function showLines() {
  if (selected) { selected = null; paint(); showChip(); return; }
  const pick = (l: Line) => { d.close(); selected = l.id; haptic('tap'); paint(); showChip(); };
  const d = dialog('Lignes dans ce secteur',
    ...network.lines.map((l) => row(badge(l.ref, l.color, textOn(l.color)), l.name, MODE_LABEL[l.mode] ?? l.mode, () => pick(l))),
    map.getZoom() < MIN_BUS ? note('Zoomez pour voir aussi les bus.') : null,
    note('Tracés et couleurs : OpenStreetMap.'));
}

export function showDepartures(stop: TransitStop) {
  const list = h('div', {}, note('Chargement des horaires…', { live: true }));
  const controller = new AbortController();
  const source = noteWith('Horaires : ', h('a', { href: 'https://transitous.org/sources/', target: '_blank', rel: 'noopener', textContent: 'Transitous et les réseaux' }), '.');
  const load = async () => {
    try {
      const departures = await fetchDepartures(stop.id, controller.signal, stop.radius);
      if (!departures.length) return list.replaceChildren(note('Aucun passage prévu connu pour cet arrêt.'));
      list.replaceChildren(...groupDepartures(departures).map((group) => {
        const first = group[0]!;
        const delay = Math.round((first.time.getTime() - first.scheduled.getTime()) / 60_000);
        const status = first.cancelled ? 'supprimé' : !first.realTime ? 'horaire théorique' : delay ? `en direct, ${delay > 0 ? '+' : ''}${delay} min` : 'en direct, à l’heure';
        return infoRow(badge(first.line, first.color, first.textColor), first.headsign, [status, first.track ? `voie ${first.track}` : null].filter(Boolean).join(' · '),
          h('span', { className: 'waits' }, ...group.map((d) => h('span', { textContent: waitLabel(d), className: d.cancelled ? 'cancelled' : d.realTime ? 'live' : '' }))));
      }));
    } catch (e) {
      if (!controller.signal.aborted) list.replaceChildren(note((e as Error).message, { live: true }));
    }
  };
  const ways = h('div', {});
  const d = dialog(stop.name, list, actions([button('Actualiser', () => void load(), { icon: 'history' })]), ways, source);
  void load();
  void stationExits(stop, ways, () => d.close(), controller.signal);
}

/** Arrêt touché sur la carte : ouvre ses horaires et renvoie true. */
export function transitClick(e: MapMouseEvent): boolean {
  if (map.getLayer('exits')) {
    const at = map.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ['exits'] })[0];
    const x = at && exits[at.properties.index as number];
    if (x) { haptic(); showExit(x); return true; }
  }
  if (!active() || !map.getLayer('gtfs-stops')) return false;
  const hit = map.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ['gtfs-stops'] })[0];
  const stop = hit && stops[hit.properties.index as number];
  if (!stop) return false;
  haptic();
  showDepartures(stop);
  return true;
}

async function refreshExits() {
  if (!prefs.transitOnline || !styleReady() || map.getZoom() < exitZoom() || (exitsArea && inside(view(0), exitsArea))) return paintExits();
  exitRequest?.abort();
  exitRequest = new AbortController();
  const box = view(0.5);
  try {
    exits = await fetchExits(box, exitRequest.signal);
    exitsArea = box;
  } catch (e) { fail(e); }
  paintExits();
}

async function refresh() {
  if (Date.now() >= retryAfter) void refreshExits();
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

export function initTransit(onGo: typeof go) {
  go = onGo;
  onStyle(() => { paint(); paintExits(); later(); });
  map.on('moveend', () => { if (prefs.transitOnline) later(); });
  onPrefs((key) => { if (key === 'transit' || key === 'transitOnline') later(); });
}
