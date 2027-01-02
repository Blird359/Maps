/** Aperçu d'itinéraire : départ et arrivée en haut, modes, puis « Démarrer ». */
import { LngLatBounds, Marker, type MapMouseEvent } from 'maplibre-gl';
import { pinMarker } from '../pins';
import { el } from '../fw/dom';
import { effect, onCleanup, signal } from '../fw/signal';
import { listen } from '../fw/life';
import { settings, errorText } from '../dom';
import { map } from '../map';
import { lastFix, onFix, startWatching } from '../location';
import { formatDistance, formatDuration, MODES, type Mode, type Route } from '../routing';
import { paceLearned } from '../eta';
import { prefs, setPref } from '../prefs';
import { arrivalNote } from '../daily/arrival';
import { climb, resample } from '../hike/stats';
import { elevations } from '../hike/dem';
import { findStops, refineStops, STOP_KINDS, type Stop } from '../daily/stops';
import { fetchPlaceInfo } from '../place-info';
import { CATEGORIES } from '../categories';
import type { Place } from '../place';
import { actions, button, modal, iconButton, note, row, status, toggle } from './ui';
import { icon } from '../icons';
import { haptic } from '../haptics';
import { getApp, go, router } from './nav';
import { toast } from '../dom';
import { mapPadding } from '../padding';
import { alternativeAt, clearRoutes, drawRoutes } from './route-map';
import { arrival, computeRoutes, routeOptions } from './trip';
import { profileChart } from './profile';
import { shareText } from './safety';
import { startGuidance } from './guidance';

const MODE_ICONS = { auto: 'car', pedestrian: 'walk', bicycle: 'bike' } as const;
type End = Place | 'me';

// Un seul écouteur de position pour tous les aperçus : `onFix` ne se désabonne pas.
let onPosition: (() => void) | null = null;
export const initDirections = () => onFix(() => onPosition?.());

