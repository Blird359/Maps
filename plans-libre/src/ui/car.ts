/** « Où est ma voiture ? » */
import { Marker } from 'maplibre-gl';
import { h, toast } from '../dom';
import { map } from '../map';
import { lastFix, startWatching } from '../location';
import { car, elapsed, saveCar, shrink, type Car } from '../daily/car';
import { actions, button, dialog, fileButton, note, textField } from './kit';
import { showDirections } from './directions';
import { haptic } from '../haptics';

let marker: Marker | null = null;

export function drawCar() {
  marker?.remove();
  marker = null;
  const c = car();
  if (!c) return;
  const el = h('button', { type: 'button', className: 'car-pin', 'aria-label': 'Ma voiture', textContent: 'P',
    onclick: (e: Event) => { e.stopPropagation(); showCar(); } });
  marker = new Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map);
}

export function parkAt(lon: number, lat: number, accuracy?: number) {
  saveCar({ lon, lat, accuracy, time: Date.now() });
  drawCar();
  haptic('success');
  showCar();
}

export function showCar() {
  const c = car();
  if (!c) {
    startWatching();
    const d = dialog('Ma voiture',
      note('Mémorisez votre place en sortant de la voiture. En parking souterrain, faites un appui long sur la carte puis « Voiture ici ».'),
      button('Mémoriser ma place', () => {
        if (!lastFix) return toast('Position en cours de recherche, réessayez dans un instant.');
        d.close();
        parkAt(lastFix.lon, lastFix.lat, lastFix.accuracy);
      }, { icon: 'locate', variant: 'primary', block: true }));
    return;
  }
  const update = (patch: Partial<Car>) => saveCar({ ...car()!, ...patch });
  const since = note(`Garée depuis ${elapsed(c.time)}${c.accuracy ? ` · position à ±${Math.round(c.accuracy)} m` : ''}`, { strong: true });
  const memo = textField('Note', c.note ?? '', (v) => update({ note: v || undefined }), { type: 'multiline', placeholder: 'Étage, allée, place…' });
  const image = h('img', { className: 'car-photo', alt: 'Photo de la place', hidden: !c.photo, src: c.photo ?? '' });
  const takePhoto = async ([file]: File[]) => {
    if (!file) return;
    try {
      const photo = await shrink(file);
      if (!update({ photo })) throw new Error('full');
      image.src = photo;
      image.hidden = false;
    } catch { toast('Impossible d’enregistrer la photo.'); }
  };
  const d = dialog('Ma voiture', since, memo, image,
    button('Y aller à pied', () => { d.close(); showDirections({ lon: c.lon, lat: c.lat, name: 'Ma voiture' }, false, 'pedestrian'); }, { icon: 'walk', variant: 'primary', block: true }),
    actions([
      fileButton('Photo', (files) => void takePhoto(files), { accept: 'image/*', capture: true }),
      button('Oublier la place', () => { saveCar(null); drawCar(); d.close(); }, { icon: 'trash', variant: 'danger' })]));
}
