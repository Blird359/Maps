import { h } from '../../dom';
import { icon, type IconName } from '../../icons';
import { maneuverIcon, maneuverIconSvg } from '../../maneuver';
import { caption, type Tone } from './text';

/** Début de ligne : une icône par son nom, ou un élément (pastille de ligne ou de catégorie). */
export type Lead = IconName | Node;
const lead = (l: Lead) => (typeof l === 'string' ? icon(l, 'row-icon') : l);
const texts = (title: string, sub?: string | null) => h('span', { className: 'row-text' },
  h('span', { className: 'row-title', textContent: title }), sub ? caption(sub) : null);

/** Ligne d'une liste. Avec `onClick`, toute la ligne se touche ; `end` reste à part (interrupteur, corbeille). */
export function row(start: Lead, title: string, sub: string | null = null, onClick?: () => void, ...end: (Node | null | undefined)[]) {
  const main = onClick
    ? h('button', { type: 'button', className: 'row', onclick: onClick }, lead(start), texts(title, sub))
    : h('div', { className: 'row' }, lead(start), texts(title, sub));
  const extra = end.filter((n): n is Node => !!n);
  return h('div', { className: 'row-line' }, main, extra.length ? h('span', { className: 'row-end' }, ...extra) : null);
}

/** Ligne qui mène hors de l'application (site, téléphone). */
export const linkRow = (name: IconName, text: string, href: string) =>
  h('a', { className: 'row', href, ...(/^https?:/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) },
    lead(name), texts(text));

/** Ligne avec une information à droite (prochains passages). */
export const infoRow = (start: Lead, title: string, sub: string | null, aside: Node) =>
  h('div', { className: 'row' }, lead(start), texts(title, sub), aside);

/** Résultat d'une recherche à proximité. `dim` : à vérifier. */
export const resultRow = (title: string, meta: string, onClick: () => void, o: { status?: { text: string; tone: Tone } | null; dim?: boolean } = {}) =>
  h('button', { type: 'button', className: o.dim ? 'result dim' : 'result', onclick: onClick },
    h('span', { className: 'row-title', textContent: title }), caption(meta),
    o.status ? caption(o.status.text, o.status.tone) : null);

/** Étape d'un itinéraire, avec le pictogramme déduit de la consigne. */
export function step(instruction: string, before?: string) {
  const picture = h('span', { className: 'icon' });
  picture.innerHTML = maneuverIconSvg(maneuverIcon(instruction)); // dessin interne, jamais de texte externe
  return h('div', { className: 'step' }, picture, h('span', { textContent: before ? `${before} · ${instruction}` : instruction }));
}
