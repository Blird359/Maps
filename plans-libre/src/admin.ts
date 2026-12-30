/** Noms des régions puis des départements (ou leurs équivalents), demandés à OpenStreetMap, touchables. */
import type { GeoJSONSource } from 'maplibre-gl';
import { OVERPASS_URL } from './config';
import { map, onStyle, styleReady } from './map';
import { PALETTES } from './map-style';
import { key } from './map-rules/entities';
import { mergeLabels } from './map-rules/labels';
import { onPrefs, prefs, resolveMapStyle } from './prefs';
import type { WikiSubject } from './ui/wiki-card';

export interface AdminArea { lon: number; lat: number; name: string; level: number; tags: Record<string, string | undefined> }
interface Element { center?: { lat: number; lon: number }; tags?: Record<string, string> }

/** Niveau administratif montré à ce zoom : 4 = régions, 6 = départements, provinces… */
export const adminLevel = (zoom: number) => (zoom < 4.5 || zoom >= 10 ? null : zoom < 7 ? 4 : 6);

export const toAreas = (elements: Element[], level: number): AdminArea[] => elements.flatMap((e) => {
  const name = e.tags?.['name:fr'] ?? e.tags?.name;
  return e.center && name ? [{ lon: e.center.lon, lat: e.center.lat, name, level, tags: e.tags! }] : [];
});

export function adminSubject(a: AdminArea): WikiSubject {
  const t = a.tags;
  const number = t['ref:INSEE'] ?? t.ref ?? t['ISO3166-2'];
  return { name: a.name, wikidata: t.wikidata, wikipedia: t.wikipedia, facts: [
    ['Numéro', number ?? 'inconnu'],
    [t['population:date'] ? `Habitants (${t['population:date'].slice(0, 4)})` : 'Habitants', t.population ? Number(t.population).toLocaleString('fr-FR') : 'inconnu'],
    ['Code ISO', t['ISO3166-2'] ?? 'inconnu'],
  ] };
}

const cache = new Map<string, AdminArea[]>();
let shown: AdminArea[] = [];
export const adminAt = (index: number) => shown[index];

let twins = new Map<string, AdminArea>();
/** Région ou département portant le nom d'une ville du fond : sa fiche s'ouvre en touchant la ville. */
export const adminTwin = (name: string) => twins.get(key(name));

const baseLabels = () => (map.getSource('openmaptiles') ? map.querySourceFeatures('openmaptiles', { sourceLayer: 'place' }) : []).flatMap((f) => {
  const name = (f.properties['name:fr'] ?? f.properties.name) as string | undefined;
  if (!name || f.geometry.type !== 'Point') return [];
  const [lon, lat] = f.geometry.coordinates as [number, number];
  return [{ name, lon, lat }];
});

function paint() {
  if (!styleReady()) return;
  const { drawn, matched } = mergeLabels(shown, baseLabels());
  twins = matched;
  const data = { type: 'FeatureCollection' as const, features: drawn.map((a) => ({ type: 'Feature' as const,
    properties: { index: shown.indexOf(a), name: a.name }, geometry: { type: 'Point' as const, coordinates: [a.lon, a.lat] } })) };
  const source = map.getSource('admin') as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  const p = PALETTES[resolveMapStyle()];
  map.addSource('admin', { type: 'geojson', data, attribution: 'Limites © OpenStreetMap' });
  map.addLayer({ id: 'admin-names', type: 'symbol', source: 'admin', minzoom: 4.5, maxzoom: 10,
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 9, 14],
      'text-transform': 'uppercase', 'text-letter-spacing': 0.06, 'text-max-width': 8, 'text-padding': 4 },
    paint: { 'text-color': p.boundary, 'text-halo-color': p.halo, 'text-halo-width': 1.6 } });
}

let controller: AbortController | null = null;
let timer = 0;
async function load() {
  const level = prefs.adminNames ? adminLevel(map.getZoom()) : null;
  if (level === null) { shown = []; return paint(); }
  // Zone arrondie : de petits déplacements ne relancent pas de requête.
  const step = level === 4 ? 5 : 2;
  const b = map.getBounds();
  const box = [Math.max(-90, Math.floor(b.getSouth() / step) * step), Math.max(-180, Math.floor(b.getWest() / step) * step),
    Math.min(90, Math.ceil(b.getNorth() / step) * step), Math.min(180, Math.ceil(b.getEast() / step) * step)];
  if (box[3]! - box[1]! > 60) return;
  const key = `${level}|${box.join(',')}`;
  let areas = cache.get(key);
  if (!areas) {
    controller?.abort();
    controller = new AbortController();
    try {
      const query = `[out:json][timeout:25];relation["boundary"="administrative"]["admin_level"="${level}"](${box.join(',')});out tags center 300;`;
      const res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: query }), signal: controller.signal });
      if (!res.ok) return;
      areas = toAreas(((await res.json()) as { elements?: Element[] }).elements ?? [], level);
      cache.set(key, areas);
    } catch { return; } // hors ligne ou serveur saturé : la carte reste utilisable sans ces noms
    if (adminLevel(map.getZoom()) !== level) return;
  }
  shown = areas;
  paint();
}
const later = () => { clearTimeout(timer); timer = window.setTimeout(() => void load(), 700); };

export function initAdmin() {
  onStyle(() => { paint(); later(); });
  map.on('moveend', () => { later(); map.once('idle', () => { if (shown.length) paint(); }); });
  onPrefs((key) => { if (key === 'adminNames') later(); });
}
