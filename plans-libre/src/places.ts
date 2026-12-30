import { LngLatBounds, type GeoJSONSource } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import { map, onStyle, styleReady } from './map';
import { sheetPadding } from './ui/sheet';
import { listFolders, type Folder } from './store';
import type { PlaceFeature } from './importers';

export let folders: Folder[] = [];

/** Listes avec leur propre icône sur la carte. */
export const MARKED: Record<string, { image: string; glyph: string; color: string }> = {
  'À essayer': { image: 'list-todo', glyph: '★', color: '#8e24aa' },
  'Déjà fait': { image: 'list-done', glyph: '✓', color: '#188038' },
};

function badge({ glyph, color }: { glyph: string; color: string }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 52;
  const g = canvas.getContext('2d')!;
  g.fillStyle = color;
  g.strokeStyle = '#fff';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(26, 26, 23, 0, 2 * Math.PI);
  g.fill();
  g.stroke();
  g.fillStyle = '#fff';
  g.font = 'bold 28px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(glyph, 26, 28);
  return g.getImageData(0, 0, 52, 52);
}

/** Les points sont dans leur propre source, pour se regrouper quand on recule ; les tracés à part. */
const data = (points: boolean): FeatureCollection => ({
  type: 'FeatureCollection',
  features: folders.filter((f) => f.visible).flatMap((folder) =>
    folder.features.map((f, i): Feature => ({ ...f, properties: { ...f.properties, folder: folder.id, index: i, icon: MARKED[folder.name]?.image ?? '' } })))
    .filter((f) => (f.geometry.type === 'Point') === points),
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
  map.addLayer({ id: 'places-points', type: 'circle', source: 'places-pins', filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'icon'], '']],
    paint: { 'circle-radius': 8, 'circle-color': '#f9ab00', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
  for (const mark of Object.values(MARKED)) if (!map.hasImage(mark.image)) map.addImage(mark.image, badge(mark), { pixelRatio: 2 });
  map.addLayer({ id: 'places-marked', type: 'symbol', source: 'places-pins', filter: ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'icon'], '']],
    layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true } });
  map.addLayer({ id: 'places-clusters', type: 'circle', source: 'places-pins', filter: ['has', 'point_count'],
    paint: { 'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 50, 22], 'circle-color': '#f9ab00', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
  map.addLayer({ id: 'places-counts', type: 'symbol', source: 'places-pins', filter: ['has', 'point_count'],
    layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true },
    paint: { 'text-color': '#1f2329' } });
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
  if (!b.isEmpty()) map.fitBounds(b, { padding: sheetPadding(), maxZoom: 16 });
}
