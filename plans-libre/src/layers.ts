import { FRANCE, SPAIN, SWITZERLAND, USA, zoneAt, type Zone } from './coverage';

export interface OverlayDef {
  id: string;
  label: string;
  zones: Zone[];
  tiles: string;
  maxzoom: number;
  attribution: string;
}

const gpf = (layer: string, format: string) =>
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM' +
  `&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

export const OVERLAYS: OverlayDef[] = [
  {
    id: 'ign-plan', label: 'Plan IGN (France)', zones: FRANCE, maxzoom: 19,
    tiles: gpf('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'),
    attribution: '© <a href="https://cartes.gouv.fr/">IGN – Géoplateforme</a>',
  },
  {
    id: 'ign-photo', label: 'Photos aériennes IGN (France)', zones: FRANCE, maxzoom: 19,
    tiles: gpf('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'),
    attribution: '© <a href="https://cartes.gouv.fr/">IGN – Géoplateforme</a>',
  },
  {
    id: 'pnoa', label: 'Photos aériennes PNOA (Espagne)', zones: SPAIN, maxzoom: 19,
    tiles: 'https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage' +
      '&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    attribution: 'PNOA CC-BY 4.0 <a href="https://www.scne.es/">scne.es</a> © Instituto Geográfico Nacional',
  },
];

/** Photos aériennes détaillées, dans l'ordre de priorité. */
export const IMAGERY: OverlayDef[] = [
  ...OVERLAYS.filter((o) => o.id !== 'ign-plan'),
  {
    id: 'swissimage', label: 'Photos aériennes swisstopo (Suisse)', zones: SWITZERLAND, maxzoom: 19,
    tiles: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
    attribution: '© <a href="https://www.swisstopo.admin.ch">swisstopo</a>',
  },
  {
    id: 'usgs', label: 'Photos aériennes USGS (États-Unis)', zones: USA, maxzoom: 16,
    tiles: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
    attribution: 'USGS The National Map',
  },
];

export function imageryAt(p: [number, number]) {
  for (const def of IMAGERY) {
    const zone = zoneAt(def.zones, p);
    if (zone) return { def, zone };
  }
  return undefined;
}

/** Mosaïque satellite mondiale. 10 m par pixel : au-delà du zoom 14, elle ne montre plus rien de plus. */
export const WORLD = {
  id: 'world-satellite', maxzoom: 14,
  tiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg',
  attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless</a> par <a href="https://eox.at">EOX</a> (données Copernicus Sentinel modifiées 2024), CC BY-NC-SA 4.0',
};
export const WORLD_FADE: [number, number] = [14, 15.5];
