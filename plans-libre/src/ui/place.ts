import { Marker } from 'maplibre-gl';
import { h, toast } from '../dom';
import { map } from '../map';
import { CATEGORIES } from '../categories';
import { newFolder, saveFolder } from '../store';
import { folders, refreshPlaces } from '../places';
import { fetchPlaceInfo, safePhone, safeWebsite, toPlaceInfo, type PlaceInfo } from '../place-info';
import { fetchPhotos } from '../photos';
import { fetchReviews, type Reviews } from '../reviews';
import { DAY_NAMES, dayLine, openState, parseHours } from '../opening-hours';
import { prefs } from '../prefs';
import { selectPlace } from '../poi-layer';
import { distance } from '../geo';
import { lastFix } from '../location';
import { formatDistance } from '../routing';
import type { Place } from '../place';
import { icon, type IconName } from './icons';
import { button, dialog, iconButton, row } from './kit';
import { openSheet, sheetPadding } from './sheet';
import { criteriaSection } from './criteria';
import { parkAt } from './car';
import { back, push } from './nav-stack';
import { haptic } from './haptics';

let marker: Marker | null = null;
let directions: (to: Place, start: boolean) => void = () => {};
export const onDirections = (fn: typeof directions) => (directions = fn);

async function saveTo(place: Place, name: string) {
  const folder = folders.find((f) => f.name === name) ?? newFolder(name);
  const feature = { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [place.lon, place.lat] },
    properties: { name: place.name, description: place.detail } };
  // Domicile et Travail ne désignent qu'un seul lieu.
  const single = name === 'Domicile' || name === 'Travail';
  await saveFolder({ ...folder, features: single ? [feature] : [...folder.features, feature] });
  // Un lieu ne peut pas être à la fois « À essayer » et « Déjà fait ».
  const other = name === 'Déjà fait' ? 'À essayer' : name === 'À essayer' ? 'Déjà fait' : null;
  const old = folders.find((f) => f.name === other);
  if (old) await saveFolder({ ...old, features: old.features.filter((f) => !(f.properties.name === place.name
    && f.geometry.type === 'Point' && distance(f.geometry.coordinates as [number, number], [place.lon, place.lat]) < 30)) });
  await refreshPlaces();
  haptic('success');
  toast(`Enregistré dans « ${name} ».`);
}

function chooseList(place: Place) {
  const names = [...new Set(['Favoris', 'À essayer', 'Déjà fait', 'Domicile', 'Travail', ...folders.map((f) => f.name)])];
  const d = dialog('Enregistrer dans', ...names.map((n) =>
    row(n === 'Domicile' ? 'home' : n === 'Travail' ? 'work' : 'bookmark', n, null, () => { d.close(); void saveTo(place, n); })),
    row('plus', 'Nouvelle liste…', null, () => {
      const name = prompt('Nom de la liste')?.trim();
      if (name) { d.close(); void saveTo(place, name); }
    }));
}

async function share(place: Place) {
  const url = `https://www.openstreetmap.org/?mlat=${place.lat.toFixed(6)}&mlon=${place.lon.toFixed(6)}#map=17/${place.lat.toFixed(5)}/${place.lon.toFixed(5)}`;
  try {
    if (navigator.share) await navigator.share({ title: place.name, text: place.name, url });
    else { await navigator.clipboard.writeText(url); toast('Lien copié.'); }
  } catch { /* partage annulé */ }
}

export const stars = (value: number) => {
  const el = h('span', { className: 'stars', 'aria-label': `${value} sur 5` });
  el.textContent = '★★★★★';
  el.style.setProperty('--fill', `${(value / 5) * 100}%`);
  return el;
};

/** Décalage pour que le lieu reste visible à côté du panneau (sans marge persistante sur la carte). */
const centerOffset = (): [number, number] => {
  const p = sheetPadding();
  return [(p.left - p.right) / 2, (p.top - p.bottom) / 2];
};

const link = (iconName: IconName, text: string, href: string) =>
  h('a', { className: 'row', href, target: '_blank', rel: 'noopener noreferrer' }, icon(iconName, 'row-icon'), h('span', { className: 'row-title', textContent: text }));

function externalLinks(place: Place) {
  const q = encodeURIComponent([place.name, place.detail].filter(Boolean).join(' '));
  return h('div', {},
    link('external', 'Avis et photos sur Google Maps', `https://www.google.com/maps/search/?api=1&query=${q}`),
    link('external', 'Avis sur Tripadvisor', `https://www.tripadvisor.fr/Search?q=${q}`),
    h('p', { className: 'muted pad', textContent: 'Rien n’est envoyé à ces sites tant que vous ne touchez pas le lien.' }));
}

