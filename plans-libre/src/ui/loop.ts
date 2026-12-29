/** Boucles : on choisit le départ et la distance, plusieurs propositions s'affichent sur la carte. */
import { Marker, type MapMouseEvent } from 'maplibre-gl';
import { h } from '../dom';
import { map } from '../map';
import { lastFix, startWatching } from '../location';
import { proposeLoops, type Loop, type LoopMode } from '../daily/loop';
import { prefs } from '../prefs';
import { formatDistance, formatDuration } from '../routing';
import { hikeSeconds } from '../hike/stats';
import type { LonLat } from '../routing';
import { button, iconButton, segmented, toggle } from './kit';
import { openSheet } from './sheet';
import { back, current, push } from './nav-stack';
import { haptic } from './haptics';
import { drawTrails, fitTrail, trailAt, TRAIL_COLORS } from './trail-map';
import { showTrail } from './hike';

export function showLoop() {
  let mode: LoopMode = 'pedestrian';
  let km = '5';
  let trails = true;
  let start: LonLat | null = null; // null : ma position
  let loops: Loop[] = [];
  let message = '';
  let busy = false;
  let controller: AbortController | null = null;
  let marker: Marker | null = null;

  const origin = (): LonLat => start ?? (lastFix ? { lon: lastFix.lon, lat: lastFix.lat } : { lon: map.getCenter().lng, lat: map.getCenter().lat });
  const mark = () => {
    marker?.remove();
    marker = start ? new Marker({ color: '#2e7d32' }).setLngLat([start.lon, start.lat]).addTo(map) : null;
  };
  const draw = () => drawTrails(loops.map((l, i) => ({ lines: [l.coords], ref: String(i + 1) })));
  // Les durées à pied suivent la même règle (distance et montée) que la fiche d'un sentier.
  const duration = (l: Loop) => (mode === 'pedestrian' && l.up !== null ? hikeSeconds(l.meters, l.up, l.up) : l.seconds);
  const open = (i: number) => {
    const l = loops[i]!;
    showTrail(`Boucle ${i + 1} · ${formatDistance(l.meters, prefs.units)}`, [l.coords], undefined,
      mode === 'bicycle' ? { label: 'Durée estimée', seconds: l.seconds } : undefined);
  };

  const card = (l: Loop, i: number) => {
    const number = h('span', { className: 'line-badge', textContent: String(i + 1) });
    number.style.background = TRAIL_COLORS[i % TRAIL_COLORS.length]!;
    number.style.color = '#fff';
    return h('button', { type: 'button', className: 'row transit-row', onclick: () => open(i) }, number,
      h('span', { className: 'row-text' },
        h('span', { className: 'row-title', textContent: `${formatDistance(l.meters, prefs.units)} · ${formatDuration(duration(l))}` }),
        h('span', { className: 'muted', textContent: [l.up !== null ? `montée ${l.up} m` : 'montée inconnue',
          l.repeated < 0.05 ? 'vraie boucle' : `${Math.round(l.repeated * 100)} % en aller-retour`].join(' · ') })));
  };

  const render = () => {
    openSheet([
      h('p', { className: 'muted pad', textContent: start ? 'Départ : le point choisi (touchez la carte pour le déplacer).'
        : lastFix ? 'Départ : votre position. Touchez la carte pour partir d’ailleurs.' : 'Touchez la carte pour choisir le départ.' }),
      start ? h('div', { className: 'chips' }, button('Partir de ma position', () => { start = null; startWatching(); mark(); render(); }, { icon: 'locate' })) : null,
      h('div', { className: 'chips' }, button(busy ? 'Recherche…' : loops.length ? 'Proposer d’autres boucles' : 'Proposer des boucles', () => void compute(), { icon: 'walk', kind: 'primary wide' })),
      message ? h('p', { className: 'muted pad', role: 'status', textContent: message }) : null,
      ...loops.map(card),
      segmented('Moyen', [['pedestrian', 'À pied'], ['bicycle', 'À vélo']], mode, (v) => { mode = v; }),
      segmented('Distance', (['3', '5', '8', '12', '18', '25'] as const).map((v): [string, string] => [v, `${v} km`]), km, (v) => { km = v; }),
      toggle('Préférer les sentiers', trails, (v) => { trails = v; }, 'Chemins et montées plutôt que les rues, quand c’est possible.'),
    ], { snap: 'half', peek: 150, header: h('div', { className: 'place-head' }, h('h2', { textContent: 'Boucles' }), iconButton('close', 'Fermer', back, 'round')) });
  };

  const compute = async () => {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    busy = true;
    loops = [];
    message = 'Calcul des boucles, quelques secondes chacune…';
    draw();
    render();
    try {
      await proposeLoops({ start: origin(), meters: +km * 1000, mode, trails }, (list) => {
        if (signal.aborted || current() !== 'loop') return;
        const first = !loops.length;
        loops = list;
        draw();
        if (first) fitTrail(loops.map((l) => l.coords));
        render();
      }, signal);
      message = loops.length === 1 ? 'Une seule boucle différente trouvée ici.' : '';
      haptic('success');
    } catch (e) {
      if (signal.aborted) return;
      message = (e as Error).message;
    }
    busy = false;
    if (current() === 'loop') { fitTrail(loops.map((l) => l.coords)); render(); }
  };

  const tap = (e: MapMouseEvent) => {
    const i = trailAt(e.point);
    if (i !== undefined && loops[i]) return open(i);
    start = { lon: e.lngLat.lng, lat: e.lngLat.lat };
    haptic('tap');
    mark();
    render();
  };

  push({
    name: 'loop',
    show: () => { startWatching(); map.on('click', tap); mark(); draw(); render(); },
    hide: () => {
      map.off('click', tap);
      // La recherche en cours s'arrête ; les boucles déjà trouvées restent pour le retour.
      if (busy) { controller?.abort(); busy = false; message = ''; }
      marker?.remove();
      drawTrails([]);
    },
  });
}
