/** Randonnée : couches de la carte, sentiers proches, fiche d'un sentier. */
import type { MapMouseEvent } from 'maplibre-gl';
import { el } from '../fw/dom';
import { onCleanup, signal, untrack } from '../fw/signal';
import { abortSignal, listen } from '../fw/life';
import { map } from '../map';
import { lastFix } from '../location';
import type { LngLat } from '../geo';
import { prefs, setPref } from '../prefs';
import { formatDistance, formatDuration } from '../routing';
import { fetchTrails, trailDistance, type Trail } from '../hike/trails';
import { offlineTrails } from '../hike/store';
import { climb, difficulty, hikeSeconds, lineLength, resample, type Sample } from '../hike/stats';
import { elevations } from '../hike/dem';
import { sunTimes } from '../hike/sun';
import { folders } from '../places';
import { actions, button, facts, heading, note, row, status, toggle } from './ui';
import { go } from './nav';
import { toast, errorText } from '../dom';
import { drawTrail, drawTrails, fitTrail, trailAt } from './trail-map';
import { profileChart } from './profile';
import { clock } from './trip';
import { followTrail } from './session';
import { showSafety } from './safety';
import { showLoop } from './loop';
import { showTrips } from './trips';
import { lines, showSaved } from './saved';

export function showHike() {
  const trails = signal<Trail[]>([]);
  const message = signal('');
  const open = (t: Trail) => showTrail(t.name, t.lines, t);
  const here = (): LngLat => (lastFix ? [lastFix.lon, lastFix.lat] : map.getCenter().toArray());

  const search = async (abort: AbortSignal) => {
    const c = here();
    const bbox: [number, number, number, number] = [c[0] - 0.06, c[1] - 0.045, c[0] + 0.06, c[1] + 0.045];
    const saved = offlineTrails().filter((t) => trailDistance(t, c) < 15_000);
    if (!prefs.trailSearch) { trails.set(saved); message.set('Recherche en ligne désactivée dans les réglages.'); return; }
    message.set('Recherche des sentiers…');
    try {
      const found = (await fetchTrails(bbox, abort)).sort((a, b) => trailDistance(a, c) - trailDistance(b, c));
      if (abort.aborted) return;
      trails.set(found);
      message.set(found.length ? '' : 'Aucun sentier balisé connu d’OpenStreetMap dans ce secteur.');
    } catch (e) {
      if (abort.aborted) return;
      trails.set(saved);
      message.set(saved.length ? 'Hors connexion : sentiers enregistrés avec vos zones.' : errorText(e));
    }
  };

  go({ name: 'hike', view: () => {
    const abort = abortSignal();
    listen<MapMouseEvent>(map, 'click', (e) => {
      const i = trailAt(e.point);
      const t = i === undefined ? undefined : trails.peek()[i];
      if (t) open(t);
    });
    onCleanup(() => drawTrails([]));
    // Les sentiers s'affichent d'eux-mêmes, sauf vue trop large ou recherche coupée.
    if (!untrack(trails).length && prefs.trailSearch && map.getZoom() >= 11) void search(abort);
    const layer = (key: 'topo' | 'contourLines' | 'slopes', label: string, hint?: string) =>
      toggle(label, prefs[key], (v) => setPref(key, v), hint);
    const gpx = folders.filter((f) => f.features.some((x) => x.geometry.type.endsWith('LineString')));
    return {
      title: 'Randonnée', snap: 'half', peek: 120,
      body: [
        button('Chercher les sentiers ici', () => void search(abort), { icon: 'search', kind: 'primary', wide: true }),
        actions(
          button('Sécurité', showSafety, { icon: 'shield' }),
          button('Boucles', showLoop, { icon: 'walk' }),
          button('Sortie libre', () => followTrail('Sortie libre', []), { icon: 'navigation' }),
          button('Carnet', showTrips, { icon: 'history' })),
        () => (message() ? status(message()) : null),
        () => {
          const list = trails();
          drawTrails(list.map((t) => ({ lines: t.lines, ref: t.ref ?? '' })));
          return list.map((t) => row('walk', t.name, [t.ref, formatDistance(t.lines.reduce((s, l) => s + lineLength(l), 0), prefs.units),
            `à ${formatDistance(trailDistance(t, here()), prefs.units)}`].filter(Boolean).join(' · '), () => open(t)));
        },
        heading('Vos tracés'),
        gpx.map((f) => row('bookmark', f.name, 'Fichier importé', () => showTrail(f.name, lines(f.features)))),
        row('upload', 'Importer un fichier GPX', null, showSaved),
        heading('Carte de randonnée'),
        layer('contourLines', 'Courbes de niveau'),
        layer('slopes', 'Pentes raides', 'Jaune 30°, orange 35°, rouge 40°, violet 45° et plus. Indicatif.'),
        layer('topo', 'Carte topographique IGN', 'Espagne : carte raster IGN. France : Plan IGN (le SCAN 25 n’est pas libre).'),
      ],
    };
  } });
}

