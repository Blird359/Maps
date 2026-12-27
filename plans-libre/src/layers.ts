import { FRANCE, SPAIN, type Zone } from './coverage';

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
