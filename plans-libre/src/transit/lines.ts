/** Lignes de transport et leurs couleurs officielles, lues dans les relations OpenStreetMap. */
import { OVERPASS_URL } from '../config';
import type { LngLat } from '../geo';

export type BBox = [number, number, number, number]; // ouest, sud, est, nord
export interface Line { id: string; ref: string; name: string; mode: string; color: string }
export interface Segment { coords: LngLat[]; line: Line; offset: number }
export interface Network { lines: Line[]; segments: Segment[] }

export const MODE_LABEL: Record<string, string> = {
  subway: 'Métro', tram: 'Tramway', light_rail: 'Métro léger', train: 'Train', monorail: 'Monorail',
  funicular: 'Funiculaire', bus: 'Bus', trolleybus: 'Trolleybus',
};
const RAIL = ['subway', 'tram', 'light_rail', 'train', 'monorail', 'funicular'];
/** Couleurs de repli, quand OpenStreetMap n'en indique pas. */
const FALLBACK = ['#d81b60', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00897b', '#6d4c41', '#3949ab', '#c62828', '#7cb342'];
const NAMED: Record<string, string> = { red: '#d32f2f', blue: '#1565c0', green: '#2e7d32', yellow: '#f9a825', orange: '#ef6c00',
  purple: '#6a1b9a', violet: '#7b1fa2', pink: '#d81b60', brown: '#6d4c41', black: '#212121', white: '#eeeeee', gray: '#757575', grey: '#757575' };

export function lineColor(value: string | undefined, seed: string): string {
  const v = value?.trim().toLowerCase() ?? '';
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(v)) return v;
  if (/^[0-9a-f]{6}$/.test(v)) return `#${v}`;
  if (NAMED[v]) return NAMED[v]!;
  let hash = 0;
  for (const c of seed) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return FALLBACK[hash % FALLBACK.length]!;
}

/** Noir ou blanc, selon ce qui se lit sur la couleur. */
export function textOn(color: string) {
  const hex = color.length === 4 ? [...color.slice(1)].map((c) => c + c).join('') : color.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r! + 0.587 * g! + 0.114 * b! > 150 ? '#000000' : '#ffffff';
}

/** Les bus ne sont demandés que de près : ils sont trop nombreux à l'échelle d'une ville. */
export const linesQuery = ([w, s, e, n]: BBox, buses: boolean) => {
  const box = `(${s},${w},${n},${e})`;
  const modes = buses ? [...RAIL, 'bus', 'trolleybus'] : RAIL;
  return `[out:json][timeout:30];rel["type"="route"]["route"~"^(${modes.join('|')})$"]${box};out geom${box} 250;`;
};

interface Member { type: string; ref: number; role?: string; geometry?: ({ lat: number; lon: number } | null)[] }
export interface Relation { type: string; id: number; tags?: Record<string, string>; members?: Member[] }

export function toNetwork(elements: Relation[]): Network {
  const lines = new Map<string, Line>();
  const ways = new Map<number, { pieces: LngLat[][]; keys: string[] }>();
  for (const r of elements) {
    if (r.type !== 'relation') continue;
    const t = r.tags ?? {};
    const mode = t.route ?? '';
    const ref = t.ref ?? t.name ?? String(r.id);
    const color = lineColor(t.colour ?? t.color, `${mode}:${ref}`);
    // Aller, retour et variantes d'une ligne ne comptent qu'une fois.
    const id = `${mode}:${ref}:${color}`;
    if (!lines.has(id)) lines.set(id, { id, ref, name: t.name ?? ref, mode, color });
    for (const m of r.members ?? []) {
      if (m.type !== 'way' || !m.geometry || /^(platform|stop)/.test(m.role ?? '')) continue;
      let way = ways.get(m.ref);
      if (!way) {
        const pieces: LngLat[][] = [[]];
        for (const p of m.geometry) {
          if (p) pieces[pieces.length - 1]!.push([p.lon, p.lat]);
          else if (pieces[pieces.length - 1]!.length) pieces.push([]);
        }
        way = { pieces: pieces.filter((p) => p.length > 1), keys: [] };
        ways.set(m.ref, way);
      }
      if (!way.keys.includes(id)) way.keys.push(id);
    }
  }
  const segments: Segment[] = [];
  for (const way of ways.values()) {
    // Plusieurs lignes sur la même voie : côte à côte, comme sur un plan de métro.
    const keys = way.keys.sort().slice(0, 5);
    keys.forEach((k, i) => way.pieces.forEach((coords) => segments.push({ coords, line: lines.get(k)!, offset: i - (keys.length - 1) / 2 })));
  }
  const order = (l: Line) => [...RAIL, 'trolleybus', 'bus'].indexOf(l.mode);
  return { segments, lines: [...lines.values()].sort((a, b) => order(a) - order(b) || a.ref.localeCompare(b.ref, 'fr', { numeric: true })) };
}

export async function fetchNetwork(bbox: BBox, buses: boolean, signal?: AbortSignal): Promise<Network> {
  const res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: linesQuery(bbox, buses) }), signal });
  if (!res.ok) throw new Error('Lignes de transport indisponibles : serveur saturé, réessayez.');
  return toNetwork(((await res.json()) as { elements?: Relation[] }).elements ?? []);
}
