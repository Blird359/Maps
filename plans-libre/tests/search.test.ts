import { describe, expect, it } from 'vitest';
import { exactCategory, matchCategories } from '../src/categories';
import { nearbyQuery, toPlaces } from '../src/nearby';
import { openState, parseHours } from '../src/opening-hours';
import { parseReviews } from '../src/reviews';

describe('catégories', () => {
  it('reconnaît un mot, au pluriel ou sans accent', () => {
    expect(exactCategory('chaussures')?.id).toBe('chaussures');
    expect(exactCategory('Restaurant')?.id).toBe('restaurant');
    expect(matchCategories('hotel').map((c) => c.id)).toContain('hotel');
    expect(exactCategory('Calle Castillo')).toBeUndefined();
  });
  it('construit la requête sur la zone et trie par distance', () => {
    const shoes = exactCategory('chaussures')!;
    expect(nearbyQuery(shoes, [1, 2, 3, 4])).toContain('nwr["shop"="shoes"](2,1,4,3);');
    const places = toPlaces([{ type: 'node', id: 1, lat: 0.01, lon: 0, tags: { name: 'Loin' } },
      { type: 'way', id: 2, center: { lat: 0.001, lon: 0 }, tags: {} }], shoes, [0, 0]);
    expect(places.map((p) => p.name)).toEqual(['Chaussure', 'Loin']);
  });
});

describe('horaires', () => {
  const tuesday = (h: number) => new Date(2026, 11, 29, h, 0);
  it('dit si le lieu est ouvert', () => {
    expect(openState('Mo-Sa 09:00-13:00,16:00-20:00; Su off', tuesday(10))).toEqual({ open: true, label: 'Ouvert · ferme à 13:00' });
    expect(openState('Mo-Sa 09:00-13:00,16:00-20:00; Su off', tuesday(14))).toEqual({ open: false, label: 'Fermé · ouvre à 16:00' });
    expect(openState('Mo 18:00-02:00', tuesday(1))?.open).toBe(true);
  });
  it('n’invente rien quand la règle est inconnue', () => {
    expect(parseHours('sunrise-sunset')).toBeNull();
    expect(openState(undefined)).toBeNull();
  });
});

describe('avis Mangrove', () => {
  it('convertit les notes sur 5 et écarte les photos non HTTPS', () => {
    const r = parseReviews({ reviews: [
      { payload: { rating: 100, opinion: 'Top', iat: 2, images: [{ src: 'javascript:alert(1)' }, { src: 'https://files.mangrove.reviews/a' }] } },
      { payload: { rating: 50, iat: 1 } }] });
    expect(r).toMatchObject({ average: 4, count: 2 });
    expect(r.list[0]!.images).toEqual(['https://files.mangrove.reviews/a']);
  });
});
