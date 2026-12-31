/** Enregistrer un lieu dans une liste, partagé par l'ancienne et la nouvelle interface. */
import { toast } from './dom';
import { distance } from './geo';
import { haptic } from './haptics';
import { folders, refreshPlaces } from './places';
import { newFolder, saveFolder } from './store';
import type { Place } from './place';

export const LIST_NAMES = ['Favoris', 'À essayer', 'Déjà fait', 'Domicile', 'Travail'];

export async function saveTo(place: Place, name: string) {
  const folder = folders.find((f) => f.name === name) ?? newFolder(name);
  const feature = { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [place.lon, place.lat] },
    properties: { name: place.name, description: place.detail } };
  // Domicile et Travail ne désignent qu'un seul lieu.
  const single = name === 'Domicile' || name === 'Travail';
  await saveFolder({ ...folder, features: single ? [feature] : [...folder.features, feature] });
  // Un lieu ne peut pas être à la fois « À essayer » et « Déjà fait ».
  const other = name === 'Déjà fait' ? 'À essayer' : name === 'À essayer' ? 'Déjà fait' : null;
  const old = folders.find((f) => f.name === other);
  if (old) await saveFolder({ ...old, features: old.features.filter((f) => !(f.properties.name === place.name
    && f.geometry.type === 'Point' && distance(f.geometry.coordinates as [number, number], [place.lon, place.lat]) < 30)) });
  await refreshPlaces();
  haptic('success');
  toast(`Enregistré dans « ${name} ».`);
}
