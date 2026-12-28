/** Aperçu d'itinéraire puis guidage. */
import { Marker, LngLatBounds, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl';
import { $, h, settings, toast } from '../dom';
import { map, onStyle, set3d, is3d } from '../map';
import { follow, followMode, keepAwake, lastFix, onFix, onModeChange, setDriving, startWatching, type Fix } from '../location';
import { fetchRoutes, formatDistance, formatDuration, MODES, type Mode, type Route } from '../routing';
import { computeOfflineRoute } from '../offline-route';
import { createTracker } from '../guidance';
import { maneuverIcon, maneuverIconSvg } from '../maneuver';
import { prefs, setPref } from '../prefs';
import { distance, type LngLat } from '../geo';
import { arrivalNote } from '../daily/arrival';
import { climb, resample } from '../hike/stats';
import { elevations } from '../hike/dem';
import { profileChart } from './profile';
import { shareText } from './safety';
import { findStops, refineStops, STOP_KINDS, type Stop } from '../daily/stops';
import { fetchPlaceInfo } from '../place-info';
import { CATEGORIES } from '../categories';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import { lineString, point } from '@turf/helpers';
import type { Place } from '../place';
import { button, iconButton, toggle, dialog, row } from './kit';
import { openSheet, closeSheet, sheetPadding } from './sheet';
import { back, current, push, reset } from './nav-stack';
import { openSearch } from './search';
import { icon } from './icons';
import { haptic } from './haptics';

const MODE_ICONS = { auto: 'car', pedestrian: 'walk', bicycle: 'bike' } as const;
const ORDER: Mode[] = ['auto', 'pedestrian', 'bicycle'];
type End = Place | 'me';

let routes: Route[] = [];
let chosen = 0;

const route = () => routes[chosen] ?? null;
const feature = (r: Route, i: number) => ({ type: 'Feature' as const, properties: { index: i, main: i === chosen },
  geometry: { type: 'LineString' as const, coordinates: r.coords } });

function draw() {
  const data = { type: 'FeatureCollection' as const,
    features: routes.map(feature).sort((a, b) => Number(a.properties.main) - Number(b.properties.main)) };
  const source = map.getSource('route') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  map.addSource('route', { type: 'geojson', data });
  const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  const before = map.getLayer('road-name') ? 'road-name' : undefined;
  map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout,
    paint: { 'line-color': ['case', ['get', 'main'], '#0b3f91', '#6d7787'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 8, 18, 20] } }, before);
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout,
    paint: { 'line-color': ['case', ['get', 'main'], '#2f86ff', '#b6c0d0'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5, 18, 14] } }, before);
}

function clearRoutes() {
  routes = [];
  chosen = 0;
  if (map.getSource('route')) draw();
}

const fitRoute = () => {
  const r = route();
  if (!r) return;
  const b = new LngLatBounds();
  r.coords.forEach((c) => b.extend(c));
  map.fitBounds(b, { padding: sheetPadding(), maxZoom: 16, bearing: 0, duration: prefs.animations ? 700 : 0 });
};

