import { h } from '../../dom';
import { caption } from './text';

/** Faits d'une fiche, sur trois colonnes. */
export const facts = (items: [label: string, value: string][]) =>
  h('div', { className: 'facts' }, ...items.map(([label, value]) =>
    h('div', { className: 'fact' }, h('b', { textContent: value }), caption(label))));

/** Chiffres lus en mouvement. `big` : deux colonnes en grand. */
export const metrics = (items: [label: string, value: string][], o: { big?: boolean } = {}) =>
  h('div', { className: o.big ? 'metrics big' : 'metrics' }, ...items.map(([label, value]) =>
    h('div', { className: 'metric' }, h('b', { textContent: value }), h('span', { textContent: label }))));

/** Pastille colorée : numéro de ligne ou de boucle. La couleur vient des données. */
export function badge(text: string, color: string, textColor = '#fff') {
  const el = h('span', { className: 'line-badge', textContent: text });
  el.style.background = color;
  el.style.color = textColor;
  return el;
}

/** Choix en grille d'icônes (catégories). */
export const tileGrid = (items: { label: string; picture: Node; onClick: () => void }[]) =>
  h('div', { className: 'cat-grid' }, ...items.map((i) =>
    h('button', { type: 'button', className: 'tile', onclick: i.onClick }, i.picture, h('span', { textContent: i.label }))));
