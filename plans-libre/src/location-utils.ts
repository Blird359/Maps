export interface LocationFix {
  lon: number;
  lat: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
}

export function smoothFix<T extends LocationFix>(previous: T | null, next: T, enabled = true): T {
  if (!enabled || !previous) return next;
  const distance = Math.hypot(next.lon - previous.lon, next.lat - previous.lat);
  if (distance > 0.05) return next;
  const alpha = Math.max(0.3, Math.min(0.85, 0.82 - next.accuracy / 1000 * 0.35));
  const jump = distance > Math.max(0.002, next.accuracy / 111_320 * 2);
  const blend = jump ? 0.35 : alpha;
  return {
    ...next,
    lon: previous.lon + (next.lon - previous.lon) * blend,
    lat: previous.lat + (next.lat - previous.lat) * blend,
  };
}