const arrival = (seconds: number) => new Date(Date.now() + seconds * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const options = () => ({ avoidTolls: prefs.avoidTolls, avoidHighways: prefs.avoidHighways, avoidFerries: prefs.avoidFerries });

export function showDirections(destination: Place, startNow = false, forced?: Mode) {
  let from: End = 'me';
  let to: End = destination;
  let mode = forced ?? settings.get<Mode>('mode', 'auto');
  let stop: Place | null = null;
  let stopMarker: Marker | null = null;
  let hours: { place: Place; value?: string } | null = null;
  let controller: AbortController | null = null;
  let message = '';
  let pendingStart = startNow;
  let marker: Marker | null = null;
  let loading = false;

  const label = (e: End) => (e === 'me' ? 'Votre position' : e.name);
  const resolve = (e: End) => (e === 'me' ? (lastFix ? { lon: lastFix.lon, lat: lastFix.lat } : null) : e);

  const render = () => {
    const r = route();
    const top = $('route-top');
    top.hidden = false;
    top.replaceChildren(
      h('div', { className: 'ends' },
        iconButton('back', 'Retour', back),
        h('div', { className: 'fields' },
          h('button', { type: 'button', className: 'field from', textContent: label(from), 'aria-label': `Départ : ${label(from)}`, onclick: () => choose('from') }),
          h('button', { type: 'button', className: 'field to', textContent: label(to), 'aria-label': `Arrivée : ${label(to)}`, onclick: () => choose('to') })),
        iconButton('swap', 'Inverser départ et arrivée', () => { [from, to] = [to, from]; haptic('tap'); void compute(); })),
      h('div', { className: 'modes' }, ...ORDER.map((id) => h('button', { type: 'button', 'aria-pressed': String(id === mode),
        'aria-label': MODES.find((m) => m.id === id)!.label,
        onclick: () => { mode = id; settings.set('mode', id); haptic('tap'); void compute(); } },
        icon(MODE_ICONS[id]),
        h('span', { textContent: id === mode && r ? formatDuration(r.seconds) : MODES.find((m) => m.id === id)!.label })))));
    const canGo = from === 'me' && !!r;
    openSheet(r ? [
      h('p', { className: 'muted', textContent: `Arrivée vers ${arrival(r.seconds)}${chosen ? '' : ' · itinéraire recommandé'}${routes.length > 1 ? ` · ${routes.length - 1} autre(s) en gris` : ''}` }),
      arrivalLine(r.seconds),
      stop ? h('p', { className: 'muted' }, `Arrêt : ${stop.name} `, button('Retirer', () => { stop = null; void compute(); }, { icon: 'close' })) : null,
      h('div', { className: 'chips' },
        canGo ? button('Démarrer', () => start(), { icon: 'navigation', kind: 'primary' }) : button('Aperçu seulement', () => toast('Choisissez « Votre position » comme départ pour être guidé.'), { icon: 'info' }),
        prefs.routeSearch ? button('Arrêt', chooseStop, { icon: 'plus' }) : null,
        button('Partager l’heure', () => void shareText(`J’arrive à ${label(to)} vers ${arrival(r.seconds)}.`), { icon: 'share' }),
        button('Options', routeOptions, { icon: 'settings' })),
      mode === 'auto' ? null : elevationBlock(r),
      h('h3', { textContent: 'Étapes' }),
      ...r.maneuvers.map((m) => h('div', { className: 'step' }, h('span', { className: 'icon', innerHTML: maneuverIconSvg(maneuverIcon(m.instruction)) }), h('span', { textContent: m.instruction }))),
    ] : [h('p', { className: 'muted pad', role: 'status', textContent: message })], {
      snap: 'peek', peek: r ? 175 : 130,
      header: h('div', { className: 'place-head' }, h('h2', {}, ...(r
        ? [h('span', { className: 'duration', textContent: formatDuration(r.seconds) }), h('span', { className: 'muted', textContent: ` (${formatDistance(r.meters, prefs.units)})` })]
        : [h('span', { textContent: loading ? 'Calcul…' : 'Itinéraire' })]))),
    });
  };

  let profile: { route: Route; box: HTMLElement } | null = null;
  const elevationBlock = (r: Route) => {
    if (profile?.route === r) return profile.box;
    const box = h('div', {});
    const show = async () => {
      box.replaceChildren(h('p', { className: 'muted pad', textContent: 'Calcul du profil…' }));
      const points = resample(r.coords, 40, 600);
      const eles = await elevations(points.map((p) => p.at)).catch(() => points.map(() => null));
      const samples = points.map((p, i) => ({ ...p, ele: eles[i]! }));
      const c = samples.some((s) => s.ele !== null) ? climb(eles) : null;
      box.replaceChildren(profileChart(samples), ...(c ? [h('p', { className: 'muted pad', textContent: `Montée ${c.up} m · descente ${c.down} m (estimation d’après le relief).` })] : []));
    };
    box.append(button('Profil d’altitude', () => void show(), { icon: 'walk' }));
    profile = { route: r, box };
    return box;
  };

  /** Horaires de la destination, lus une fois ; rien pour un simple point. */
  const arrivalLine = (seconds: number) => {
    if (to === 'me' || to.name === 'Repère placé' || to.name === 'Ma voiture') return null;
    const place = to;
    const known = place.tags?.opening_hours ?? place.osm?.tags.opening_hours;
    if (!known && hours?.place !== place) {
      hours = { place };
      if (prefs.details && !place.tags && place.category) void fetchPlaceInfo(place.lon, place.lat, place.name).then((info) => {
        if (info?.openingHours && hours?.place === place) { hours.value = info.openingHours; if (current() === 'directions') render(); }
      });
    }
    const value = known ?? hours?.value;
    // Sans horaires, on ne le signale que pour un commerce ou un lieu public.
    if (!value && !place.category) return null;
    const note = arrivalNote(value, seconds);
    return h('p', { className: `arrival ${note.level}`, role: 'status', textContent: note.text });
  };

  const chooseStop = () => {
    const controller = new AbortController();
    const list = h('div', { className: 'stops' });
    const load = async (kind: string) => {
      const r = route(), a = resolve(from), b = resolve(to);
      if (!r || !a || !b) return;
      const say = (text: string) => list.replaceChildren(h('p', { className: 'muted pad', role: 'status', textContent: text }));
      const show = (stops: Stop[]) => list.replaceChildren(...stops.map((s) => row('pin', s.place.name,
        `+${formatDuration(s.extra)}${s.exact ? '' : ' (estimation)'} · à ${formatDistance(s.along, prefs.units)} du départ`,
        () => { controller.abort(); d.close(); stop = s.place; void compute(); })));
      say('Recherche le long du trajet…');
      try {
        const stops = await findStops(kind, r, controller.signal);
        if (!stops.length) return say('Aucun lieu trouvé près du trajet.');
        show(stops);
        const refined = await refineStops(stops, a, b, r, options(), controller.signal);
        if (!controller.signal.aborted) show(refined);
      } catch (e) { if (!controller.signal.aborted) say((e as Error).message); }
    };
    const d = dialog('Arrêt sur le trajet',
      h('div', { className: 'chips' }, ...STOP_KINDS.map((id) => button(CATEGORIES.find((c) => c.id === id)!.label, () => void load(id)))),
      list);
  };

  const choose = (which: 'from' | 'to') => openSearch({
    title: which === 'from' ? 'Point de départ' : 'Destination',
    pick: (p) => {
      if (which === 'from') from = p; else to = p;
      routes = [];
      back();
    },
  });

  const routeOptions = () => {
    const d = dialog('Options d’itinéraire',
      toggle('Éviter les péages', prefs.avoidTolls, (v) => setPref('avoidTolls', v)),
      toggle('Éviter les autoroutes', prefs.avoidHighways, (v) => setPref('avoidHighways', v)),
      toggle('Éviter les ferries', prefs.avoidFerries, (v) => setPref('avoidFerries', v)),
      button('Recalculer', () => { d.close(); void compute(); }, { kind: 'primary' }));
  };

  const compute = async () => {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    routes = [];
    chosen = 0;
    draw();
    stopMarker?.remove();
    stopMarker = stop ? new Marker({ color: '#f9ab00' }).setLngLat([stop.lon, stop.lat]).addTo(map) : null;
    const a = resolve(from), b = resolve(to);
    if (!a || !b) {
      loading = false;
      message = startWatching() ? 'Recherche de votre position…' : 'Position indisponible : touchez « Votre position » pour choisir un autre départ.';
      return render();
    }
    loading = true;
    message = 'Calcul de l’itinéraire…';
    render();
    try {
      let result: Route[] | null = null;
      if (navigator.onLine) {
        try { result = await fetchRoutes(a, b, mode, { ...options(), ...(stop ? { via: [stop] } : { alternates: 2 }) }, signal); }
        catch (e) {
          if ((e as Error).name === 'AbortError') return;
          // Serveur injoignable : on tente une zone téléchargée avant d'abandonner.
          if (stop) throw e; // le calcul hors ligne ne gère pas les arrêts
          try { result = [await computeOfflineRoute(a, b, mode)]; } catch { throw e; }
        }
      } else if (stop) throw new Error('Un arrêt demande une connexion.');
      else result = [await computeOfflineRoute(a, b, mode)];
      if (signal.aborted || current() !== 'directions') return;
      routes = result;
      loading = false;
      draw();
      render();
      fitRoute();
      if (pendingStart && from === 'me') { pendingStart = false; start(); }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      loading = false;
      message = (e as Error).message || 'Itinéraire indisponible.';
      render();
    }
  };

  const start = () => { if (route() && to !== 'me') startGuidance(to, mode, stop); };

  const pickAlternative = (e: MapMouseEvent) => {
    const hit = map.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], { layers: map.getLayer('route') ? ['route'] : [] })[0];
    const index = hit?.properties.index as number | undefined;
    if (index !== undefined && index !== chosen) { chosen = index; haptic('tap'); draw(); render(); }
  };
  const gotFix = () => { if (current() === 'directions' && !route() && !loading && (from === 'me' || to === 'me')) void compute(); };

  push({
    name: 'directions',
    show: () => {
      active = gotFix;
      map.on('click', pickAlternative);
      if (to !== 'me') marker = new Marker({ color: '#ea4335' }).setLngLat([to.lon, to.lat]).addTo(map);
      if (route()) { draw(); render(); fitRoute(); } else void compute();
    },
    hide: () => {
      active = null;
      controller?.abort();
      loading = false;
      map.off('click', pickAlternative);
      marker?.remove();
      stopMarker?.remove();
      stopMarker = null;
      $('route-top').hidden = true;
      clearRoutes();
    },
  });
}

