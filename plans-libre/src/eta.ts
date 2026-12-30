/**
 * Estimation du temps : durée restante étape par étape (et non au prorata des mètres),
 * puis correction par le rythme réellement observé pendant les trajets précédents.
 */
import { settings } from './dom';
import { distance, type LngLat } from './geo';
import type { Mode, Route } from './routing';

/** Sans trajet observé : les serveurs supposent une circulation fluide, on ajoute 10 % en voiture. */
export const DEFAULT_FACTOR: Record<Mode, number> = { auto: 1.1, bicycle: 1, pedestrian: 1 };
const LIMITS: [number, number] = [0.75, 1.8];
/** Au-delà, un arrêt est une pause (course, café) et ne dit rien du rythme. */
const LONG_STOP = 120;

export const paceFactor = (mode: Mode) => settings.get<Partial<Record<Mode, number>>>('pace', {})[mode] ?? DEFAULT_FACTOR[mode];
export const paceLearned = (mode: Mode) => settings.get<Partial<Record<Mode, number>>>('pace', {})[mode] !== undefined;
export const forgetPace = () => settings.set('pace', {});

export function distances(coords: LngLat[]) {
  const at = [0];
  for (let i = 1; i < coords.length; i++) at.push(at[i - 1]! + distance(coords[i - 1]!, coords[i]!));
  return at;
}

/** Secondes écoulées prévues à chaque sommet du tracé. */
export function cumulativeTimes(route: Pick<Route, 'coords' | 'seconds' | 'maneuvers' | 'times'>): number[] {
  const n = route.coords.length;
  if (route.times?.length === n) return route.times;
  const at = distances(route.coords);
  const total = at[n - 1] ?? 0;
  const linear = () => at.map((d) => (total ? (route.seconds * d) / total : 0));
  // Chaque manœuvre porte la durée du tronçon qui la suit.
  const marks = [...route.maneuvers].sort((a, b) => a.index - b.index);
  const sum = marks.reduce((s, m) => s + m.time, 0);
  if (!marks.length || sum <= 0) return linear();
  const times = new Array<number>(n).fill(0);
  let elapsed = 0;
  for (let k = 0; k < marks.length; k++) {
    const from = k === 0 ? 0 : marks[k]!.index;
    const to = k + 1 < marks.length ? marks[k + 1]!.index : n - 1;
    const span = (at[to] ?? total) - (at[from] ?? 0);
    const duration = (marks[k]!.time * route.seconds) / sum;
    for (let i = from + 1; i <= to; i++) times[i] = elapsed + (span ? (duration * (at[i]! - at[from]!)) / span : duration);
    elapsed += duration;
  }
  return times;
}

/** Temps prévu à `along` mètres du départ (interpolé entre deux sommets). */
export function timeAt(at: number[], times: number[], along: number): number {
  let lo = 0, hi = at.length - 1;
  if (along <= 0) return times[0] ?? 0;
  if (along >= at[hi]!) return times[hi]!;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at[mid]! <= along) lo = mid; else hi = mid; }
  const span = at[hi]! - at[lo]!;
  return times[lo]! + (span ? ((times[hi]! - times[lo]!) * (along - at[lo]!)) / span : 0);
}

/** Applique le rythme observé à un itinéraire tout juste calculé. */
export function calibrate(route: Route, factor = paceFactor(route.mode)): Route {
  const times = cumulativeTimes(route);
  return { ...route, factor, seconds: route.seconds * factor, times: times.map((t) => t * factor),
    maneuvers: route.maneuvers.map((m) => ({ ...m, time: m.time * factor })) };
}

/** Compare, pendant le guidage, le temps réellement passé au temps prévu par le serveur. */
export function createPaceMeter() {
  let last: { t: number; raw: number } | null = null;
  let actual = 0, expected = 0, still = 0;
  return {
    /** `raw` : temps prévu sans correction à la position actuelle ; `time` en millisecondes. */
    sample(time: number, raw: number, speed: number) {
      if (!last) { last = { t: time, raw }; return; }
      const dt = (time - last.t) / 1000, done = raw - last.raw;
      last = { t: time, raw };
      // Trou du GPS, retour en arrière ou saut : on repart de là.
      if (dt <= 0 || dt > 30 || done < 0 || done > dt * 8 + 30) { still = 0; return; }
      if (speed < 0.5) { still += dt; return; }
      if (still <= LONG_STOP) actual += still;
      still = 0;
      actual += dt;
      expected += done;
    },
    reset() { last = null; },
    /** Enregistre le rythme si assez de chemin a été observé. */
    save(mode: Mode) {
      if (expected < 180) return;
      const seen = Math.min(LIMITS[1], Math.max(LIMITS[0], actual / expected));
      const next = paceLearned(mode) ? paceFactor(mode) * 0.7 + seen * 0.3 : (DEFAULT_FACTOR[mode] + seen) / 2;
      settings.set('pace', { ...settings.get('pace', {}), [mode]: Math.round(next * 100) / 100 });
      actual = expected = 0;
    },
  };
}
