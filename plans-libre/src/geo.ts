export type LngLat = [number, number];
const RAD = Math.PI / 180;

export function distance(a: LngLat, b: LngLat): number {
  const h = Math.sin((b[1] - a[1]) * RAD / 2) ** 2
    + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin((b[0] - a[0]) * RAD / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Décalage en mètres (est, nord) de `p` par rapport à `o`. */
export const toMeters = (o: LngLat, p: LngLat): [number, number] =>
  [(p[0] - o[0]) * 111_320 * Math.cos(o[1] * RAD), (p[1] - o[1]) * 110_540];
export const fromMeters = (o: LngLat, [x, y]: [number, number]): LngLat =>
  [o[0] + x / (111_320 * Math.cos(o[1] * RAD)), o[1] + y / 110_540];

export function circle(center: LngLat, radius: number, steps = 72): LngLat[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI;
    return fromMeters(center, [radius * Math.cos(a), radius * Math.sin(a)]);
  });
}

export const metersPerPixel = (lat: number, zoom: number) => (40_075_016 * Math.cos(lat * RAD)) / (512 * 2 ** zoom);
