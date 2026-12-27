import { $, h } from './dom';
import { ICONS } from './icons';

let onClose: (() => void) | null = null;

export function openPanel(title: string, content: (Node | null | false)[], closed?: () => void) {
  onClose?.();
  onClose = closed ?? null;
  const panel = $('panel');
  const close = h('button', { className: 'icon-button', 'aria-label': 'Fermer', innerHTML: ICONS.close, onclick: closePanel });
  const heading = h('div', {}, h('span', { className: 'panel-kicker', textContent: 'PLANS LIBRE' }), h('h2', { textContent: title }));
  panel.replaceChildren(h('div', { className: 'head' }, heading, close), ...content.filter((c): c is Node => !!c));
  panel.hidden = false;
  panel.scrollTop = 0;
  $('sheet').hidden = false;
  $('sheet').classList.add('has-panel');
  document.body.classList.add('panel-open');
}

export function closePanel() {
  onClose?.();
  onClose = null;
  $('panel').hidden = true;
  $('panel').replaceChildren();
  $('sheet').classList.remove('has-panel');
  $('sheet').hidden = true;
  document.body.classList.remove('panel-open');
}
