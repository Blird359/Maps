/** Boucles : on choisit le départ et la distance, plusieurs propositions s'affichent sur la carte. */
import { errorText } from '../dom';
import { Marker, type MapMouseEvent } from 'maplibre-gl';
import { pinMarker } from '../pins';
import { onCleanup, signal, untrack } from '../fw/signal';
import { listen } from '../fw/life';
import { map } from '../map';
import { lastFix, startWatching } from '../location';
import { proposeLoops, type Loop, type LoopMode } from '../daily/loop';
import { prefs } from '../prefs';
import { formatDistance, formatDuration, type LonLat } from '../routing';
import { hikeSeconds } from '../hike/stats';
import { actions, colorBadge, button, note, row, segmented, status, toggle } from './ui';
import { go } from './nav';
import { haptic } from '../haptics';
import { drawTrails, fitTrail, trailAt, TRAIL_COLORS } from './trail-map';
import { showTrail } from './hike';

export function showLoop() {
  let mode: LoopMode = 'pedestrian';
  let km = '5';
  let trails = true;
  const start = signal<LonLat | null>(null); // null : ma position
  const loops = signal<Loop[]>([]);
  const message = signal('');
  const busy = signal(false);
  let controller: AbortController | null = null;

  const origin = (): LonLat => start.peek() ?? (lastFix ? { lon: lastFix.lon, lat: lastFix.lat } : { lon: map.getCenter().lng, lat: map.getCenter().lat });
  // Les durées à pied suivent la même règle (distance et montée) que la fiche d'un sentier.
  const duration = (l: Loop) => (mode === 'pedestrian' && l.up !== null ? hikeSeconds(l.meters, l.up, l.up) : l.seconds);
  const open = (i: number) => {
    const l = loops.peek()[i]!;
    showTrail(`Boucle ${i + 1} · ${formatDistance(l.meters, prefs.units)}`, [l.coords], undefined,
      mode === 'bicycle' ? { label: 'Durée estimée', seconds: l.seconds } : undefined);
  };

  const compute = async () => {
    controller?.abort();
    controller = new AbortController();
    const { signal: abort } = controller;
    busy.set(true);
    loops.set([]);
    message.set('Calcul des boucles, quelques secondes chacune…');
    try {
      await proposeLoops({ start: origin(), meters: +km * 1000, mode, trails }, (list) => {
        if (abort.aborted) return;
        const first = !loops.peek().length;
        loops.set([...list]);
        if (first) fitTrail(list.map((l) => l.coords));
      }, abort);
      if (abort.aborted) return;
      message.set(loops.peek().length === 1 ? 'Une seule boucle différente trouvée ici.' : '');
      haptic('success');
      fitTrail(loops.peek().map((l) => l.coords));
    } catch (e) {
      if (abort.aborted) return;
      message.set(errorText(e));
    }
    busy.set(false);
  };

  go({ name: 'loop', view: () => {
    startWatching();
    let marker: Marker | null = null;
    listen<MapMouseEvent>(map, 'click', (e) => {
      const i = trailAt(e.point);
      if (i !== undefined && loops.peek()[i]) return open(i);
      haptic('tap');
      start.set({ lon: e.lngLat.lng, lat: e.lngLat.lat });
    });
    onCleanup(() => {
      // La recherche en cours s'arrête ; les boucles déjà trouvées restent pour le retour.
      if (untrack(busy)) { controller?.abort(); busy.set(false); message.set(''); }
      marker?.remove();
      drawTrails([]);
    });
    return {
      title: 'Boucles', snap: 'half', peek: 150,
      body: [
        () => {
          const s = start();
          marker?.remove();
          marker = s ? new Marker(pinMarker('#2e7d32')).setLngLat([s.lon, s.lat]).addTo(map) : null;
          return [note(s ? 'Départ : le point choisi (touchez la carte pour le déplacer).'
            : lastFix ? 'Départ : votre position. Touchez la carte pour partir d’ailleurs.' : 'Touchez la carte pour choisir le départ.'),
            s ? actions(button('Partir de ma position', () => { startWatching(); start.set(null); }, { icon: 'locate' })) : null];
        },
        () => button(busy() ? 'Recherche…' : loops().length ? 'Proposer d’autres boucles' : 'Proposer des boucles',
          () => void compute(), { icon: 'walk', kind: 'primary', wide: true }),
        () => (message() ? status(message()) : null),
        () => {
          const list = loops();
          drawTrails(list.map((l, i) => ({ lines: [l.coords], ref: String(i + 1) })));
          return list.map((l, i) => row(colorBadge(String(i + 1), TRAIL_COLORS[i % TRAIL_COLORS.length]!),
            `${formatDistance(l.meters, prefs.units)} · ${formatDuration(duration(l))}`,
            [l.up !== null ? `montée ${l.up} m` : 'montée inconnue',
              l.repeated < 0.05 ? 'vraie boucle' : `${Math.round(l.repeated * 100)} % en aller-retour`].join(' · '),
            () => open(i)));
        },
        segmented('Moyen', [['pedestrian', 'À pied'], ['bicycle', 'À vélo']], mode, (v) => { mode = v; }),
        segmented('Distance', (['3', '5', '8', '12', '18', '25'] as const).map((v): [string, string] => [v, `${v} km`]), km, (v) => { km = v; }),
        toggle('Préférer les sentiers', trails, (v) => { trails = v; }, 'Chemins et montées plutôt que les rues, quand c’est possible.'),
      ],
    };
  } });
}
