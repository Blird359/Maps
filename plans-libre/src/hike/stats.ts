/** Calculs d'un sentier : distance, dénivelé, profil, durée. */
import { distance, type LngLat } from '../geo';

export interface Sample { at: LngLat; d: number; ele: number | null }

export function lineLength(line: LngLat[]) {
  let total = 0;
  for (let i = 1; i < line.length; i++) total += distance(line[i - 1]!, line[i]!);
  return total;
}

/** Points régulièrement espacés le long du tracé (au plus `max`, tous les `step` mètres au mieux). */
export function resample(line: LngLat[], step = 30, max = 600): { at: LngLat; d: number }[] {
  if (!line.length) return [];
  const total = lineLength(line);
  const gap = Math.max(step, total / (max - 1));
  const out = [{ at: line[0]!, d: 0 }];
  let done = 0, next = gap;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, len = distance(a, b);
    while (len > 0 && next <= done + len) {
      const t = (next - done) / len;
      out.push({ at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d: next });
      next += gap;
    }
    done += len;
  }
  if (total - out[out.length - 1]!.d > 1) out.push({ at: line[line.length - 1]!, d: total });
  return out;
}

/** Dénivelés cumulés ; les variations sous `threshold` mètres sont du bruit et sont ignorées. */
export function climb(elevations: (number | null)[], threshold = 6): { up: number; down: number } | null {
  if (!elevations.length || elevations.some((e) => e === null)) return null;
  let up = 0, down = 0, ref = elevations[0]!;
  for (const e of elevations as number[]) {
    const delta = e - ref;
    if (Math.abs(delta) < threshold) continue;
    if (delta > 0) up += delta; else down -= delta;
    ref = e;
  }
  return { up: Math.round(up), down: Math.round(down) };
}

/**
 * Durée de marche (norme DIN 33466) : 4 km/h à plat, 300 m/h en montée, 500 m/h en descente ;
 * on ajoute la moitié du plus petit temps au plus grand. Sans les pauses.
 */
export function hikeSeconds(meters: number, up: number, down: number) {
  const flat = meters / 4000, vertical = up / 300 + down / 500;
  return (Math.max(flat, vertical) + Math.min(flat, vertical) / 2) * 3600;
}

export const SAC: Record<string, string> = {
  hiking: 'T1 · randonnée',
  mountain_hiking: 'T2 · randonnée en montagne',
  demanding_mountain_hiking: 'T3 · randonnée exigeante',
  alpine_hiking: 'T4 · randonnée alpine',
  demanding_alpine_hiking: 'T5 · alpine exigeante',
  difficult_alpine_hiking: 'T6 · alpine difficile',
};

/** La plus difficile des cotations rencontrées ; `partial` si certains tronçons ne sont pas renseignés. */
export function difficulty(values: (string | undefined)[]): { label: string; partial: boolean } | null {
  const order = Object.keys(SAC);
  let worst = -1, missing = false;
  for (const v of values) {
    const i = v ? order.indexOf(v) : -1;
    if (i < 0) missing = true;
    worst = Math.max(worst, i);
  }
  return worst < 0 ? null : { label: SAC[order[worst]!]!, partial: missing };
}
