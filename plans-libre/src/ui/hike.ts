/** Randonnée : couches de la carte, sentiers proches, fiche d'un sentier. */
import { h, toast } from '../dom';
import { map } from '../map';
import { lastFix } from '../location';
import { type LngLat } from '../geo';
import { prefs, setPref } from '../prefs';
import { formatDistance, formatDuration } from '../routing';
import { fetchTrails, trailDistance, type Trail } from '../hike/trails';
import { offlineTrails } from '../hike/store';
import { climb, difficulty, hikeSeconds, lineLength, resample, type Sample } from '../hike/stats';
import { elevations } from '../hike/dem';
import { sunTimes } from '../hike/sun';
import { folders } from '../places';
import { button, iconButton, row, toggle } from './kit';
import { openSheet } from './sheet';
import { back, current, push } from './nav-stack';
import { drawTrail, drawTrails, fitTrail, trailAt } from './trail-map';
import type { MapMouseEvent } from 'maplibre-gl';
import { profileChart } from './profile';
import { clock, followTrail } from './follow';
import { showSafety } from './safety';
import { showLoop } from './loop';
import { showTrips } from './trips';
import { lines, showSaved } from './saved';

const head = (title: string) => h('div', { className: 'place-head' }, h('h2', { textContent: title }), iconButton('close', 'Fermer', back, 'round'));

export function showHike() {
  let trails: Trail[] = [];
  let message = '';
  let controller: AbortController | null = null;

  const draw = () => drawTrails(trails.map((t) => ({ lines: t.lines, ref: t.ref ?? '' })));
  const open = (t: Trail) => showTrail(t.name, t.lines, t);
  const pick = (e: MapMouseEvent) => {
    const i = trailAt(e.point);
    if (i !== undefined && trails[i]) open(trails[i]!);
  };

  const here = (): LngLat => (lastFix ? [lastFix.lon, lastFix.lat] : map.getCenter().toArray());

  const render = () => {
    const layer = (key: 'topo' | 'contourLines' | 'slopes', label: string, hint?: string) =>
      toggle(label, prefs[key], (v) => setPref(key, v), hint);
    const gpx = folders.filter((f) => f.features.some((x) => x.geometry.type.endsWith('LineString')));
    openSheet([
      h('div', { className: 'chips' },
        button('Chercher les sentiers ici', () => void search(), { icon: 'search', kind: 'primary' }),
        button('Sécurité', showSafety, { icon: 'shield' }),
        button('Boucles', showLoop, { icon: 'walk' }),
        button('Sortie libre', () => followTrail('Sortie libre', []), { icon: 'navigation' }),
        button('Carnet', showTrips, { icon: 'history' })),
      message ? h('p', { className: 'muted pad', role: 'status', textContent: message }) : null,
      ...trails.map((t) => row('walk', t.name, [t.ref, formatDistance(t.lines.reduce((s, l) => s + lineLength(l), 0), prefs.units),
        `à ${formatDistance(trailDistance(t, here()), prefs.units)}`].filter(Boolean).join(' · '), () => open(t))),
      h('h3', { textContent: 'Vos tracés' }),
      ...gpx.map((f) => row('bookmark', f.name, 'Fichier importé', () => showTrail(f.name, lines(f.features)))),
      row('upload', 'Importer un fichier GPX', null, showSaved),
      h('h3', { textContent: 'Carte de randonnée' }),
      layer('contourLines', 'Courbes de niveau'),
      layer('slopes', 'Pentes raides', 'Jaune 30°, orange 35°, rouge 40°, violet 45° et plus. Indicatif.'),
      layer('topo', 'Carte topographique IGN', 'Espagne : carte raster IGN. France : Plan IGN (le SCAN 25 n’est pas libre).'),
    ], { snap: 'half', peek: 120, header: head('Randonnée') });
  };

  const search = async () => {
    controller?.abort();
    controller = new AbortController();
    const c = here();
    const bbox: [number, number, number, number] = [c[0] - 0.06, c[1] - 0.045, c[0] + 0.06, c[1] + 0.045];
    const saved = offlineTrails().filter((t) => trailDistance(t, c) < 15_000);
    if (!prefs.trailSearch) { trails = saved; message = 'Recherche en ligne désactivée dans les réglages.'; return render(); }
    message = 'Recherche des sentiers…';
    render();
    try {
      trails = (await fetchTrails(bbox, controller.signal)).sort((a, b) => trailDistance(a, c) - trailDistance(b, c));
      message = trails.length ? '' : 'Aucun sentier balisé connu d’OpenStreetMap dans ce secteur.';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      trails = saved;
      message = saved.length ? 'Hors connexion : sentiers enregistrés avec vos zones.' : (e as Error).message;
    }
    if (current() === 'hike') { render(); draw(); }
  };

  push({
    name: 'hike',
    show: () => {
      render();
      draw();
      map.on('click', pick);
      // Les sentiers s'affichent d'eux-mêmes, sauf vue trop large ou recherche coupée.
      if (!trails.length && !message && prefs.trailSearch && map.getZoom() >= 11) void search();
    },
    hide: () => { controller?.abort(); map.off('click', pick); drawTrails([]); },
  });
}

