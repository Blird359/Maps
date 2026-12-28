/** Suivi d'un tracé : écart, progression, alerte qui tient compte de l'imprécision du GPS. */
import { toMeters, distance, type LngLat } from '../geo';

/** Distance au tracé (plusieurs tronçons), distance parcourue au point le plus proche. */
export function locate(lines: LngLat[][], p: LngLat) {
  let off = Infinity, along = 0, total = 0;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const a = toMeters(p, line[i - 1]!), b = toMeters(p, line[i]!);
    const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len2)) : 0;
    const d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    const len = distance(line[i - 1]!, line[i]!);
    if (d < off) { off = d; along = total + t * len; }
    total += len;
  }
  return { off, along, remaining: Math.max(0, total - along), total };
}

export const OFF_LIMIT = 35; // mètres, en plus de l'imprécision annoncée par le GPS
export const STRIKES = 3;

/**
 * Alerte après `STRIKES` positions de suite certainement hors du tracé (même en retirant l'imprécision).
 * Elle s'arrête quand on revient à moins de la limite. Une position très imprécise ne change rien.
 */
export function createOffTrack() {
  let strikes = 0, alert = false;
  return (off: number, accuracy: number): { alert: boolean; entered: boolean } => {
    const before = alert;
    if (accuracy <= 100) {
      if (off - accuracy > OFF_LIMIT) { if (++strikes >= STRIKES) alert = true; }
      else { strikes = 0; if (off <= OFF_LIMIT) alert = false; }
    }
    return { alert, entered: alert && !before };
  };
}
