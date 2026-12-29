import length from '@turf/length';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import { lineString, point } from '@turf/helpers';
import type { Route } from './routing';

export interface Progress {
  offRoute: number;       // distance au tracé, en mètres
  remaining: number;      // mètres restants
  seconds: number;        // durée restante estimée
  instruction: string;    // prochaine manœuvre
  toManeuver: number;     // mètres avant celle-ci
  arrived: boolean;
}

/** Durée restante calculée à partir des durées de chaque segment de manœuvre. */
function remainingSeconds(route: Route, at: number[], along: number, total: number): number {
  const maneuvers = [...route.maneuvers]
    .filter((m) => Number.isFinite(m.time) && m.time >= 0)
    .sort((a, b) => a.index - b.index);
  const sum = maneuvers.reduce((value, m) => value + m.time, 0);
  // Les itinéraires sans durées détaillées gardent le comportement de repli.
  if (!maneuvers.length || sum <= 0) return total ? (route.seconds * Math.max(0, total - along)) / total : 0;

  // Réconcilie les durées des manœuvres avec le temps total fourni par le moteur.
  const scale = route.seconds / sum;
  let seconds = 0;
  for (let i = 0; i < maneuvers.length; i++) {
    const maneuver = maneuvers[i]!;
    const start = at[Math.max(0, Math.min(at.length - 1, maneuver.index))] ?? 0;
    const next = maneuvers[i + 1];
    const end = next ? (at[Math.max(0, Math.min(at.length - 1, next.index))] ?? total) : total;
    if (along >= end || end <= start) continue;
    const fraction = along <= start ? 1 : (end - along) / (end - start);
    seconds += maneuver.time * Math.max(0, Math.min(1, fraction));
  }
  return Math.max(0, Math.min(route.seconds, seconds * scale));
}

export function createTracker(route: Route) {
  const line = lineString(route.coords);
  // Distance cumulée à chaque sommet, pour situer les manœuvres.
  const at = [0];
  for (let i = 1; i < route.coords.length; i++)
    at.push(at[i - 1]! + length(lineString([route.coords[i - 1]!, route.coords[i]!]), { units: 'meters' }));
  const total = at[at.length - 1]!;

  return (position: [number, number]): Progress => {
    const snap = nearestPointOnLine(line, point(position), { units: 'meters' });
    const along = snap.properties.totalDistance;
    const offRoute = snap.properties.pointDistance;
    const remaining = Math.max(0, total - along);
    const next = route.maneuvers.find((m) => (at[m.index] ?? total) > along + 8) ?? route.maneuvers[route.maneuvers.length - 1]!;
    return {
      offRoute, remaining,
      seconds: remainingSeconds(route, at, along, total),
      instruction: next.instruction,
      toManeuver: Math.max(0, (at[next.index] ?? total) - along),
      arrived: remaining < 25 && offRoute < 40,
    };
  };
}
