/** Limitations de vitesse le long du trajet, demandées au serveur d'itinéraires (données OpenStreetMap). */
import type { Path } from './path';
import { valhallaUrl } from './routing';

/** km/h, `libre` (sans limitation) ou null quand la donnée manque. */
export type Limit = number | 'libre' | null;
interface Edge { speed_limit?: number | string; begin_shape_index?: number; end_shape_index?: number }
interface Span { from: number; to: number; limit: Limit }

const CHUNK = 12_000, AHEAD = 1500;

export const readLimit = (v: unknown): Limit =>
  v === 'unlimited' || v === 255 ? 'libre' : typeof v === 'number' && v > 0 && v < 255 ? v : null;

export function toSpans(edges: Edge[], at: number[], first: number): Span[] {
  return edges.flatMap((e) => {
    const from = at[first + (e.begin_shape_index ?? NaN)], to = at[first + (e.end_shape_index ?? NaN)];
    return from === undefined || to === undefined ? [] : [{ from, to, limit: readLimit(e.speed_limit) }];
  });
}

export function createLimits(path: Path, changed: () => void) {
  let spans: Span[] = [];
  let range: [number, number] = [0, 0];
  let busy = false, retryAt = 0;
  const controller = new AbortController();

  const load = async (s: number) => {
    busy = true;
    let first = 0;
    while (first < path.at.length - 2 && path.at[first + 1]! < s - 100) first++;
    let last = first + 1;
    while (last < path.at.length - 1 && path.at[last]! < s + CHUNK) last++;
    try {
      // Corps sans en-tête Content-Type : requête « simple », sans pré-vérification CORS.
      const res = await fetch(new URL('trace_attributes', valhallaUrl().replace(/\/?$/, '/')), {
        method: 'POST', signal: controller.signal,
        body: JSON.stringify({
          shape: path.coords.slice(first, last + 1).map(([lon, lat]) => ({ lat, lon })),
          costing: 'auto', shape_match: 'edge_walk', units: 'kilometers',
          filters: { attributes: ['edge.speed_limit', 'edge.begin_shape_index', 'edge.end_shape_index'], action: 'include' },
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      spans = toSpans(((await res.json()) as { edges?: Edge[] }).edges ?? [], path.at, first);
      range = [path.at[first]!, path.at[last]!];
      changed();
    } catch { retryAt = Date.now() + 60_000; }
    busy = false;
  };

  return {
    at(s: number): Limit {
      const outside = s < range[0] || s > range[1] || (range[1] < path.total && range[1] - s < AHEAD);
      if (outside && !busy && navigator.onLine && Date.now() > retryAt) { retryAt = Date.now() + 10_000; void load(s); }
      return spans.find((x) => s >= x.from && s <= x.to)?.limit ?? null;
    },
    stop: () => controller.abort(),
  };
}
