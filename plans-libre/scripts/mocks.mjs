// Fournisseurs simulés : permet de tester sans réseau. Les formes d'URL et de réponses
// suivent les documentations publiques, mais ne prouvent pas le comportement des vrais serveurs.
import { readFileSync } from 'node:fs';
const vtpbf = await import('@maplibre/vt-pbf');
const fixture = (f) => readFileSync(new URL(`../tests/fixtures/${f}`, import.meta.url));
// Glyphes Noto Sans (licence OFL) : sans eux la carte n'affiche aucun nom.
let glyphs;

const rect = (x, y, w, h) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
const poly = (g, tags = {}) => ({ type: 3, geometry: g, tags });
const line = (g, tags) => ({ type: 2, geometry: [g], tags });
const dot = (x, y, tags) => ({ type: 1, geometry: [[x, y]], tags });
const buildings = [];
for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++)
  buildings.push(poly(rect(190 + i * 580, 190 + j * 580, 250, 200), { render_height: 12 + ((i * 7 + j * 3) % 5) * 9 }));
const road = (cls, v, vertical, name) => {
  const g = vertical ? [[v, -50], [v + 90, 4146]] : [[-50, v], [4146, v + 60]];
  return [line(g, { class: cls }), line(g, { class: cls, name })];
};
const roads = [road('motorway', 3300, false, 'Autopista TF-5'), road('primary', 1500, false, 'Avenida Marítima'),
  road('secondary', 2000, true, 'Calle Castillo'), road('minor', 900, true, 'Calle San José'), road('minor', 2400, false, 'Calle del Pilar'),
  road('minor', 3200, true, 'Calle La Rosa'), road('service', 600, false, 'Pasaje')];
const layers = {
  water: { features: [poly(rect(0, 3700, 4096, 396))] },
  park: { features: [poly(rect(2150, 1650, 850, 650))] },
  landuse: { features: [poly(rect(0, 0, 4096, 3600), { class: 'residential' })] },
  building: { features: buildings },
  transportation: { features: roads.map((r) => r[0]) },
  transportation_name: { features: roads.map((r) => r[1]) },
  poi: { features: [dot(1400, 1800, { name: 'Mercado', class: 'shop', subclass: 'supermarket', rank: 1 }),
    dot(2800, 2800, { name: 'Café Atlántico', class: 'cafe', subclass: 'cafe', rank: 2 }),
    dot(1200, 2900, { name: 'Zapatería Sol', class: 'shop', subclass: 'shoes', rank: 3 })] },
  place: { features: [dot(2000, 1200, { name: 'Santa Cruz', class: 'suburb' })] },
};
for (const l of Object.values(layers)) Object.assign(l, { version: 2, extent: 4096 });
const tile = Buffer.from((vtpbf.fromGeojsonVt ?? vtpbf.default.fromGeojsonVt)(layers, { version: 2 }));

