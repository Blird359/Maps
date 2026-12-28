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

const data = (): FeatureCollection => ({
  type: 'FeatureCollection',
  features: folders.filter((f) => f.visible).flatMap((folder) =>
    folder.features.map((f, i): Feature => ({ ...f, properties: { ...f.properties, folder: folder.id, index: i, icon: MARKED[folder.name]?.image ?? '' } }))),
});

function draw() {
  const source = map.getSource('places') as GeoJSONSource | undefined;
  if (source) return void source.setData(data());
  map.addSource('places', { type: 'geojson', data: data() });
  map.addLayer({ id: 'places-lines', type: 'line', source: 'places', filter: ['!=', ['geometry-type'], 'Point'],
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e8590c', 'line-width': 4 } });
  map.addLayer({ id: 'places-points', type: 'circle', source: 'places', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'icon'], '']],
    paint: { 'circle-radius': 8, 'circle-color': '#f9ab00', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
  for (const mark of Object.values(MARKED)) if (!map.hasImage(mark.image)) map.addImage(mark.image, badge(mark), { pixelRatio: 2 });
  map.addLayer({ id: 'places-marked', type: 'symbol', source: 'places', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'icon'], '']],
    layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true } });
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
