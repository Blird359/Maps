import { describe, expect, it } from 'vitest';
import { bestPoi, poiDetail } from '../src/poi';

const feature = (properties: Record<string, unknown>, sourceLayer = 'poi') => ({ sourceLayer, properties });

describe('bestPoi', () => {
  it('retourne null sans POI nommé', () => {
    expect(bestPoi([])).toBeNull();
    expect(bestPoi([feature({ class: 'shop' })])).toBeNull();
    expect(bestPoi([feature({ name: '   ' })])).toBeNull();
  });
  it('ignore les objets qui ne sont pas des POI', () => {
    expect(bestPoi([feature({ name: 'Bâtiment' }, 'building')])).toBeNull();
    expect(bestPoi([{ sourceLayer: 'poi' }])).toBeNull();
  });
  it('extrait le nom et les informations d’un magasin', () => {
    expect(bestPoi([feature({ name: 'Boulangerie Dupont', class: 'shop', subclass: 'bakery', rank: 3 })]))
      .toEqual({ name: 'Boulangerie Dupont', class: 'shop', subclass: 'bakery', brand: undefined, rank: 3 });
  });
  it('privilégie le POI au rang le plus faible', () => {
    const best = bestPoi([feature({ name: 'Petit', rank: 5 }), feature({ name: 'Grand', rank: 1 })]);
    expect(best?.name).toBe('Grand');
  });
  it('traite l’absence de rang comme une priorité faible', () => {
    expect(bestPoi([feature({ name: 'Sans rang' })])?.rank).toBe(999);
    const best = bestPoi([feature({ name: 'Sans rang' }), feature({ name: 'Classé', rank: 2 })]);
    expect(best?.name).toBe('Classé');
  });
});

describe('poiDetail', () => {
  it('traduit les classes et sous-classes courantes', () => {
    expect(poiDetail({ name: 'X', class: 'shop', subclass: 'bakery', rank: 1 })).toBe('Boulangerie');
    expect(poiDetail({ name: 'X', class: 'restaurant', rank: 1 })).toBe('Restaurant');
    expect(poiDetail({ name: 'X', class: 'shop', subclass: 'supermarket', rank: 1 })).toBe('Supermarché');
  });
  it('préfixe la marque et combine avec le type', () => {
    expect(poiDetail({ name: 'X', brand: 'Carrefour', class: 'shop', subclass: 'supermarket', rank: 1 }))
      .toBe('Carrefour · Supermarché');
  });
  it('retombe sur le libellé brut ou undefined', () => {
    expect(poiDetail({ name: 'X', subclass: 'tax_advisor', rank: 1 })).toBe('tax_advisor');
    expect(poiDetail({ name: 'X', rank: 1 })).toBeUndefined();
  });
});
