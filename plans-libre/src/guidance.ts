import length from '@turf/length';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import { lineString, point } from '@turf/helpers';
import type { Route } from './routing';
import { cumulativeTimes, timeAt } from './eta';

export interface Progress {
  offRoute: number;       // distance au tracé, en mètres
  remaining: number;      // mètres restants
  seconds: number;        // durée restante estimée
  instruction: string;    // prochaine manœuvre
  toManeuver: number;     // mètres avant celle-ci
  arrived: boolean;
  along: number;          // mètres parcourus sur le tracé
  planned: number;        // secondes prévues pour arriver là
}

export function createTracker(route: Route) {
  const line = lineString(route.coords);
  // Distance cumulée à chaque sommet, pour situer les manœuvres.
  const at = [0];
  for (let i = 1; i < route.coords.length; i++)
    at.push(at[i - 1]! + length(lineString([route.coords[i - 1]!, route.coords[i]!]), { units: 'meters' }));
  const total = at[at.length - 1]!;
  const times = cumulativeTimes(route);
  const end = times[times.length - 1] ?? 0;

  return (position: [number, number]): Progress => {
    const snap = nearestPointOnLine(line, point(position), { units: 'meters' });
    const along = snap.properties.totalDistance;
    const offRoute = snap.properties.pointDistance;
    const remaining = Math.max(0, total - along);
    const next = route.maneuvers.find((m) => (at[m.index] ?? total) > along + 8) ?? route.maneuvers[route.maneuvers.length - 1]!;
    return {
      offRoute, remaining,
      // Déjà sur place (y compris un trajet de longueur nulle) : plus rien à attendre.
      seconds: remaining < 1 ? 0 : Math.max(0, end - timeAt(at, times, along)),
      along, planned: timeAt(at, times, along),
      instruction: next.instruction,
      toManeuver: Math.max(0, (at[next.index] ?? total) - along),
      arrived: remaining < 25 && offRoute < 40,
    };
  };
}
