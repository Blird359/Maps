/** Options du trajet, ouvertes depuis la barre du bas pendant le guidage. */
import { h, toast } from '../dom';
import { lastFix } from '../location';
import { formatDistance, formatDuration, type Mode, type Route, type RouteOptions } from '../routing';
import { prefs, setPref } from '../prefs';
import { distances } from '../eta';
import { findStops, STOP_KINDS, type Stop } from '../daily/stops';
import { CATEGORIES } from '../categories';
import { maneuverIcon, maneuverIconSvg } from '../maneuver';
import type { Place } from '../place';
import { button, dialog, row, toggle } from './kit';
import { positionMessage, shareText } from './safety';

export interface GuideContext {
  destination: Place; mode: Mode; route: Route; stop: Place | null;
  /** Temps et distance restants, distance déjà parcourue sur le tracé. */
  seconds: number; meters: number; along: number;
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
  const d = dialog(`Arrivée vers ${clock(new Date(Date.now() + c.seconds * 1000))}`, content);
  const act = (fn: () => void) => () => { d.close(); fn(); };
  const message = () => etaMessage(c.destination.name, c.seconds, c.meters);
  const withPosition = () => (lastFix ? `${message()}\n${positionMessage(lastFix.lat, lastFix.lon, lastFix.accuracy, new Date(lastFix.time))}` : message());

  const main = () => content.replaceChildren(...[
    h('p', { className: 'muted pad', textContent: `${c.destination.name} · ${formatDuration(c.seconds)} · ${formatDistance(c.meters, prefs.units)}` }),
    row('share', 'Envoyer l’heure d’arrivée', null, act(() => void shareText(message()))),
    row('share', 'Envoyer l’heure d’arrivée et ma position', null, act(() => void shareText(withPosition()))),
    h('div', { className: 'chips' }, h('a', { className: 'btn', href: `sms:?&body=${encodeURIComponent(message())}`, textContent: 'Par SMS' })),
    c.stop ? row('close', `Retirer l’arrêt : ${c.stop.name}`, null, act(() => c.changeStop(null)))
      : prefs.routeSearch ? row('plus', 'Ajouter un arrêt', 'Carburant, toilettes, boulangerie', stops) : null,
    row('route', 'Voir tout le trajet', null, act(c.overview)),
    row('walk', 'Étapes restantes', null, steps),
    row(prefs.voice ? 'mute' : 'volume', prefs.voice ? 'Couper la voix' : 'Activer la voix', null, act(c.toggleVoice)),
    c.mode === 'auto' ? toggle('Éviter les péages', prefs.avoidTolls, (v) => { setPref('avoidTolls', v); d.close(); c.reroute(); }) : null,
    c.mode === 'auto' ? toggle('Éviter les autoroutes', prefs.avoidHighways, (v) => { setPref('avoidHighways', v); d.close(); c.reroute(); }) : null,
    row('navigation', 'Recalculer l’itinéraire', null, act(c.reroute)),
    c.mode === 'auto' ? row('car', 'Ma voiture est garée ici', null, act(c.parkHere)) : null,
    button('Quitter le guidage', act(c.quit), { kind: 'danger wide', icon: 'close' }),
  ].filter((n): n is Exclude<typeof n, null> => !!n));

  const back = () => button('Retour', main, { icon: 'back' });

  const steps = () => {
    const at = distances(c.route.coords);
    const next = c.route.maneuvers.filter((m) => at[m.index]! > c.along + 8);
    content.replaceChildren(back(), ...next.map((m) => h('div', { className: 'step' },
      h('span', { className: 'icon', innerHTML: maneuverIconSvg(maneuverIcon(m.instruction)) }),
      h('span', { textContent: `${formatDistance(at[m.index]! - c.along, prefs.units)} · ${m.instruction}` }))));
  };

  const stops = () => {
    const controller = new AbortController();
    const list = h('div', {});
    const load = async (kind: string) => {
      const say = (text: string) => list.replaceChildren(h('p', { className: 'muted pad', role: 'status', textContent: text }));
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
    content.replaceChildren(back(), h('div', { className: 'chips' },
      ...STOP_KINDS.map((id) => button(CATEGORIES.find((k) => k.id === id)!.label, () => void load(id)))), list);
  };
  main();
}
