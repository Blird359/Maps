/** Téléchargement d'une zone de la carte (tuiles + polices) dans le Cache Storage. */
import { PLANET_TILEJSON, GLYPHS_URL } from './config';
import { settings } from './dom';
import { MAX_BYTES, PARALLEL, demKey, demTilesFor, tileKey, tilesFor, type BBox } from './tiles';
import { demUrl } from './hike/dem';

export const CACHE = 'plans-offline';
export interface Pack { id: string; name: string; bbox: BBox; bytes: number; tiles: number; createdAt: number; zoneId?: string }

export const listPacks = () => settings.get<Pack[]>('packs', []);
const savePacks = (p: Pack[]) => settings.set('packs', p);

const FONTS = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic'];
const RANGES = ['0-255', '256-511', '8192-8447'];

export async function downloadPack(bbox: BBox, name: string, onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<Pack> {
  if (!('caches' in window)) throw new Error('Ce navigateur ne permet pas le stockage hors ligne.');
  const tiles = tilesFor(bbox);
  if (!tiles.length) throw new Error('Zone trop grande : dessinez un rectangle plus petit.');
  const cache = await caches.open(CACHE);
  const meta = await fetch(PLANET_TILEJSON, { signal });
  if (!meta.ok) throw new Error('Serveur de cartes injoignable.');
  const template = ((await meta.clone().json()) as { tiles: string[] }).tiles[0]!;
  await cache.put(PLANET_TILEJSON, meta);
  for (const font of FONTS) for (const range of RANGES) {
    const url = GLYPHS_URL.replace('{fontstack}', encodeURIComponent(font)).replace('{range}', range);
    const res = await fetch(url, { signal }).catch(() => null);
    if (res?.ok) await cache.put(url, res);
  }
  let done = 0, bytes = 0, next = 0, failed = 0;
  const worker = async () => {
    while (next < tiles.length) {
      const { z, x, y } = tiles[next++]!;
      signal.throwIfAborted();
      const res = await fetch(template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), { signal });
      if (res.ok) {
        const body = await res.arrayBuffer();
        bytes += body.byteLength;
        if (bytes > MAX_BYTES) throw new Error('Zone trop lourde (plus de 50 Mo) : dessinez plus petit.');
        await cache.put(tileKey(z, x, y), new Response(body, { headers: { 'content-type': 'application/x-protobuf' } }));
      } else if (res.status !== 404 && res.status !== 204) failed++;
      onProgress(++done, tiles.length);
    }
  };
  try {
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    if (failed > tiles.length / 20) throw new Error('Trop de tuiles manquantes, réessayez plus tard.');
    // Relief (altitudes, courbes, pentes) : une tuile après l'autre.
    await cache.put('https://tiles.mapterhorn.com/tilejson.json', await fetch('https://tiles.mapterhorn.com/tilejson.json', { signal }));
    for (const { z, x, y } of demTilesFor(bbox)) {
      const res = await fetch(demUrl(z, x, y), { signal });
      if (!res.ok) continue;
      const body = await res.arrayBuffer();
      bytes += body.byteLength;
      if (bytes > MAX_BYTES) throw new Error('Zone trop lourde (plus de 50 Mo) : dessinez plus petit.');
      await cache.put(demKey(z, x, y), new Response(body, { headers: { 'content-type': 'image/webp' } }));
    }
  } catch (e) {
    next = tiles.length;
    await prune(listPacks());
    throw e;
  }
  const pack: Pack = { id: crypto.randomUUID(), name, bbox, bytes, tiles: tiles.length, createdAt: Date.now() };
  savePacks([...listPacks(), pack]);
  void navigator.storage?.persist?.();
  return pack;
}

/** Supprime les tuiles qui n'appartiennent plus à aucune zone. */
async function prune(packs: Pack[]) {
  const keep = new Set(packs.flatMap((p) => [...tilesFor(p.bbox).map((t) => tileKey(t.z, t.x, t.y)),
    ...demTilesFor(p.bbox).map((t) => demKey(t.z, t.x, t.y))]));
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/__offline__/') && !keep.has(path)) await cache.delete(req);
  }
  if (!packs.length) await caches.delete(CACHE);
}

export async function deletePack(id: string) {
  const rest = listPacks().filter((p) => p.id !== id);
  savePacks(rest);
  await prune(rest);
}

export function updatePack(id: string, patch: Partial<Pack>) {
  savePacks(listPacks().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}
