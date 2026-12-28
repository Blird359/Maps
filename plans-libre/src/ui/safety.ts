/** Sécurité : coordonnées à envoyer en un geste, urgences, eau et refuges. */
import { h, toast } from '../dom';
import { lastFix, startWatching } from '../location';
import { button, dialog } from './kit';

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

export function showSafety() {
  startWatching();
  const fix = lastFix;
  const message = fix ? positionMessage(fix.lat, fix.lon, fix.accuracy, new Date(fix.time)) : '';
  dialog('Sécurité',
    h('p', { className: 'coords', textContent: fix ? `${fix.lat.toFixed(5)}, ${fix.lon.toFixed(5)} (±${Math.round(fix.accuracy)} m)` : 'Position inconnue pour le moment.' }),
    h('div', { className: 'chips' },
      fix ? button('Envoyer ma position', () => void shareText(message), { icon: 'share', kind: 'primary' }) : null,
      fix ? h('a', { className: 'btn', href: `sms:?&body=${encodeURIComponent(message)}`, textContent: 'Par SMS' }) : null,
      h('a', { className: 'btn danger', href: 'tel:112', textContent: 'Appeler le 112' })));
}
