/** Un itinéraire vu comme un rail : distance parcourue, point et cap à une distance donnée. */
import { distance, type LngLat } from './geo';

export function createPath(coords: LngLat[]) {
  const at = [0];
  for (let i = 1; i < coords.length; i++) at.push(at[i - 1]! + distance(coords[i - 1]!, coords[i]!));
  const total = at[at.length - 1]!;

  const segment = (s: number) => {
    let lo = 0, hi = coords.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (at[mid]! <= s) lo = mid; else hi = mid - 1; }
    return Math.max(0, lo);
  };
  const point = (s: number): LngLat => {
    if (coords.length < 2) return coords[0]!;
    const c = Math.min(total, Math.max(0, s));
    const i = segment(c);
    const span = at[i + 1]! - at[i]!;
    const t = span ? (c - at[i]!) / span : 0;
    const a = coords[i]!, b = coords[i + 1]!;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  /** Cap de la corde entre un peu avant et un peu après : les ronds-points tournent sans à-coups. */
  const heading = (s: number) => {
    const from = point(Math.min(s - 4, total - 12)), to = point(Math.max(s + 8, 12));
    const dx = (to[0] - from[0]) * Math.cos((from[1] * Math.PI) / 180), dy = to[1] - from[1];
    return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  };
  /**
   * Distance parcourue la plus proche de `p`. Avec `hint`, on cherche d'abord autour de la position
   * précédente : un trajet qui repasse au même endroit ne fait pas sauter la voiture.
   */
  const project = (p: LngLat, hint?: number): { s: number; off: number } => {
    const k = Math.cos((p[1] * Math.PI) / 180);
    const search = (min: number, max: number) => {
      let best = { s: 0, off: Infinity };
      for (let i = 0; i < coords.length - 1; i++) {
        if (at[i + 1]! < min || at[i]! > max) continue;
        const a = coords[i]!, b = coords[i + 1]!;
        const ax = (a[0] - p[0]) * k, ay = a[1] - p[1], dx = (b[0] - a[0]) * k, dy = b[1] - a[1];
        const len = dx * dx + dy * dy;
        const t = len ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len)) : 0;
        const off = Math.hypot(ax + dx * t, ay + dy * t) * 111_195;
        if (off < best.off) best = { s: at[i]! + (at[i + 1]! - at[i]!) * t, off };
      }
      return best;
    };
    if (hint !== undefined) {
      const near = search(hint - 40, hint + 250);
      if (near.off < 25) return near;
    }
    return search(0, total);
  };
  return { total, at, coords, point, heading, project };
}
export type Path = ReturnType<typeof createPath>;

/** Où l'autre itinéraire quitte le premier (mètres sur chacun), ou null s'ils se confondent. */
export function fork(main: Path, other: Path): { main: number; other: number } | null {
  let shared = 0;
  for (let s = 0; s <= other.total; s += 25) {
    const hit = main.project(other.point(s));
    if (hit.off > 30) return { main: shared, other: s };
    shared = hit.s;
  }
  return null;
}

/** Zoom pendant le trajet : large quand on va vite, serré à l'approche d'une manœuvre. */
export function navZoom(mode: 'auto' | 'pedestrian' | 'bicycle', speed: number, toManeuver: number): number {
  if (mode !== 'auto') return toManeuver < 60 ? 18.3 : 17.5;
  const steps: [number, number][] = [[8, 17.4], [14, 16.8], [22, 16.1], [36, 15.1]];
  let zoom = steps[0]![1];
  for (let i = 1; i < steps.length; i++) {
    const [v0, z0] = steps[i - 1]!, [v1, z1] = steps[i]!;
    if (speed > v0) zoom = z0 + (z1 - z0) * Math.min(1, (speed - v0) / (v1 - v0));
  }
  const near = Math.max(120, speed * 10);
  return toManeuver < near ? Math.max(zoom, 17.5) : zoom;
}
