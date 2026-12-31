/** Guidage : l'instruction en haut, les chiffres et « Quitter » en bas, la carte au milieu. */
import { LngLatBounds, type MapMouseEvent } from 'maplibre-gl';
import { el } from '../fw/dom';
import { onCleanup, signal } from '../fw/signal';
import { listen, timeout } from '../fw/life';
import { map, set3d, is3d } from '../map';
import { follow, followMode, keepAwake, lastFix, onFix, onModeChange, resumeCameraZoom, setCameraZoom, setDriving, startWatching, type Fix } from '../location';
import { formatDistance, formatDuration, type Mode, type Route } from '../routing';
import { createPaceMeter, distances, paceFactor } from '../eta';
import { createTracker } from '../guidance';
import { createPath, fork, navZoom, type Path } from '../path';
import { createLimits, type Limit } from '../speed-limit';
import { maneuverIcon, maneuverIconSvg } from '../maneuver';
import { saveCar } from '../daily/car';
import { findStops, STOP_KINDS, type Stop } from '../daily/stops';
import { CATEGORIES } from '../categories';
import { prefs, setPref } from '../prefs';
import { distance } from '../geo';
import type { Place } from '../place';
import { actions, button, modal, iconButton, note, row, status, toggle } from './ui';
import { haptic } from '../haptics';
import { go, router } from './nav';
import { toast } from '../dom';
import { alternativeAt, clearRoutes, drawRoutes } from './route-map';
import { arrival, computeRoutes, etaMessage, routeOptions } from './trip';
import { speak } from './voice';
import { drawCar } from './car';
import { positionMessage, shareText } from './safety';

export interface Trip { destination: Place; mode: Mode; stop: Place | null; routes: Route[]; chosen: number }
type Progress = ReturnType<ReturnType<typeof createTracker>>;

// Un seul abonnement : `onFix` et `onModeChange` ne se désabonnent pas.
let onPosition: ((fix: Fix) => void) | null = null;
let onMode: (() => void) | null = null;
export function initGuidance() {
  onFix((fix) => onPosition?.(fix));
  onModeChange(() => onMode?.());
}

