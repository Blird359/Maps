import { openDB, type IDBPDatabase } from 'idb';
import type { PlaceFeature } from './importers';

export interface Folder { id: string; name: string; visible: boolean; features: PlaceFeature[] }

/** Route OSM téléchargée (Overpass « out geom »). */
export interface OsmWay { id: number; tags?: Record<string, string>; geometry: { lat: number; lon: number }[] }
/** Zone téléchargée pour les itinéraires hors connexion. bbox = [ouest, sud, est, nord]. */
export interface ZoneData { id: string; name: string; bbox: [number, number, number, number]; ways: OsmWay[]; createdAt: number;
  /** Feux de circulation [lon, lat], pour estimer les durées. */
  signals?: [number, number][] }

let db: Promise<IDBPDatabase> | null = null;
const open = () => (db ??= openDB('plans-libre', 2, {
  upgrade: (d) => {
    if (!d.objectStoreNames.contains('folders')) d.createObjectStore('folders', { keyPath: 'id' });
    if (!d.objectStoreNames.contains('zones')) d.createObjectStore('zones', { keyPath: 'id' });
  },
}));

export const listFolders = async (): Promise<Folder[]> =>
  ((await (await open()).getAll('folders')) as Folder[]).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
export const saveFolder = async (f: Folder) => void (await (await open()).put('folders', f));
export const deleteFolder = async (id: string) => void (await (await open()).delete('folders', id));
export const newFolder = (name: string, features: PlaceFeature[] = []): Folder =>
  ({ id: crypto.randomUUID(), name, visible: true, features });

export const listZones = async (): Promise<ZoneData[]> =>
  ((await (await open()).getAll('zones')) as ZoneData[]).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
export const saveZone = async (z: ZoneData) => void (await (await open()).put('zones', z));
export const deleteZone = async (id: string) => void (await (await open()).delete('zones', id));