export const requests = [];
export async function mockProviders(context) {
  const send = (route, body, contentType) =>
    route.fulfill({ status: 200, body, contentType, headers: { 'access-control-allow-origin': '*' } });
  const json = (route, data) => send(route, JSON.stringify(data), 'application/json');
  await context.route(/^https:\/\//, (route) => {
    const url = new URL(route.request().url());
    requests.push(url.href);
    if (url.host === 'tiles.openfreemap.org') {
      if (url.pathname === '/planet') return json(route, { tilejson: '3.0.0', maxzoom: 14, tiles: ['https://tiles.openfreemap.org/planet/v1/{z}/{x}/{y}.pbf'] });
      if (url.pathname.startsWith('/fonts/')) return send(route, url.pathname.endsWith('0-255.pbf') ? (glyphs ??= fixture('glyphs.pbf')) : Buffer.alloc(0), 'application/x-protobuf');
      return send(route, tile, 'application/x-protobuf');
    }
    if (url.host === 'tiles.mapterhorn.com') {
      return url.pathname.endsWith('.json')
        ? json(route, { tilejson: '3.0.0', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], maxzoom: 12 })
        : send(route, fixture('dem.png'), 'image/png');
    }
    if (url.host === 'tile.waymarkedtrails.org') return send(route, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4XmNgYGBgAAAABQABGWkDzwAAAABJRU5ErkJggg==', 'base64'), 'image/png');
    if (url.host === 'data.geopf.fr') return send(route, fixture('ign-photo.png'), 'image/png');
    if (url.host === 'www.ign.es') return send(route, fixture('pnoa.png'), 'image/png');
    if (url.host === 'photon.komoot.io') {
      return json(route, { type: 'FeatureCollection', features: [{ type: 'Feature',
        geometry: { type: 'Point', coordinates: [-16.2518, 28.4636] },
        properties: { name: 'Plaza de España <img src=x onerror=alert(1)>', street: 'Calle de la Marina', postcode: '38001', city: 'Santa Cruz de Tenerife', country: 'Espagne' } }] });
    }
    if (url.host === 'overpass-api.de') {
      const q = new URLSearchParams(route.request().postData()).get('data');
      if (q.includes('"administrative"')) return json(route, { elements: [{ type: 'relation', id: 38, center: { lat: 45.25, lon: 5.6 },
        tags: { name: 'Isère', 'ref:INSEE': '38', 'ISO3166-2': 'FR-38', population: '1284948', wikipedia: 'fr:Isère (département)' } }] });
      if (q.includes('subway_entrance')) return json(route, { elements: [
        { type: 'node', id: 501, lat: 28.4647, lon: -16.2525, tags: { railway: 'subway_entrance', ref: '1', name: 'Calle Castillo', wheelchair: 'yes' } },
        { type: 'node', id: 502, lat: 28.4641, lon: -16.2516, tags: { railway: 'subway_entrance', ref: '2', name: 'Calle San José' } }] });
      if (q.includes('subway|tram')) {
        const way = (ref, lat) => ({ type: 'way', ref, geometry: [{ lat, lon: -16.2560 }, { lat: lat + 0.0012, lon: -16.2505 }, { lat: lat + 0.0006, lon: -16.2440 }] });
        const rel = (id, ref, colour, name, members) => ({ type: 'relation', id, tags: { type: 'route', route: 'tram', ref, colour, name }, members });
        return json(route, { elements: [rel(1, 'L1', '#e30613', 'Tranvía L1', [way(1, 28.4638)]), rel(2, 'L2', '#0072bc', 'Tranvía L2', [way(1, 28.4638), way(2, 28.4622)])] });
      }
      if (q.includes('"route"')) return json(route, { elements: [{ type: 'relation', id: 9, tags: { name: 'Sendero de Anaga', ref: 'PR-TF 2' }, members: [
        { type: 'way', ref: 90, geometry: [{ lat: 28.4636, lon: -16.2518 }, { lat: 28.4660, lon: -16.2500 }, { lat: 28.4690, lon: -16.2510 }] }] },
        { type: 'way', id: 90, tags: { sac_scale: 'mountain_hiking' } }] });
      if (q.includes('highway')) return json(route, { elements: [{ id: 1, tags: { highway: 'residential' }, geometry: [{ lat: 28.4636, lon: -16.2518 }, { lat: 28.4646, lon: -16.2508 }] }] });
      const at = (i) => ({ type: 'node', id: i, lat: 28.4636 + [8, -12, 5, -6][i] * 1e-4, lon: -16.2518 + [-9, 6, 13, -3][i] * 1e-4 });
      return json(route, { elements: ['La Cazuela', 'El Aguarde', 'Bodeguita Canaria', 'Mesón Castellano'].map((name, i) => (
        { ...at(i), tags: { name, amenity: 'restaurant', cuisine: 'regional', opening_hours: i === 2 ? 'Mo off; Tu-Su 13:00-14:00' : '24/7', phone: '+34 922 000 000', website: 'exemple.es', 'addr:street': 'Calle del Pilar', 'addr:housenumber': String(4 + i) } })) });
    }
    if (url.host === 'api.transitous.org') {
      if (url.pathname.endsWith('/map/stops')) return json(route, [{ name: 'Intercambiador', stopId: 'es_1', lat: 28.4644, lon: -16.2521 }]);
      const stopTime = (min, ref, color, headsign, live) => ({ mode: 'TRAM', realTime: live, headsign, routeShortName: ref, routeColor: color,
        place: { name: 'Intercambiador', lat: 28.465, lon: -16.2505, departure: new Date(Date.now() + min * 60000).toISOString(), scheduledDeparture: new Date(Date.now() + (min - (live ? 2 : 0)) * 60000).toISOString() } });
      return json(route, { stopTimes: [stopTime(3, 'L1', 'e30613', 'La Laguna', true), stopTime(11, 'L1', 'e30613', 'La Laguna', true), stopTime(7, 'L2', '0072bc', 'Tíncer', false)] });
    }
    if (url.host === 'query.wikidata.org') return json(route, { results: { bindings: [{ item: { value: 'http://www.wikidata.org/entity/Q1' },
      itemLabel: { value: 'Auditorio de Tenerife' }, at: { value: 'Point(-16.2505 28.4650)' }, links: { value: '40' },
      image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/A.jpg' } }] } });
    if (url.host === 'www.wikidata.org') return json(route, { entities: { Q1: { sitelinks: { frwiki: { title: 'Auditorium de Tenerife' } } } } });
    if (url.host === 'fr.wikipedia.org') {
      if (url.pathname.includes('/summary/')) return json(route, { title: 'Résumé', extract: 'Texte simulé de Wikipédia.', content_urls: { desktop: { page: 'https://fr.wikipedia.org/wiki/X' } } });
      return json(route, { query: { pages: { 1: { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/vue.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Vue.jpg',
        extmetadata: { Artist: { value: 'Ana' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] } } } });
    }
    if (url.host === 'upload.wikimedia.org' || url.pathname.startsWith('/wiki/Special:FilePath/')) return send(route, fixture('pnoa.png'), 'image/png');
    if (url.host === 'api.mangrove.reviews') {
      return json(route, { reviews: [
        { payload: { rating: 100, opinion: 'Excellentes papas arrugadas.', iat: 1790000000, metadata: { nickname: 'Ana' } } },
        { payload: { rating: 75, opinion: 'Bon accueil.', iat: 1780000000 } }] });
    }
    if (url.host === 'commons.wikimedia.org') return json(route, { query: { pages: {} } });
    if (url.host === 'tiles.maps.eox.at' || url.host === 'wmts.geo.admin.ch' || url.host === 'basemap.nationalmap.gov')
      return send(route, fixture('pnoa.png'), 'image/png');
    if (url.host === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('trace_attributes')) {
      const n = JSON.parse(route.request().postData()).shape.length;
      return json(route, { edges: [{ speed_limit: 50, begin_shape_index: 0, end_shape_index: n - 1 }] });
    }
    if (url.host === 'valhalla1.openstreetmap.de') {
      const query = JSON.parse(url.searchParams.get('json'));
      return json(route, mockRoute(query.locations, query.alternates));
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

export function mockRoute(locations, alternates) {
  const from = locations[0];
  // Boucle : le point le plus éloigné sert de sommet.
  const to = locations.length > 2 && locations.at(-1).lat === from.lat ? locations[2] : locations.at(-1);
  // L'autre itinéraire passe par l'autre côté du rectangle, un peu plus longtemps.
  const other = alternates ? { alternates: [{ trip: { status: 0, summary: { length: 0.7, time: 630 }, legs: [{ shape: encode6([[from.lon, from.lat], [to.lon, from.lat], [to.lon, to.lat]]), maneuvers: [
    { type: 1, instruction: 'Roulez vers l’est.', time: 300, begin_shape_index: 0 },
    { type: 15, instruction: 'Tournez à gauche.', time: 330, begin_shape_index: 1 },
    { type: 4, instruction: 'Vous êtes arrivé.', time: 0, begin_shape_index: 2 },
  ] }] } }] } : {};
  const corner = [from.lon, to.lat];
  const shape = [[from.lon, from.lat], corner, [to.lon, to.lat]];
  return { ...other, trip: { status: 0, summary: { length: 0.62, time: 450 }, legs: [{ shape: encode6(shape), maneuvers: [
    { type: 1, instruction: 'Roulez vers le nord.', time: 220, begin_shape_index: 0 },
    { type: 10, instruction: 'Tournez à droite dans la Calle Castillo.', time: 230, begin_shape_index: 1 },
    { type: 4, instruction: 'Vous êtes arrivé.', time: 0, begin_shape_index: 2 },
  ] }] } };
}