function infoRows(info: PlaceInfo): Node[] {
  const rows: Node[] = [];
  if (info.openingHours) {
    const week = parseHours(info.openingHours);
    rows.push(week
      ? h('details', { className: 'hours' }, h('summary', {}, icon('clock', 'row-icon'), h('span', { textContent: openState(info.openingHours)!.label })),
        ...week.map((spans, i) => h('p', {}, h('span', { textContent: DAY_NAMES[i]! }), h('span', { textContent: dayLine(spans) }))))
      : row('clock', 'Horaires', info.openingHours));
  }
  if (info.address) rows.push(row('pin', info.address, null));
  if (info.phone) rows.push(link('phone', info.phone, `tel:${info.phone.replace(/[^\d+]/g, '')}`));
  if (info.website) rows.push(link('globe', new URL(info.website).hostname.replace(/^www\./, ''), info.website));
  if (info.cuisine) rows.push(row('info', `Cuisine : ${info.cuisine}`, null));
  if (info.description) rows.push(row('info', info.description, null));
  return rows;
}

export function showPlace(place: Place, remove?: () => void) {
  const title = h('h2', { textContent: place.name });
  const rating = h('div', { className: 'rating' });
  const meta = h('p', { className: 'muted' });
  const status = h('p', { className: 'status' });
  const actions = h('div', { className: 'chips scroll-x actions' });
  const gallery = h('div', { className: 'gallery scroll-x' });
  const overview = h('div', { className: 'tab-panel' });
  const reviewsPanel = h('div', { className: 'tab-panel', hidden: true });
  let info: PlaceInfo | null = place.tags ? toPlaceInfo(place.tags) : null;

  const renderHeader = () => {
    const cat = CATEGORIES.find((c) => c.id === place.category);
    const from = lastFix ? formatDistance(distance([lastFix.lon, lastFix.lat], [place.lon, place.lat]), prefs.units) : '';
    meta.textContent = [cat?.label.replace(/s$/, ''), from, !cat ? place.detail : ''].filter(Boolean).join(' · ');
    const state = openState(info?.openingHours);
    status.textContent = state?.label ?? '';
    status.className = `status ${state ? (state.open ? 'open' : 'closed') : ''}`;
    actions.replaceChildren(
      button('Itinéraire', () => directions(place, false), { icon: 'directions', kind: 'primary' }),
      button('Démarrer', () => directions(place, true), { icon: 'navigation' }),
      remove ? button('Retirer', remove, { icon: 'trash' }) : button('Enregistrer', () => chooseList(place), { icon: 'bookmark' }),
      ...(info?.phone && safePhone(info.phone) ? [h('a', { className: 'btn', href: `tel:${info.phone.replace(/[^\d+]/g, '')}` }, icon('phone'), h('span', { textContent: 'Appeler' }))] : []),
      ...(safeWebsite(info?.website) ? [h('a', { className: 'btn', href: info!.website!, target: '_blank', rel: 'noopener noreferrer' }, icon('globe'), h('span', { textContent: 'Site' }))] : []),
      button('Partager', () => void share(place), { icon: 'share' }),
      ...(place.name === 'Repère placé' ? [button('Voiture ici', () => parkAt(place.lon, place.lat), { icon: 'car' })] : []));
    const coords = `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}`;
    overview.replaceChildren(
      ...(place.detail && !info?.address ? [row('pin', place.detail, null)] : []),
      ...(info ? infoRows(info) : []),
      row('map', coords, null, undefined, iconButton('copy', 'Copier les coordonnées', () => void navigator.clipboard?.writeText(coords).then(() => toast('Coordonnées copiées.')))),
      ...(prefs.externalLinks && place.name !== 'Repère placé' ? [externalLinks(place)] : []));
  };

  const renderReviews = (r: Reviews | null) => {
    if (r?.average) rating.replaceChildren(h('b', { textContent: r.average.toLocaleString('fr-FR') }), stars(r.average), h('span', { className: 'muted', textContent: `(${r.count})` }));
    reviewsPanel.replaceChildren(
      ...(!r ? [h('p', { className: 'muted pad', textContent: 'Avis indisponibles pour le moment.' })]
        : !r.count ? [h('p', { className: 'muted pad', textContent: 'Aucun avis libre pour ce lieu.' })]
          : r.list.slice(0, 30).map((v) => h('article', { className: 'review' },
            h('div', {}, h('b', { textContent: v.author }), h('span', { className: 'muted', textContent: v.date ? ` · ${new Date(v.date).toLocaleDateString('fr-FR')}` : '' })),
            v.stars !== null ? stars(v.stars) : null,
            v.text ? h('p', { textContent: v.text }) : null))),
      h('a', { className: 'btn', href: 'https://mangrove.reviews', target: '_blank', rel: 'noopener noreferrer' }, icon('edit'), h('span', { textContent: 'Écrire un avis sur Mangrove' })),
      h('p', { className: 'muted pad', textContent: 'Avis : Mangrove (CC BY 4.0), base libre et sans compte.' }),
      ...(prefs.externalLinks ? [externalLinks(place)] : []));
  };

  const tabs = [['Aperçu', overview], ['Avis', reviewsPanel]] as const;
  const tabButtons = tabs.map(([label, panel], i) => h('button', { type: 'button', textContent: label, role: 'tab', 'aria-selected': String(i === 0),
    onclick: () => { criteria.hidden = panel !== overview; tabs.forEach(([, p], j) => { p.hidden = p !== panel; tabButtons[j]!.setAttribute('aria-selected', String(p === panel)); }); haptic('tap'); } }));
  if (!prefs.reviews) tabButtons[1]!.hidden = true;

  const criteria = h('div', {});
  // Les critères n'ont de sens que pour un lieu où l'on entre ou s'assoit.
  const checkable = () => ['restaurant', 'cafe', 'bar', 'fastfood', 'hotel', 'courses', 'boulangerie', 'pharmacie', 'visiter', 'parc', 'toilettes', 'boutiques', 'vetements', 'chaussures', 'coiffeur', 'banque', 'hopital'].includes(place.category ?? '') || !!place.osm?.tags.amenity;

  let loaded = false;
  const enrich = async () => {
    if (loaded || place.name === 'Repère placé') return;
    loaded = true;
    if (prefs.details && !place.tags) {
      const extra = await fetchPlaceInfo(place.lon, place.lat, place.name);
      if (extra) { info = extra; place.osm ??= extra.osm; renderHeader(); if (checkable()) criteria.replaceChildren(criteriaSection(place)); }
    }
    let images: { src: string; alt: string; href: string }[] = [];
    const addImages = (list: typeof images) => {
      images = [...images, ...list];
      gallery.replaceChildren(...images.map((p) => h('a', { href: p.href, target: '_blank', rel: 'noopener noreferrer', title: p.alt },
        h('img', { src: p.src, alt: p.alt, loading: 'lazy' }))));
    };
    if (prefs.photos) void fetchPhotos(place.name).then((ps) => addImages(ps.map((p) => ({ src: p.thumb, href: p.url, alt: `${p.credit}${p.license ? ` · ${p.license}` : ''} (Wikimedia Commons, recherche par nom)` }))));
    if (prefs.reviews) {
      const r = await fetchReviews(place.lat, place.lon, place.name);
      renderReviews(r);
      if (prefs.photos && r) addImages(r.list.flatMap((v) => v.images.map((src) => ({ src, href: src, alt: `Photo de ${v.author} (Mangrove)` }))));
    }
  };

  push({
    name: 'place',
    show: () => {
      renderHeader();
      criteria.replaceChildren(...(checkable() ? [criteriaSection(place)] : []));
      openSheet([status, actions, gallery, h('div', { className: 'tabs', role: 'tablist' }, ...tabButtons), criteria, overview, reviewsPanel],
        { snap: 'half', peek: 200, header: h('div', { className: 'place-head' }, h('div', {}, title, rating, meta), iconButton('close', 'Fermer', back, 'round')) });
      marker?.remove();
      // Lieu connu : son icône grandit. Adresse ou repère sans icône : épingle rouge.
      if (place.spot || place.category) selectPlace({ lon: place.lon, lat: place.lat, name: place.name, category: place.category, saved: place.spot === 'saved' });
      else marker = new Marker({ color: '#ea4335' }).setLngLat([place.lon, place.lat]).addTo(map);
      map.easeTo({ center: [place.lon, place.lat], zoom: Math.max(map.getZoom(), 15.5), offset: centerOffset(), duration: prefs.animations ? 700 : 0 });
      void enrich();
    },
    hide: () => { marker?.remove(); marker = null; selectPlace(null); },
  });
}
