/** Grands monuments en photo ronde, visibles de loin (données Wikidata, photos Wikimedia Commons). */
import { Marker } from 'maplibre-gl';
import { h } from './dom';
import { map, onStyle } from './map';
import { onPrefs, prefs } from './prefs';
import { setHiddenPois } from './poi-layer';
import { cluster, metres, samePlace } from './map-rules/entities';

export interface Monument { id: string; name: string; lon: number; lat: number; image: string; fame: number }
interface Binding { [k: string]: { value: string } | undefined }

const URL_SPARQL = 'https://query.wikidata.org/sparql';
// Musées, cathédrales, églises, châteaux, palais, tours, monuments, arcs, ponts, basiliques, mosquées, stades.
const KINDS = 'wd:Q33506 wd:Q207694 wd:Q2977 wd:Q16970 wd:Q23413 wd:Q16560 wd:Q12518 wd:Q4989906 wd:Q143912 wd:Q12280 wd:Q163687 wd:Q32815 wd:Q483110';

export const monumentQuery = ([w, s, e, n]: number[]) => `SELECT ?item ?itemLabel ?at ?image ?links WHERE {
  SERVICE wikibase:box { ?item wdt:P625 ?at.
    bd:serviceParam wikibase:cornerSouthWest "Point(${w} ${s})"^^geo:wktLiteral.
    bd:serviceParam wikibase:cornerNorthEast "Point(${e} ${n})"^^geo:wktLiteral. }
  ?item wikibase:sitelinks ?links. FILTER(?links >= 15)
  ?item wdt:P18 ?image.
  FILTER EXISTS { { ?item wdt:P1435 [] } UNION { VALUES ?kind { ${KINDS} } ?item wdt:P31 ?kind } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en,es". }
} ORDER BY DESC(?links) LIMIT 40`;

export function toMonuments(bindings: Binding[]): Monument[] {
  const seen = new Set<string>();
  return bindings.flatMap((b) => {
    const id = b.item?.value.split('/').pop();
    const at = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.at?.value ?? '');
    if (!id || seen.has(id) || !at || !b.image || !b.itemLabel) return [];
    seen.add(id);
    return [{ id, name: b.itemLabel.value, lon: Number(at[1]), lat: Number(at[2]),
      image: `${b.image.value.replace(/^http:/, 'https:')}?width=120`, fame: Number(b.links?.value ?? 0) }];
  });
}

/** Les plus connus d'abord, sans que deux pastilles se chevauchent. */
export function spread<T>(items: T[], at: (item: T) => { x: number; y: number }, gap = 70, max = 10): T[] {
  const kept: T[] = [];
  for (const item of items) {
    const p = at(item);
    if (kept.every((k) => { const q = at(k); return Math.hypot(p.x - q.x, p.y - q.y) >= gap; })) kept.push(item);
    if (kept.length === max) break;
  }
  return kept;
}

/** « Musée du Louvre » et « Palais du Louvre » au même endroit : une seule pastille, la plus connue. */
export const uniqueMonuments = (list: Monument[]) => cluster([...list].sort((a, b) => b.fame - a.fame),
  (a, b) => metres(a, b) < 60 || samePlace(a, b, { exact: 250, partial: 250 })).map((g) => g[0]!);

/** La pastille remplace l'icône du même lieu sur le fond de carte. */
function hideTwins(shownMonuments: Monument[]) {
  if (!map.getSource('openmaptiles')) return;
  const names = map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }).flatMap((f) => {
    const name = f.properties.name as string | undefined;
    if (!name || f.geometry.type !== 'Point') return [];
    const [lon, lat] = f.geometry.coordinates as [number, number];
    const poi = { name: String(f.properties['name:fr'] ?? name), lon, lat };
    return shownMonuments.some((m) => metres(m, poi) < 30 || samePlace(m, poi, { exact: 200, partial: 120 })) ? [name] : [];
  });
  setHiddenPois([...new Set(names)].sort());
}

const cache = new Map<string, Monument[]>();
let known: Monument[] = [];
let markers: Marker[] = [];
let select: (m: Monument) => void = () => {};

function draw() {
  markers.forEach((m) => m.remove());
  markers = [];
  const zoom = map.getZoom();
  if (!prefs.monuments || zoom < 11.5 || zoom > 18 || document.body.dataset.screen === 'guidance') return setHiddenPois([]);
  const bounds = map.getBounds();
  const chosen = spread(uniqueMonuments(known).filter((m) => bounds.contains([m.lon, m.lat])), (m) => map.project([m.lon, m.lat]));
  hideTwins(chosen);
  markers = chosen.map((m) => {
    const el = h('button', { type: 'button', className: 'monument', 'aria-label': m.name, onclick: (e: Event) => { e.stopPropagation(); select(m); } },
      h('img', { src: m.image, alt: '' }), h('span', { textContent: m.name }));
    return new Marker({ element: el, anchor: 'center' }).setLngLat([m.lon, m.lat]).addTo(map);
  });
}

let controller: AbortController | null = null;
let timer = 0;
async function load() {
  draw();
  if (!prefs.monuments || map.getZoom() < 11.5) return;
  const b = map.getBounds();
  const round = (v: number, up: boolean) => Number(((up ? Math.ceil : Math.floor)(v * 20) / 20).toFixed(2));
  const box = [round(b.getWest(), false), round(b.getSouth(), false), round(b.getEast(), true), round(b.getNorth(), true)];
  if (box[2]! - box[0]! > 1) return;
  const key = box.join(',');
  let list = cache.get(key);
  if (!list) {
    controller?.abort();
    controller = new AbortController();
    try {
      const res = await fetch(`${URL_SPARQL}?format=json&query=${encodeURIComponent(monumentQuery(box))}`, { signal: controller.signal });
      if (!res.ok) return;
      list = toMonuments(((await res.json()) as { results: { bindings: Binding[] } }).results.bindings);
      cache.set(key, list);
    } catch { return; }
  }
  known = list;
  draw();
}
const later = () => { clearTimeout(timer); timer = window.setTimeout(() => void load(), 700); };

export function initMonuments(onSelect: (m: Monument) => void) {
  select = onSelect;
  onStyle(later);
  map.on('moveend', () => { later(); map.once('idle', draw); });
  onPrefs((key) => { if (key === 'monuments') later(); });
  // Aucune pastille par-dessus le guidage.
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
}
