/** Sécurité : coordonnées à envoyer en un geste, urgences, eau et refuges. */
import { h, toast } from '../dom';
import { lastFix, startWatching } from '../location';
import { button, dialog, row } from './kit';
import { prefs } from '../prefs';
import { searchNearby } from '../nearby';
import { CATEGORIES } from '../categories';
import { distance, toMeters, type LngLat } from '../geo';
import { formatDistance } from '../routing';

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
function nearest(lon: number, lat: number): Node[] {
  const list = h('div', {});
  const load = async (id: string) => {
    const say = (text: string) => list.replaceChildren(h('p', { className: 'muted', role: 'status', textContent: text }));
    say('Recherche à 5 km à la ronde…');
    const dLat = 0.045, dLon = dLat / Math.cos(lat * Math.PI / 180);
    try {
      const found = await searchNearby(CATEGORIES.find((c) => c.id === id)!, [lon - dLon, lat - dLat, lon + dLon, lat + dLat], [lon, lat], AbortSignal.timeout(25_000));
      if (!found.length) return say('Rien de connu dans OpenStreetMap à 5 km.');
      list.replaceChildren(...found.slice(0, 5).map((p) => row('pin', p.name,
        `${formatDistance(distance([lon, lat], [p.lon, p.lat]))} à vol d’oiseau, vers le ${heading([lon, lat], [p.lon, p.lat])} · ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`)));
    } catch (e) { say((e as Error).message); }
  };
  return [h('div', { className: 'chips' },
    button('Points d’eau', () => void load('eau'), { icon: 'search' }),
    button('Refuges', () => void load('refuge'), { icon: 'search' })), list];
}

export function showSafety() {
  startWatching();
  const fix = lastFix;
  const message = fix ? positionMessage(fix.lat, fix.lon, fix.accuracy, new Date(fix.time)) : '';
  dialog('Sécurité',
    h('p', { className: 'coords', textContent: fix ? `${fix.lat.toFixed(5)}, ${fix.lon.toFixed(5)} (±${Math.round(fix.accuracy)} m)` : 'Position inconnue pour le moment.' }),
    h('div', { className: 'chips' },
      fix ? button('Envoyer ma position', () => void shareText(message), { icon: 'share', kind: 'primary' }) : null,
      fix ? h('a', { className: 'btn', href: `sms:?&body=${encodeURIComponent(message)}`, textContent: 'Par SMS' }) : null,
      h('a', { className: 'btn danger', href: 'tel:112', textContent: 'Appeler le 112' })),
    ...(fix && prefs.routeSearch ? nearest(fix.lon, fix.lat) : []));
}
