/** Options du trajet, ouvertes depuis la barre du bas pendant le guidage. */
import { h, toast } from '../dom';
import { lastFix } from '../location';
import { formatDistance, formatDuration, type Mode, type Route, type RouteOptions } from '../routing';
import { prefs, setPref } from '../prefs';
import { distances } from '../eta';
import { findStops, STOP_KINDS, type Stop } from '../daily/stops';
import { CATEGORIES } from '../categories';
import type { Place } from '../place';
import { actions, button, dialog, note, row, step, toggle } from './kit';
import { positionMessage, shareText } from './safety';

export interface GuideContext {
  destination: Place; mode: Mode; route: Route; stop: Place | null;
  /** Temps et distance restants, distance déjà parcourue sur le tracé. */
  seconds: number; meters: number; along: number;
  arrived: boolean;
  options: RouteOptions;
  overview(): void; toggleVoice(): void; changeStop(stop: Place | null): void; reroute(): void; parkHere(): void; quit(): void;
}

const clock = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function etaMessage(name: string, seconds: number, meters: number, now = new Date()) {
  return `J’arrive à ${name} vers ${clock(new Date(now.getTime() + seconds * 1000))} (encore ${formatDuration(seconds)}, ${formatDistance(meters, prefs.units)}).`;
}

/** Partie du tracé qui reste à parcourir. */
export function ahead(route: Route, along: number): Route {
  const at = distances(route.coords);
  const i = Math.max(0, at.findIndex((d) => d >= along));
  return { ...route, coords: route.coords.slice(Math.min(i, route.coords.length - 2)) };
}

export function showGuideMenu(c: GuideContext) {
  const content = h('div', {});
  const { arrived } = c;
  const d = dialog(arrived ? 'Vous êtes arrivé' : `Arrivée vers ${clock(new Date(Date.now() + c.seconds * 1000))}`, content);
  const act = (fn: () => void) => () => { d.close(); fn(); };
  const message = () => (arrived ? `Je suis arrivé à ${c.destination.name}.` : etaMessage(c.destination.name, c.seconds, c.meters));
  const withPosition = () => (lastFix ? `${message()}\n${positionMessage(lastFix.lat, lastFix.lon, lastFix.accuracy, new Date(lastFix.time))}` : message());
  const what = arrived ? 'Prévenir que je suis arrivé' : 'Envoyer l’heure d’arrivée';

  // Une fois arrivé, seuls les gestes qui ont encore un sens restent proposés.
  const main = () => content.replaceChildren(...[
    note(arrived ? c.destination.name : `${c.destination.name} · ${formatDuration(c.seconds)} · ${formatDistance(c.meters, prefs.units)}`),
    row('share', what, null, act(() => void shareText(message()))),
    row('share', `${what} avec ma position`, null, act(() => void shareText(withPosition()))),
    row('phone', 'Par SMS', null, act(() => { location.href = `sms:?&body=${encodeURIComponent(message())}`; })),
    arrived ? null : c.stop ? row('close', `Retirer l’arrêt : ${c.stop.name}`, null, act(() => c.changeStop(null)))
      : prefs.routeSearch ? row('plus', 'Ajouter un arrêt', 'Carburant, toilettes, boulangerie', stops) : null,
    arrived ? null : row('route', 'Voir tout le trajet', null, act(c.overview)),
    arrived ? null : row('walk', 'Étapes restantes', null, steps),
    arrived ? null : row(prefs.voice ? 'mute' : 'volume', prefs.voice ? 'Couper la voix' : 'Activer la voix', null, act(c.toggleVoice)),
    !arrived && c.mode === 'auto' ? toggle('Éviter les péages', prefs.avoidTolls, (v) => { setPref('avoidTolls', v); d.close(); c.reroute(); }) : null,
    !arrived && c.mode === 'auto' ? toggle('Éviter les autoroutes', prefs.avoidHighways, (v) => { setPref('avoidHighways', v); d.close(); c.reroute(); }) : null,
    arrived ? null : row('navigation', 'Recalculer l’itinéraire', null, act(c.reroute)),
    c.mode === 'auto' ? row('car', 'Ma voiture est garée ici', null, act(c.parkHere)) : null,
    button('Quitter le guidage', act(c.quit), { variant: 'danger', block: true, icon: 'close' }),
  ].filter((n): n is Exclude<typeof n, null> => !!n));

  const back = () => actions([button('Retour', main, { icon: 'back' })]);

  const steps = () => {
    const at = distances(c.route.coords);
    const next = c.route.maneuvers.filter((m) => at[m.index]! > c.along + 8);
    content.replaceChildren(back(), ...next.map((m) => step(m.instruction, formatDistance(at[m.index]! - c.along, prefs.units))));
  };

  const stops = () => {
    const controller = new AbortController();
    const list = h('div', {});
    const load = async (kind: string) => {
      const say = (text: string) => list.replaceChildren(note(text, { live: true }));
      say('Recherche devant vous…');
      try {
        const found = await findStops(kind, ahead(c.route, c.along), controller.signal);
        if (!found.length) return say('Aucun lieu trouvé près de la suite du trajet.');
        list.replaceChildren(...found.map((s: Stop) => row('pin', s.place.name,
          `à ${formatDistance(s.along, prefs.units)} devant · détour d’environ ${formatDuration(s.extra)}`,
          act(() => c.changeStop(s.place)))));
      } catch (e) {
        if (!controller.signal.aborted) say((e as Error).message || 'Recherche indisponible.');
        else toast('Recherche annulée.');
      }
    };
    content.replaceChildren(back(), actions(STOP_KINDS.map((id) => button(CATEGORIES.find((k) => k.id === id)!.label, () => void load(id)))), list);
  };
  main();
}
