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
