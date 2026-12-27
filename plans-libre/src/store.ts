import { openDB, type IDBPDatabase } from 'idb';
import type { PlaceFeature } from './importers';

export interface Folder { id: string; name: string; visible: boolean; features: PlaceFeature[] }

let db: Promise<IDBPDatabase> | null = null;
const open = () => (db ??= openDB('plans-libre', 1, {
  upgrade: (d) => void d.createObjectStore('folders', { keyPath: 'id' }),
}));

export const listFolders = async (): Promise<Folder[]> =>
  ((await (await open()).getAll('folders')) as Folder[]).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
export const saveFolder = async (f: Folder) => void (await (await open()).put('folders', f));
export const deleteFolder = async (id: string) => void (await (await open()).delete('folders', id));
export const newFolder = (name: string, features: PlaceFeature[] = []): Folder =>
  ({ id: crypto.randomUUID(), name, visible: true, features });
