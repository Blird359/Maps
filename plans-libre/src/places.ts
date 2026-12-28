import { LngLatBounds, type GeoJSONSource } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import { map, onStyle, styleReady } from './map';
import { sheetPadding } from './ui/sheet';
import { listFolders, type Folder } from './store';
import type { PlaceFeature } from './importers';

export let folders: Folder[] = [];

const data = (): FeatureCollection => ({
  type: 'FeatureCollection',
  features: folders.filter((f) => f.visible).flatMap((folder) =>
    folder.features.map((f, i): Feature => ({ ...f, properties: { ...f.properties, folder: folder.id, index: i } }))),
});

function draw() {
  const source = map.getSource('places') as GeoJSONSource | undefined;
  if (source) return void source.setData(data());
  map.addSource('places', { type: 'geojson', data: data() });
  map.addLayer({ id: 'places-lines', type: 'line', source: 'places', filter: ['!=', ['geometry-type'], 'Point'],
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e8590c', 'line-width': 4 } });
  map.addLayer({ id: 'places-points', type: 'circle', source: 'places', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 8, 'circle-color': '#f9ab00', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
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
