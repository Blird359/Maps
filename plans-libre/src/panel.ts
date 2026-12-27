import { $, h } from './dom';

let onClose: (() => void) | null = null;

/** Contenu du panneau du bas (colonne de gauche sur grand écran). */
export function openPanel(title: string, content: (Node | null | false)[], closed?: () => void) {
  onClose?.();
  onClose = closed ?? null;
  const panel = $('panel');
  const close = h('button', { textContent: '✕', 'aria-label': 'Fermer', onclick: closePanel });
  panel.replaceChildren(h('div', { className: 'head' }, h('h2', { textContent: title }), close), ...content.filter((c): c is Node => !!c));
  panel.hidden = false;
  panel.scrollTop = 0;
}

export function closePanel() {
  onClose?.();
  onClose = null;
  $('panel').hidden = true;
  $('panel').replaceChildren();
}
