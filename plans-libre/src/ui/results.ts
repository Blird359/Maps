import { Marker, LngLatBounds } from 'maplibre-gl';
import { $, h, toast } from '../dom';
import { map } from '../map';
import { searchNearby } from '../nearby';
import { openState } from '../opening-hours';
import { distance, type LngLat } from '../geo';
import { lastFix } from '../location';
import { formatDistance } from '../routing';
import { prefs } from '../prefs';
import type { Category } from '../categories';
import type { Place } from '../place';
import { button, iconButton } from './kit';
import { openSheet, sheetPadding } from './sheet';
import { current, back, push } from './nav-stack';
import { showPlace } from './place';
import { catBadge } from './search';
import { haptic } from './haptics';
import { CRITERIA, rank } from '../filters/criteria';
import { evaluate } from '../filters/answers';

export function showResults(cat: Category) {
  let places: Place[] = [];
  let markers: Marker[] = [];
  let controller: AbortController | null = null;
  let openOnly = false;
  const wanted = new Set<string>();
  let message = 'Recherche…';
  let searched = false;
  const again = $('search-area');

  const origin = (): LngLat => (lastFix && map.getBounds().contains([lastFix.lon, lastFix.lat]) ? [lastFix.lon, lastFix.lat] : map.getCenter().toArray());
  const visible = () => (openOnly ? places.filter((p) => openState(p.tags?.opening_hours)?.open) : places);
  const sorted = () => rank(visible(), (p) => CRITERIA.filter((c) => wanted.has(c.id)).map((c) => evaluate(p, c).state.state));

  const render = (fit: boolean) => {
    markers.forEach((m) => m.remove());
    const groups = sorted();
    const grey = new Set(wanted.size ? groups.unknown : []);
    const list = wanted.size ? [...groups.yes, ...groups.unknown] : visible();
    const from = origin();
    markers = list.map((p) => {
      const el = h('button', { type: 'button', className: `result-pin${grey.has(p) ? ' grey' : ''}`, 'aria-label': p.name, onclick: (e: Event) => { e.stopPropagation(); showPlace(p); } }, catBadge(cat));
      return new Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
    });
    const filter = h('button', { type: 'button', className: 'chip', textContent: 'Ouvert maintenant', 'aria-pressed': String(openOnly),
      onclick: () => { openOnly = !openOnly; haptic('tap'); render(false); } });
    openSheet([
      h('div', { className: 'chips scroll-x' }, filter, ...CRITERIA.map((c) => h('button', { type: 'button', className: 'chip', textContent: c.label, 'aria-pressed': String(wanted.has(c.id)),
        onclick: () => { if (!wanted.delete(c.id)) wanted.add(c.id); haptic('tap'); render(false); } }))),
      wanted.size ? h('p', { className: 'muted pad', role: 'status', textContent: `${groups.yes.length} Oui · ${groups.unknown.length} à vérifier (en gris)${groups.no.length ? ` · ${groups.no.length} Non masqué(s)` : ''}. Source : OpenStreetMap et vos réponses.` }) : null,
      list.length ? null : h('p', { className: 'muted pad', role: 'status', textContent: message || 'Aucun lieu ne correspond ici. Déplacez la carte puis relancez.' }),
      ...list.map((p) => {
        const state = openState(p.tags?.opening_hours);
        return h('button', { type: 'button', className: `result${grey.has(p) ? ' grey' : ''}`, onclick: () => showPlace(p) },
          h('span', { className: 'row-title', textContent: p.name }),
          h('span', { className: 'muted', textContent: [formatDistance(distance(from, [p.lon, p.lat]), prefs.units), p.detail, p.tags?.cuisine?.replace(/[;_]/g, ' ')].filter(Boolean).join(' · ') }),
          state ? h('span', { className: `status ${state.open ? 'open' : 'closed'}`, textContent: state.label }) : null);
      }),
    ], { snap: 'half', peek: 110, header: h('div', { className: 'place-head' }, h('h2', { textContent: cat.label }), iconButton('close', 'Fermer', back, 'round')) });
    if (fit && list.length) {
      const bounds = new LngLatBounds();
      list.slice(0, 20).forEach((p) => bounds.extend([p.lon, p.lat]));
      map.fitBounds(bounds, { padding: sheetPadding(), maxZoom: 16, duration: prefs.animations ? 600 : 0 });
    }
  };

  const search = async (fit: boolean) => {
    searched = true;
    again.hidden = true;
    controller?.abort();
    controller = new AbortController();
    places = [];
    message = 'Recherche…';
    render(false);
    if (map.getZoom() < 12) {
      if (lastFix) map.jumpTo({ center: [lastFix.lon, lastFix.lat], zoom: 13.5 });
      else if (map.getZoom() < 9) { message = 'Zoomez sur une ville, puis touchez « Rechercher dans cette zone ».'; render(false); again.hidden = false; return; }
      else map.jumpTo({ zoom: 13 });
    }
    const b = map.getBounds();
    try {
      places = await searchNearby(cat, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], origin(), controller.signal);
      message = '';
      if (current() === 'results') render(fit);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      message = (e as Error).message;
      toast(message);
      render(false);
      again.hidden = false;
    }
  };
  const moved = (e: { originalEvent?: unknown }) => { if (e.originalEvent) again.hidden = false; };

  push({
    name: 'results',
    show: () => {
      $('search-label').textContent = cat.label;
      again.replaceChildren(button('Rechercher dans cette zone', () => void search(false), { icon: 'search' }));
      map.on('moveend', moved);
      // Une recherche interrompue (écran quitté trop vite) est relancée.
      if (searched && message !== 'Recherche…') render(false); else void search(true);
    },
    hide: () => {
      controller?.abort();
      if (current() !== 'results') searched = places.length > 0;
      markers.forEach((m) => m.remove());
      markers = [];
      map.off('moveend', moved);
      again.hidden = true;
      $('search-label').textContent = 'Rechercher ici';
    },
  });
}
