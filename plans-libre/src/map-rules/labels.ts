/** Un nom écrit par le fond de carte n'est pas réécrit par la couche des régions et départements. */
import { key, metres, type Entity } from './entities';

export function mergeLabels<A extends Entity>(areas: A[], labels: Entity[], within = 40_000) {
  const matched = new Map<string, A>();
  const drawn = areas.filter((area) => {
    const twin = labels.find((l) => key(l.name) === key(area.name) && metres(area, l) <= within);
    if (twin) matched.set(key(twin.name), area);
    return !twin;
  });
  return { drawn, matched };
}