export function startGuidance(trip: Trip) {
  go({ name: 'guidance', view: () => {
    const version = signal(0);
    const redraw = () => version.update((v) => v + 1);
    const free = signal(false);
    let { routes, chosen, stop } = trip;
    let path: Path, track: ReturnType<typeof createTracker>, limits: ReturnType<typeof createLimits> | null = null, limit: Limit = null;
    let forks = new Map<Route, number>();
    let progress: Progress | undefined;
    let offCount = 0, rerouting = false, lastReroute = 0, spoken = '', arrived = false, dead = false;
    const meter = createPaceMeter();
    const was3d = is3d;
    const route = () => routes[chosen]!;

    /** Met le suivi sur l'itinéraire choisi : au départ, après un recalcul ou un changement. */
    const follows = () => {
      const r = route();
      path = createPath(r.coords);
      track = createTracker(r);
      meter.reset();
      offCount = 0;
      spoken = '';
      progress = undefined;
      limits?.stop();
      limit = null;
      limits = trip.mode === 'auto' && prefs.speedLimit ? createLimits(path, () => { if (!dead && lastFix) update(lastFix); }) : null;
      forks = new Map(routes.flatMap((other) => { const split = other === r ? null : fork(path, createPath(other.coords)); return split ? [[other, split.main] as const] : []; }));
      setDriving(trip.mode === 'auto', path);
      drawRoutes(routes, chosen, switchRoute);
    };
    function switchRoute(index: number) {
      if (index === chosen || !routes[index]) return;
      chosen = index;
      haptic('success');
      follows();
      toast('Itinéraire changé.');
      if (lastFix) update(lastFix); else redraw();
    }

    const reroute = async (fix: Fix) => {
      rerouting = true;
      lastReroute = Date.now();
      try {
        const next = await computeRoutes(fix, trip.destination, trip.mode, stop);
        if (dead) return;
        routes = next;
        chosen = 0;
        follows();
        redraw();
        toast('Itinéraire recalculé.');
      } catch (e) { if (!dead) toast((e as Error).message); }
      finally { rerouting = false; }
    };

    const update = (fix: Fix) => {
      if (arrived) return;
      // Une fois l'arrêt atteint, un recalcul ne doit plus y repasser.
      if (stop && distance([fix.lon, fix.lat], [stop.lon, stop.lat]) < 60) stop = null;
      const p = (progress = track([fix.lon, fix.lat]));
      const along = path.total - p.remaining;
      if (p.offRoute < 30) meter.sample(fix.time, p.planned / (route().factor ?? paceFactor(trip.mode)), fix.speed);
      else meter.reset();
      limit = limits?.at(along) ?? null;
      // Un itinéraire dont l'embranchement est dépassé n'est plus proposé.
      if (p.offRoute < 30) {
        const main = route();
        const kept = routes.filter((r) => r === main || (forks.get(r) ?? -1) + 60 > along);
        if (kept.length !== routes.length) { routes = kept; chosen = kept.indexOf(main); drawRoutes(routes, chosen, switchRoute); }
      }
      if (prefs.autoZoom) setCameraZoom(navZoom(trip.mode, fix.speed, p.toManeuver));
      if (p.arrived) {
        arrived = true;
        offCount = 0;
        redraw();
        speak(`Vous êtes arrivé à ${trip.destination.name}.`);
        haptic('success');
        void keepAwake('guidage', false);
        return;
      }
      // Hors itinéraire seulement si l'écart dépasse l'imprécision du GPS, plusieurs fois de suite.
      offCount = p.offRoute > Math.max(40, fix.accuracy * 1.5) ? offCount + 1 : 0;
      redraw();
      const near = p.toManeuver < (trip.mode === 'auto' ? 60 : 20);
      const key = `${p.instruction}|${near}`;
      if (!offCount && key !== spoken && (near || p.toManeuver < (trip.mode === 'auto' ? 600 : 150))) {
        spoken = key;
        speak(near ? p.instruction : `Dans ${formatDistance(p.toManeuver, prefs.units)}, ${p.instruction}`);
        haptic(near ? 'warn' : 'tap');
      }
      if (offCount === 1) speak('Vous semblez hors de l’itinéraire.');
      if (offCount >= 3 && !rerouting && Date.now() - lastReroute > 15_000) void reroute(fix);
    };

    const overview = () => {
      follow('off');
      const bounds = new LngLatBounds();
      const from = progress ? path.total - progress.remaining : 0;
      route().coords.forEach((c, i) => { if (path.at[i]! >= from) bounds.extend(c); });
      if (lastFix) bounds.extend([lastFix.lon, lastFix.lat]);
      map.fitBounds(bounds, { padding: { top: 150, bottom: 170, left: 40, right: 40 }, bearing: 0, pitch: 0, maxZoom: 16, duration: prefs.animations ? 700 : 0 });
    };
    const recenter = () => {
      map.jumpTo({ pitch: prefs.navPitch ? 55 : 0, ...(prefs.autoZoom ? { zoom: navZoom(trip.mode, lastFix?.speed ?? 0, progress?.toManeuver ?? 500) } : {}) });
      resumeCameraZoom();
      follow('compass');
    };
    const changeStop = (next: Place | null) => {
      if (!lastFix) return toast('Position inconnue pour le moment.');
      stop = next;
      toast('Recalcul…');
      void reroute(lastFix);
    };
    const toggleVoice = () => { setPref('voice', !prefs.voice); if (!prefs.voice) window.speechSynthesis?.cancel(); redraw(); };

    const menu = () => {
      const content = el('div');
      const seconds = progress?.seconds ?? route().seconds, meters = progress?.remaining ?? route().meters;
      const d = modal(arrived ? 'Vous êtes arrivé' : `Arrivée vers ${arrival(seconds)}`, content);
      const act = (fn: () => void) => () => { d.close(); fn(); };
      const message = arrived ? `Je suis arrivé à ${trip.destination.name}.` : etaMessage(trip.destination.name, seconds, meters);
      const what = arrived ? 'Prévenir que je suis arrivé' : 'Envoyer l’heure d’arrivée';
      const back = () => button('Retour', main, { icon: 'back' });
      const steps = () => {
        const at = distances(route().coords), along = progress?.along ?? 0;
        content.replaceChildren(back(), el('ol', { class: 'steps' }, route().maneuvers.filter((m) => at[m.index]! > along + 8)
          .map((m) => el('li', null, m.instruction, el('small', null, formatDistance(at[m.index]! - along, prefs.units))))));
      };
      const stops = () => {
        const controller = new AbortController();
        const list = el('div');
        const load = async (kind: string) => {
          list.replaceChildren(status('Recherche devant vous…'));
          const r = route(), at = distances(r.coords);
          const i = Math.max(0, at.findIndex((x) => x >= (progress?.along ?? 0)));
          try {
            const found = await findStops(kind, { ...r, coords: r.coords.slice(Math.min(i, r.coords.length - 2)) }, controller.signal);
            list.replaceChildren(...(found.length ? found.map((s: Stop) => row('pin', s.place.name,
              `à ${formatDistance(s.along, prefs.units)} devant · détour d’environ ${formatDuration(s.extra)}`, act(() => changeStop(s.place))))
              : [status('Aucun lieu trouvé près de la suite du trajet.')]));
          } catch (e) { list.replaceChildren(status((e as Error).message)); }
        };
        content.replaceChildren(back(), actions(STOP_KINDS.map((id) => button(CATEGORIES.find((k) => k.id === id)!.label, () => void load(id)))), list);
      };
      function main() {
        content.replaceChildren(...[
          note(arrived ? trip.destination.name : `${trip.destination.name} · ${formatDuration(seconds)} · ${formatDistance(meters, prefs.units)}`),
          row('share', what, null, act(() => void shareText(message))),
          row('share', `${what} avec ma position`, null, act(() => void shareText(lastFix ? `${message}\n${positionMessage(lastFix.lat, lastFix.lon, lastFix.accuracy, new Date(lastFix.time))}` : message))),
          row('phone', 'Par SMS', null, act(() => { location.href = `sms:?&body=${encodeURIComponent(message)}`; })),
          arrived ? null : stop ? row('close', `Retirer l’arrêt : ${stop.name}`, null, act(() => changeStop(null)))
            : prefs.routeSearch ? row('plus', 'Ajouter un arrêt', 'Carburant, toilettes, boulangerie', stops) : null,
          arrived ? null : row('route', 'Voir tout le trajet', null, act(overview)),
          arrived ? null : row('walk', 'Étapes restantes', null, steps),
          arrived ? null : row(prefs.voice ? 'mute' : 'volume', prefs.voice ? 'Couper la voix' : 'Activer la voix', null, act(toggleVoice)),
          !arrived && trip.mode === 'auto' ? toggle('Éviter les péages', prefs.avoidTolls, (v) => { setPref('avoidTolls', v); d.close(); if (lastFix) void reroute(lastFix); }) : null,
          !arrived && trip.mode === 'auto' ? toggle('Éviter les autoroutes', prefs.avoidHighways, (v) => { setPref('avoidHighways', v); d.close(); if (lastFix) void reroute(lastFix); }) : null,
          arrived ? null : row('navigation', 'Recalculer l’itinéraire', null, act(() => (lastFix ? void reroute(lastFix) : toast('Position inconnue pour le moment.')))),
          trip.mode === 'auto' ? row('car', 'Ma voiture est garée ici', null, act(() => {
            if (!lastFix) return toast('Position inconnue pour le moment.');
            const saved = saveCar({ lon: lastFix.lon, lat: lastFix.lat, accuracy: lastFix.accuracy, time: Date.now() });
            drawCar();
            toast(saved ? 'Place de la voiture enregistrée.' : 'Stockage plein : place non enregistrée.');
          })) : null,
          button('Quitter le guidage', act(() => router.home()), { kind: 'danger', wide: true, icon: 'close' }),
        ].filter((n): n is Exclude<typeof n, null> => !!n));
      }
      main();
    };

    follows();
    onPosition = update;
    onMode = () => free.set(followMode() === 'off');
    listen<MapMouseEvent>(map, 'click', (e) => { const i = alternativeAt(e); if (i !== undefined) switchRoute(i); });
    onCleanup(() => {
      dead = true;
      onPosition = onMode = null;
      limits?.stop();
      meter.save(trip.mode);
      clearRoutes();
      setCameraZoom(null);
      setDriving(false);
      follow('off');
      void keepAwake('guidage', false);
      window.speechSynthesis?.cancel();
      set3d(was3d, false);
      map.easeTo({ pitch: was3d ? 55 : 0, bearing: 0, duration: 500 });
    });
    // La mention des sources se replie pour ne pas passer sous les compteurs.
    document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    timeout(() => {
      if (prefs.navPitch && !is3d) set3d(true, false);
      haptic('success');
      if (prefs.autoZoom) map.jumpTo({ zoom: trip.mode === 'auto' ? 17.2 : 18, pitch: prefs.navPitch ? 55 : 0 });
      resumeCameraZoom();
      follow('compass');
      void keepAwake('guidage', prefs.keepAwake);
      if (lastFix) update(lastFix); else startWatching();
    }, 0);

    const instruction = () => (!progress ? 'Démarrage du guidage' : offCount ? 'Vous semblez hors de l’itinéraire.' : arrived ? `Arrivé à ${trip.destination.name}` : progress.instruction);
    const miles = prefs.units === 'mi';
    const limitSign = () => {
      if (!prefs.speedLimit) return null;
      const value = typeof limit === 'number' ? Math.round(miles ? limit / 1.609344 : limit) : null;
      const label = value !== null ? `Limitation : ${value}` : limit === 'libre' ? 'Sans limitation' : 'Limitation inconnue';
      return el('div', { class: `limit${value === null ? ' unknown' : ''}`, role: 'img', 'aria-label': label, title: label }, value !== null ? String(value) : limit === 'libre' ? '∅' : '?');
    };
    const speed = () => (lastFix ? Math.round(lastFix.speed * (miles ? 2.23694 : 3.6)) : 0);

    return {
      top: () => (version(), el('div', { class: `maneuver${offCount ? ' warn' : ''}` },
        (() => { const node = el('span', { class: 'maneuver-icon' }); node.innerHTML = maneuverIconSvg(arrived ? 'arrive' : offCount || !progress ? 'straight' : maneuverIcon(instruction())); return node; })(),
        el('div', null, el('b', null, progress && !arrived ? formatDistance(progress.toManeuver, prefs.units) : arrived ? 'Arrivée' : ''), el('span', null, instruction())))),
      bottom: [
        () => (free() ? button('Recentrer', recenter, { icon: 'navigation', kind: 'primary', props: { id: 'recenter' } }) : null),
        () => {
          version();
          const seconds = progress?.seconds ?? route().seconds, meters = progress?.remaining ?? route().meters;
          const over = typeof limit === 'number' && speed() > (miles ? limit / 1.609344 : limit) + 3;
          return el('div', { class: 'guide-bar' },
            trip.mode === 'auto' ? el('div', { class: 'speeds' }, el('div', { class: `speed${over ? ' over' : ''}` }, el('b', null, String(speed())), el('small', null, miles ? 'mph' : 'km/h')), limitSign()) : null,
            el('button', { type: 'button', class: 'eta', 'aria-label': 'Options du trajet', onclick: menu },
              el('b', null, arrived ? 'Arrivé' : formatDuration(seconds)),
              el('small', null, arrived ? trip.destination.name : `${formatDistance(meters, prefs.units)} · ${arrival(seconds)}`)),
            iconButton(prefs.voice ? 'volume' : 'mute', prefs.voice ? 'Couper la voix' : 'Activer la voix', toggleVoice),
            iconButton('route', 'Voir tout le trajet', overview),
            button('Quitter', () => router.home(), { kind: 'danger' }));
        },
      ],
    };
  } });
}
