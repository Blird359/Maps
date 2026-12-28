/** « Devine » la position : filtre les sauts du GPS et prolonge le mouvement entre deux mesures. */
import { distance, fromMeters, toMeters, type LngLat } from './geo';

export interface Measure { lon: number; lat: number; accuracy: number; speed: number | null; heading: number | null; time: number }
export interface Estimate { lon: number; lat: number; accuracy: number; speed: number; heading: number | null; time: number }

const MAX_SPEED = 90; // m/s, au-delà un déplacement est un saut

export function createFilter() {
  let est: Estimate | null = null;
  let vel: [number, number] = [0, 0];
  let variance = 0;
  let rejected = 0;

  const reset = (m: Measure) => {
    est = { lon: m.lon, lat: m.lat, accuracy: m.accuracy, speed: m.speed ?? 0, heading: m.heading, time: m.time };
    vel = [0, 0];
    variance = m.accuracy ** 2;
    rejected = 0;
    return est;
  };

  function push(m: Measure): Estimate {
    if (!est) return reset(m);
    const dt = Math.max(0.05, (m.time - est.time) / 1000);
    if (dt > 30) return reset(m);
    const origin: LngLat = [est.lon, est.lat];
    const predicted: [number, number] = [vel[0] * dt, vel[1] * dt];
    const z = toMeters(origin, [m.lon, m.lat]);
    const gap = Math.hypot(z[0] - predicted[0], z[1] - predicted[1]);
    // Saut invraisemblable (réflexion, repli sur le réseau) : ignoré tant qu'il ne se répète pas.
    const jump = gap > Math.max(30, 2 * Math.sqrt(variance) + m.accuracy) && distance(origin, [m.lon, m.lat]) / dt > MAX_SPEED / 3;
    const muchWorse = m.accuracy > Math.max(60, est.accuracy * 4) && gap < m.accuracy;
    if ((jump && m.accuracy >= est.accuracy) || muchWorse) {
      if (++rejected < 4) {
        est = { ...est, time: m.time };
        variance += dt * 4;
        return est;
      }
      return reset(m);
    }
    if (jump && ++rejected >= 1) return reset(m); // mesure nettement plus précise : on la croit
    rejected = 0;

    const moving = m.speed !== null ? m.speed > 0.7 : Math.hypot(...z) > Math.max(8, m.accuracy * 0.7);
    // Immobile : on bouge très peu, le bruit du GPS ne doit pas faire « danser » le point.
    variance += dt * (moving ? Math.max(4, (m.speed ?? 3) ** 2) * 4 : 0.5);
    const gain = variance / (variance + Math.max(1, m.accuracy) ** 2);
    const next: [number, number] = [predicted[0] + gain * (z[0] - predicted[0]), predicted[1] + gain * (z[1] - predicted[1])];
    variance *= 1 - gain;
    if (!moving) vel = [0, 0];
    else if (m.speed !== null && m.heading !== null) {
      const a = (m.heading * Math.PI) / 180;
      vel = [m.speed * Math.sin(a), m.speed * Math.cos(a)];
    } else vel = [vel[0] * 0.5 + (next[0] / dt) * 0.5, vel[1] * 0.5 + (next[1] / dt) * 0.5];
    const [lon, lat] = fromMeters(origin, next);
    const speed = moving ? Math.hypot(...vel) : 0;
    const heading = m.heading !== null && moving ? m.heading
      : speed > 1 ? (Math.atan2(vel[0], vel[1]) * 180 / Math.PI + 360) % 360 : est.heading;
    est = { lon, lat, accuracy: m.accuracy, speed, heading, time: m.time };
    return est;
  }

  /** Position probable à l'instant `now` (au plus 2 s après la dernière mesure). */
  function predict(now: number): LngLat | null {
    if (!est) return null;
    const dt = Math.min(2, Math.max(0, (now - est.time) / 1000));
    return est.speed > 1.5 ? fromMeters([est.lon, est.lat], [vel[0] * dt, vel[1] * dt]) : [est.lon, est.lat];
  }

  return { push, predict };
}
