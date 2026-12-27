import { Marker } from 'maplibre-gl';
import { $, h, toast } from './dom';
import { openPanel } from './panel';
import { map } from './map';
import { newFolder, saveFolder } from './store';
import { folders, refreshPlaces } from './places';
import { fetchPlaceInfo, type PlaceInfo } from './place-info';
import { fetchPhotos } from './photos';
import { setDeparture, showDirections } from './ui-route';
import { icon } from './ui-icons';

export interface Place {
  lon: number;
  lat: number;
  name: string;
  detail?: string;
  category?: string;
  osmType?: string;
  osmId?: number;
}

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
  if (info.website) rows.push(h('p', {}, h('a', { href: info.website, target: '_blank', rel: 'noopener noreferrer' }, icon('globe'), h('span', { textContent: 'Site web' }))));
  if (info.phone) rows.push(h('p', {}, h('a', { href: `tel:${info.phone.replace(/[^\d+]/g, '')}` }, icon('phone'), h('span', { textContent: info.phone }))));
  if (info.openingHours) rows.push(h('p', { className: 'muted', textContent: `Horaires : ${info.openingHours}` }));
  if (info.cuisine) rows.push(h('p', { className: 'muted', textContent: `Cuisine : ${info.cuisine}` }));
  if (info.address) rows.push(h('p', { className: 'muted', textContent: info.address }));
  if (info.description) rows.push(h('p', { textContent: info.description }));
  return rows;
}

/** La fiche est-elle encore celle de ce lieu ? */
const isCurrentPlace = (place: Place) => {
  const panel = $('panel');
  return !panel.hidden && panel.querySelector('h2')?.textContent === place.name;
};

/** Complète la fiche avec les tags OSM et les photos Commons ; ignoré si une autre fiche a pris le relais. */
async function enrich(place: Place) {
  if (!place.name || place.name === 'Point sur la carte') return;
  const info = await fetchPlaceInfo(place.lon, place.lat, place.name,
    place.osmType && place.osmId ? { type: place.osmType, id: place.osmId } : undefined);
  if (info && isCurrentPlace(place)) {
    const rows = infoRows(info);
    if (rows.length) $('panel').append(h('h3', { textContent: 'Infos du lieu' }), ...rows);
  }
  const photos = await fetchPhotos(place.name);
  if (!photos.length || !isCurrentPlace(place)) return;
  $('panel').append(
    h('h3', { textContent: 'Photos · Wikimedia Commons' }),
    h('div', { className: 'photo-grid' }, ...photos.map((p) =>
      h('a', { className: 'photo', href: p.url, target: '_blank', rel: 'noopener noreferrer' },
        h('img', { src: p.thumb, alt: `${place.name} — ${p.credit}`, loading: 'lazy' }),
        h('span', { className: 'muted', textContent: `${p.credit}${p.license ? ` · ${p.license}` : ''}` })))),
  );
}

export function showPlace(place: Place, remove?: () => void) {
  const select = h('select', { 'aria-label': 'Dossier' },
    ...(folders.length ? folders : [{ id: '', name: 'Favoris' }]).map((f) => h('option', { value: f.id, textContent: f.name })));
  openPanel(place.name, [
    place.detail ? h('p', { className: 'muted', textContent: place.detail }) : null,
    h('p', { className: 'muted', textContent: `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}` }),
    h('div', { className: 'row' },
      h('button', { className: 'primary', onclick: () => showDirections(place) }, icon('route'), h('span', { textContent: 'Itinéraire' })),
      h('button', { onclick: () => setDeparture(place) }, icon('navigation'), h('span', { textContent: 'Partir d’ici' })),
      remove
        ? h('button', { className: 'danger', onclick: remove }, icon('trash'), h('span', { textContent: 'Retirer du dossier' }))
        : h('button', { onclick: () => void save(place, select.value) }, icon('save'), h('span', { textContent: 'Enregistrer' })),
      !remove && select),
  ], () => { marker?.remove(); marker = null; });
  marker = new Marker({ color: '#e5484d' }).setLngLat([place.lon, place.lat]).addTo(map);
  void enrich(place);
}
