/** « Où est ma voiture ? » */
import { Marker } from 'maplibre-gl';
import { el } from '../fw/dom';
import { map } from '../map';
import { lastFix, startWatching } from '../location';
import { car, elapsed, saveCar, shrink, type Car } from '../daily/car';
import { actions, button, modal, field, fileButton, note } from './ui';
import { haptic } from '../haptics';
import { toast } from '../dom';
import { showDirections } from './directions';

let marker: Marker | null = null;

export function drawCar() {
  marker?.remove();
  marker = null;
  const c = car();
  if (!c) return;
  marker = new Marker({ element: el('button', { type: 'button', class: 'car-pin', 'aria-label': 'Ma voiture',
    onclick: (e: Event) => { e.stopPropagation(); showCar(); } }, 'P') }).setLngLat([c.lon, c.lat]).addTo(map);
}

export function parkAt(lon: number, lat: number, accuracy?: number) {
  const saved = saveCar({ lon, lat, accuracy, time: Date.now() });
  drawCar();
  haptic(saved ? 'success' : 'warn');
  if (!saved) return toast('Stockage plein : place non enregistrée.');
  showCar();
}

export function showCar() {
  const c = car();
  if (!c) {
    startWatching();
    const d = modal('Ma voiture',
      note('Mémorisez votre place en sortant de la voiture. En parking souterrain, faites un appui long sur la carte puis « Voiture ici ».'),
      button('Mémoriser ma place', () => {
        if (!lastFix) return toast('Position en cours de recherche, réessayez dans un instant.');
        d.close();
        parkAt(lastFix.lon, lastFix.lat, lastFix.accuracy);
      }, { icon: 'locate', kind: 'primary', wide: true }));
    return;
  }
  const update = (patch: Partial<Car>) => saveCar({ ...car()!, ...patch });
  const image = el('img', { class: 'car-photo', alt: 'Photo de la place', hidden: !c.photo, src: c.photo ?? '' });
  const takePhoto = async ([file]: File[]) => {
    try {
      const photo = await shrink(file!);
      if (!update({ photo })) throw new Error('plein');
      image.src = photo;
      image.hidden = false;
    } catch { toast('Impossible d’enregistrer la photo.'); }
  };
  const d = modal('Ma voiture',
    note(`Garée depuis ${elapsed(c.time)}${c.accuracy ? ` · position à ±${Math.round(c.accuracy)} m` : ''}`),
    field('Note', c.note ?? '', (v) => update({ note: v || undefined }), { placeholder: 'Étage, allée, place…', rows: 2 }, true),
    image,
    button('Y aller à pied', () => { d.close(); showDirections({ lon: c.lon, lat: c.lat, name: 'Ma voiture' }, false, 'pedestrian'); }, { icon: 'walk', kind: 'primary', wide: true }),
    actions(fileButton('Photo', (files) => void takePhoto(files), { accept: 'image/*', capture: 'environment' }),
      button('Oublier la place', () => { saveCar(null); drawCar(); d.close(); }, { icon: 'trash', kind: 'danger' })));
}
