export const STYLES = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  bright: 'https://tiles.openfreemap.org/styles/bright',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;
export type BasemapId = 'auto' | 'liberty' | 'bright' | 'dark';

export const BASEMAPS: { id: BasemapId; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'liberty', label: 'Clair' },
  { id: 'bright', label: 'Vif' },
  { id: 'dark', label: 'Sombre' },
];

export const TERRAIN_TILEJSON = 'https://tiles.mapterhorn.com/tilejson.json';
export const PHOTON_URL = (import.meta.env.VITE_PHOTON_URL as string | undefined) || 'https://photon.komoot.io';
export const OVERPASS_URL = (import.meta.env.VITE_OVERPASS_URL as string | undefined) || 'https://overpass-api.de/api/interpreter';
export const DEFAULT_VALHALLA_URL =
  (import.meta.env.VITE_VALHALLA_URL as string | undefined) || 'https://valhalla1.openstreetmap.de';
