export const PLANET_TILEJSON = 'https://tiles.openfreemap.org/planet';
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const TERRAIN_TILEJSON = 'https://tiles.mapterhorn.com/tilejson.json';
export const PHOTON_URL = (import.meta.env.VITE_PHOTON_URL as string | undefined) || 'https://photon.komoot.io';
export const OVERPASS_URL = (import.meta.env.VITE_OVERPASS_URL as string | undefined) || 'https://overpass-api.de/api/interpreter';
export const DEFAULT_VALHALLA_URL =
  (import.meta.env.VITE_VALHALLA_URL as string | undefined) || 'https://valhalla1.openstreetmap.de';
export const MANGROVE_URL = 'https://api.mangrove.reviews';

/** Premier cadrage : Paris, avant autorisation GPS ou choix d'un autre lieu. */
export const DEFAULT_MAP_VIEW = { center: [2.3522, 48.8566] as [number, number], zoom: 12.6 } as const;
