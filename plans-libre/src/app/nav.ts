/**
 * Pont entre les écrans et la coquille : un écran décrit ce qu'il montre (`ScreenView`),
 * sans savoir comment la feuille, la page ou les bandeaux sont construits.
 */
import { el, type Child } from '../fw/dom';
import type { Screen } from '../fw/router';
import { signal } from '../fw/signal';
import type { Snap } from '../fw/sheet';
import type { App, View } from './context';
import { header } from './ui';

export interface ScreenView {
  /** Feuille du bas. */
  title?: Child; body?: Child; snap?: Snap; peek?: number;
  /** Page plein écran. */
  page?: Child;
  /** Sur la carte, sans feuille : bandeau haut, barre du bas, calque. */
  top?: Child; bottom?: Child; overlay?: Child;
}

let app: App;
export const setApp = (value: App) => void (app = value);
export const getApp = () => app;

const wrap = (cls: string, content: Child) => (content === undefined ? undefined : el('div', { class: cls }, content));

function adapt(view: ScreenView): View {
  if (view.page !== undefined) return { kind: 'page', body: wrap('screen-page', view.page)! };
  // Une feuille peut aussi avoir un bandeau en haut (départ et arrivée de l'itinéraire).
  if (view.body !== undefined) return { kind: 'sheet', top: wrap('hud-top', view.top), header: header(view.title ?? '', () => app.router.back()), body: wrap('screen-body', view.body)!, snap: view.snap, peek: view.peek };
  return { kind: 'hud', top: wrap('hud-top', view.top), bottom: wrap('hud-bottom', view.bottom), overlay: wrap('hud-overlay', view.overlay) };
}

export const go = (screen: Screen<ScreenView>) => app.router.push({ name: screen.name, view: () => adapt(screen.view()) });
export const router = {
  back: () => app.router.back(),
  home: () => app.router.home(),
  name: () => app.router.name(),
};

/** Change quand les listes enregistrées changent. */
export const savedVersion = signal(0);
