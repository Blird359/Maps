export type BBox = [number, number, number, number];
export interface ScreenPoint { x: number; y: number }

export function squarePoints(start: ScreenPoint, current: ScreenPoint): [ScreenPoint, ScreenPoint] {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const size = Math.max(Math.abs(dx), Math.abs(dy));
  return [
    { x: start.x, y: start.y },
    { x: start.x + (dx < 0 ? -1 : 1) * size, y: start.y + (dy < 0 ? -1 : 1) * size },
  ];
}

export function bboxFromCorners(
  a: { lon: number; lat: number },
  b: { lon: number; lat: number },
): BBox {
  return [Math.min(a.lon, b.lon), Math.min(a.lat, b.lat), Math.max(a.lon, b.lon), Math.max(a.lat, b.lat)];
}
