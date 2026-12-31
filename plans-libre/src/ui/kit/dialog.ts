import { h } from '../../dom';
import { haptic } from '../../haptics';
import { iconButton } from './button';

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

/** Fenêtre modale basse (choix d'une liste, options…). */
export function dialog(name: string, ...content: (Node | null)[]) {
  const close = () => { back.classList.add('closing'); setTimeout(() => back.remove(), 180); };
  const box = h('div', { className: 'dialog', role: 'dialog', 'aria-label': name },
    h('div', { className: 'dialog-head' }, h('h2', { className: 'title', textContent: name }), iconButton('close', 'Fermer', () => close())),
    ...content);
  const back = h('div', { className: 'backdrop' }, box);
  back.onclick = (e) => { if (e.target === back) close(); };
  swipeToClose(box, close);
  document.body.append(back);
  return { close, box };
}
