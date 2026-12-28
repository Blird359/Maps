/** Sentiers gardés avec les zones hors ligne. */
import { settings } from '../dom';
import type { Trail } from './trails';

const all = () => settings.get<Record<string, Trail[]>>('trails', {});
export const offlineTrails = () => Object.values(all()).flat().filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
export function keepTrails(packId: string, trails: Trail[]) {
  const data = { ...all(), [packId]: trails };
  try { localStorage.setItem('plans.trails', JSON.stringify(data)); return true; } catch { return false; }
}
export function dropTrails(packId: string) {
  const data = all();
  delete data[packId];
  settings.set('trails', data);
}
