/** Tout ce qui n'est pas « chercher un lieu » : les raccourcis et les outils, sur un seul écran. */
import { el } from '../fw/dom';
import { CATEGORIES } from '../categories';
import { toast } from '../dom';
import { icon, type IconName } from '../icons';
import { lastFix, startWatching } from '../location';
import { map } from '../map';
import { folders } from '../places';
import { showCar } from './car';
import { showDirections } from './directions';
import { showHike } from './hike';
import { getApp } from './nav';
import { showOffline } from './offline';
import { showSafety } from './safety';
import { showSaved } from './saved';
import { showSettings } from './settings';
import { badge, dialog } from './ui';

const AROUND = ['eau', 'toilettes', 'banc', 'defibrillateur', 'recharge', 'refuge'];

function goTo(name: 'Domicile' | 'Travail') {
  const f = folders.find((x) => x.name === name)?.features.find((x) => x.geometry.type === 'Point');
  if (!f || f.geometry.type !== 'Point') return toast(`Cherchez un lieu puis « Enregistrer » → « ${name} ».`, 5000);
  const [lon, lat] = f.geometry.coordinates as [number, number];
  showDirections({ lon, lat, name: f.properties.name });
}

export function showMenu() {
  dialog('Menu', (close) => {
    const tile = (label: string, lead: IconName | Node, run: () => void) =>
      el('button', { type: 'button', class: 'tile', onclick: () => { close(); run(); } },
        el('span', { class: 'tile-icon' }, typeof lead === 'string' ? icon(lead) : lead), el('span', null, label));
    return el('div', null,
      el('div', { class: 'grid' },
        tile('Domicile', 'home', () => goTo('Domicile')),
        tile('Travail', 'work', () => goTo('Travail')),
        tile('Voiture', 'car', showCar),
        tile('Enregistrés', 'bookmark', showSaved),
        tile('Randonnée', 'walk', showHike),
        tile('Hors ligne', 'offline', showOffline),
        tile('Sécurité', 'shield', showSafety),
        tile('Réglages', 'settings', showSettings)),
      el('h3', null, 'Autour de moi'),
      el('div', { class: 'grid' }, AROUND.map((id) => {
        const c = CATEGORIES.find((x) => x.id === id)!;
        return tile(c.label, badge(c), () => {
          startWatching();
          if (lastFix) map.jumpTo({ center: [lastFix.lon, lastFix.lat], zoom: Math.max(14, map.getZoom()) });
          getApp().openCategory(c);
        });
      })));
  });
}
