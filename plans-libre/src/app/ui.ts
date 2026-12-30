/** Composants de la nouvelle interface, bâtis sur `fw/`. */
import { el, type Child } from '../fw/dom';
import { GLYPHS, type Category } from '../categories';
import { icon, svg, type IconName } from '../icons';

export function badge(c: Category) {
  const span = el('span', { class: 'badge' });
  span.style.background = c.color;
  span.innerHTML = svg(GLYPHS[c.glyph]!); // tracé interne, jamais une donnée externe
  return span;
}

export const iconButton = (name: IconName, label: string, onclick: () => void, cls = 'icon-button') =>
  el('button', { type: 'button', class: cls, 'aria-label': label, onclick }, icon(name));

export const button = (label: string, onclick: () => void, opts: { icon?: IconName; primary?: boolean } = {}) =>
  el('button', { type: 'button', class: `button${opts.primary ? ' primary' : ''}`, onclick }, opts.icon ? icon(opts.icon) : null, label);

export const link = (label: string, href: string, opts: { icon?: IconName; class?: string } = {}) =>
  el('a', { class: opts.class ?? 'button', href, target: href.startsWith('tel:') ? '_self' : '_blank', rel: 'noopener noreferrer' },
    opts.icon ? icon(opts.icon) : null, label);

export const chip = (label: string, onclick: () => void, opts: { lead?: Node; pressed?: () => boolean } = {}) =>
  el('button', { type: 'button', class: 'chip', onclick, ...(opts.pressed ? { 'aria-pressed': () => String(opts.pressed!()) } : {}) },
    opts.lead ?? null, label);

export const row = (lead: Node, title: string, detail: Child, onclick?: () => void) =>
  el(onclick ? 'button' : 'div', { class: 'row', ...(onclick ? { type: 'button', onclick } : {}) },
    el('span', { class: 'row-lead' }, lead),
    el('span', { class: 'row-text' }, el('span', { class: 'row-title' }, title), detail ? el('span', { class: 'row-detail' }, detail) : null));

export const note = (text: Child, tone: '' | 'ok' | 'danger' = '') => el('p', { class: `note ${tone}` }, text);

export const header = (title: string, onClose: () => void, ...below: Child[]) =>
  el('header', { class: 'header' }, el('div', { class: 'header-text' }, el('h2', null, title), below), iconButton('plus', 'Fermer', onClose, 'icon-button close'));

/** Boîte de choix modale. */
export function dialog(title: string, content: (close: () => void) => Child) {
  const node = el('dialog', { class: 'dialog', 'aria-label': title });
  const close = () => { node.close?.(); node.remove(); };
  node.append(el('div', { class: 'header' }, el('h2', null, title), iconButton('plus', 'Fermer', close, 'icon-button close')));
  const body = content(close);
  for (const child of [body].flat()) if (child instanceof Node) node.append(child);
  node.addEventListener('cancel', close);
  document.body.append(node);
  node.showModal?.();
  return close;
}
