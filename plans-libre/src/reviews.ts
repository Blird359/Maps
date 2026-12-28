/** Avis ouverts Mangrove (mangrove.reviews) : sans compte ni pisteur pour la lecture. */
import { MANGROVE_URL } from './config';

export interface Review { stars: number | null; text: string; author: string; date: number; images: string[] }
export interface Reviews { average: number | null; count: number; list: Review[] }

interface Raw { payload?: { rating?: number; opinion?: string; iat?: number; action?: string; metadata?: { nickname?: string }; images?: { src?: string }[] } }

export const subject = (lat: number, lon: number, name: string) =>
  `geo:${lat.toFixed(6)},${lon.toFixed(6)}?q=${encodeURIComponent(name)}&u=60`;

const https = (u: unknown): u is string => typeof u === 'string' && u.startsWith('https://');

export function parseReviews(data: { reviews?: Raw[] }): Reviews {
  const list = (data.reviews ?? []).flatMap(({ payload: p }) => {
    if (!p || p.action === 'delete') return [];
    return [{
      stars: typeof p.rating === 'number' ? Math.round((1 + (p.rating / 100) * 4) * 10) / 10 : null,
      text: p.opinion?.trim() ?? '',
      author: p.metadata?.nickname?.trim() || 'Anonyme',
      date: (p.iat ?? 0) * 1000,
      images: (p.images ?? []).map((i) => i.src).filter(https),
    }];
  }).sort((a, b) => b.date - a.date);
  const rated = list.filter((r) => r.stars !== null);
  return { list, count: list.length,
    average: rated.length ? Math.round((rated.reduce((s, r) => s + r.stars!, 0) / rated.length) * 10) / 10 : null };
}

const cache = new Map<string, Promise<Reviews | null>>();
export function fetchReviews(lat: number, lon: number, name: string): Promise<Reviews | null> {
  const sub = subject(lat, lon, name);
  let pending = cache.get(sub);
  if (!pending) {
    pending = fetch(`${MANGROVE_URL}/reviews?sub=${encodeURIComponent(sub)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(parseReviews)
      .catch(() => { cache.delete(sub); return null; });
    cache.set(sub, pending);
  }
  return pending;
}
