export type ManeuverIcon = 'left' | 'right' | 'slight-left' | 'slight-right' | 'straight' | 'uturn' | 'roundabout' | 'arrive';

/** Icône déduite de la consigne en français (Valhalla est interrogé en fr-FR). */
export function maneuverIcon(instruction: string): ManeuverIcon {
  const t = instruction.toLowerCase();
  if (/arriv/.test(t)) return 'arrive';
  if (/demi[- ]tour|u-turn/.test(t)) return 'uturn';
  if (/giratoire|round[- ]?about|carrefour/.test(t)) return 'roundabout';
  const slight = /l[ée]g[èe]r/.test(t);
  if (/gauche/.test(t)) return slight ? 'slight-left' : 'left';
  if (/droite/.test(t)) return slight ? 'slight-right' : 'right';
  return 'straight';
}

const ARROW = 'M12 20V5M6 11l6-6 6 6';
const PATHS: Record<ManeuverIcon, string> = {
  straight: ARROW, left: ARROW, right: ARROW, 'slight-left': ARROW, 'slight-right': ARROW,
  uturn: 'M6 21V9a6 6 0 0 1 12 0v12M14.5 17.5 18 21l3.5-3.5',
  roundabout: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4',
  arrive: 'M6 21V4M6 5h12l-3 4 3 4H6',
};
const ROTATION: Partial<Record<ManeuverIcon, number>> = { left: -90, 'slight-left': -45, 'slight-right': 45, right: 90 };

/** SVG inline construit à partir de constantes internes ; les flèches sont pivotées. */
export function maneuverIconSvg(name: ManeuverIcon): string {
  const rotate = ROTATION[name];
  const body = rotate === undefined
    ? `<path d="${PATHS[name]}"/>`
    : `<g transform="rotate(${rotate} 12 12)"><path d="${PATHS[name]}"/></g>`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
