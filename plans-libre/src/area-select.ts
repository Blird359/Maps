import { h } from './dom';
import { map } from './map';
import { bboxFromCorners, squarePoints, type BBox, type ScreenPoint } from './area-geometry';

export type { BBox, ScreenPoint } from './area-geometry';

let activeCleanup: (() => void) | null = null;

export function cancelAreaSelection() {
  activeCleanup?.();
}

export function selectArea(onSelect: (bbox: BBox) => void, onCancel?: () => void) {
  cancelAreaSelection();
  const container = map.getContainer();
  const surface = h('div', { className: 'area-select-surface' });
  const rectangle = h('div', { className: 'area-select-rectangle', hidden: true });
  const cancel = h('button', { type: 'button', textContent: 'Annuler', onclick: () => finish(null) });
  const hint = h('div', { className: 'area-select-hint card' },
    h('strong', { textContent: 'Dessinez un carré' }),
    h('span', { textContent: 'Glissez pour définir la zone à télécharger' }), cancel);
  surface.append(rectangle);
  container.append(surface, hint);

  const handlers = [map.dragPan, map.scrollZoom, map.boxZoom, map.doubleClickZoom, map.touchZoomRotate];
  handlers.forEach((handler) => handler.disable());
  let start: ScreenPoint | null = null;
  let pointerId: number | null = null;
  let finished = false;

  const point = (event: PointerEvent): ScreenPoint => {
    const rect = surface.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
    };
  };

  const draw = (current: ScreenPoint) => {
    if (!start) return;
    const [a, b] = squarePoints(start, current);
    rectangle.hidden = false;
    rectangle.style.left = `${Math.min(a.x, b.x)}px`;
    rectangle.style.top = `${Math.min(a.y, b.y)}px`;
    rectangle.style.width = `${Math.abs(b.x - a.x)}px`;
    rectangle.style.height = `${Math.abs(b.y - a.y)}px`;
  };

  const cleanup = () => {
    surface.remove();
    hint.remove();
    document.removeEventListener('keydown', onKey);
    handlers.forEach((handler) => handler.enable());
    activeCleanup = null;
  };

  function finish(bbox: BBox | null) {
    if (finished) return;
    finished = true;
    cleanup();
    if (bbox) onSelect(bbox);
    else onCancel?.();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') finish(null);
  }

  surface.onpointerdown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    start = point(event);
    pointerId = event.pointerId;
    surface.setPointerCapture(pointerId);
    draw(start);
  };
  surface.onpointermove = (event) => {
    if (start === null || event.pointerId !== pointerId) return;
    event.preventDefault();
    draw(point(event));
  };
  surface.onpointerup = (event) => {
    if (start === null || event.pointerId !== pointerId) return;
    event.preventDefault();
    const current = point(event);
    const [a, b] = squarePoints(start, current);
    const size = Math.abs(b.x - a.x);
    start = null;
    pointerId = null;
    if (size < 20) {
      finish(null);
      return;
    }
    const first = map.unproject([Math.min(a.x, b.x), Math.min(a.y, b.y)]);
    const second = map.unproject([Math.max(a.x, b.x), Math.max(a.y, b.y)]);
    finish(bboxFromCorners({ lon: first.lng, lat: first.lat }, { lon: second.lng, lat: second.lat }));
  };
  surface.onpointercancel = () => finish(null);
  document.addEventListener('keydown', onKey);
  activeCleanup = () => finish(null);
}
