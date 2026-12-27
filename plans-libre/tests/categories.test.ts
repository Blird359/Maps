import { afterEach, describe, expect, it, vi } from 'vitest';
import { CATEGORIES, categoryQuery, searchCategory } from '../src/categories';

afterEach(() => { vi.unstubAllGlobals(); });

describe('recherche par catégories', () => {
  it('arrondit la zone envoyée et adapte le rayon au zoom', () => {
    const restaurant = CATEGORIES.find((category) => category.id === 'restaurant')!;
    const query = categoryQuery(restaurant, { lng: 2.3501, lat: 48.8501 }, 14);
    expect(query).toContain('around:2500,48.85,2.35');
    expect(query).toContain('["amenity"="restaurant"]');
  });

  it('sépare les filtres d’une catégorie multiple', () => {
    const attraction = CATEGORIES.find((category) => category.id === 'attraction')!;
    expect(categoryQuery(attraction, { lng: 2.35, lat: 48.85 }, 15)).toContain(';nwr');
  });

  it('convertit les nœuds et les objets avec centre en lieux', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ elements: [
        { type: 'node', id: 1, lat: 48.85, lon: 2.35, tags: { name: 'Café Central', amenity: 'cafe', 'addr:city': 'Paris' } },
        { type: 'way', id: 2, center: { lat: 48.86, lon: 2.36 }, tags: { name: 'Parking Centre' } },
        { type: 'node', id: 3, tags: { name: 'Sans coordonnées' } },
      ] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const cafe = CATEGORIES.find((category) => category.id === 'cafe')!;
    const places = await searchCategory(cafe, { lng: 2.35, lat: 48.85 }, 15, new AbortController().signal);
    expect(places).toHaveLength(2);
    expect(places[0]).toMatchObject({ name: 'Café Central', lon: 2.35, lat: 48.85, category: 'Cafés', osmId: 1 });
    expect(places[1]?.lon).toBe(2.36);
    const [, init] = fetchMock.mock.calls[0]! as [string, { body: URLSearchParams; signal: AbortSignal }];
    expect(init.body.get('data')).toContain('around:1200,48.85,2.35');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('explique les erreurs du serveur public', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    const parking = CATEGORIES.find((category) => category.id === 'parking')!;
    await expect(searchCategory(parking, { lng: 2.35, lat: 48.85 }, 12, new AbortController().signal))
      .rejects.toThrow(/Trop de recherches/);
  });
});
