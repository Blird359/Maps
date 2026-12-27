import { $, h } from './dom';
import { map } from './map';
import { closePanel, openPanel } from './panel';
import { photon } from './search';
import { showPlace, type Place } from './ui-place';

function choose(place: Place) {
  ($('search') as HTMLInputElement).blur();
  map.flyTo({ center: [place.lon, place.lat], zoom: Math.max(map.getZoom(), 15), essential: false,
    offset: innerWidth < 760 ? [0, -innerHeight * 0.18] : [190, 0] });
  showPlace(place);
}

export function initSearch() {
  const input = $<HTMLInputElement>('search');
  let timer: number | undefined;
  let controller: AbortController | null = null;

  const run = async () => {
    const q = input.value.trim();
    controller?.abort();
    if (q.length < 3) return;
    controller = new AbortController();
    try {
      const places = await photon(q, map.getCenter(), map.getZoom(), controller.signal);
      openPanel('Résultats', [
        places.length
          ? h('ul', { className: 'list' }, ...places.map((p) => h('li', {}, h('button', { className: 'item', onclick: () => choose(p) },
              h('div', { textContent: p.name }), h('div', { className: 'muted', textContent: p.detail ?? '' })))))
          : h('p', { className: 'muted', textContent: 'Aucun résultat.' }),
        h('p', { className: 'muted', textContent: 'Recherche : Photon, données © contributeurs OpenStreetMap.' }),
      ]);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      openPanel('Recherche', [h('p', { textContent: navigator.onLine ? (e as Error).message : 'Recherche indisponible hors connexion.' })]);
    }
  };
  input.oninput = () => {
    clearTimeout(timer);
    if (!input.value.trim()) { controller?.abort(); closePanel(); return; }
    timer = window.setTimeout(run, 400);
  };
  $('search-form').onsubmit = (e) => { e.preventDefault(); clearTimeout(timer); void run(); };
}
