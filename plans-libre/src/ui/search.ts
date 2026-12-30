import { $, h, settings } from '../dom';
import { map } from '../map';
import { photon } from '../photon';
import { CATEGORIES, GLYPHS, exactCategory, matchCategories, type Category } from '../categories';
import { folders } from '../places';
import { prefs } from '../prefs';
import { distance } from '../geo';
import { lastFix } from '../location';
import { formatDistance } from '../routing';
import type { Place } from '../place';
import { svg } from './icons';
import { heading, iconButton, note, row, tileGrid } from './kit';
import { haptic } from './haptics';
import { back, push } from './nav-stack';

export interface SearchHandlers { place: (p: Place) => void; category: (c: Category) => void }
let handlers: SearchHandlers;

export const recent = () => settings.get<Place[]>('recent', []);
export const clearRecent = () => settings.set('recent', []);
export function remember(p: Place) {
  if (!prefs.history) return;
  settings.set('recent', [p, ...recent().filter((r) => r.name !== p.name || r.lat !== p.lat)].slice(0, 12));
}

export const catBadge = (c: Category) => {
  const span = h('span', { className: 'cat-badge' });
  span.style.background = c.color; // couleur interne
  span.innerHTML = svg(GLYPHS[c.glyph]!);
  return span;
};

/** Écran de recherche plein écran. `pick` remplace l'action normale (choix d'un départ, par ex.). */
export function openSearch(opts: { title?: string; pick?: (p: Place | 'me') => void } = {}) {
  const input = h('input', { id: 'search', type: 'search', placeholder: opts.title ?? 'Rechercher ici', autocomplete: 'off', enterKeyHint: 'search', 'aria-label': 'Rechercher' });
  const results = h('div', { className: 'search-results' });
  const form = h('form', { className: 'search-bar', role: 'search' },
    iconButton('back', 'Retour', back), input);
  const page = $('search-page');
  let controller: AbortController | null = null;
  let timer: number | undefined;
  let found: Place[] = [];

  const choose = (p: Place) => {
    remember(p);
    input.blur();
    haptic('tap');
    if (opts.pick) opts.pick(p); else handlers.place(p);
  };
  const distanceTo = (p: Place) => (lastFix ? `${formatDistance(distance([lastFix.lon, lastFix.lat], [p.lon, p.lat]), prefs.units)} · ` : '');
  const placeRow = (p: Place, iconName: 'pin' | 'history' | 'home' | 'work' | 'bookmark', title = p.name) =>
    row(iconName, title, distanceTo(p) + (p.detail ?? ''), () => choose(p));
  const catRow = (c: Category) => row(catBadge(c), c.label, 'Chercher à proximité', () => { input.blur(); handlers.category(c); });

  const special = (name: string): Place | undefined => {
    const f = folders.find((x) => x.name === name)?.features.find((x) => x.geometry.type === 'Point');
    if (!f || f.geometry.type !== 'Point') return;
    const [lon, lat] = f.geometry.coordinates as [number, number];
    return { lon, lat, name: f.properties.name, detail: f.properties.description };
  };

  const idle = () => {
    const shortcuts = (['Domicile', 'Travail'] as const).map((name) => {
      const p = special(name);
      return p ? placeRow(p, name === 'Domicile' ? 'home' : 'work', name) : null;
    });
    const history = prefs.history ? recent() : [];
    results.replaceChildren(
      ...(opts.pick ? [row('navigation', 'Votre position', null, () => opts.pick!('me'))] : [
        tileGrid(CATEGORIES.map((c) => ({ label: c.label, picture: catBadge(c), onClick: () => handlers.category(c) }))),
      ]),
      ...shortcuts.filter((x): x is HTMLDivElement => !!x),
      ...(history.length ? [heading('Récents'), ...history.map((p) => placeRow(p, 'history'))] : []),
    );
  };

  const run = async () => {
    const q = input.value.trim();
    controller?.abort();
    found = [];
    if (!q) return idle();
    const cats = opts.pick ? [] : matchCategories(q);
    const saved = folders.flatMap((f) => f.features).filter((f) => f.geometry.type === 'Point' && f.properties.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3)
      .map((f) => { const [lon, lat] = (f.geometry as { coordinates: number[] }).coordinates; return { lon: lon!, lat: lat!, name: f.properties.name, detail: f.properties.description }; });
    const show = (...extra: Node[]) => results.replaceChildren(
      ...cats.map(catRow), ...saved.map((p) => placeRow(p, 'bookmark')), ...extra);
    if (q.length < 3) return show();
    controller = new AbortController();
    try {
      found = await photon(q, map.getCenter(), map.getZoom(), controller.signal);
      show(...(found.length ? found.map((p) => placeRow(p, 'pin')) : cats.length ? [] : [note('Aucun résultat.')]),
        note('Recherche : Photon, données © contributeurs OpenStreetMap.'));
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      show(note(navigator.onLine ? (e as Error).message : 'Recherche indisponible hors connexion.'));
    }
  };

  input.oninput = () => { clearTimeout(timer); timer = window.setTimeout(run, 300); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    clearTimeout(timer);
    const category = opts.pick ? undefined : exactCategory(input.value);
    if (category) { input.blur(); return handlers.category(category); }
    await run();
    if (found[0]) choose(found[0]);
  };

  push({
    name: 'search',
    show: () => { page.replaceChildren(form, results); page.hidden = false; idle(); if (input.value) void run(); input.focus(); },
    hide: () => { page.hidden = true; controller?.abort(); clearTimeout(timer); },
  });
}

export const initSearch = (h: SearchHandlers) => (handlers = h);
