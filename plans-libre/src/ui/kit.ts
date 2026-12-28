import { h } from '../dom';
import { icon, type IconName } from './icons';
import { haptic } from './haptics';

export const button = (label: string, onClick: () => void, opts: { icon?: IconName; kind?: string; aria?: string } = {}) =>
  h('button', { type: 'button', className: `btn ${opts.kind ?? ''}`, onclick: onClick, ...(opts.aria ? { 'aria-label': opts.aria } : {}) },
    opts.icon ? icon(opts.icon) : null, label ? h('span', { textContent: label }) : null);

export const iconButton = (name: IconName, aria: string, onClick: () => void, cls = '') =>
  h('button', { type: 'button', className: `icon-btn ${cls}`, 'aria-label': aria, title: aria, onclick: onClick }, icon(name));

export const row = (name: IconName, title: string, sub: string | null, onClick?: () => void, end?: Node) => {
  const body = [icon(name, 'row-icon'), h('span', { className: 'row-text' },
    h('span', { className: 'row-title', textContent: title }), sub ? h('span', { className: 'muted', textContent: sub }) : null)];
  return onClick
    ? h('div', { className: 'row-line' }, h('button', { type: 'button', className: 'row', onclick: onClick }, ...body), end)
    : h('div', { className: 'row-line' }, h('div', { className: 'row' }, ...body), end);
};

export function toggle(label: string, checked: boolean, onChange: (v: boolean) => void, hint?: string) {
  const input = h('input', { type: 'checkbox', checked, className: 'switch', role: 'switch' });
  input.setAttribute('switch', ''); // interrupteur natif avec retour tactile sur iPhone
  input.onchange = () => { haptic('tap'); onChange(input.checked); };
  return h('label', { className: 'setting' },
    h('span', { className: 'row-text' }, h('span', { className: 'row-title', textContent: label }),
      hint ? h('span', { className: 'muted', textContent: hint }) : null), input);
}

export function segmented<T extends string>(label: string, options: [T, string][], value: T, onChange: (v: T) => void) {
  const buttons = options.map(([id, text]) => h('button', { type: 'button', textContent: text, 'aria-pressed': String(id === value),
    onclick: () => {
      haptic('tap');
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i]![0] === id)));
      onChange(id);
    } }));
  return h('div', { className: 'setting column' }, h('span', { className: 'row-title', textContent: label }),
    h('div', { className: 'segmented', role: 'group', 'aria-label': label }, ...buttons));
}

/** Tirer une fenêtre vers le bas la ferme. */
function swipeToClose(box: HTMLElement, close: () => void) {
  let start: number | null = null, delta = 0;
  box.addEventListener('touchstart', (e) => {
    start = e.touches.length === 1 && box.scrollTop <= 0 && !(e.target as HTMLElement).closest('input, textarea') ? e.touches[0]!.clientY : null;
    delta = 0;
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (start === null) return;
    delta = e.touches[0]!.clientY - start;
    if (delta <= 0) return void (box.style.transform = '');
    e.preventDefault();
    box.style.transform = `translateY(${delta}px)`;
  }, { passive: false });
  const end = () => {
    if (start !== null && delta > 90) { haptic('snap'); close(); }
    else box.style.transform = '';
    start = null;
  };
  box.addEventListener('touchend', end);
  box.addEventListener('touchcancel', end);
}

/** Fenêtre modale basse (choix d'une liste, couches…). */
export function dialog(title: string, ...content: (Node | null)[]) {
  const close = () => { back.classList.add('closing'); setTimeout(() => back.remove(), 180); };
  const box = h('div', { className: 'dialog', role: 'dialog', 'aria-label': title },
    h('div', { className: 'dialog-head' }, h('h2', { textContent: title }), iconButton('close', 'Fermer', () => close())),
    ...content);
  const back = h('div', { className: 'backdrop' }, box);
  back.onclick = (e) => { if (e.target === back) close(); };
  swipeToClose(box, close);
  document.body.append(back);
  return { close, box };
}
