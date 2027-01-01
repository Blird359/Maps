/** Lieux d'une catégorie autour de la vue : liste, pastilles sur la carte, critères. */
import { errorText } from '../dom';
import { LngLatBounds, Marker } from 'maplibre-gl';
import { el, type Child } from '../fw/dom';
import { listen, timeout } from '../fw/life';
import { effect, onCleanup, signal, untrack } from '../fw/signal';
import type { Category } from '../categories';
import { CRITERIA, evaluate, rank } from '../filters/criteria';
import { distance, type LngLat } from '../geo';
import { lastFix } from '../location';
import { map } from '../map';
import { searchNearby } from '../nearby';
import { openState } from '../opening-hours';
import { mapPadding } from '../padding';
import { prefs } from '../prefs';
import { formatDistance } from '../routing';
import type { Place } from '../place';
import type { App } from './context';
import { badge, button, chip, header, note, row } from './ui';

export function resultsScreen(app: App, category: Category) {
  const places = signal<Place[]>([]);
  const state = signal<'new' | 'loading' | 'done' | 'error'>('new');
  const message = signal('');
  const openOnly = signal(false);
  const wanted = signal<ReadonlySet<string>>(new Set());
  const moved = signal(false);

  const origin = (): LngLat => (lastFix && map.getBounds().contains([lastFix.lon, lastFix.lat]) ? [lastFix.lon, lastFix.lat] : map.getCenter().toArray());

  const shown = () => {
    const list = openOnly() ? places().filter((p) => openState(p.tags?.opening_hours)?.open) : places();
    const ids = wanted();
    if (!ids.size) return { list, grey: new Set<Place>(), summary: '' };
    const groups = rank(list, (p) => CRITERIA.filter((c) => ids.has(c.id)).map((c) => evaluate(p, c).state));
    const hidden = groups.no.length;
    return { list: [...groups.yes, ...groups.unknown], grey: new Set(groups.unknown),
      summary: `${groups.yes.length} Oui · ${groups.unknown.length} à vérifier (en gris)${hidden ? ` · ${hidden} Non masqué${hidden > 1 ? 's' : ''}` : ''}. Source : OpenStreetMap.` };
  };

  return () => {
    let controller: AbortController | null = null;
    onCleanup(() => controller?.abort());

    const fit = () => {
      const list = shown().list.slice(0, 20);
      if (!list.length) return;
      const bounds = new LngLatBounds();
      list.forEach((p) => bounds.extend([p.lon, p.lat]));
      map.fitBounds(bounds, { padding: mapPadding(), maxZoom: 16, duration: prefs.animations ? 600 : 0 });
    };

    const search = async (frame: boolean) => {
      controller?.abort();
      const mine = (controller = new AbortController());
      moved.set(false);
      places.set([]);
      message.set('');
      state.set('loading');
      if (map.getZoom() < 12) {
        if (lastFix) map.jumpTo({ center: [lastFix.lon, lastFix.lat], zoom: 13.5 });
        else if (map.getZoom() < 9) { message.set('Zoomez sur une ville, puis touchez « Rechercher dans cette zone ».'); moved.set(true); return state.set('error'); }
        else map.jumpTo({ zoom: 13 });
      }
      const b = map.getBounds();
      try {
        const list = await searchNearby(category, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], origin(), mine.signal);
        if (mine.signal.aborted) return;
        places.set(list);
        state.set('done');
        if (frame) fit();
      } catch (e) {
        if (mine.signal.aborted) return;
        message.set(errorText(e));
        moved.set(true);
        state.set('error');
      }
    };

    // Pastilles sur la carte, redessinées à chaque changement de la liste et retirées avec l'écran.
    effect(() => {
      const { list, grey } = shown();
      const markers = list.map((p) => new Marker({
        element: el('button', { type: 'button', class: `result-pin${grey.has(p) ? ' grey' : ''}`, 'aria-label': p.name,
          onclick: (e: Event) => { e.stopPropagation(); app.openPlace(p); } }, badge(category)),
      }).setLngLat([p.lon, p.lat]).addTo(map));
      onCleanup(() => markers.forEach((m) => m.remove()));
    });
    listen<{ originalEvent?: unknown }>(map, 'moveend', (e) => { if (e.originalEvent) moved.set(true); });
    // Une recherche interrompue (écran recouvert trop vite) est relancée. Après l'ouverture de la feuille, pour bien cadrer.
    if (state.peek() !== 'done') timeout(() => void untrack(() => search(true)), 0);

    const toggle = (id: string) => wanted.update((set) => { const next = new Set(set); if (!next.delete(id)) next.add(id); return next; });
    const list = (): Child => {
      const { list: found, grey, summary } = shown();
      const from = origin();
      if (state() === 'loading') return note('Recherche…');
      if (state() === 'error') return note(message(), 'danger');
      if (state() === 'done' && !found.length) return [summary ? note(summary) : null, note('Aucun lieu ne correspond ici. Déplacez la carte puis relancez.')];
      return [summary ? note(summary) : null, found.map((p) => {
        const open = openState(p.tags?.opening_hours);
        const node = row(badge(category), p.name, [
          [formatDistance(distance(from, [p.lon, p.lat]), prefs.units), p.detail, p.tags?.cuisine?.replace(/[;_]/g, ' ')].filter(Boolean).join(' · '),
          open ? el('span', { class: `state ${open.open ? 'ok' : 'danger'}` }, ` · ${open.label}`) : null,
        ], () => app.openPlace(p));
        node.classList.add('result');
        if (grey.has(p)) node.classList.add('grey');
        return node;
      })];
    };

    return {
      kind: 'sheet' as const, snap: 'half' as const, peek: 120,
      header: header(category.label, () => app.router.back()),
      body: el('div', null,
        el('div', { class: 'chips scroll-x' },
          chip('Ouvert maintenant', () => openOnly.update((v) => !v), { pressed: openOnly }),
          CRITERIA.map((c) => chip(c.label, () => toggle(c.id), { pressed: () => wanted().has(c.id) }))),
        () => (moved() ? el('div', { class: 'again' }, button('Rechercher dans cette zone', () => void search(false), { icon: 'search' })) : null),
        el('div', { 'aria-live': 'polite' }, list)),
    };
  };
}
