/** Une sortie sportive : distance, temps en mouvement, allure, montée, temps au kilomètre. */
import { distance, type LngLat } from '../geo';
import { hikeSeconds } from './stats';

export interface Split { km: number; seconds: number; up: number }
export interface Fixed { lon: number; lat: number; accuracy: number; time: number }

/** Sous cette vitesse (m/s) entre deux points, le temps compte comme une pause. */
const STILL = 0.3;

export function createSession() {
  const points: LngLat[] = [];
  const times: number[] = []; // secondes en mouvement à chaque point
  const dists: number[] = [];
  const splits: Split[] = [];
  let meters = 0, moving = 0, up = 0, down = 0;
  let ref: number | null = null;
  let last: Fixed | null = null;
  let paused = false;
  let splitTime = 0, splitUp = 0;

  return {
    points, splits,
    get meters() { return meters; },
    get moving() { return moving; },
    get up() { return up; },
    get down() { return down; },
    get paused() { return paused; },
    pause(on: boolean) { paused = on; last = null; },

    /** Ajoute une position ; renvoie le kilomètre qui vient d'être bouclé, s'il y en a un. */
    add(fix: Fixed, ele: number | null): Split | null {
      if (paused || fix.accuracy > 40) return null;
      const p: LngLat = [fix.lon, fix.lat];
      if (!last) {
        // Départ ou reprise : on ne compte pas le chemin fait pendant la pause.
        last = fix;
        ref ??= ele;
        points.push(p); times.push(moving); dists.push(meters);
        return null;
      }
      const d = distance([last.lon, last.lat], p);
      // Le bruit du GPS ne doit pas ajouter de distance.
      if (d < Math.max(5, fix.accuracy / 2)) return null;
      const dt = Math.max(0, (fix.time - last.time) / 1000);
      if (dt && d / dt > 12) { last = fix; return null; } // saut
      last = fix;
      meters += d;
      moving += d / Math.max(dt, 0.1) < STILL ? d : dt;
      if (ele !== null) {
        ref ??= ele;
        const delta: number = ele - ref;
        if (Math.abs(delta) >= 6) {
          if (delta > 0) up += delta; else down -= delta;
          ref = ele;
        }
      }
      points.push(p); times.push(moving); dists.push(meters);
      if (meters < (splits.length + 1) * 1000) return null;
      const split = { km: splits.length + 1, seconds: moving - splitTime, up: Math.round(up - splitUp) };
      splitTime = moving;
      splitUp = up;
      splits.push(split);
      return split;
    },

    /** Allure sur les 200 derniers mètres, en secondes par kilomètre. */
    pace(): number | null {
      const i = dists.findLastIndex((d) => d <= meters - 200);
      const from = i < 0 ? 0 : i;
      const d = meters - (dists[from] ?? 0), t = moving - (times[from] ?? 0);
      return d >= 30 && t > 0 ? (t * 1000) / d : null;
    },

    /** Temps restant : règle de randonnée, corrigée par votre allure depuis le départ. */
    remaining(left: number, climbLeft: number, descentLeft: number): number {
      const expected = hikeSeconds(meters, up, down);
      const factor = moving > 300 && meters > 400 && expected > 0 ? Math.min(2, Math.max(0.4, moving / expected)) : 1;
      return hikeSeconds(left, climbLeft, descentLeft) * factor;
    },
  };
}
export type Session = ReturnType<typeof createSession>;

export const chrono = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  const mm = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm}:${ss}` : `${Math.floor(s / 60)}:${ss}`;
};
export const paceLabel = (secondsPerKm: number | null, miles = false) => {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm > 3600) return '–';
  return chrono(miles ? secondsPerKm * 1.609344 : secondsPerKm);
};
