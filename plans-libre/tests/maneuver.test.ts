import { describe, expect, it } from 'vitest';
import { maneuverIcon, maneuverIconSvg } from '../src/maneuver';

describe('maneuverIcon', () => {
  it('reconnaît les directions', () => {
    expect(maneuverIcon('Tournez à gauche')).toBe('left');
    expect(maneuverIcon('Tournez à droite')).toBe('right');
    expect(maneuverIcon('Tournez légèrement à gauche')).toBe('slight-left');
    expect(maneuverIcon('Tournez légèrement à droite')).toBe('slight-right');
    expect(maneuverIcon('Continuez tout droit sur la rue A')).toBe('straight');
  });
  it('reconnaît demi-tour, carrefour et arrivée', () => {
    expect(maneuverIcon('Faites demi-tour')).toBe('uturn');
    expect(maneuverIcon('Au roundabout, prenez la 2e sortie')).toBe('roundabout');
    expect(maneuverIcon('Vous êtes arrivé à destination')).toBe('arrive');
  });
});

describe('maneuverIconSvg', () => {
  it('pivote les flèches pour les directions', () => {
    expect(maneuverIconSvg('left')).toContain('rotate(-90');
    expect(maneuverIconSvg('right')).toContain('rotate(90');
    expect(maneuverIconSvg('slight-left')).toContain('rotate(-45');
  });
  it('produit un SVG autonome pour les autres icônes', () => {
    expect(maneuverIconSvg('arrive')).toMatch(/^<svg[^>]*aria-hidden="true"/);
    expect(maneuverIconSvg('uturn')).toContain('<path');
  });
});