// ---------- Guidage ----------

let active: (() => void) | null = null;
interface Session { destination: Place; mode: Mode; track: ReturnType<typeof createTracker>; offCount: number; rerouting: boolean; lastReroute: number; was3d: boolean; spoken: string; arrived: boolean; stop: Place | null }
let session: Session | null = null;

function speak(text: string) {
  $('guide-live').textContent = text;
  if (!prefs.voice || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR';
  speechSynthesis.speak(u);
}

/** Pendant le guidage, le véhicule est recalé sur le tracé s'il en est proche. */
const snapper = (coords: LngLat[]) => {
  const line = lineString(coords);
  return (p: LngLat): LngLat => {
    const s = nearestPointOnLine(line, point(p), { units: 'meters' });
    return s.properties.pointDistance < 25 ? (s.geometry.coordinates as LngLat) : p;
  };
};

function startGuidance(destination: Place, mode: Mode, stop: Place | null) {
  const r = route()!;
  const kept = [r];
  push({
    name: 'guidance',
    show: () => {
      if (session) return;
      routes = kept;
      chosen = 0;
      draw();
      closeSheet();
      session = { destination, mode, track: createTracker(r), offCount: 0, rerouting: false, lastReroute: 0, was3d: is3d, spoken: '', arrived: false, stop };
      setDriving(mode === 'auto', snapper(r.coords));
      if (prefs.navPitch && !is3d) set3d(true, false);
      $('guide').hidden = false;
      $('guide-bottom').hidden = false;
      renderGuide();
      haptic('success');
      if (prefs.autoZoom) map.jumpTo({ zoom: mode === 'auto' ? 17.2 : 18, pitch: prefs.navPitch ? 55 : 0 });
      follow('compass');
      void keepAwake('guidage', prefs.keepAwake);
      if (lastFix) update(lastFix); else startWatching();
    },
    hide: () => {
      if (!session) return;
      const { was3d } = session;
      session = null;
      clearRoutes(); // sinon le tracé reste affiché après « Quitter »
      $('guide').hidden = true;
      $('guide-bottom').hidden = true;
      $('recenter').hidden = true;
      setDriving(false);
      follow('off');
      void keepAwake('guidage', false);
      speechSynthesis?.cancel();
      set3d(was3d, false);
      map.easeTo({ pitch: was3d ? 55 : 0, bearing: 0, duration: 500 });
    },
  });
}

function renderGuide(progress?: ReturnType<ReturnType<typeof createTracker>>) {
  const s = session;
  if (!s) return;
  const off = s.offCount > 0;
  const instruction = !progress ? 'Démarrage du guidage' : off ? 'Vous semblez hors de l’itinéraire.' : s.arrived ? `Arrivé à ${s.destination.name}` : progress.instruction;
  const guide = $('guide');
  guide.classList.toggle('warn', off);
  guide.replaceChildren(
    h('span', { className: 'guide-icon', innerHTML: maneuverIconSvg(s.arrived ? 'arrive' : off || !progress ? 'straight' : maneuverIcon(instruction)) }),
    h('div', {},
      h('div', { className: 'dist', textContent: progress && !s.arrived ? formatDistance(progress.toManeuver, prefs.units) : s.arrived ? 'Arrivée' : '' }),
      h('div', { className: 'instr', textContent: instruction })));
  const seconds = progress?.seconds ?? route()?.seconds ?? 0;
  const meters = progress?.remaining ?? route()?.meters ?? 0;
  const speed = lastFix ? Math.round(lastFix.speed * (prefs.units === 'mi' ? 2.23694 : 3.6)) : 0;
  $('guide-bottom').replaceChildren(
    s.mode === 'auto' ? h('div', { className: 'speed' }, h('b', { textContent: String(speed) }), h('span', { textContent: prefs.units === 'mi' ? 'mph' : 'km/h' })) : h('span', {}),
    h('div', { className: 'eta' },
      h('b', { textContent: s.arrived ? 'Arrivé' : formatDuration(seconds) }),
      h('span', { className: 'muted', textContent: s.arrived ? s.destination.name : `${formatDistance(meters, prefs.units)} · ${arrival(seconds)}` })),
    iconButton(prefs.voice ? 'volume' : 'mute', prefs.voice ? 'Couper la voix' : 'Activer la voix', () => { setPref('voice', !prefs.voice); if (!prefs.voice) speechSynthesis?.cancel(); renderGuide(progress); }, 'round'),
    button('Quitter', () => reset(), { kind: 'danger', icon: 'close' }));
}

function update(fix: Fix) {
  const s = session;
  if (!s || s.arrived) return;
  // Une fois l'arrêt atteint, un recalcul ne doit plus y repasser.
  if (s.stop && distance([fix.lon, fix.lat], [s.stop.lon, s.stop.lat]) < 60) s.stop = null;
  const p = s.track([fix.lon, fix.lat]);
  if (p.arrived) {
    s.arrived = true;
    s.offCount = 0;
    renderGuide(p);
    speak(`Vous êtes arrivé à ${s.destination.name}.`);
    haptic('success');
    void keepAwake('guidage', false);
    return;
  }
  // Hors itinéraire seulement si l'écart dépasse l'imprécision du GPS, plusieurs fois de suite.
  s.offCount = p.offRoute > Math.max(40, fix.accuracy * 1.5) ? s.offCount + 1 : 0;
  renderGuide(p);
  // Annonce à l'approche, puis juste avant la manœuvre.
  const near = p.toManeuver < (s.mode === 'auto' ? 60 : 20);
  const key = `${p.instruction}|${near}`;
  if (!s.offCount && key !== s.spoken && (near || p.toManeuver < (s.mode === 'auto' ? 600 : 150))) {
    s.spoken = key;
    speak(near ? p.instruction : `Dans ${formatDistance(p.toManeuver, prefs.units)}, ${p.instruction}`);
    haptic(near ? 'warn' : 'tap');
  }
  if (s.offCount === 1) speak('Vous semblez hors de l’itinéraire.');
  if (s.offCount >= 3 && !s.rerouting && Date.now() - s.lastReroute > 15_000) void reroute(fix);
}

async function reroute(fix: Fix) {
  const s = session!;
  s.rerouting = true;
  s.lastReroute = Date.now();
  try {
    const next = navigator.onLine
      ? (await fetchRoutes(fix, s.destination, s.mode, { ...options(), ...(s.stop ? { via: [s.stop] } : {}) }))[0]!
      : await computeOfflineRoute(fix, s.destination, s.mode);
    if (session !== s) return;
    routes.splice(0, routes.length, next);
    s.track = createTracker(next);
    s.offCount = 0;
    setDriving(s.mode === 'auto', snapper(next.coords));
    draw();
    toast('Itinéraire recalculé.');
  } catch (e) { toast((e as Error).message); }
  finally { s.rerouting = false; }
}

export function initDirections() {
  onStyle(draw);
  onFix((fix) => { active?.(); update(fix); });
  onModeChange(() => { $('recenter').hidden = !session || followMode() !== 'off'; });
  $('recenter').onclick = () => {
    if (prefs.autoZoom && session) map.jumpTo({ zoom: session.mode === 'auto' ? 17.2 : 18, pitch: prefs.navPitch ? 55 : 0 });
    follow('compass');
  };
}