/** `known` remplace l'estimation à pied quand la durée est connue (boucle à vélo, trajet enregistré). */
export function showTrail(name: string, lines: LngLat[][], trail?: Trail, known?: { label: string; seconds: number }) {
  let samples: Sample[] | null = null;
  const meters = lines.reduce((s, l) => s + lineLength(l), 0);

  const render = () => {
    const eles = samples?.map((s) => s.ele) ?? [];
    const c = samples ? climb(eles) : null;
    const unknown = samples ? 'inconnu' : 'calcul…';
    const d = difficulty(trail?.sac ?? []);
    const start = lines[0]![0]!;
    const sun = sunTimes(new Date(), start[1], start[0]);
    const fact = (label: string, value: string) => h('div', { className: 'fact' }, h('b', { textContent: value }), h('span', { className: 'muted', textContent: label }));
    openSheet([
      h('div', { className: 'facts' },
        fact('Distance', formatDistance(meters, prefs.units)),
        fact('Montée', c ? `${c.up} m` : unknown),
        fact('Descente', c ? `${c.down} m` : unknown),
        known ? fact(known.label, formatDuration(known.seconds))
          : fact('Durée estimée', c ? formatDuration(hikeSeconds(meters, c.up, c.down)) : unknown),
        fact('Difficulté', d ? d.label + (d.partial ? ' (partielle)' : '') : 'inconnue'),
        fact('Coucher du soleil', sun ? clock(sun.sunset) : 'inconnu')),
      h('div', { className: 'chips' },
        button('Suivre', () => followTrail(name, lines), { icon: 'navigation', kind: 'primary' }),
        button('Sécurité', showSafety, { icon: 'shield' })),
      samples ? profileChart(samples) : h('p', { className: 'muted pad', textContent: 'Calcul du profil…' }),
      lines.length > 1 ? h('p', { className: 'muted pad', textContent: `Le tracé a ${lines.length} morceaux séparés : dénivelé et profil sont indicatifs.` }) : null,
      h('p', { className: 'muted pad', textContent: `${known ? '' : 'Durée sans les pauses (norme DIN 33466). '}Dénivelés estimés d’après le relief Mapterhorn.` }),
      h('p', { className: 'muted pad', textContent: 'Le suivi fonctionne écran allumé : une application web ne reçoit plus la position quand l’iPhone est verrouillé.' }),
    ], { snap: 'half', peek: 150, header: head(name) });
  };

  const load = async () => {
    const points = lines.flatMap((l, i) => {
      const offset = lines.slice(0, i).reduce((s, x) => s + lineLength(x), 0);
      return resample(l, 40, Math.max(2, Math.round((600 * lineLength(l)) / (meters || 1)))).map((p) => ({ at: p.at, d: p.d + offset }));
    });
    try {
      const eles = await elevations(points.map((p) => p.at));
      samples = points.map((p, i) => ({ ...p, ele: eles[i]! }));
    } catch { samples = points.map((p) => ({ ...p, ele: null })); toast('Relief indisponible.'); }
    if (current() === 'trail') render();
  };

  push({
    name: 'trail',
    show: () => { drawTrail(lines); render(); fitTrail(lines); if (!samples) void load(); },
    hide: () => drawTrail([]),
  });
}
