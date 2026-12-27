import type { GeoJSONSource } from 'maplibre-gl';
import { $, h, settings, toast } from './dom';
import { map, onStyle, set3d, state } from './map';
import { closePanel, openPanel } from './panel';
import { follow, keepAwake, lastFix, onFix, startWatching, type Fix } from './location';
import { fetchRoute, formatDistance, formatDuration, MODES, valhallaUrl, type LonLat, type Mode, type Route } from './routing';
import { createTracker } from './guidance';
import { DEFAULT_VALHALLA_URL } from './config';
import { fit } from './places';
import type { Place } from './ui-place';

let route: Route | null = null;
let controller: AbortController | null = null;
let was3d = false;
let onceFix: ((f: Fix) => void) | null = null;
let departure: Place | null = null; // départ choisi à la main ; sinon la position actuelle

export function setDeparture(place: Place) {
  departure = place;
  toast(`Départ : ${place.name}. Choisissez maintenant une destination.`);
}
let session: { destination: Place; mode: Mode; track: ReturnType<typeof createTracker>; offCount: number; rerouting: boolean; lastReroute: number } | null = null;

function draw() {
  const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route?.coords ?? [] } };
  const source = map.getSource('route') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  if (!route) return;
  map.addSource('route', { type: 'geojson', data });
  const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout, paint: { 'line-color': '#fff', 'line-width': 10 } });
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout, paint: { 'line-color': '#1667d9', 'line-width': 6 } });
}

function clearRoute() {
  onceFix = null;
  controller?.abort();
  route = null;
  if (map.getSource('route')) draw();
}

export function showDirections(destination: Place) {
  const origin = departure;
  let mode = settings.get<Mode>('mode', 'pedestrian');
  let from: LonLat | null = origin;
  const summary = h('p', { role: 'status', textContent: 'Recherche de votre position…' });
  const start = h('button', { className: 'primary', textContent: 'Démarrer', hidden: true, onclick: () => startGuidance(destination, mode) });
  const chips = MODES.map((m) => h('button', { textContent: m.label, 'aria-pressed': String(m.id === mode), onclick: () => {
    mode = m.id;
    settings.set('mode', mode);
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String(MODES[i]!.id === mode)));
    void compute();
  } }));
  const server = h('input', { type: 'url', value: settings.get('valhalla', ''), placeholder: DEFAULT_VALHALLA_URL, 'aria-label': 'Adresse du serveur Valhalla' });
  server.onchange = () => {
    const value = server.value.trim();
    if (value && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(value)) return toast('L’adresse doit commencer par https://');
    settings.set('valhalla', value);
    void compute();
  };

  const compute = async () => {
    if (!from) return;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    start.hidden = true;
    summary.textContent = 'Calcul de l’itinéraire…';
    try {
      const result = await fetchRoute(from, destination, mode, signal);
      if (signal.aborted) return;
      route = result;
      draw();
      summary.textContent = `${formatDuration(result.seconds)} · ${formatDistance(result.meters)}`;
      start.hidden = !!origin;
      fit([{ type: 'Feature', properties: { name: '' }, geometry: { type: 'LineString', coordinates: result.coords } }]);
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        summary.textContent = navigator.onLine ? (e as Error).message : 'Itinéraires indisponibles hors connexion.';
    }
  };

  openPanel(`Vers ${destination.name}`, [
    origin && h('div', { className: 'row' }, h('span', { className: 'muted', textContent: `Départ : ${origin.name} (aperçu sans guidage)` }),
      h('button', { textContent: 'Partir de ma position', onclick: () => { departure = null; showDirections(destination); } })),
    h('div', { className: 'row' }, ...chips), summary, h('div', { className: 'row' }, start),
    h('details', {}, h('summary', { className: 'muted', textContent: 'Serveur d’itinéraires' }), server,
      h('p', { className: 'muted', textContent: `Actuel : ${new URL(valhallaUrl()).host}. Il reçoit le départ et l’arrivée. Le serveur public FOSSGIS est réservé aux essais. Calcul Valhalla, données © OpenStreetMap.` })),
  ], clearRoute);

  if (from) return void compute();
  if (!startWatching()) { summary.textContent = 'Position indisponible : touchez un lieu puis « Partir d’ici ».'; return; }
  const begin = (fix: Fix) => { if (!from) { from = fix; void compute(); } };
  if (lastFix) begin(lastFix);
  else {
    onceFix = begin;
    setTimeout(() => { if (!from) summary.textContent = 'Position toujours introuvable. Vérifiez l’autorisation de localisation.'; }, 15_000);
  }
}



function startGuidance(destination: Place, mode: Mode) {
  if (!route) return;
  session = { destination, mode, track: createTracker(route), offCount: 0, rerouting: false, lastReroute: 0 };
  const kept = route;
  closePanel();        // efface l'aperçu…
  route = kept;        // …puis garde le tracé pendant le guidage
  draw();
  $('sheet').hidden = true;
  document.body.classList.add('guiding');
  was3d = state.is3d;
  $('guide').hidden = false;
  if (!state.is3d) { set3d(true); syncButton3d(); }
  follow('compass');
  void keepAwake('guidage', true);
  if (lastFix) update(lastFix);
}

const syncButton3d = () => {
  $('btn-3d').textContent = state.is3d ? '2D' : '3D';
  $('btn-3d').setAttribute('aria-pressed', String(state.is3d));
};

function stopGuidance() {
  session = null;
  clearRoute();
  $('guide').hidden = true;
  $('sheet').hidden = false;
  document.body.classList.remove('guiding');
  void keepAwake('guidage', false);
  set3d(was3d);
  syncButton3d();
}

function renderGuide(main: string, instruction: string, info: string) {
  $('guide').replaceChildren(
    h('div', { className: 'dist', textContent: main }),
    h('div', { className: 'instr', textContent: instruction }),
    h('div', { className: 'row' },
      h('span', { className: 'muted', textContent: info }),
      h('span', {},
        h('button', { textContent: 'Recentrer', onclick: () => follow('compass') }), ' ',
        h('button', { className: 'danger', textContent: 'Quitter', onclick: stopGuidance }))),
  );
}

function update(fix: Fix) {
  const s = session;
  if (!s) return;
  const p = s.track([fix.lon, fix.lat]);
  if (p.arrived) {
    renderGuide('Arrivé', s.destination.name, '');
    void keepAwake('guidage', false);
    return;
  }
  // Hors itinéraire seulement si l'écart dépasse l'imprécision du GPS, plusieurs fois de suite.
  s.offCount = p.offRoute > Math.max(40, fix.accuracy * 1.5) ? s.offCount + 1 : 0;
  const info = `${formatDuration(p.seconds)} · ${formatDistance(p.remaining)}`;
  renderGuide(formatDistance(p.toManeuver), s.offCount ? 'Vous semblez hors de l’itinéraire.' : p.instruction, info);
  if (s.offCount >= 3 && !s.rerouting && Date.now() - s.lastReroute > 15_000) void reroute(fix);
}

async function reroute(fix: Fix) {
  const s = session!;
  s.rerouting = true;
  s.lastReroute = Date.now();
  try {
    const next = await fetchRoute(fix, s.destination, s.mode);
    if (session !== s) return;
    route = next;
    s.track = createTracker(next);
    s.offCount = 0;
    draw();
    toast('Itinéraire recalculé.');
  } catch (e) { toast((e as Error).message); }
  finally { s.rerouting = false; }
}

export function initRouting() {
  onStyle(draw);
  onFix((fix) => {
    onceFix?.(fix);
    onceFix = null;
    update(fix);
  });
}
