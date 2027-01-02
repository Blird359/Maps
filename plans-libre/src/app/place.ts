/** Fiche d'un lieu : horaires, contact, photos, critères et avis. */
import { Marker } from 'maplibre-gl';
import { pinMarker } from '../pins';
import { el, type Child } from '../fw/dom';
import { onCleanup, signal } from '../fw/signal';
import { CATEGORIES } from '../categories';
import { toast } from '../dom';
import { CRITERIA, LABELS, evaluate } from '../filters/criteria';
import { distance } from '../geo';
import { icon } from '../icons';
import { lastFix } from '../location';
import { map } from '../map';
import { DAY_NAMES, dayLine, openState, parseHours } from '../opening-hours';
import { mapPadding } from '../padding';
import { fetchPhotos } from '../photos';
import { fetchPlaceInfo, safePhone, safeWebsite, toPlaceInfo, type PlaceInfo } from '../place-info';
import { folders } from '../places';
import { selectPlace } from '../poi-layer';
import { prefs } from '../prefs';
import { fetchReviews, type Reviews } from '../reviews';
import { formatDistance } from '../routing';
import { LIST_NAMES, saveTo } from '../save';
import type { Place } from '../place';
import type { App } from './context';
import { showDirections } from './directions';
import { button, dialog, header, iconButton, link, note, row } from './ui';

const CHECKABLE = ['restaurant', 'cafe', 'bar', 'fastfood', 'hotel', 'courses', 'boulangerie', 'pharmacie', 'visiter', 'parc', 'toilettes', 'boutiques', 'vetements', 'chaussures', 'coiffeur', 'banque', 'hopital'];
type Photo = { src: string; alt: string; href: string };

async function share(place: Place) {
  const url = `https://www.openstreetmap.org/?mlat=${place.lat.toFixed(6)}&mlon=${place.lon.toFixed(6)}#map=17/${place.lat.toFixed(5)}/${place.lon.toFixed(5)}`;
  try {
    if (navigator.share) await navigator.share({ title: place.name, text: place.name, url });
    else { await navigator.clipboard.writeText(url); toast('Lien copié.'); }
  } catch { /* partage annulé */ }
}

const chooseList = (place: Place) => dialog('Enregistrer dans', (close) => {
  const save = (name: string) => { close(); void saveTo(place, name); };
  return el('div', null,
    [...new Set([...LIST_NAMES, ...folders.map((f) => f.name)])].map((n) =>
      row(icon(n === 'Domicile' ? 'home' : n === 'Travail' ? 'work' : 'bookmark'), n, null, () => save(n))),
    row(icon('plus'), 'Nouvelle liste…', null, () => { const name = prompt('Nom de la liste')?.trim(); if (name) save(name); }));
});

const stars = (value: number) => {
  const node = el('span', { class: 'stars', 'aria-label': `${value} sur 5` }, '★★★★★');
  node.style.setProperty('--fill', `${(value / 5) * 100}%`);
  return node;
};

function externalLinks(place: Place) {
  const q = encodeURIComponent([place.name, place.detail].filter(Boolean).join(' '));
  return el('div', { class: 'links' },
    link('Avis et photos sur Google Maps', `https://www.google.com/maps/search/?api=1&query=${q}`, { icon: 'external', class: 'row' }),
    link('Avis sur Tripadvisor', `https://www.tripadvisor.fr/Search?q=${q}`, { icon: 'external', class: 'row' }),
    note('Rien n’est envoyé à ces sites tant que vous ne touchez pas le lien.'));
}

function hours(value: string): Node {
  const week = parseHours(value);
  if (!week) return row(icon('clock'), 'Horaires', value);
  return el('details', { class: 'hours' }, el('summary', { class: 'row' }, icon('clock'), openState(value)!.label),
    week.map((spans, i) => el('p', null, el('span', null, DAY_NAMES[i]!), el('span', null, dayLine(spans)))));
}

