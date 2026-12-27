import { gpx, kml } from '@tmcw/togeojson';
import Papa from 'papaparse';
import type { Feature, Geometry, Position } from 'geojson';

export interface PlaceProps { name: string; description?: string }
export type PlaceFeature = Feature<Geometry, PlaceProps>;
export interface ImportResult { features: PlaceFeature[]; skipped: number }

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_FEATURES = 20_000;

const validPos = (p: Position) =>
  Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]!) <= 180 && Math.abs(p[1]!) <= 90;

function positions(g: Geometry): Position[] {
  switch (g.type) {
    case 'Point': return [g.coordinates];
    case 'MultiPoint': case 'LineString': return g.coordinates;
    case 'MultiLineString': case 'Polygon': return g.coordinates.flat();
    case 'MultiPolygon': return g.coordinates.flat(2);
    case 'GeometryCollection': return g.geometries.flatMap(positions);
  }
}

const text = (v: unknown): string =>
  typeof v === 'string' ? v : v && typeof v === 'object' && 'value' in v ? String((v as { value: unknown }).value) : '';

function clean(features: (Feature<Geometry | null> | Feature)[]): ImportResult {
  const out: PlaceFeature[] = [];
  let skipped = 0;
  for (const f of features) {
    const g = f.geometry;
    const pos = g ? positions(g) : [];
    if (!g || !pos.length || !pos.every(validPos) || out.length >= MAX_FEATURES) { skipped++; continue; }
    const props = f.properties ?? {};
    out.push({ type: 'Feature', geometry: g, properties: {
      name: text(props.name).trim() || (g.type === 'Point' ? 'Point' : 'Tracé'),
      description: text(props.description ?? props.desc).trim() || undefined,
    } });
  }
  return { features: out, skipped };
}

function parseXml(source: string): Document {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Fichier XML invalide.');
  return doc;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
const num = (v: string | undefined) => {
  const s = (v ?? '').trim().replace(',', '.');
  return s === '' ? NaN : Number(s);
};

export function parseCsv(source: string): ImportResult {
  const { data, meta } = Papa.parse<Record<string, string>>(source.replace(/^\uFEFF/, ''), {
    header: true, skipEmptyLines: 'greedy', delimitersToGuess: [',', ';', '\t', '|'],
  });
  const fields = meta.fields ?? [];
  const find = (...names: string[]) => fields.find((f) => names.includes(norm(f)));
  const lat = find('lat', 'latitude', 'y');
  const lon = find('lon', 'lng', 'long', 'longitude', 'x');
  if (!lat || !lon) throw new Error('CSV : il faut des colonnes « latitude » et « longitude ».');
  const name = find('name', 'nom', 'title', 'titre', 'label');
  const desc = find('description', 'desc', 'note', 'notes', 'commentaire');
  return clean(data.map((row) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [num(row[lon]), num(row[lat])] },
    properties: { name: name ? row[name] : '', description: desc ? row[desc] : '' },
  })));
}

export function parseFile(filename: string, source: string): ImportResult {
  const ext = filename.toLowerCase().split('.').pop();
  let result: ImportResult;
  if (ext === 'gpx') result = clean(gpx(parseXml(source)).features);
  else if (ext === 'kml') result = clean(kml(parseXml(source)).features);
  else if (ext === 'csv' || ext === 'txt') result = parseCsv(source);
  else if (ext === 'geojson' || ext === 'json') {
    const data = JSON.parse(source) as { type?: string; features?: Feature[] };
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('GeoJSON : FeatureCollection attendue.');
    result = clean(data.features);
  } else throw new Error('Format non pris en charge (GPX, KML, CSV ou GeoJSON).');
  if (!result.features.length) throw new Error('Aucun point ni tracé lisible dans ce fichier.');
  return result;
}