export function showDirections(destination: Place, startNow = false, forced?: Mode) {
  const from = signal<End>('me');
  const to = signal<End>(destination);
  const mode = signal<Mode>(forced ?? settings.get<Mode>('mode', 'auto'));
  const stop = signal<Place | null>(null);
  const routes = signal<Route[]>([]);
  const chosen = signal(0);
  const message = signal('');
  let loading = false;
  let request: AbortController | null = null;
  let pendingStart = startNow;
  let key = ''; // demande déjà calculée, pour ne pas la refaire au retour
  let openedHours: { place: Place; value?: string } | null = null;
  const hours = signal<string | undefined>(undefined);
  let profile: { route: Route; box: HTMLElement } | null = null;

  const label = (e: End) => (e === 'me' ? 'Votre position' : e.name);
  const resolve = (e: End) => (e === 'me' ? (lastFix ? { lon: lastFix.lon, lat: lastFix.lat } : null) : e);
  const route = () => routes()[chosen()] ?? null;
  const pick = (i: number) => { haptic('tap'); chosen.set(i); };

  const start = () => {
    const destination = to();
    if (routes.peek().length && destination !== 'me') startGuidance({ destination, mode: mode.peek(), stop: stop.peek(), routes: routes.peek().slice(), chosen: chosen.peek() });
  };

  const fit = () => {
    const r = routes.peek()[chosen.peek()];
    if (!r || router.name() !== 'directions') return;
    const b = new LngLatBounds();
    r.coords.forEach((c) => b.extend(c));
    map.fitBounds(b, { padding: mapPadding(), maxZoom: 16, bearing: 0, duration: prefs.animations ? 700 : 0 });
  };

  const compute = async (force = false) => {
    const a = resolve(from.peek()), b = resolve(to.peek());
    if (!a || !b) {
      message.set(startWatching() ? 'Recherche de votre position…' : 'Position indisponible : touchez le départ pour en choisir un autre.');
      return;
    }
    const next = JSON.stringify([from.peek() === 'me' ? 'me' : [a.lon, a.lat], [b.lon, b.lat], mode.peek(), stop.peek()?.name, routeOptions()]);
    if (!force && next === key && (routes.peek().length || loading)) return fit();
    key = next;
    request?.abort();
    request = new AbortController();
    const { signal: abort } = request;
    loading = true;
    chosen.set(0);
    routes.set([]);
    message.set('Calcul de l’itinéraire…');
    try {
      const found = await computeRoutes(a, b, mode.peek(), stop.peek(), abort);
      if (abort.aborted) return;
      loading = false;
      routes.set(found);
      fit();
      if (pendingStart && from.peek() === 'me') { pendingStart = false; start(); }
    } catch (e) {
      if (abort.aborted || (e as Error).name === 'AbortError') return;
      loading = false;
      key = '';
      message.set(errorText(e) || 'Itinéraire indisponible.');
    }
  };

  const choose = (which: typeof from) => getApp().openSearch({
    title: which === from ? 'Point de départ' : 'Destination',
    pick: (p) => { which.set(p); router.back(); },
  });

  const elevationBlock = (r: Route) => {
    if (profile?.route === r) return profile.box;
    const box = el('div');
    const show = async () => {
      box.replaceChildren(status('Calcul du profil…'));
      const points = resample(r.coords, 40, 600);
      const eles = await elevations(points.map((p) => p.at)).catch(() => points.map(() => null));
      const samples = points.map((p, i) => ({ ...p, ele: eles[i]! }));
      const c = samples.some((s) => s.ele !== null) ? climb(eles) : null;
      box.replaceChildren(profileChart(samples), ...(c ? [note(`Montée ${c.up} m · descente ${c.down} m (estimation d’après le relief).`)] : []));
    };
    box.append(button('Profil d’altitude', () => void show(), { icon: 'walk', wide: true }));
    profile = { route: r, box };
    return box;
  };

  /** Horaires à l'arrivée, lus une fois ; rien pour un simple point. */
  const arrivalLine = (seconds: number) => {
    const place = to();
    if (place === 'me' || place.name === 'Repère placé' || place.name === 'Ma voiture') return null;
    const known = place.tags?.opening_hours ?? place.osm?.tags.opening_hours;
    if (!known && openedHours?.place !== place) {
      openedHours = { place };
      hours.set(undefined);
      if (prefs.details && !place.tags && place.category) void fetchPlaceInfo(place.lon, place.lat, place.name).then((info) => {
        if (info?.openingHours && openedHours?.place === place) hours.set(info.openingHours);
      });
    }
    const value = known ?? hours();
    if (!value && !place.category) return null;
    const info = arrivalNote(value, seconds);
    return note(info.text, ({ open: 'ok', soon: 'warn', closed: 'danger', unknown: '' } as const)[info.level]);
  };

  const chooseStop = () => {
    const controller = new AbortController();
    const list = el('div');
    const load = async (kind: string) => {
      const r = routes.peek()[chosen.peek()], a = resolve(from.peek()), b = resolve(to.peek());
      if (!r || !a || !b) return;
      const say = (text: string) => list.replaceChildren(status(text));
      const show = (stops: Stop[]) => list.replaceChildren(...stops.map((s) => row('pin', s.place.name,
        `+${formatDuration(s.extra)}${s.exact ? '' : ' (estimation)'} · à ${formatDistance(s.along, prefs.units)} du départ`,
        () => { controller.abort(); d.close(); stop.set(s.place); void compute(true); })));
      say('Recherche le long du trajet…');
      try {
        const stops = await findStops(kind, r, controller.signal);
        if (!stops.length) return say('Aucun lieu trouvé près du trajet.');
        show(stops);
        const refined = await refineStops(stops, a, b, r, routeOptions(), controller.signal);
        if (!controller.signal.aborted) show(refined);
      } catch (e) { if (!controller.signal.aborted) say(errorText(e)); }
    };
    const d = modal('Arrêt sur le trajet', actions(STOP_KINDS.map((id) => button(CATEGORIES.find((c) => c.id === id)!.label, () => void load(id)))), list);
  };

  const options = () => {
    const d = modal('Options d’itinéraire',
      toggle('Éviter les péages', prefs.avoidTolls, (v) => setPref('avoidTolls', v)),
      toggle('Éviter les autoroutes', prefs.avoidHighways, (v) => setPref('avoidHighways', v)),
      toggle('Éviter les ferries', prefs.avoidFerries, (v) => setPref('avoidFerries', v)),
      button('Recalculer', () => { d.close(); void compute(true); }, { kind: 'primary', wide: true }));
  };

  go({ name: 'directions', view: () => {
    onPosition = () => { if (!routes.peek().length && !loading && (from.peek() === 'me' || to.peek() === 'me')) void compute(); };
    onCleanup(() => { onPosition = null; request?.abort(); loading = false; clearRoutes(); });
    listen<MapMouseEvent>(map, 'click', (e) => { const i = alternativeAt(e); if (i !== undefined) pick(i); });
    const end = to();
    if (end !== 'me') { const marker = new Marker(pinMarker('#ea4335')).setLngLat([end.lon, end.lat]).addTo(map); onCleanup(() => marker.remove()); }
    effect(() => {
      const via = stop();
      if (!via) return;
      const marker = new Marker(pinMarker('#f59f00')).setLngLat([via.lon, via.lat]).addTo(map);
      onCleanup(() => marker.remove());
    });
    effect(() => drawRoutes(routes(), chosen(), pick));
    queueMicrotask(() => void compute());

    return {
      top: el('div', { class: 'trip-ends' },
        el('div', { class: 'ends' },
          iconButton('back', 'Retour', () => router.back()),
          el('div', { class: 'fields' },
            el('button', { type: 'button', class: 'end from', 'aria-label': () => `Départ : ${label(from())}`, onclick: () => choose(from) }, () => label(from())),
            el('button', { type: 'button', class: 'end to', 'aria-label': () => `Arrivée : ${label(to())}`, onclick: () => choose(to) }, () => label(to()))),
          iconButton('swap', 'Inverser départ et arrivée', () => { const a = from.peek(); from.set(to.peek()); to.set(a); void compute(); })),
        el('div', { class: 'modes' }, (['auto', 'pedestrian', 'bicycle'] as const).map((id) => {
          const name = MODES.find((m) => m.id === id)!.label;
          return el('button', { type: 'button', 'aria-label': name, 'aria-pressed': () => String(mode() === id),
            onclick: () => { haptic('tap'); mode.set(id); settings.set('mode', id); void compute(); } },
          icon(MODE_ICONS[id]), el('span', null, () => (mode() === id && route() ? formatDuration(route()!.seconds) : name)));
        }))),
      title: () => (route() ? el('span', null, el('span', { class: 'ok' }, formatDuration(route()!.seconds)), el('small', null, ` (${formatDistance(route()!.meters, prefs.units)})`)) : 'Itinéraire'),
      snap: 'peek', peek: 240,
      body: () => {
        const r = route();
        if (!r) return status(message());
        const others = routes().length - 1;
        return [
          actions(
            from() === 'me' ? button('Démarrer', start, { icon: 'navigation', kind: 'primary' }) : button('Aperçu seulement', () => toast('Choisissez « Votre position » comme départ pour être guidé.'), { icon: 'info' }),
            prefs.routeSearch ? button('Arrêt', chooseStop, { icon: 'plus' }) : null,
            button('Partager l’heure', () => void shareText(`J’arrive à ${label(to.peek())} vers ${arrival(r.seconds)}.`), { icon: 'share' }),
            button('Options', options, { icon: 'settings' })),
          note(`Arrivée vers ${arrival(r.seconds)}${chosen() ? '' : ' · itinéraire recommandé'}${others ? ` · ${others} autre${others > 1 ? 's' : ''} en gris` : ''}`),
          arrivalLine(r.seconds),
          note([r.offline ? 'Calculé sur l’appareil (hors connexion).' : '',
            paceLearned(r.mode) ? 'Durée ajustée à votre rythme observé.' : r.mode === 'auto' ? 'Durée avec 10 % de marge, sans trafic en direct.' : ''].filter(Boolean).join(' ')),
          stop() ? row('pin', `Arrêt : ${stop()!.name}`, null, undefined, iconButton('close', 'Retirer l’arrêt', () => { stop.set(null); void compute(true); })) : null,
          mode() === 'auto' ? null : elevationBlock(r),
          el('ol', { class: 'steps' }, r.maneuvers.map((m) => el('li', null, m.instruction))),
        ];
      },
    };
  } });
}
