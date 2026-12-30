import { h } from '../../dom';
import { haptic } from '../../haptics';
import { iconButton } from './button';

/** En-tête d'un panneau : retour éventuel, titre (et ce qui va dessous), fermer. */
export function header(title: string | Node, o: { onClose?: () => void; onBack?: () => void; below?: Node[] } = {}) {
  const heading = typeof title === 'string' ? h('h2', { className: 'title', textContent: title }) : title;
  return h('div', { className: 'place-head' },
    o.onBack ? iconButton('back', 'Retour', o.onBack) : null,
    o.below ? h('div', {}, heading, ...o.below) : heading,
    o.onClose ? iconButton('close', 'Fermer', o.onClose, { round: true }) : null);
}

/** Titre seul, pour composer un en-tête plus riche. */
export const title = (...parts: (Node | string)[]) => h('h2', { className: 'title' }, ...parts);

/** Onglets à l'intérieur d'un panneau. */
export function tabs(items: { label: string; panel: HTMLElement; hidden?: boolean }[], onSelect?: (index: number) => void) {
  const buttons = items.map((item, i) => h('button', { type: 'button', textContent: item.label, role: 'tab', 'aria-selected': String(i === 0), hidden: !!item.hidden,
    onclick: () => {
      haptic('tap');
      items.forEach((other, j) => { other.panel.hidden = j !== i; buttons[j]!.setAttribute('aria-selected', String(j === i)); });
      onSelect?.(i);
    } }));
  items.forEach((item, i) => (item.panel.hidden = i !== 0));
  return h('div', { className: 'tabs', role: 'tablist' }, ...buttons);
}
