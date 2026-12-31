/** Composants de la nouvelle interface, bâtis sur `fw/`. */
import { el, type Child, type Props } from '../fw/dom';
import { onCleanup, signal } from '../fw/signal';
import { haptic } from '../haptics';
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

const tap = (fn: () => void) => () => { haptic('tap'); fn(); };

export interface ButtonOptions { icon?: IconName; primary?: boolean; kind?: 'primary' | 'plain' | 'danger'; wide?: boolean; props?: Props }
export const button = (label: string, onclick: () => void, o: ButtonOptions = {}) =>
  el('button', { type: 'button', class: `button${o.primary || o.kind === 'primary' ? ' primary' : ''}${o.kind === 'danger' ? ' danger' : ''}${o.wide ? ' wide' : ''}`, onclick: tap(onclick), ...o.props },
    o.icon ? icon(o.icon) : null, label);

export const link = (label: string, href: string, opts: { icon?: IconName; class?: string } = {}) =>
  el('a', { class: opts.class ?? 'button', href, target: href.startsWith('tel:') ? '_self' : '_blank', rel: 'noopener noreferrer' },
    opts.icon ? icon(opts.icon) : null, label);

export const chip = (label: string, onclick: () => void, opts: { lead?: Node; pressed?: () => boolean } = {}) =>
  el('button', { type: 'button', class: 'chip', onclick, ...(opts.pressed ? { 'aria-pressed': () => String(opts.pressed!()) } : {}) },
    opts.lead ?? null, label);

/** Ligne : icône, titre, détail ; `end` reste à côté pour ne pas imbriquer des boutons. */
export function row(lead: IconName | Node, title: string, detail?: Child, onclick?: () => void, end?: Node | null) {
  const main = el(onclick ? 'button' : 'div', { class: 'row', ...(onclick ? { type: 'button', onclick } : {}) },
    el('span', { class: 'row-lead' }, typeof lead === 'string' ? icon(lead) : lead),
    el('span', { class: 'row-text' }, el('span', { class: 'row-title' }, title), detail ? el('span', { class: 'row-detail' }, detail) : null));
  return end ? el('div', { class: 'row-wrap' }, main, end) : main;
}

export const note = (text: Child, tone: '' | 'ok' | 'warn' | 'danger' = '') => el('p', { class: `note ${tone}` }, text);

export const header = (title: Child, onClose: () => void, ...below: Child[]) =>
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

export const status = (content: Child) => el('p', { class: 'note', role: 'status' }, content);
export const heading = (text: string) => el('h3', null, text);
export const actions = (...items: Child[]) => el('div', { class: 'actions scroll-x' }, ...items);
export const chips = (...items: Child[]) => el('div', { class: 'chips scroll-x' }, ...items);
export const linkButton = (label: string, href: string, i?: IconName, kind = '') => link(label, href, { icon: i, class: `button ${kind}` });
export const colorBadge = (text: string, color: string, ink = '#fff') => {
  const node = el('span', { class: 'badge' }, text);
  node.style.background = color;
  node.style.color = ink;
  return node;
};
export const facts = (items: [string, string][]) => el('dl', { class: 'facts' }, items.map(([k, v]) => el('div', null, el('dt', null, k), el('dd', null, v))));

export function toggle(label: string, value: boolean, onChange: (v: boolean) => void, hint?: string) {
  const input = el('input', { type: 'checkbox', role: 'switch', checked: value });
  input.onchange = () => { haptic('tap'); onChange(input.checked); };
  return el('label', { class: 'toggle' }, el('span', { class: 'row-text' }, el('span', { class: 'row-title' }, label), hint ? el('span', { class: 'row-detail' }, hint) : null), input);
}

export function segmented<T extends string>(label: string, options: [T, string][], value: T, onChange: (v: T) => void) {
  const current = signal(value);
  return el('fieldset', { class: 'segmented' }, el('legend', null, label), el('div', { class: 'scroll-x' }, options.map(([v, text]) =>
    el('button', { type: 'button', 'aria-pressed': () => String(current() === v), onclick: tap(() => { current.set(v); onChange(v); }) }, text))));
}

export function field(label: string, value: string, onChange: (v: string) => void, props: Props = {}, multiline = false) {
  const input = el(multiline ? 'textarea' : 'input', { value, ...props }) as HTMLInputElement;
  input.onchange = () => onChange(input.value.trim());
  return el('label', { class: 'field' }, el('span', null, label), input);
}

export function fileButton(label: string, onFiles: (files: File[]) => void, props: Props = {}, i: IconName = 'upload') {
  const input = el('input', { type: 'file', class: 'sr-only', ...props });
  input.onchange = () => { const files = [...(input.files ?? [])]; input.value = ''; if (files.length) onFiles(files); };
  return el('label', { class: 'button' }, icon(i), label, input);
}

/** Fenêtre modale à contenu fixe ; fermée aussi quand l'écran qui l'a ouverte disparaît. */
export function modal(title: string, ...content: Child[]) {
  const close = dialog(title, () => el('div', { class: 'dialog-body' }, ...content));
  onCleanup(close);
  return { close };
}
