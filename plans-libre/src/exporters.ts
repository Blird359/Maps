import Papa from 'papaparse';
import type { Position } from 'geojson';
import type { PlaceFeature } from './importers';

const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
const meta = (f: PlaceFeature, tag: string) =>
  `<name>${esc(f.properties.name)}</name>${f.properties.description ? `<${tag}>${esc(f.properties.description)}</${tag}>` : ''}`;
const lines = (f: PlaceFeature): Position[][] => {
  const g = f.geometry;
  if (g.type === 'LineString') return [g.coordinates];
  if (g.type === 'MultiLineString' || g.type === 'Polygon') return g.coordinates;
  if (g.type === 'MultiPolygon') return g.coordinates.flat();
  return [];
};

export function toGpx(features: PlaceFeature[]): string {
  const pt = (tag: string, p: Position, inner = '') =>
    `<${tag} lat="${p[1]}" lon="${p[0]}">${p[2] !== undefined ? `<ele>${p[2]}</ele>` : ''}${inner}</${tag}>`;
  // L'ordre GPX impose tous les <wpt> avant les <trk>.
  const wpts = features.flatMap((f) => (f.geometry.type === 'Point' ? [pt('wpt', f.geometry.coordinates, meta(f, 'desc'))] : []));
  const trks = features.filter((f) => lines(f).length).map((f) =>
    `<trk>${meta(f, 'desc')}${lines(f).map((l) => `<trkseg>${l.map((p) => pt('trkpt', p)).join('')}</trkseg>`).join('')}</trk>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Plans libre" xmlns="http://www.topografix.com/GPX/1/1">${wpts.join('')}${trks.join('')}</gpx>`;
}

export function toKml(features: PlaceFeature[]): string {
  const coords = (ps: Position[]) => `<coordinates>${ps.map((p) => p.join(',')).join(' ')}</coordinates>`;
  const geom = (f: PlaceFeature) => {
    if (f.geometry.type === 'Point') return `<Point>${coords([f.geometry.coordinates])}</Point>`;
    const parts = lines(f).map((l) => `<LineString>${coords(l)}</LineString>`);
    return parts.length === 1 ? parts[0] : `<MultiGeometry>${parts.join('')}</MultiGeometry>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>${features
    .map((f) => `<Placemark>${meta(f, 'description')}${geom(f)}</Placemark>`).join('')}</Document></kml>`;
}

/** Le CSV ne représente que des points ; les tracés sont à exporter en GPX, KML ou GeoJSON. */
export function toCsv(features: PlaceFeature[]): string {
  const rows = features.flatMap((f) => f.geometry.type === 'Point'
    ? [{ nom: f.properties.name, latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0], description: f.properties.description ?? '' }]
    : []);
  // Neutralise les formules de tableur, sans altérer les coordonnées négatives.
  return Papa.unparse(rows, { escapeFormulae: /^[=+\-@\t\r](?!\d)/ });
}

export const FORMATS = {
  gpx: { build: toGpx, mime: 'application/gpx+xml' },
  kml: { build: toKml, mime: 'application/vnd.google-earth.kml+xml' },
  csv: { build: toCsv, mime: 'text/csv' },
  geojson: { build: (f: PlaceFeature[]) => JSON.stringify({ type: 'FeatureCollection', features: f }), mime: 'application/geo+json' },
};

/** Sur iPhone, la feuille de partage est plus fiable qu'un lien de téléchargement en mode installé. */
export async function saveFile(name: string, content: string, mime: string) {
  const file = new File([content], name, { type: mime });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
