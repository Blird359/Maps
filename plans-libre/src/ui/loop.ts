/** Mode balade : choix du départ et comparaison de plusieurs boucles calculées sur le réseau. */
import { h, toast } from '../dom';
import { map } from '../map';
import { lastFix } from '../location';
import { findLoops, type LoopMode } from '../daily/loop';
import { button, dialog, row, segmented } from './kit';
import { showTrail } from './hike';
import { formatDistance, formatDuration } from '../routing';
import type { LngLat } from '../geo';

export function showLoop(startOverride?: LngLat) {
  let mode: LoopMode = 'pedestrian';
  let minutes = '60';
  const controller = new AbortController();
  const status = h('p', { className: 'muted', role: 'status' });
  const results = h('div', {});
  const go = button('Comparer les boucles', () => void compute(), { icon: 'walk', kind: 'primary' });
  const startLabel = () => startOverride ? 'Départ : point choisi sur la carte.'
    : lastFix ? 'Départ : votre position GPS.' : 'Départ : le centre de la carte.';
  const start = h('p', { className: 'muted', textContent: startLabel() });
  const chooseStart = button('Choisir le départ sur la carte', () => {
    d.close();
    toast('Touchez la carte pour choisir le point de départ.');
    map.once('click', (event) => showLoop([event.lngLat.lng, event.lngLat.lat]));
  }, { icon: 'map-pin' });
  const d = dialog('Balade',
    segmented('Moyen', [['pedestrian', 'À pied'], ['bicycle', 'À vélo']], mode, (v) => (mode = v)),
    segmented('Durée', [['30', '30 min'], ['60', '1 h'], ['90', '1 h 30'], ['120', '2 h']], minutes, (v) => (minutes = v)),
    start, chooseStart, go, status, results);
  const compute = async () => {
    const c = startOverride
      ? { lon: startOverride[0], lat: startOverride[1] }
      : lastFix ? { lon: lastFix.lon, lat: lastFix.lat }
        : { lon: map.getCenter().lng, lat: map.getCenter().lat };
    go.disabled = true;
    results.replaceChildren();
    status.textContent = 'Calcul de plusieurs boucles sur le réseau…';
    try {
      const routes = await findLoops(c, +minutes, mode, controller.signal);
      if (!d.box.isConnected) return;
      status.textContent = routes.length === 1 ? 'Une boucle praticable trouvée.' : `${routes.length} propositions à comparer :`;
      results.replaceChildren(...routes.map((route, i) => row(
        'route',
        `Boucle ${i + 1} · ${formatDuration(route.seconds)}`,
        `${formatDistance(route.meters)} · ${Math.round((route.seconds - +minutes * 60) / 60) > 0 ? '+' : ''}${Math.round((route.seconds - +minutes * 60) / 60)} min par rapport à votre durée`,
        () => {
          d.close();
          showTrail(`Boucle ${mode === 'bicycle' ? 'à vélo' : 'à pied'} · ${formatDuration(route.seconds)}`,
            [route.coords], undefined, { label: 'Durée estimée', seconds: route.seconds });
        },
      )));
    } catch (e) {
      if ((e as Error).name !== 'AbortError' && d.box.isConnected) status.textContent = (e as Error).message;
    } finally { go.disabled = false; }
  };
}
