import { LngLatBounds, type ExpressionSpecification, type GeoJSONSource } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import { map, onStyle, styleReady } from './map';
import { mapPadding } from './padding';
import { PIN_FOOT, PIN_HEAD, pinImage } from './pins';
import { listFolders, type Folder } from './store';
import type { PlaceFeature } from './importers';

export let folders: Folder[] = [];

/** Listes avec leur propre icône sur la carte. */
export const MARKED: Record<string, { image: string; glyph: string; color: string }> = {
  'À essayer': { image: 'list-todo', glyph: '★', color: '#8e24aa' },
  'Déjà fait': { image: 'list-done', glyph: '✓', color: '#188038' },
};

const PIN_COLOR = '#f59f00';
/** De loin les épingles restent fines, de près elles prennent du volume. */
const PIN_SIZE: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 5, 0.75, 11, 0.9, 15, 1.15, 18, 1.3];
/** Taille d'un groupe : fixe par palier, pour que le nombre reste centré dans la tête. */
const GROUP_SIZES = [[0, 1.2], [10, 1.4], [50, 1.6]] as const;
const byCount = <T>(value: (size: number) => T) => ['step', ['get', 'point_count'], value(GROUP_SIZES[0][1]),
  ...GROUP_SIZES.slice(1).flatMap(([from, size]) => [from, value(size)])] as unknown as ExpressionSpecification;

function addPin(name: string, color: string, glyph = '') {
  const image = pinImage(color, glyph, 3);
  if (image && !map.hasImage(name)) map.addImage(name, image, { pixelRatio: 3 });
}

/** Lieu ouvert : sa petite épingle s'efface sous la grande. */
let opened: [number, number] | null = null;
export function hidePin(at: [number, number] | null) {
  if (opened?.[0] === at?.[0] && opened?.[1] === at?.[1]) return;
  opened = at;
  if (styleReady()) draw();
}
const isOpened = ({ geometry: g }: Feature) => g.type === 'Point' && g.coordinates[0] === opened?.[0] && g.coordinates[1] === opened?.[1];

/** Les points sont dans leur propre source, pour se regrouper quand on recule ; les tracés à part. */
const data = (points: boolean): FeatureCollection => ({
  type: 'FeatureCollection',
  features: folders.filter((f) => f.visible).flatMap((folder) =>
    folder.features.map((f, i): Feature => ({ ...f, properties: { ...f.properties, folder: folder.id, index: i, icon: MARKED[folder.name]?.image ?? '' } })))
    .filter((f) => (f.geometry.type === 'Point') === points && !isOpened(f)),
});

function draw() {
  const source = map.getSource('places') as GeoJSONSource | undefined;
  if (source) {
    source.setData(data(false));
    return void (map.getSource('places-pins') as GeoJSONSource).setData(data(true));
  }
  map.addSource('places', { type: 'geojson', data: data(false) });
  map.addSource('places-pins', { type: 'geojson', data: data(true), cluster: true, clusterRadius: 44, clusterMaxZoom: 13 });
  map.addLayer({ id: 'places-lines', type: 'line', source: 'places',
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e8590c', 'line-width': 4 } });
  addPin('pin-saved', PIN_COLOR);
  for (const mark of Object.values(MARKED)) addPin(mark.image, mark.color, mark.glyph);
  // Debout face à l'écran, pointe sur le lieu : elles se dressent quand la carte est inclinée.
  const pin = { 'icon-anchor': 'bottom' as const, 'icon-offset': [0, PIN_FOOT] as [number, number], 'icon-allow-overlap': true };
  map.addLayer({ id: 'places-points', type: 'symbol', source: 'places-pins', filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'icon'], '']],
    layout: { ...pin, 'icon-image': 'pin-saved', 'icon-size': PIN_SIZE } });
  map.addLayer({ id: 'places-marked', type: 'symbol', source: 'places-pins', filter: ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'icon'], '']],
    layout: { ...pin, 'icon-image': ['get', 'icon'], 'icon-size': PIN_SIZE } });
  map.addLayer({ id: 'places-clusters', type: 'symbol', source: 'places-pins', filter: ['has', 'point_count'],
    layout: { ...pin, 'icon-image': 'pin-saved', 'icon-size': byCount((size) => size) } });
  map.addLayer({ id: 'places-counts', type: 'symbol', source: 'places-pins', filter: ['has', 'point_count'],
    layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'],
      'text-size': byCount((size) => Math.round(11 * size)),
      // En « em » : hauteur de la tête rapportée à la taille du texte.
      'text-offset': [0, -PIN_HEAD / 11], 'text-allow-overlap': true },
    paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(90,50,0,.55)', 'text-halo-width': 1 } });
}

/** Un regroupement touché : on zoome jusqu'à ce qu'il s'ouvre. */
export async function openCluster(id: number, center: [number, number]) {
  const source = map.getSource('places-pins') as GeoJSONSource;
  map.easeTo({ center, zoom: await source.getClusterExpansionZoom(id) });
}

export async function refreshPlaces() {
  folders = await listFolders();
  if (styleReady()) draw();
}

export function initPlaces() {
  onStyle(draw);
  void refreshPlaces().catch((e) => console.warn('Stockage local indisponible', e));
}

export function fit(features: PlaceFeature[]) {
  const b = new LngLatBounds();
  const walk = (c: unknown): void => {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === 'number') b.extend([c[0], c[1] as number]);
    else c.forEach(walk);
  };
  features.forEach((f) => 'coordinates' in f.geometry && walk(f.geometry.coordinates));
  if (!b.isEmpty()) map.fitBounds(b, { padding: mapPadding(), maxZoom: 16 });
}
