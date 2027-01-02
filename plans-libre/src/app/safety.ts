/** Sécurité : position à envoyer en un geste, urgences, eau et refuges. */
import { el } from '../fw/dom';
import { signal } from '../fw/signal';
import { lastFix, startWatching } from '../location';
import { prefs } from '../prefs';
import { searchNearby } from '../nearby';
import { CATEGORIES } from '../categories';
import { distance, toMeters, type LngLat } from '../geo';
import { formatDistance } from '../routing';
import { actions, button, modal, linkButton, row, status } from './ui';
import { toast, errorText } from '../dom';
import { go } from './nav';

export function positionMessage(lat: number, lon: number, accuracy: number, now = new Date()) {
  const at = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `Ma position à ${at} : ${lat.toFixed(5)}, ${lon.toFixed(5)} (±${Math.round(accuracy)} m)\n` +
    `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=17/${lat.toFixed(5)}/${lon.toFixed(5)}`;
}

export async function shareText(text: string) {
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Message copié.'); }
  } catch { /* partage annulé */ }
}

const DIRECTIONS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
export function heading(from: LngLat, to: LngLat) {
  const [x, y] = toMeters(from, to);
  return DIRECTIONS[Math.round((Math.atan2(x, y) * 180 / Math.PI + 360) / 45) % 8]!;
}

/** Eau et refuges listés dans la fenêtre même, pour ne pas interrompre le suivi en cours. */
function nearest(lon: number, lat: number) {
  const list = signal<Node[]>([]);
  const load = async (id: string) => {
    list.set([status('Recherche à 5 km à la ronde…')]);
    const dLat = 0.045, dLon = dLat / Math.cos(lat * Math.PI / 180);
    try {
      const found = await searchNearby(CATEGORIES.find((c) => c.id === id)!, [lon - dLon, lat - dLat, lon + dLon, lat + dLat], [lon, lat], AbortSignal.timeout(25_000));
      list.set(found.length ? found.slice(0, 5).map((p) => row('pin', p.name,
        `${formatDistance(distance([lon, lat], [p.lon, p.lat]))} à vol d’oiseau, vers le ${heading([lon, lat], [p.lon, p.lat])} · ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`))
        : [status('Rien de connu dans OpenStreetMap à 5 km.')]);
    } catch (e) { list.set([status(errorText(e))]); }
  };
  return el('div', null, actions(
    button('Points d’eau', () => void load('eau'), { icon: 'search' }),
    button('Refuges', () => void load('refuge'), { icon: 'search' })), () => list());
}

/** Le contenu sert à la fois à l'onglet et à la fenêtre ouverte pendant une randonnée. */
function content(): Node[] {
  startWatching();
  const fix = lastFix;
  const message = fix ? positionMessage(fix.lat, fix.lon, fix.accuracy, new Date(fix.time)) : '';
  return [
    el('p', { class: 'coords' }, fix ? `${fix.lat.toFixed(5)}, ${fix.lon.toFixed(5)} (±${Math.round(fix.accuracy)} m)` : 'Position inconnue pour le moment.'),
    actions(
      linkButton('Appeler le 112', 'tel:112', 'phone', 'danger'),
      fix ? button('Envoyer ma position', () => void shareText(message), { icon: 'share', kind: 'primary' }) : null,
      fix ? linkButton('Par SMS', `sms:?&body=${encodeURIComponent(message)}`) : null),
    ...(fix && prefs.routeSearch ? [nearest(fix.lon, fix.lat)] : []),
  ];
}

export const showSafety = () => void modal('Urgence', ...content());

export const showSafetyScreen = () => go({ name: 'safety', view: () => ({ title: 'Urgence', snap: 'full', body: content() }) });
