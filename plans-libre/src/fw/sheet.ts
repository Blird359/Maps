/**
 * Feuille à trois crans (aperçu, moitié, plein écran), glissable au doigt ; panneau latéral sur grand écran.
 * Ne connaît ni la carte ni les écrans : on lui donne un en-tête et un contenu.
 */
import { el } from './dom';

export type Snap = 'peek' | 'half' | 'full';
export interface SheetContent { header: Node; body: Node; snap?: Snap; peek?: number; onDismiss?: () => void }

/** Cran le plus proche de la hauteur visée. */
export function nearestSnap(heights: Record<Snap, number>, visible: number): Snap {
  return (['peek', 'half', 'full'] as const).reduce((a, b) => (Math.abs(heights[b] - visible) < Math.abs(heights[a] - visible) ? b : a));
}

export function createSheet(opts: { wide?: () => boolean; onSnap?: () => void } = {}) {
  const wide = opts.wide ?? (() => window.matchMedia?.('(min-width: 760px)').matches ?? false);
  const handle = el('button', { type: 'button', class: 'sheet-handle', 'aria-label': 'Agrandir ou réduire le panneau' });
  const header = el('div', { class: 'sheet-header' });
  const body = el('div', { class: 'sheet-body' });
  const root = el('section', { class: 'sheet', 'aria-label': 'Détails', hidden: true }, handle, header, body);
  let snap: Snap = 'half', peek = 150, dismiss: (() => void) | undefined;

  const full = () => root.offsetHeight || window.innerHeight - 80;
  const heights = (): Record<Snap, number> => ({
    peek: Math.min(full(), peek), half: Math.min(full(), window.innerHeight * 0.48), full: full(),
  });
  /** Hauteur de carte masquée par la feuille. */
  const visible = () => (root.hidden || wide() ? 0 : heights()[snap]);

  function setSnap(next: Snap) {
    snap = next;
    root.dataset.snap = next;
    root.style.transform = wide() ? '' : `translateY(${root.offsetHeight - heights()[next]}px)`;
    document.documentElement.style.setProperty('--sheet-visible', `${visible()}px`);
    if (next !== 'full') body.scrollTop = 0;
    opts.onSnap?.();
  }

  handle.onclick = () => { if (!moved) setSnap(snap === 'full' ? 'peek' : snap === 'half' ? 'full' : 'half'); };

  let start = 0, from = 0, at = 0, velocity = 0, last = 0;
  let moved = false, dragging = false, candidate = false, inBody = false;
  root.addEventListener('touchstart', (e) => {
    moved = false;
    const target = e.target as HTMLElement;
    if (wide() || e.touches.length !== 1 || target.closest('input, .scroll-x')) return;
    inBody = body.contains(target);
    candidate = true;
    start = e.touches[0]!.clientY;
    from = at = root.offsetHeight - heights()[snap];
    last = e.timeStamp;
    velocity = 0;
  }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    if (!candidate) return;
    const delta = e.touches[0]!.clientY - start;
    if (!dragging) {
      if (Math.abs(delta) < 6) return;
      // En plein écran le contenu défile ; la feuille ne suit que si l'on tire vers le bas depuis le haut.
      if (inBody && snap === 'full' && !(delta > 0 && body.scrollTop <= 0)) { candidate = false; return; }
      dragging = moved = true;
      root.style.transition = 'none';
    }
    e.preventDefault();
    const next = Math.max(0, from + delta);
    velocity = (next - at) / Math.max(1, e.timeStamp - last);
    at = next;
    last = e.timeStamp;
    root.style.transform = `translateY(${next}px)`;
  }, { passive: false });
  const end = () => {
    candidate = false;
    if (!dragging) return;
    dragging = false;
    root.style.transition = '';
    // Tirée nettement sous son cran le plus bas : on ferme.
    if (dismiss && root.offsetHeight - at < heights().peek - 60) return dismiss();
    setSnap(nearestSnap(heights(), root.offsetHeight - (at + velocity * 180)));
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
  window.addEventListener('resize', () => { if (!root.hidden) setSnap(snap); });

  return {
    element: root,
    visible,
    setSnap,
    open(content: SheetContent) {
      peek = content.peek ?? 150;
      dismiss = content.onDismiss;
      header.replaceChildren(content.header);
      body.replaceChildren(content.body);
      body.scrollTop = 0;
      root.hidden = false;
      setSnap(content.snap ?? 'half');
    },
    close() {
      root.hidden = true;
      header.replaceChildren();
      body.replaceChildren();
      document.documentElement.style.setProperty('--sheet-visible', '0px');
    },
  };
}
