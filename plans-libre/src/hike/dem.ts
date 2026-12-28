/** Altitudes et pentes lues dans les tuiles de relief Mapterhorn (encodage « terrarium »). */
import type { LngLat } from '../geo';

export const DEM_TILES = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
export const DEM_ZOOM = 12;
export interface Grid { size: number; data: Uint8ClampedArray }

export const demUrl = (z: number, x: number, y: number) =>
  DEM_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

export const terrarium = (g: Grid, x: number, y: number) => {
  const i = (y * g.size + x) * 4;
  return g.data[i]! * 256 + g.data[i + 1]! + g.data[i + 2]! / 256 - 32768;
};

/** Position d'un point dans la grille des tuiles : numéro de tuile et fraction à l'intérieur. */
export function tileAt([lon, lat]: LngLat, z: number) {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  const fx = ((lon + 180) / 360) * n, fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return { x: Math.floor(fx), y: Math.floor(fy), u: fx - Math.floor(fx), v: fy - Math.floor(fy) };
}

export async function decode(blob: Blob): Promise<Grid> {
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bitmap, 0, 0);
  return { size: bitmap.width, data: g.getImageData(0, 0, bitmap.width, bitmap.height).data };
}

const cache = new Map<string, Promise<Grid | null>>();
export function grid(z: number, x: number, y: number): Promise<Grid | null> {
  const key = `${z}/${x}/${y}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(demUrl(z, x, y)).then(async (r) => (r.ok ? decode(await r.blob()) : null)).catch(() => null);
    cache.set(key, pending);
    void pending.then((g) => { if (!g) cache.delete(key); });
    if (cache.size > 40) cache.delete(cache.keys().next().value!);
  }
  return pending;
}

/** Altitude de chaque point, ou null quand le relief n'est pas disponible. */
export async function elevations(points: LngLat[], z = DEM_ZOOM): Promise<(number | null)[]> {
  const out: (number | null)[] = [];
  for (const p of points) {
    const t = tileAt(p, z);
    const g = await grid(z, t.x, t.y);
    out.push(g ? Math.round(terrarium(g, Math.min(g.size - 1, Math.floor(t.u * g.size)), Math.min(g.size - 1, Math.floor(t.v * g.size)))) : null);
  }
  return out;
}

/** Couleurs par classe de pente (degrés). Sous 30°, rien n'est coloré. */
export const SLOPE_CLASSES: [number, [number, number, number]][] = [
  [45, [128, 0, 128]], [40, [210, 30, 30]], [35, [245, 130, 20]], [30, [250, 215, 40]],
];

export function slopeImage(g: Grid, z: number, y: number): Uint8ClampedArray<ArrayBuffer> {
  const { size } = g;
  const out = new Uint8ClampedArray(size * size * 4);
  // Taille d'un pixel au sol, à la latitude du milieu de la tuile.
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)));
  const meters = (40_075_016 * Math.cos(lat)) / (size * 2 ** z);
  const at = (i: number, j: number) => terrarium(g, Math.max(0, Math.min(size - 1, i)), Math.max(0, Math.min(size - 1, j)));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * meters), dy = (at(i, j + 1) - at(i, j - 1)) / (2 * meters);
    const slope = (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
    const hit = SLOPE_CLASSES.find(([min]) => slope >= min);
    if (hit) out.set([...hit[1], 150], (j * size + i) * 4);
  }
  return out;
}
