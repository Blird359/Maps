import { Marker } from 'maplibre-gl';
import { h, toast } from './dom';
import { openPanel } from './panel';
import { map } from './map';
import { newFolder, saveFolder } from './store';
import { folders, refreshPlaces } from './places';
import { setDeparture, showDirections } from './ui-route';

export interface Place { lon: number; lat: number; name: string; detail?: string }

let marker: Marker | null = null;

async function save(place: Place, folderId: string) {
  const folder = folders.find((f) => f.id === folderId) ?? newFolder('Favoris');
  await saveFolder({ ...folder, features: [...folder.features, { type: 'Feature',
    geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
    properties: { name: place.name, description: place.detail } }] });
  await refreshPlaces();
  toast(`Enregistré dans « ${folder.name} ».`);
}

export function showPlace(place: Place, remove?: () => void) {
  const select = h('select', { 'aria-label': 'Dossier' },
    ...(folders.length ? folders : [{ id: '', name: 'Favoris' }]).map((f) => h('option', { value: f.id, textContent: f.name })));
  openPanel(place.name, [
    place.detail ? h('p', { className: 'muted', textContent: place.detail }) : null,
    h('p', { className: 'muted', textContent: `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}` }),
    h('div', { className: 'row' },
      h('button', { className: 'primary', textContent: 'Itinéraire', onclick: () => showDirections(place) }),
      h('button', { textContent: 'Partir d’ici', onclick: () => setDeparture(place) }),
      remove
        ? h('button', { className: 'danger', textContent: 'Retirer du dossier', onclick: remove })
        : h('button', { textContent: 'Enregistrer', onclick: () => void save(place, select.value) }),
      !remove && select),
  ], () => { marker?.remove(); marker = null; });
  marker = new Marker({ color: '#e5484d' }).setLngLat([place.lon, place.lat]).addTo(map);
}
