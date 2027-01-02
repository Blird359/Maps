/** Coquille : recherche en haut, onglets en bas, boutons de carte, et l'endroit où s'affichent les écrans. */
import { el, mount } from '../fw/dom';
import { createRouter } from '../fw/router';
import { createSheet } from '../fw/sheet';
import { effect, signal, untrack } from '../fw/signal';
import { CATEGORIES } from '../categories';
import { haptic } from '../haptics';
import { icon } from '../icons';
import { setPaddingSource } from '../padding';
import type { App, View } from './context';
import { searchScreen } from './search';
import { resultsScreen } from './results';
import { placeScreen } from './place';
import { showDirections } from './directions';
import { showLayers } from './layers';
import { showSettings } from './settings';
import { showSaved } from './saved';
import { badge, iconButton } from './ui';
import type { IconName } from '../icons';
import { showHike } from './hike';
import { showSafetyScreen } from './safety';
import { folders } from '../places';
import { saveTo } from '../save';
import { lastFix, onFix } from '../location';
import { distance } from '../geo';
import { formatDistance } from '../routing';
import { prefs } from '../prefs';

export interface MapControls {
  locate(): void;
  toggle3d(): void;
  north(): void;
  mode: () => 'off' | 'follow' | 'compass';
  is3d: () => boolean;
  bearing: () => number;
  tilted: () => boolean;
}

