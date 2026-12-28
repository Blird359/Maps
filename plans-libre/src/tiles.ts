/** Calculs de tuiles pour le téléchargement d'une zone. Limites des conditions d'OpenFreeMap. */
export type BBox = [number, number, number, number]; // ouest, sud, est, nord
export const MAX_TILES = 3000;
export const MAX_BYTES = 50 * 1024 * 1024;
export const PARALLEL = 4;
export const MAX_ZOOM = 14;
const AVERAGE_TILE = 35 * 1024; // estimation grossière

export interface Tile { z: number; x: number; y: number }

const tx = (lon: number, z: number) => Math.min(2 ** z - 1, Math.max(0, Math.floor(((lon + 180) / 360) * 2 ** z)));
const ty = (lat: number, z: number) => {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return Math.min(2 ** z - 1, Math.max(0, Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z)));
};

export function countTiles([w, s, e, n]: BBox): number {
  let total = 0;
  for (let z = 0; z <= MAX_ZOOM; z++) total += (tx(e, z) - tx(w, z) + 1) * (ty(s, z) - ty(n, z) + 1);
  return total;
}

export function tilesFor(bbox: BBox): Tile[] {
  const [w, s, e, n] = bbox;
  if (countTiles(bbox) > MAX_TILES) return [];
  const out: Tile[] = [];
  for (let z = 0; z <= MAX_ZOOM; z++)
    for (let x = tx(w, z); x <= tx(e, z); x++)
      for (let y = ty(n, z); y <= ty(s, z); y++) out.push({ z, x, y });
  return out;
}

export function estimate(bbox: BBox) {
  const tiles = countTiles(bbox);
  const terrain = tiles <= MAX_TILES ? demTilesFor(bbox).length : 0;
  const bytes = tiles * AVERAGE_TILE + terrain * DEM_BYTES;
  return { tiles, bytes, ok: tiles <= MAX_TILES && bytes <= MAX_BYTES };
}

/** Tuiles de relief (niveaux 8 à 12) couvrant la zone. */
export function demTilesFor([w, s, e, n]: BBox): Tile[] {
  const out: Tile[] = [];
  for (let z = 8; z <= 12; z++)
    for (let x = tx(w, z); x <= tx(e, z); x++)
      for (let y = ty(n, z); y <= ty(s, z); y++) out.push({ z, x, y });
  return out;
}
export const DEM_BYTES = 150 * 1024; // estimation grossière d'une tuile de relief

export const demKey = (z: number, x: number, y: number) => `/__offline__/dem/${z}/${x}/${y}`;
export const tileKey = (z: number | string, x: number | string, y: number | string) => `/__offline__/tile/${z}/${x}/${y}`;
