/** Panneau inférieur à trois crans (aperçu, moitié, plein écran), glissable au doigt. */
import { $, h } from '../dom';
import { haptic } from '../haptics';

export type Snap = 'peek' | 'half' | 'full';
let snap: Snap = 'half';
let peekHeight = 150;
const desktop = () => matchMedia('(min-width: 760px)').matches;

const el = () => $('sheet');
const body = () => $('sheet-body');

function height(s: Snap) {
  const full = el().offsetHeight || innerHeight - 80;
  return s === 'full' ? full : s === 'half' ? Math.min(full, innerHeight * 0.48) : Math.min(full, peekHeight);
}

export function setSnap(s: Snap, feedback = false) {
  if (feedback && s !== snap) haptic('snap');
  snap = s;
  const sheet = el();
  sheet.dataset.snap = s;
  sheet.style.transform = desktop() ? '' : `translateY(${sheet.offsetHeight - height(s)}px)`;
  document.documentElement.style.setProperty('--sheet-visible', desktop() || sheet.hidden ? '0px' : `${height(s)}px`);
  if (s !== 'full') body().scrollTop = 0;
}

/** Place occupée par le panneau, pour cadrer la carte à côté. */
export const sheetPadding = () => desktop()
  ? { top: 90, bottom: 60, left: el().hidden ? 60 : 450, right: 80 }
  : { top: 150, bottom: (el().hidden ? 60 : Math.min(height(snap), innerHeight * 0.5)) + 30, left: 45, right: 60 };

export function openSheet(content: (Node | null | false)[], opts: { snap?: Snap; peek?: number; header?: Node } = {}) {
  peekHeight = opts.peek ?? 150;
  const sheet = el();
  const wasHidden = sheet.hidden;
  $('sheet-header').replaceChildren(...(opts.header ? [opts.header] : []));
  body().replaceChildren(...content.filter((c): c is Node => !!c));
  body().scrollTop = 0;
  sheet.hidden = false;
  if (wasHidden && !desktop()) {
    sheet.style.transition = 'none';
    sheet.style.transform = `translateY(${sheet.offsetHeight}px)`;
    void sheet.offsetHeight;
    sheet.style.transition = '';
  }
  setSnap(opts.snap ?? 'half');
}

export function closeSheet() {
  el().hidden = true;
  body().replaceChildren();
  $('sheet-header').replaceChildren();
  document.documentElement.style.setProperty('--sheet-visible', '0px');
}

export const sheetBody = body;

export function initSheet() {
  const sheet = el();
  const handle = h('button', { type: 'button', className: 'handle', 'aria-label': 'Agrandir ou réduire le panneau' });
  handle.onclick = () => { if (!moved) setSnap(snap === 'full' ? 'peek' : snap === 'half' ? 'full' : 'half', true); };
  sheet.prepend(handle);

  let start = 0, from = 0, at = 0, velocity = 0, last = 0, moved = false;
  let dragging = false, candidate = false, inBody = false;

  sheet.addEventListener('touchstart', (e) => {
    moved = false;
    if (desktop() || e.touches.length !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, .scroll-x')) return;
    inBody = body().contains(target);
    candidate = true;
    start = e.touches[0]!.clientY;
    from = at = sheet.offsetHeight - height(snap);
    last = e.timeStamp;
    velocity = 0;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (!candidate) return;
    const delta = e.touches[0]!.clientY - start;
    if (!dragging) {
      if (Math.abs(delta) < 6) return;
      // En plein écran, le contenu défile ; le panneau ne suit que si l'on tire vers le bas depuis le haut.
      if (inBody && snap === 'full' && !(delta > 0 && body().scrollTop <= 0)) { candidate = false; return; }
      dragging = moved = true;
      sheet.style.transition = 'none';
    }
    e.preventDefault();
    const next = Math.max(0, from + delta);
    velocity = (next - at) / Math.max(1, e.timeStamp - last);
    at = next;
    last = e.timeStamp;
    sheet.style.transform = `translateY(${next}px)`;
  }, { passive: false });
  const end = () => {
    candidate = false;
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = '';
    // Tiré nettement sous son cran le plus bas : on ferme.
    const close = sheet.querySelector<HTMLButtonElement>('#sheet-header [aria-label="Fermer"]');
    if (close && sheet.offsetHeight - at < height('peek') - 60) {
      haptic('snap');
      setSnap('peek');
      return close.click();
    }
    const visible = sheet.offsetHeight - (at + velocity * 180);
    const order: Snap[] = ['peek', 'half', 'full'];
    const best = order.reduce((a, b) => (Math.abs(height(b) - visible) < Math.abs(height(a) - visible) ? b : a));
    haptic('snap');
    setSnap(best);
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
  addEventListener('resize', () => { if (!sheet.hidden) setSnap(snap); });
}
