import { h } from '../../dom';

export type Tone = 'ok' | 'warn' | 'danger';
const toned = (base: string, tone?: Tone) => (tone ? `${base} tone-${tone}` : base);

/** Explication ou état, en gris. `live` : lu à voix haute par les lecteurs d'écran quand il change. */
export const note = (text: string, opts: { live?: boolean; tone?: Tone; strong?: boolean } = {}) =>
  h('p', { className: toned(opts.strong ? 'note strong' : 'note', opts.tone), textContent: text, ...(opts.live ? { role: 'status' } : {}) });

/** Comme `note`, avec des liens ou des boutons à l'intérieur. */
export const noteWith = (...parts: (Node | string)[]) => h('p', { className: 'note' }, ...parts);

/** Texte courant (résumé d'article, bilan). */
export const paragraph = (text: string) => h('p', { className: 'para', textContent: text });

/** Petit texte gris à l'intérieur d'une ligne. */
export const caption = (text: string, tone?: Tone) => h('span', { className: toned('caption', tone), textContent: text });

/** Titre d'une partie dans un panneau. */
export const heading = (text: string) => h('h3', { className: 'heading', textContent: text });

/** « 1 lieu », « 3 lieux » : jamais de « lieu(x) ». */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${Math.abs(n) < 2 ? one : many}`;
