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
      seconds: total ? (route.seconds * remaining) / total : 0,
      instruction: next.instruction,
      toManeuver: Math.max(0, (at[next.index] ?? total) - along),
      arrived: remaining < 25 && offRoute < 40,
    };
  };
}
