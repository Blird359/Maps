/** Coquille : barre de recherche, raccourcis, boutons de carte, et l'endroit où s'affichent les écrans. */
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
import { showMenu } from './menu';
import { badge, chip, iconButton } from './ui';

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
      : { top: Math.max(90, hud.top.offsetHeight + 40), bottom: Math.min(sheet.visible(), window.innerHeight * 0.5) + 30, left: 45, right: 60 };
  });

  // Grand écran et paysage : la feuille commence sous le bandeau du haut au lieu de passer dessous.
  if ('ResizeObserver' in window) new ResizeObserver(() => document.documentElement.style.setProperty('--hud-top',
    hud.top.offsetHeight ? `${hud.top.offsetHeight + hud.top.offsetTop + 6}px` : '0px')).observe(hud.top);
  const idle = () => router.name() === 'home';
  const top = el('div', { class: 'top', hidden: () => !idle() || immersive() },
    el('button', { type: 'button', class: 'searchbox', onclick: () => app.openSearch() }, icon('search'), 'Rechercher un lieu'),
    el('div', { class: 'chips scroll-x' },
      ['restaurant', 'courses', 'parking', 'carburant', 'cafe', 'pharmacie', 'hotel'].map((id) => {
        const c = CATEGORIES.find((x) => x.id === id)!;
        return chip(c.label, () => app.openCategory(c), { lead: badge(c) });
      }),
      chip('Plus', () => app.openSearch(), { lead: icon('more') })));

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
    iconButton('menu', 'Menu', () => { haptic(); showMenu(); }, 'fab small'),
    iconButton('layers', 'Type de carte', () => { haptic(); showLayers(); }, 'fab small'),
    iconButton('directions', 'Itinéraire', () => { haptic(); app.openSearch({ title: 'Où allez-vous ?', pick: (p) => { if (p === 'me') router.back(); else showDirections(p); } }); }, 'fab small'),
    el('button', { type: 'button', class: 'fab small', 'aria-label': 'Vue 3D', 'aria-pressed': () => String(controls.is3d()), onclick: () => { haptic(); controls.toggle3d(); } },
      () => (controls.is3d() ? '2D' : '3D')),
    locate);

  mount(root, top, fabs, hud.overlay, hud.top, sheet.element, hud.bottom, page);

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
