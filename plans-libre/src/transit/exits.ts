/** Sorties de métro : points `railway=subway_entrance` d'OpenStreetMap, avec leur numéro. */
import { OVERPASS_URL } from '../config';
import type { BBox } from './lines';

export interface Exit { id: number; ref: string; name: string; lon: number; lat: number; wheelchair?: boolean }
export interface ExitNode { id: number; lat: number; lon: number; tags?: Record<string, string> }

export const exitsQuery = ([w, s, e, n]: BBox) =>
  `[out:json][timeout:20];node["railway"="subway_entrance"](${s},${w},${n},${e});out 300;`;

export const toExits = (nodes: ExitNode[]): Exit[] => nodes.map((node) => {
  const t = node.tags ?? {};
  return { id: node.id, ref: t.ref ?? '', name: t.name ?? t.description ?? '', lon: node.lon, lat: node.lat,
    wheelchair: t.wheelchair === 'yes' ? true : t.wheelchair === 'no' ? false : undefined };
});

export const exitTitle = (e: Exit) => (e.ref ? `Sortie ${e.ref}` : 'Sortie de métro');

export async function fetchExits(bbox: BBox, signal?: AbortSignal): Promise<Exit[]> {
  const res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: exitsQuery(bbox) }), signal });
  if (!res.ok) throw new Error('Sorties de métro indisponibles : serveur saturé, réessayez.');
  return toExits(((await res.json()) as { elements?: ExitNode[] }).elements ?? []);
}
