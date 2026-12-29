/** Emprises simplifiées (lon, lat) : suffisantes pour activer une couche, pas des frontières officielles. */
export type Ring = [number, number][];
export interface Zone { id: string; ring: Ring }

const box = (id: string, w: number, s: number, e: number, n: number): Zone => ({
  id, ring: [[w, s], [e, s], [e, n], [w, n]],
});

export const FRANCE: Zone[] = [
  { id: 'metropole', ring: [[-5.3, 48.3], [-4.6, 47.6], [-2.6, 46.9], [-1.6, 43.3], [0.7, 42.6], [3.3, 42.3],
    [4.5, 43.2], [7.7, 43.6], [7.2, 45.9], [6.0, 46.2], [8.3, 49.0], [6.2, 49.6], [4.2, 50.1], [2.4, 51.15], [1.4, 50.9], [-1.9, 49.8]] },
  box('corse', 8.4, 41.3, 9.7, 43.1),
  box('guadeloupe', -61.9, 15.8, -60.9, 16.6),
  box('martinique', -61.3, 14.35, -60.75, 14.9),
  box('guyane', -54.7, 2.0, -51.5, 5.9),
  box('reunion', 55.15, -21.45, 55.9, -20.8),
  box('mayotte', 44.95, -13.05, 45.35, -12.6),
];

export const SPAIN: Zone[] = [
  { id: 'peninsule', ring: [[-9.4, 43.0], [-8.0, 43.85], [-1.7, 43.45], [0.7, 42.85], [3.4, 42.45], [3.3, 41.8],
    [0.9, 40.9], [0.1, 38.7], [-2.1, 36.65], [-5.4, 35.95], [-7.5, 37.1], [-7.0, 39.0], [-6.9, 41.0], [-6.2, 41.6], [-8.9, 41.85]] },
  box('baleares', 1.1, 38.6, 4.4, 40.15),
  box('canaries', -18.3, 27.55, -13.3, 29.5),
  box('ceuta', -5.4, 35.85, -5.25, 35.95),
  box('melilla', -3.0, 35.25, -2.9, 35.35),
];

// La Suisse passe après la France dans les photos : son contour peut rester grossier.
export const SWITZERLAND: Zone[] = [
  { id: 'suisse', ring: [[5.95, 46.15], [6.8, 46.4], [7.0, 45.9], [8.4, 45.95], [9.0, 45.82], [9.3, 46.5], [10.45, 46.55],
    [10.5, 46.95], [9.55, 47.5], [8.55, 47.8], [7.6, 47.6], [6.9, 47.4], [6.1, 46.6]] },
];

export const USA: Zone[] = [
  { id: 'continent', ring: [[-124.8, 48.4], [-123, 49], [-95.2, 49], [-89, 48], [-83, 46], [-82.4, 43], [-79, 43.3], [-75, 45],
    [-69.2, 47.4], [-67, 45], [-70, 41.5], [-75.5, 35.2], [-81, 31], [-80, 25], [-81.8, 24.5], [-83, 29], [-89, 30.2], [-94, 29.5],
    [-97.3, 26], [-101, 29.7], [-106.5, 31.8], [-111, 31.3], [-117.1, 32.5], [-122, 36.5], [-124.4, 40.4]] },
  box('alaska', -168, 54, -141, 71.5),
  box('hawai', -160.3, 18.9, -154.8, 22.3),
];

export function inRing([x, y]: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const zoneAt = (zones: Zone[], p: [number, number]): Zone | undefined => zones.find((z) => inRing(p, z.ring));

export function bounds(ring: Ring): [number, number, number, number] {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
