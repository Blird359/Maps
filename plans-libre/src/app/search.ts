/** Recherche plein écran : catégories, récents, lieux enregistrés, puis Photon. */
import { errorText } from '../dom';
import { el, type Child } from '../fw/dom';
import { abortSignal, debounce } from '../fw/life';
import { signal, untrack } from '../fw/signal';
import { CATEGORIES, exactCategory, matchCategories, type Category } from '../categories';
import { distance } from '../geo';
import { icon, type IconName } from '../icons';
import { lastFix } from '../location';
import { map } from '../map';
import { photon } from '../photon';
import { folders } from '../places';
import { prefs } from '../prefs';
import { recent, remember } from '../recent';
import { formatDistance } from '../routing';
import type { Place } from '../place';
import type { App } from './context';
import { badge, iconButton, note, row } from './ui';

export function searchScreen(app: App, options: { title?: string; pick?: (p: Place | 'me') => void } = {}) {
  const query = signal('');
  const found = signal<Place[]>([]);
  const status = signal('');

  const choose = (p: Place) => {
    remember(p);
    if (!options.pick) return app.openPlace(p);
    options.pick(p);
  };
  const far = (p: Place) => (lastFix ? `${formatDistance(distance([lastFix.lon, lastFix.lat], [p.lon, p.lat]), prefs.units)} · ` : '');
  const placeRow = (p: Place, name: IconName, title = p.name) => row(icon(name), title, far(p) + (p.detail ?? ''), () => choose(p));
  const category = (c: Category) => row(badge(c), c.label, 'Chercher à proximité', () => app.openCategory(c));

  const saved = () => folders.flatMap((folder) => folder.features.flatMap((f) => {
    if (f.geometry.type !== 'Point') return [];
    const [lon, lat] = f.geometry.coordinates as [number, number];
    return [{ folder: folder.name, place: { lon, lat, name: f.properties.name, detail: f.properties.description } as Place }];
  }));

  const idle = (): Child => {
    // En accueil ils sont déjà en haut de la carte : seulement quand on choisit un départ ou une arrivée.
    const shortcuts = (options.pick ? ['Domicile', 'Travail'] as const : []).map((name) => {
      const hit = saved().find((s) => s.folder === name);
      return hit ? placeRow(hit.place, name === 'Domicile' ? 'home' : 'work', name) : null;
    });
    const history = prefs.history ? recent() : [];
    return [
      options.pick ? row(icon('locate'), 'Ma position', null, () => options.pick!('me')) : el('div', { class: 'grid' }, CATEGORIES.map((c) =>
        el('button', { type: 'button', class: 'tile', onclick: () => app.openCategory(c) }, badge(c), el('span', null, c.label)))),
      shortcuts,
      history.length ? [el('h3', null, 'Récents'), history.map((p) => placeRow(p, 'history'))] : null,
    ];
  };

  const results = (): Child => {
    const q = query().trim();
    if (!q) return untrack(idle);
    const matches = matchCategories(q);
    const mine = saved().filter((s) => s.place.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3);
    return [
      options.pick ? null : matches.map(category),
      mine.map((s) => placeRow(s.place, 'bookmark')),
      found().map((p) => placeRow(p, 'pin')),
      status() ? note(status()) : null,
      found().length ? note('Recherche : Photon, données © contributeurs OpenStreetMap.') : null,
    ];
  };

  return () => {
    let controller: AbortController | null = null;
    const screen = abortSignal();
    const run = async () => {
      const q = query.peek().trim();
      controller?.abort();
      found.set([]);
      status.set('');
      if (q.length < 3) return;
      const mine = (controller = new AbortController());
      screen.addEventListener('abort', () => mine.abort(), { once: true });
      try {
        const places = await photon(q, map.getCenter(), map.getZoom(), mine.signal);
        if (mine.signal.aborted) return;
        found.set(places);
        status.set(places.length || matchCategories(q).length ? '' : 'Aucun résultat.');
      } catch (e) {
        if (mine.signal.aborted) return;
        status.set(navigator.onLine ? errorText(e) : 'Recherche indisponible hors connexion.');
      }
    };
    const later = debounce(() => void run(), 300);
    const input = el('input', {
      type: 'search', class: 'search-input', value: query.peek(), placeholder: options.title ?? 'Rechercher un lieu', 'aria-label': 'Rechercher', autocomplete: 'off', enterKeyHint: 'search',
      oninput: () => {
        query.set(input.value);
        // Les anciens résultats ne correspondent plus à la saisie.
        controller?.abort();
        found.set([]);
        status.set('');
        later();
      },
    });
    const form = el('form', {
      class: 'search-bar', role: 'search',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        const exact = exactCategory(input.value);
        if (exact && !options.pick) return app.openCategory(exact);
        await run();
        const first = found.peek()[0];
        if (first && !screen.aborted) choose(first);
      },
    }, iconButton('back', 'Retour', () => app.router.back()), input);
    if (query.peek().trim()) void run();
    return { kind: 'page' as const, focus: input, body: el('div', null, form, el('div', null, results)) };
  };
}
