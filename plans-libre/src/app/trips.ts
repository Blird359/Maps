/** Carnet de trajets : enregistrés sur l'appareil seulement. */
import { el } from '../fw/dom';
import { keepAwake, lastFix, onFix, startWatching } from '../location';
import { addPoint, deleteTrip, saveTrip, tripFeature, tripLength, tripName, trips, type Trip } from '../daily/trips';
import { saveFile, toGpx } from '../exporters';
import { formatDistance, formatDuration } from '../routing';
import { prefs } from '../prefs';
import { button, modal, iconButton, note, row } from './ui';
import { toast } from '../dom';
import { showTrail } from './hike';

let recording: Trip | null = null;
let badge: HTMLElement | null = null;

function stop() {
  const trip = recording;
  if (!trip) return;
  recording = null;
  badge?.remove();
  void keepAwake('carnet', false);
  if (trip.points.length < 2) { deleteTrip(trip.id); return toast('Trajet trop court, non enregistré.'); }
  toast(saveTrip(trip) ? 'Trajet enregistré.' : 'Stockage plein : trajet non enregistré.');
}

function start() {
  if (recording) return;
  recording = { id: crypto.randomUUID(), start: Date.now(), end: Date.now(), points: [] };
  badge = el('button', { type: 'button', class: 'rec', onclick: stop }, '● Arrêter le trajet');
  document.body.append(badge);
  startWatching();
  void keepAwake('carnet', true);
  if (lastFix) addPoint(recording, lastFix);
}

const gpx = (list: Trip[], name: string) => void saveFile(name, toGpx(list.map(tripFeature)), 'application/gpx+xml');

export function showTrips() {
  const d = modal('Carnet de trajets',
    button(recording ? 'Arrêter l’enregistrement' : 'Enregistrer un trajet', () => { d.close(); if (recording) stop(); else start(); }, { icon: 'navigation', kind: 'primary', wide: true }),
    note('Enregistré sur cet appareil seulement, écran allumé : une application web ne suit pas la position écran verrouillé.'),
    trips().map((t) => row('walk', tripName(t), `${formatDistance(tripLength(t), prefs.units)} · ${formatDuration((t.end - t.start) / 1000)}`,
      () => { d.close(); showTrail(tripName(t), [t.points], undefined, { label: 'Durée enregistrée', seconds: (t.end - t.start) / 1000 }); },
      el('span', { class: 'row-end' },
        iconButton('download', 'Exporter en GPX', () => gpx([t], `trajet-${new Date(t.start).toISOString().slice(0, 10)}.gpx`)),
        iconButton('trash', 'Supprimer ce trajet', () => { if (confirm('Supprimer ce trajet ?')) { deleteTrip(t.id); d.close(); showTrips(); } })))));
}

export const initTrips = () => onFix((fix) => {
  // Enregistre au fil de l'eau : rien n'est perdu si l'application est fermée.
  if (recording && addPoint(recording, fix) && recording.points.length > 1) saveTrip(recording);
});
