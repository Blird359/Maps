import { Marker } from 'maplibre-gl';
import { $, h, toast } from './dom';
import { openPanel } from './panel';
import { map } from './map';
import { newFolder, saveFolder } from './store';
import { folders, refreshPlaces } from './places';
import { fetchPlaceInfo, type PlaceInfo } from './place-info';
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

function infoRows(info: PlaceInfo): Node[] {
  const rows: Node[] = [];
  if (info.website) rows.push(h('p', {}, h('a', { href: info.website, target: '_blank', rel: 'noopener noreferrer', textContent: 'Site web ↗' })));
  if (info.phone) rows.push(h('p', {}, h('a', { href: `tel:${info.phone.replace(/[^\d+]/g, '')}`, textContent: info.phone })));
  if (info.openingHours) rows.push(h('p', { className: 'muted', textContent: `Horaires : ${info.openingHours}` }));
  if (info.cuisine) rows.push(h('p', { className: 'muted', textContent: `Cuisine : ${info.cuisine}` }));
  if (info.address) rows.push(h('p', { className: 'muted', textContent: info.address }));
  if (info.description) rows.push(h('p', { textContent: info.description }));
  return rows;
}

/** Complète la fiche avec les tags OSM du lieu ; ignoré si une autre fiche a pris le relais. */
async function enrich(place: Place) {
  if (!place.name || place.name === 'Point sur la carte') return;
  const info = await fetchPlaceInfo(place.lon, place.lat, place.name);
  const panel = $('panel');
  if (!info || panel.hidden || panel.querySelector('h2')?.textContent !== place.name) return;
  const rows = infoRows(info);
  if (rows.length) panel.append(h('h3', { textContent: 'Infos du lieu' }), ...rows);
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
  void enrich(place);
}