export function placeScreen(app: App, place: Place) {
  const repere = place.name === 'Repère placé';
  const info = signal<PlaceInfo | null>(place.tags ? toPlaceInfo(place.tags) : null);
  const photos = signal<Photo[]>([]);
  const reviews = signal<Reviews | null | undefined>(undefined);
  const tab = signal<'apercu' | 'avis'>('apercu');
  let asked = false;

  // Lancé une seule fois par fiche : les réponses restent valables si l'on revient sur l'écran.
  async function enrich() {
    if (asked || repere) return;
    asked = true;
    if (prefs.details && !place.tags) {
      const extra = await fetchPlaceInfo(place.lon, place.lat, place.name);
      if (extra) { place.osm ??= extra.osm; info.set(extra); }
    }
    if (prefs.photos) void fetchPhotos(place.name).then((list) => photos.update((now) => [...now,
      ...list.map((p) => ({ src: p.thumb, href: p.url, alt: `${p.credit}${p.license ? ` · ${p.license}` : ''} (Wikimedia Commons, recherche par nom)` }))]));
    if (prefs.reviews) {
      const found = await fetchReviews(place.lat, place.lon, place.name);
      reviews.set(found);
      if (prefs.photos && found) photos.update((now) => [...now,
        ...found.list.flatMap((v) => v.images.map((src) => ({ src, href: src, alt: `Photo de ${v.author} (Mangrove)` })))]);
    }
  }

  const category = CATEGORIES.find((c) => c.id === place.category);
  const coords = `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}`;

  const actions = (): Child => {
    const phone = safePhone(info()?.phone), site = safeWebsite(info()?.website);
    return [
      button('Itinéraire', () => showDirections(place), { icon: 'navigation', primary: true }),
      button('Enregistrer', () => void chooseList(place), { icon: 'bookmark' }),
      place.remove ? button('Supprimer', place.remove, { icon: 'trash', kind: 'danger' }) : null,
      phone ? link('Appeler', `tel:${phone.replace(/[^\d+]/g, '')}`, { icon: 'phone' }) : null,
      site ? link('Site', site, { icon: 'globe' }) : null,
      button('Partager', () => void share(place), { icon: 'share' }),
    ];
  };

  const overview = (): Child => {
    const i = info();
    const checkable = !repere && (CHECKABLE.includes(place.category ?? '') || !!place.osm?.tags.amenity);
    return [
      i?.openingHours ? hours(i.openingHours) : null,
      i?.address ? row(icon('pin'), i.address, null) : place.detail ? row(icon('pin'), place.detail, null) : null,
      i?.cuisine ? row(icon('info'), `Cuisine : ${i.cuisine}`, null) : null,
      i?.description ? row(icon('info'), i.description, null) : null,
      checkable ? el('section', { class: 'criteria' }, el('h3', null, 'Critères'), CRITERIA.map((c) => {
        const { state, raw, date } = evaluate(place, c);
        return el('div', { class: 'criterion' },
          el('div', null, el('span', null, c.label), el('b', { class: `state ${state}` }, LABELS[state])),
          note(raw ? `OpenStreetMap (${c.key}=${raw})${date ? ` · fiche modifiée le ${new Date(date).toLocaleDateString('fr-FR')}` : ''}` : 'Aucune information.'));
      })) : null,
      el('div', { class: 'coords' }, row(icon('map'), coords, null),
        iconButton('copy', 'Copier les coordonnées', () => void navigator.clipboard?.writeText(coords).then(() => toast('Coordonnées copiées.')))),
      prefs.externalLinks && !repere ? externalLinks(place) : null,
    ];
  };

  const opinions = (): Child => {
    const r = reviews();
    return [
      r === undefined ? note('Chargement des avis…') : r === null ? note('Avis indisponibles pour le moment.') : !r.count ? note('Aucun avis libre pour ce lieu.')
        : r.list.slice(0, 30).map((v) => el('article', { class: 'review' },
          el('div', null, el('b', null, v.author), v.date ? ` · ${new Date(v.date).toLocaleDateString('fr-FR')}` : ''),
          v.stars !== null ? stars(v.stars) : null,
          v.text ? el('p', null, v.text) : null)),
      link('Écrire un avis sur Mangrove', 'https://mangrove.reviews', { icon: 'edit' }),
      note('Avis : Mangrove (CC BY 4.0), base libre et sans compte.'),
      prefs.externalLinks ? externalLinks(place) : null,
    ];
  };

  const tabButton = (id: 'apercu' | 'avis', label: string) =>
    el('button', { type: 'button', role: 'tab', class: 'tab', 'aria-selected': () => String(tab() === id), onclick: () => tab.set(id) }, label);

  return () => {
    let marker: Marker | null = null;
    // Lieu connu : son icône grandit. Adresse ou repère sans icône : épingle rouge.
    if (place.spot || place.category) selectPlace({ lon: place.lon, lat: place.lat, name: place.name, category: place.category, saved: place.spot === 'saved' });
    else marker = new Marker(pinMarker('#ea4335')).setLngLat([place.lon, place.lat]).addTo(map);
    onCleanup(() => { marker?.remove(); selectPlace(null); document.querySelector('.dialog')?.remove(); });
    // Après l'ouverture de la feuille, pour que le lieu reste visible à côté d'elle.
    queueMicrotask(() => {
      const p = mapPadding();
      map.easeTo({ center: [place.lon, place.lat], zoom: Math.max(map.getZoom(), 15.5),
        offset: [(p.left - p.right) / 2, (p.top - p.bottom) / 2], duration: prefs.animations ? 700 : 0 });
    });
    void enrich();

    const far = lastFix ? formatDistance(distance([lastFix.lon, lastFix.lat], [place.lon, place.lat]), prefs.units) : '';
    return {
      kind: 'sheet' as const, snap: 'half' as const, peek: 180,
      header: header(place.name, () => app.router.back(),
        () => { const r = reviews(); return r?.average ? el('div', { class: 'rating' }, el('b', null, r.average.toLocaleString('fr-FR')), stars(r.average), `(${r.count})`) : null; },
        note([category?.label.replace(/s$/, ''), far].filter(Boolean).join(' · ')),
        () => { const s = openState(info()?.openingHours); return s ? note(s.label, s.open ? 'ok' : 'danger') : null; }),
      body: el('div', null,
        el('div', { class: 'actions scroll-x' }, actions),
        el('div', { class: 'gallery scroll-x' }, () => photos().map((p) =>
          el('a', { href: p.href, target: '_blank', rel: 'noopener noreferrer', title: p.alt }, el('img', { src: p.src, alt: p.alt, loading: 'lazy' })))),
        prefs.reviews && !repere ? el('div', { class: 'tabs', role: 'tablist' }, tabButton('apercu', 'Aperçu'), tabButton('avis', 'Avis')) : null,
        el('div', null, () => (tab() === 'avis' ? opinions() : overview()))),
    };
  };
}
