// Fournisseurs simulés : permet de tester sans réseau. Les formes d'URL et de réponses
// suivent les documentations publiques, mais ne prouvent pas le comportement des vrais serveurs.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const vtpbf = await import('@maplibre/vt-pbf');
const fixture = (f) => readFileSync(new URL(`../tests/fixtures/${f}`, import.meta.url));

const rect = (x, y, w, h) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
const poly = (g, tags = {}) => ({ type: 3, geometry: g, tags });
const line = (g) => ({ type: 2, geometry: [g], tags: {} });
const buildings = [];
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++)
  buildings.push(poly(rect(300 + i * 600, 300 + j * 600, 320, 260), { render_height: 20 + ((i * 7 + j * 3) % 5) * 15 }));
const layers = {
  water: { features: [poly(rect(0, 3700, 4096, 396))] },
  transportation: { features: [0, 1200, 2400, 3600].flatMap((v) => [line([[0, v + 120], [4096, v + 220]]), line([[v + 120, 0], [v + 200, 4096]])]) },
  building: { features: buildings },
};
for (const l of Object.values(layers)) Object.assign(l, { version: 2, extent: 4096 });
const tile = Buffer.from((vtpbf.fromGeojsonVt ?? vtpbf.default.fromGeojsonVt)(layers, { version: 2 }));

const style = (name) => ({
  version: 8,
  sources: { openmaptiles: { type: 'vector', tiles: ['https://tiles.openfreemap.org/planet/x/{z}/{x}/{y}.pbf'], maxzoom: 14,
    attribution: 'OpenFreeMap © OpenMapTiles, données OpenStreetMap' } },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': name === 'dark' ? '#14171c' : '#f2efe9' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': '#a9d4f5' } },
    { id: 'road', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-color': name === 'dark' ? '#555' : '#fff', 'line-width': 6 } },
  ],
});

export const requests = [];
export async function mockProviders(context) {
  const send = (route, body, contentType) =>
    route.fulfill({ status: 200, body, contentType, headers: { 'access-control-allow-origin': '*' } });
  const json = (route, data) => send(route, JSON.stringify(data), 'application/json');
  await context.route(/^https:\/\//, (route) => {
    const url = new URL(route.request().url());
    requests.push(url.href);
    if (url.host === 'tiles.openfreemap.org') {
      return url.pathname.startsWith('/styles/') ? json(route, style(url.pathname.split('/').pop())) : send(route, tile, 'application/x-protobuf');
    }
    if (url.host === 'tiles.mapterhorn.com') {
      return url.pathname.endsWith('.json')
        ? json(route, { tilejson: '3.0.0', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], maxzoom: 12 })
        : send(route, fixture('dem.png'), 'image/png');
    }
    if (url.host === 'data.geopf.fr')
      return send(route, fixture(url.href.includes('ORTHO') ? 'ign-photo.png' : 'ign-plan.png'), 'image/png');
    if (url.host === 'www.ign.es') return send(route, fixture('pnoa.png'), 'image/png');
    if (url.host === 'photon.komoot.io') {
      return json(route, { type: 'FeatureCollection', features: [{ type: 'Feature',
        geometry: { type: 'Point', coordinates: [-16.2518, 28.4636] },
        properties: { osm_type: 'N', osm_id: 1, name: 'Plaza de España <img src=x onerror=alert(1)>', street: 'Calle de la Marina',
          postcode: '38001', city: 'Santa Cruz de Tenerife', country: 'Espagne', osm_value: 'square' } }] });
    }
    if (url.host === 'valhalla1.openstreetmap.de') {
      const q = JSON.parse(url.searchParams.get('json'));
      return json(route, mockRoute(q.locations));
    }
    return route.abort();
  });
}

function encode6(coords) {
  let out = '', prevLat = 0, prevLon = 0;
  const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { out += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>>= 5; } out += String.fromCharCode(v + 63); };
  for (const [lon, lat] of coords) {
    const a = Math.round(lat * 1e6), o = Math.round(lon * 1e6);
    enc(a - prevLat); enc(o - prevLon); prevLat = a; prevLon = o;
  }
  return out;
}

export function mockRoute([from, to]) {
  const corner = [to.lon, from.lat];
  const shape = [[from.lon, from.lat], corner, [to.lon, to.lat]];
  return { trip: { status: 0, summary: { length: 0.62, time: 450 }, legs: [{ shape: encode6(shape), maneuvers: [
    { type: 1, instruction: 'Marchez vers l’est.', length: 0.3, time: 220, begin_shape_index: 0, end_shape_index: 1 },
    { type: 15, instruction: 'Tournez à gauche dans la Calle Castillo.', length: 0.32, time: 230, begin_shape_index: 1, end_shape_index: 2 },
    { type: 4, instruction: 'Vous êtes arrivé.', length: 0, time: 0, begin_shape_index: 2, end_shape_index: 2 },
  ] }] } };
}
