/** Sentiers balisés d'OpenStreetMap (relations « route=hiking »), via Overpass. */
import { OVERPASS_URL } from '../config';
import { distance, type LngLat } from '../geo';

export interface Trail {
  id: string; name: string; ref?: string; lines: LngLat[][];
  /** Cotation de chaque tronçon (absente si non renseignée). */
  sac: (string | undefined)[];
  website?: string; from?: string; to?: string;
}
type BBox = [number, number, number, number];

export const trailsQuery = ([w, s, e, n]: BBox) =>
  `[out:json][timeout:30];rel["route"~"^(hiking|foot)$"](${s},${w},${n},${e});out tags geom 25;way(r)["sac_scale"](${s},${w},${n},${e});out tags 2000;`;

interface Member { type: string; ref: number; role?: string; geometry?: ({ lat: number; lon: number } | null)[] }
export interface Element { type: string; id: number; tags?: Record<string, string>; members?: Member[] }

/** Recolle les tronçons qui se touchent, dans n'importe quel sens. */
export function stitch(parts: LngLat[][]): LngLat[][] {
  const same = (a: LngLat, b: LngLat) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  const rest = parts.filter((p) => p.length > 1).map((p) => [...p]);
  const out: LngLat[][] = [];
  while (rest.length) {
    let line = rest.shift()!;
    for (let grown = true; grown;) {
      grown = false;
      for (let i = 0; i < rest.length; i++) {
        const part = rest[i]!, head = line[0]!, tail = line[line.length - 1]!;
        const first = part[0]!, last = part[part.length - 1]!;
        if (same(tail, first)) line = [...line, ...part.slice(1)];
        else if (same(tail, last)) line = [...line, ...[...part].reverse().slice(1)];
        else if (same(head, last)) line = [...part, ...line.slice(1)];
        else if (same(head, first)) line = [...[...part].reverse(), ...line.slice(1)];
        else continue;
        rest.splice(i, 1);
        grown = true;
        break;
      }
    }
    out.push(line);
  }
  return out;
}

export function toTrails(elements: Element[]): Trail[] {
  const sac = new Map(elements.filter((e) => e.type === 'way').map((e) => [e.id, e.tags?.sac_scale]));
  return elements.filter((e) => e.type === 'relation').flatMap((r) => {
    const ways = (r.members ?? []).filter((m) => m.type === 'way' && m.geometry);
    const lines = stitch(ways.map((m) => m.geometry!.filter((p): p is { lat: number; lon: number } => !!p).map((p) => [p.lon, p.lat] as LngLat)));
    if (!lines.length) return [];
    const t = r.tags ?? {};
    return [{ id: `r${r.id}`, name: t.name ?? t.ref ?? 'Sentier sans nom', ref: t.ref, lines,
      sac: t.sac_scale ? [t.sac_scale] : ways.map((m) => sac.get(m.ref)), website: t.website, from: t.from, to: t.to }];
  });
}

export const trailDistance = (t: Trail, p: LngLat) =>
  Math.min(...t.lines.flatMap((l) => l.filter((_, i) => i % 8 === 0).map((c) => distance(p, c))));

export async function fetchTrails(bbox: BBox, signal?: AbortSignal): Promise<Trail[]> {
  const res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: trailsQuery(bbox) }), signal });
  if (!res.ok) throw new Error(res.status === 429 || res.status === 504 ? 'Serveur saturé, réessayez dans un instant.' : 'La recherche de sentiers ne répond pas.');
  return toTrails(((await res.json()) as { elements?: Element[] }).elements ?? []);
}
