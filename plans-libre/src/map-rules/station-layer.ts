/** La seule couche qui dessine des stations : fond de carte et horaires y sont réunis. */
import type { GeoJSONSource } from 'maplibre-gl';
import { map, onStyle, styleReady } from '../map';
import { NAME, PALETTES } from '../map-style';
import { onPrefs, prefs, resolveMapStyle } from '../prefs';
import { mergeStations, type Station, type StationInput, type StationKind } from './stations';

let timetable: StationInput[] = [];
let shown: Station[] = [];
export const stationAt = (index: number) => shown[index];
export const STATION_LAYER = 'stations';

/** Arrêts connus du service d'horaires, à fusionner avec ceux de la carte. */
export function setTimetableStops(stops: StationInput[]) {
  timetable = stops;
  refreshStations();
}

/** En mode Transports tout apparaît par paliers ; sinon les gares seules, de près. */
export function visibleAt(kind: StationKind, zoom: number, transit: boolean) {
  if (!transit) return (kind === 'rail' || kind === 'ferry') && zoom >= 13.5;
  return zoom >= { rail: 11, ferry: 11, tram: 14, bus: 15 }[kind];
}

export function kindOf(cls: unknown, subclass: unknown): StationKind | null {
  if (cls === 'ferry_terminal') return 'ferry';
  if (cls === 'bus') return 'bus';
  if (cls !== 'railway' || subclass === 'subway_entrance' || subclass === 'train_station_entrance') return null;
  return subclass === 'tram_stop' ? 'tram' : 'rail';
}

function fromTiles(): StationInput[] {
  if (!map.getSource('openmaptiles')) return [];
  return map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }).flatMap((f) => {
    const p = f.properties, kind = kindOf(p.class, p.subclass);
    const name = (p['name:fr'] ?? p.name) as string | undefined;
    if (!kind || !name || f.geometry.type !== 'Point') return [];
    const [lon, lat] = f.geometry.coordinates as [number, number];
    return [{ name, lon, lat, kind }];
  });
}

export function refreshStations() {
  if (!styleReady()) return;
  const zoom = map.getZoom();
  const bounds = map.getBounds();
  shown = mergeStations([...fromTiles(), ...timetable].filter((s) => bounds.contains([s.lon, s.lat])))
    .filter((s) => visibleAt(s.kind, zoom, prefs.transit));
  const data = { type: 'FeatureCollection' as const, features: shown.map((s, index) => ({
    type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
    properties: { index, name: s.name, kind: s.kind, weight: { rail: 0, ferry: 1, tram: 2, bus: 3 }[s.kind] } })) };
  const source = map.getSource(STATION_LAYER) as GeoJSONSource | undefined;
  if (source) return void source.setData(data);
  const p = PALETTES[resolveMapStyle()];
  map.addSource(STATION_LAYER, { type: 'geojson', data });
  // Icône et nom dans la même couche : ce qui se chevaucherait n'est pas dessiné.
  map.addLayer({ id: STATION_LAYER, type: 'symbol', source: STATION_LAYER,
    layout: {
      'icon-image': ['match', ['get', 'kind'], 'ferry', 'stop-ferry', 'bus', 'stop-bus', 'tram', 'stop-tram', 'stop-rail'],
      'icon-padding': 6, 'symbol-sort-key': ['get', 'weight'],
      'text-field': ['step', ['zoom'], '', 13.5, ['case', ['==', ['get', 'kind'], 'bus'], '', NAME], 16.5, NAME] as never,
      'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'text-max-width': 8, 'text-padding': 8,
    },
    paint: { 'text-color': p.text, 'text-halo-color': p.halo, 'text-halo-width': 1.6 } });
}

export function initStationLayer() {
  let pending = false;
  const later = () => {
    if (pending) return;
    pending = true;
    // Après le chargement des tuiles de la vue, pour ne pas fusionner une liste partielle.
    map.once('idle', () => { pending = false; refreshStations(); });
    map.triggerRepaint();
  };
  onStyle(later);
  map.on('moveend', later);
  onPrefs((key) => { if (key === 'transit') later(); });
}
