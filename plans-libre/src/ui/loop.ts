/** Mode balade : on choisit une durée, la boucle s'ouvre comme un sentier (profil, suivi). */
import { h } from '../dom';
import { map } from '../map';
import { lastFix } from '../location';
import { findLoop, type LoopMode } from '../daily/loop';
import { button, dialog, segmented } from './kit';
import { showTrail } from './hike';
import { formatDuration } from '../routing';

export function showLoop() {
  let mode: LoopMode = 'pedestrian';
  let minutes = '60';
  const controller = new AbortController();
  const status = h('p', { className: 'muted', role: 'status' });
  const go = button('Proposer une boucle', () => void compute(), { icon: 'walk', kind: 'primary' });
  const d = dialog('Balade',
    segmented('Moyen', [['pedestrian', 'À pied'], ['bicycle', 'À vélo']], mode, (v) => (mode = v)),
    segmented('Durée', [['30', '30 min'], ['60', '1 h'], ['90', '1 h 30'], ['120', '2 h']], minutes, (v) => (minutes = v)),
    h('p', { className: 'muted', textContent: lastFix ? 'Départ : votre position.' : 'Départ : le centre de la carte.' }), go, status);
  const compute = async () => {
    const c = lastFix ? { lon: lastFix.lon, lat: lastFix.lat } : { lon: map.getCenter().lng, lat: map.getCenter().lat };
    go.disabled = true;
    status.textContent = 'Recherche d’une boucle…';
    try {
      const route = await findLoop(c, +minutes, mode, Math.random() * 360, controller.signal);
      if (!d.box.isConnected) return;
      d.close();
      showTrail(`Boucle ${mode === 'bicycle' ? 'à vélo' : 'à pied'} · environ ${formatDuration(route.seconds)}`, [route.coords], undefined, { label: 'Durée estimée', seconds: route.seconds });
    } catch (e) { status.textContent = (e as Error).message; }
    finally { go.disabled = false; }
  };
}
