/** Combien de lieux montrer à chaque zoom : peu de loin, le détail seulement quand on regarde une rue. */
import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl';

export type PoiLevel = 'peu' | 'beaucoup';

/** Jamais dans la couche des lieux : les transports ont leur propre couche, les bancs et poubelles encombrent. */
export const NOT_A_PLACE = ['railway', 'bus', 'entrance', 'aerialway', 'bollard', 'gate', 'lift_gate', 'cycle_barrier', 'toll_booth',
  'waste_basket', 'bench', 'atm', 'post_box', 'telephone', 'recycling'];

const RANKS: Record<PoiLevel, [zoom: number, maxRank: number][]> = {
  peu: [[14, 1], [15.5, 3], [17, 8], [18, 20]],
  beaucoup: [[14, 3], [15.5, 8], [16.5, 18], [17.5, 60]],
};

export function poiFilter(level: PoiLevel, hidden: string[] = []): FilterSpecification {
  const [first, ...rest] = RANKS[level];
  const limit: ExpressionSpecification = ['step', ['zoom'], first![1], ...rest.flat()] as unknown as ExpressionSpecification;
  return ['all', ['has', 'name'],
    ['!', ['in', ['get', 'class'], ['literal', NOT_A_PLACE]]],
    ['<=', ['coalesce', ['get', 'rank'], 99], limit],
    ...(hidden.length ? [['!', ['in', ['get', 'name'], ['literal', hidden]]]] : []),
  ] as unknown as FilterSpecification;
}

/** Espace exigé autour d'une icône : large de loin. */
export const POI_PADDING: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 14, 28, 16, 18, 18, 8];