export function createShell(root: HTMLElement, controls: MapControls): App {
  const router = createRouter<View>();
  const sheet = createSheet();
  const page = el('div', { class: 'page', hidden: true });
  const hud = { top: el('div', { class: 'hud top-hud' }), bottom: el('div', { class: 'hud bottom-hud' }), overlay: el('div', { class: 'hud overlay-hud' }) };
  const immersive = signal(false);
  const app: App = {
    router,
    // Une ouverture repart à vide ; revenir d'une fiche garde la saisie.
    openSearch: (options) => router.push({ name: 'search', view: searchScreen(app, options) }),
    openPlace: (place) => router.push({ name: 'place', view: placeScreen(app, place) }),
    openCategory: (category) => router.push({ name: 'results', view: resultsScreen(app, category) }),
    toggleImmersive: () => immersive.update((v) => !v),
  };

  setPaddingSource(() => {
    const wide = window.matchMedia?.('(min-width: 760px)').matches;
    return wide
      ? { top: 90, bottom: 60, left: sheet.element.hidden ? 60 : 450, right: 80 }
      : { top: Math.max(90, hud.top.offsetHeight + 40, head.offsetHeight + 20), bottom: Math.max(Math.min(sheet.visible(), window.innerHeight * 0.5), tabs.offsetHeight) + 30, left: 45, right: 60 };
  });

  // Grand écran et paysage : la feuille commence sous le bandeau du haut au lieu de passer dessous.
  if ('ResizeObserver' in window) new ResizeObserver(() => document.documentElement.style.setProperty('--hud-top',
    hud.top.offsetHeight ? `${hud.top.offsetHeight + hud.top.offsetTop + 6}px` : '0px')).observe(hud.top);
  const idle = () => router.name() === 'home';
  // L'accueil : chercher en haut, les trajets et les envies d'un toucher juste dessous.
  const places = signal(0);
  const shortcut = (name: 'Domicile' | 'Travail', lead: IconName) => {
    const target = () => {
      const f = folders.find((x) => x.name === name)?.features.find((x) => x.geometry.type === 'Point');
      if (!f || f.geometry.type !== 'Point') return null;
      const [lon, lat] = f.geometry.coordinates as [number, number];
      return { lon, lat, name: f.properties.name };
    };
    // Distance à vol d'oiseau : calculer une durée enverrait la position sans qu'on l'ait demandé.
    const detail = () => {
      places();
      const p = target();
      return p && lastFix ? formatDistance(distance([lastFix.lon, lastFix.lat], [p.lon, p.lat]), prefs.units) : '';
    };
    return el('button', { type: 'button', class: 'quick', onclick: () => {
      haptic();
      const p = target();
      if (p) showDirections(p);
      else app.openSearch({ title: `Adresse : ${name}`, pick: (place) => {
        if (place === 'me') return router.back();
        void saveTo(place, name).then(() => { places.update((v) => v + 1); router.home(); });
      } });
    } }, icon(lead), el('span', null, name), el('small', null, detail));
  };
  const category = (id: string) => {
    const c = CATEGORIES.find((x) => x.id === id)!;
    return el('button', { type: 'button', class: 'quick', onclick: () => { haptic(); app.openCategory(c); } }, badge(c), el('span', null, c.label));
  };
  const head = el('div', { class: 'home-head', hidden: () => !idle() || immersive() },
    el('div', { class: 'search-pill' },
      el('button', { type: 'button', class: 'searchbox', onclick: () => app.openSearch() }, icon('search'), el('span', null, 'Où on va ?')),
      iconButton('settings', 'Réglages', () => { haptic(); showSettings(); })),
    el('div', { class: 'quicks scroll-x' }, shortcut('Domicile', 'home'), shortcut('Travail', 'work'),
      ['restaurant', 'courses', 'parking', 'carburant', 'cafe', 'pharmacie', 'boulangerie', 'hotel'].map(category)));
  // Revenir à l'accueil relit les lieux et la position.
  effect(() => { if (router.current() === null) untrack(() => places.update((v) => v + 1)); });
  onFix(() => { if (idle()) places.update((v) => v + 1); });

  // Quatre destinations, toujours au même endroit : aucune ne se cache dans un menu.
  const TABS: [string, string, IconName, (() => void) | null][] = [
    ['home', 'Carte', 'map', null],
    ['hike', 'Rando', 'walk', () => showHike()],
    ['saved', 'Enregistrés', 'bookmark', () => showSaved()],
    ['safety', 'Urgence', 'shield', () => showSafetyScreen()],
  ];
  const tabs = el('nav', { class: 'tabbar', hidden: () => !TABS.some(([id]) => id === router.name()) || immersive() },
    TABS.map(([id, label, glyph, open]) => el('button', { type: 'button', 'aria-current': () => (router.name() === id ? 'page' : 'false'),
      onclick: () => { haptic(); if (router.name() === id) return; router.home(); open?.(); } }, icon(glyph), el('span', null, label))));

  const compass = el('button', { type: 'button', class: 'fab small', 'aria-label': 'Remettre le nord en haut', onclick: () => controls.north(),
    hidden: () => Math.abs(controls.bearing()) < 0.5 && !controls.tilted() },
    el('span', { class: 'needle', style: () => `--bearing:${-controls.bearing()}deg` }));
  const locate = iconButton('locate', 'Ma position', () => { haptic(); controls.locate(); }, 'fab');
  effect(() => {
    const mode = controls.mode();
    locate.dataset.mode = mode;
    locate.replaceChildren(icon(mode === 'compass' ? 'compassMode' : 'locate'));
    locate.setAttribute('aria-label', mode === 'off' ? 'Ma position' : mode === 'follow' ? 'Suivre avec le cap' : 'Ne plus suivre le cap');
  });
  const hidden = ['search', 'guidance', 'session', 'draw'];
  const fabs = el('div', { class: 'fabs', hidden: () => hidden.includes(router.name()) || immersive() },
    compass,
    iconButton('layers', 'Type de carte', () => { haptic(); showLayers(); }, 'fab small'),
    locate,
    // Seulement à l'accueil : ailleurs la fiche a déjà son propre bouton « Itinéraire ».
    el('button', { type: 'button', class: 'fab go', 'aria-label': 'Itinéraire', hidden: () => !idle(), onclick: () => { haptic(); app.openSearch({ title: 'Où allez-vous ?', pick: (p) => { if (p === 'me') router.back(); else showDirections(p); } }); } }, icon('directions')));

  mount(root, fabs, head, hud.overlay, hud.top, sheet.element, tabs, hud.bottom, page);

  effect(() => {
    const now = router.current();
    // Seul un changement d'écran relance cet effet.
    untrack(() => {
      document.body.dataset.screen = now?.name ?? 'home';
      // Une fenêtre ouverte appartient à l'écran quitté : « retour » ne doit pas la laisser au-dessus du suivant.
      document.querySelectorAll('dialog.dialog').forEach((d) => d.remove());
      if (now) immersive.set(false);
      const view = now?.view;
      page.hidden = view?.kind !== 'page';
      page.replaceChildren(...(view?.kind === 'page' ? [view.body] : []));
      for (const slot of ['top', 'bottom', 'overlay'] as const) {
        const node = view?.kind === 'hud' ? view[slot] : slot === 'top' && view?.kind === 'sheet' ? view.top : undefined;
        hud[slot].replaceChildren(...(node ? [node] : []));
      }
      if (view?.kind === 'sheet') sheet.open({ ...view, onDismiss: () => router.back() });
      else sheet.close();
      if (view?.kind === 'page') view.focus?.focus();
    });
  });

  return app;
}
