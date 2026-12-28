/** « Où est ma voiture ? » */
import { Marker } from 'maplibre-gl';
import { h, toast } from '../dom';
import { map } from '../map';
import { lastFix, startWatching } from '../location';
import { car, elapsed, saveCar, shrink, type Car } from '../daily/car';
import { button, dialog } from './kit';
import { showDirections } from './directions';
import { haptic } from './haptics';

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
      h('p', { className: 'muted', textContent: 'Mémorisez votre place en sortant de la voiture. En parking souterrain, faites un appui long sur la carte puis « Voiture ici ».' }),
      button('Mémoriser ma place', () => {
        if (!lastFix) return toast('Position en cours de recherche, réessayez dans un instant.');
        d.close();
        parkAt(lastFix.lon, lastFix.lat, lastFix.accuracy);
      }, { icon: 'locate', kind: 'primary' }));
    return;
  }
  const update = (patch: Partial<Car>) => saveCar({ ...car()!, ...patch });
  const since = h('p', { className: 'status', textContent: `Garée depuis ${elapsed(c.time)}${c.accuracy ? ` · position à ±${Math.round(c.accuracy)} m` : ''}` });
  const note = h('textarea', { className: 'note', rows: 2, value: c.note ?? '', placeholder: 'Étage, allée, place…', 'aria-label': 'Note' });
  note.onchange = () => { update({ note: note.value.trim() || undefined }); };
  const image = h('img', { className: 'car-photo', alt: 'Photo de la place', hidden: !c.photo, src: c.photo ?? '' });
  const input = h('input', { type: 'file', accept: 'image/*' });
  input.setAttribute('capture', 'environment');
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const photo = await shrink(file);
      if (!update({ photo })) throw new Error('full');
      image.src = photo;
      image.hidden = false;
    } catch { toast('Impossible d’enregistrer la photo.'); }
  };
  const d = dialog('Ma voiture', since, note, image,
    h('div', { className: 'chips' },
      button('Y aller à pied', () => { d.close(); showDirections({ lon: c.lon, lat: c.lat, name: 'Ma voiture' }, false, 'pedestrian'); }, { icon: 'walk', kind: 'primary' }),
      h('label', { className: 'btn file' }, h('span', { textContent: 'Photo' }), input),
      button('Oublier la place', () => { saveCar(null); drawCar(); d.close(); }, { icon: 'trash', kind: 'danger' })));
}