/** `known` remplace l'estimation à pied quand la durée est connue (boucle à vélo, trajet enregistré). */
export function showTrail(name: string, trace: LngLat[][], trail?: Trail, known?: { label: string; seconds: number }) {
  const samples = signal<Sample[] | null>(null);
  const meters = trace.reduce((s, l) => s + lineLength(l), 0);

  const load = async () => {
    const points = trace.flatMap((l, i) => {
      const offset = trace.slice(0, i).reduce((s, x) => s + lineLength(x), 0);
      return resample(l, 40, Math.max(2, Math.round((600 * lineLength(l)) / (meters || 1)))).map((p) => ({ at: p.at, d: p.d + offset }));
    });
    try {
      const eles = await elevations(points.map((p) => p.at));
      samples.set(points.map((p, i) => ({ ...p, ele: eles[i]! })));
    } catch { samples.set(points.map((p) => ({ ...p, ele: null }))); toast('Relief indisponible.'); }
  };

  go({ name: 'trail', view: () => {
    drawTrail(trace);
    fitTrail(trace);
    onCleanup(() => drawTrail([]));
    if (!untrack(samples)) void load();
    const d = difficulty(trail?.sac ?? []);
    const start = trace[0]![0]!;
    const sun = sunTimes(new Date(), start[1], start[0]);
    return {
      title: name, snap: 'half', peek: 150,
      body: [
        () => {
          const s = samples();
          const c = s ? climb(s.map((x) => x.ele)) : null;
          const unknown = s ? 'inconnu' : 'calcul…';
          return facts([
            ['Distance', formatDistance(meters, prefs.units)],
            ['Montée', c ? `${c.up} m` : unknown],
            ['Descente', c ? `${c.down} m` : unknown],
            known ? [known.label, formatDuration(known.seconds)]
              : ['Durée estimée', c ? formatDuration(hikeSeconds(meters, c.up, c.down)) : unknown],
            ['Difficulté', d ? d.label + (d.partial ? ' (partielle)' : '') : 'inconnue'],
            ['Coucher du soleil', sun ? clock(sun.sunset) : 'inconnu']]);
        },
        actions(
          button('Suivre', () => followTrail(name, trace), { icon: 'navigation', kind: 'primary' }),
          button('Sécurité', showSafety, { icon: 'shield' })),
        () => { const s = samples(); return s ? profileChart(s) : el('p', { class: 'note' }, 'Calcul du profil…'); },
        trace.length > 1 ? note(`Le tracé a ${trace.length} morceaux séparés : dénivelé et profil sont indicatifs.`) : null,
        note(`${known ? '' : 'Durée sans les pauses (norme DIN 33466). '}Dénivelés estimés d’après le relief Mapterhorn.`),
        note('Le suivi fonctionne écran allumé : une application web ne reçoit plus la position quand l’iPhone est verrouillé.'),
      ],
    };
  } });
}
