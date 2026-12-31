import { h } from '../../dom';
import { icon, type IconName } from '../../icons';
import { haptic } from '../../haptics';

/** `secondary` par défaut. Un écran n'a qu'une action `primary`. */
export type Variant = 'primary' | 'secondary' | 'danger';
export interface ButtonOptions {
  icon?: IconName;
  variant?: Variant;
  /** Toute la largeur (action principale d'un panneau). */
  block?: boolean;
  /** Posé sur la carte : fond opaque et ombre. */
  floating?: boolean;
  /** Plus étroit, pour une barre de cinq commandes. */
  compact?: boolean;
  aria?: string;
  disabled?: boolean;
}

const classes = (o: ButtonOptions) => ['btn', o.variant === 'secondary' ? '' : o.variant, o.block && 'block', o.floating && 'floating', o.compact && 'compact']
  .filter(Boolean).join(' ');
const content = (label: string, name?: IconName) => [name ? icon(name) : null, label ? h('span', { textContent: label }) : null];

export const button = (label: string, onClick: () => void, o: ButtonOptions = {}) =>
  h('button', { type: 'button', className: classes(o), onclick: onClick, disabled: !!o.disabled, ...(o.aria ? { 'aria-label': o.aria } : {}) },
    ...content(label, o.icon));

/** Un lien qui a l'air d'un bouton (appel, SMS, site). Les liens web s'ouvrent à part. */
export const linkButton = (label: string, href: string, o: ButtonOptions = {}) =>
  h('a', { className: classes(o), href, ...(/^https?:/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) },
    ...content(label, o.icon));

/** Bouton qui ouvre le sélecteur de fichiers ou l'appareil photo. */
export function fileButton(label: string, onFiles: (files: File[]) => void, o: ButtonOptions & { accept?: string; multiple?: boolean; capture?: boolean } = {}) {
  const input = h('input', { type: 'file', multiple: !!o.multiple });
  if (o.accept) input.accept = o.accept;
  if (o.capture) input.setAttribute('capture', 'environment');
  input.onchange = () => onFiles([...(input.files ?? [])]);
  return h('label', { className: `${classes(o)} file` }, ...content(label, o.icon), input);
}

/** Bouton sans texte : `aria` dit ce qu'il fait. */
export const iconButton = (name: IconName, aria: string, onClick: () => void, o: { round?: boolean } = {}) =>
  h('button', { type: 'button', className: o.round ? 'icon-btn round' : 'icon-btn', 'aria-label': aria, title: aria, onclick: onClick }, icon(name));

/** Boutons côte à côte. `scroll` : une seule ligne qui défile. */
export const actions = (items: (Node | null | false | undefined)[], o: { scroll?: boolean } = {}) =>
  h('div', { className: o.scroll ? 'actions scroll-x' : 'actions' }, ...items);

/** Puce : filtre (`pressed` défini) ou raccourci. */
export function chip(label: string, onClick: () => void, o: { pressed?: boolean; lead?: Node } = {}) {
  return h('button', { type: 'button', className: 'chip', ...(o.pressed === undefined ? {} : { 'aria-pressed': String(o.pressed) }),
    onclick: () => { haptic('tap'); onClick(); } }, o.lead ?? null, h('span', { textContent: label }));
}

export const chips = (items: (Node | null | false)[], o: { scroll?: boolean; solid?: boolean; floating?: boolean } = {}) =>
  h('div', { className: ['chips', o.scroll && 'scroll-x', o.solid && 'solid', o.floating && 'floating'].filter(Boolean).join(' ') }, ...items);
