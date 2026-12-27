import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPlaceInfo, pickElement, safePhone, safeWebsite, toPlaceInfo } from '../src/place-info';

afterEach(() => { vi.unstubAllGlobals(); });

describe('safeWebsite', () => {
  it('ajoute https:// quand le schéma manque', () => {
    expect(safeWebsite('www.exemple.fr')).toBe('https://www.exemple.fr');
    expect(safeWebsite('https://exemple.fr')).toBe('https://exemple.fr');
  });
  it('refuse les schémas dangereux', () => {
    expect(safeWebsite('javascript:alert(1)')).toBeUndefined();
    expect(safeWebsite('data:text/html,<script>')).toBeUndefined();
    expect(safeWebsite(undefined)).toBeUndefined();
  });
});

describe('safePhone', () => {
  it('accepte les numéros usuels et refuse le reste', () => {
    expect(safePhone('+33 1 23 45 67 89')).toBe('+33 1 23 45 67 89');
    expect(safePhone('abc')).toBeUndefined();
  });
});

describe('toPlaceInfo', () => {
  it('extrait les champs utiles des tags OSM', () => {
    expect(toPlaceInfo({
      description: 'Bonne adresse', website: 'exemple.fr', 'contact:phone': '01 02 03 04 05',
      opening_hours: 'Mo-Fr 09:00-18:00', cuisine: 'kebab;burgundy',
      'addr:housenumber': '12', 'addr:street': 'Rue A', 'addr:city': 'Lyon',
    })).toEqual({
      description: 'Bonne adresse', website: 'https://exemple.fr', phone: '01 02 03 04 05',
      openingHours: 'Mo-Fr 09:00-18:00', cuisine: 'kebab, burgundy', address: '12 Rue A Lyon',
    });
  });
  it('retourne null sans information exploitable', () => {
    expect(toPlaceInfo(undefined)).toBeNull();
    expect(toPlaceInfo({ name: 'Sans info' })).toBeNull();
  });
});

describe('pickElement', () => {
  it('choisit le nom identique, insensible aux accents', () => {
    const elements = [{ tags: { name: 'Boulangerie' } }, { tags: { name: 'Café', website: 'cafe.fr' } }];
    expect(pickElement(elements, 'cafe')?.tags?.website).toBe('cafe.fr');
  });
  it('retombe sur le premier élément tagué', () => {
    const elements = [{}, { tags: { name: 'X' } }];
    expect(pickElement(elements, 'Inconnu')?.tags?.name).toBe('X');
    expect(pickElement([], 'X')).toBeUndefined();
  });
});

describe('fetchPlaceInfo', () => {
  it('interroge Overpass et met le résultat en cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ elements: [{ tags: { name: 'Café', website: 'cafe.fr', opening_hours: 'Mo-Su 08:00-20:00' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const info = await fetchPlaceInfo(2.3501, 48.8501, 'Café');
    expect(info?.website).toBe('https://cafe.fr');
    expect(info?.openingHours).toBe('Mo-Su 08:00-20:00');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]! as [string, { body: URLSearchParams }];
    expect(init.body.get('data')).toContain('around:60,48.8501,2.3501');
    await fetchPlaceInfo(2.3501, 48.8501, 'Café');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('privilégie l’identifiant OSM quand il est connu', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ elements: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    await fetchPlaceInfo(2.3501, 48.8501, 'Café', { type: 'node', id: 42 });
    const [, init] = fetchMock.mock.calls[0]! as [string, { body: URLSearchParams }];
    expect(init.body.get('data')).toContain('node(42)');
    expect(init.body.get('data')).not.toContain('around:60');
  });
  it('retourne null hors connexion ou en cas d’erreur serveur', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(fetchPlaceInfo(1.1, 42.1, 'X')).resolves.toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    await expect(fetchPlaceInfo(1.2, 42.2, 'X')).resolves.toBeNull();
  });
});
