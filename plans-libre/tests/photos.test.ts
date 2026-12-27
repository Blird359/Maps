import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPhotos, parsePhotos, photoSearchUrl } from '../src/photos';

afterEach(() => { vi.unstubAllGlobals(); });

const response = {
  query: {
    pages: {
      '1': { imageinfo: [{
        thumburl: 'https://upload.wikimedia.org/thumb/a.jpg', url: 'https://upload.wikimedia.org/a.jpg',
        descriptionurl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
        extmetadata: { Artist: { value: '<b>Alice</b>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } },
      }] },
      '2': { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/thumb/b.jpg' }] },
      '3': {},
    },
  },
};

describe('photoSearchUrl', () => {
  it('construit une requête Commons sur les fichiers', () => {
    const url = new URL(photoSearchUrl('Café de la Gare'));
    expect(url.host).toBe('commons.wikimedia.org');
    expect(url.searchParams.get('gsrnamespace')).toBe('6');
    expect(url.searchParams.get('gsrsearch')).toBe('Café de la Gare filetype:bitmap');
  });
});

describe('parsePhotos', () => {
  it('extrait vignette, page source, auteur et licence', () => {
    const photos = parsePhotos(response);
    expect(photos).toHaveLength(2);
    expect(photos[0]).toEqual({
      thumb: 'https://upload.wikimedia.org/thumb/a.jpg',
      url: 'https://commons.wikimedia.org/wiki/File:A.jpg',
      credit: 'Alice', license: 'CC BY-SA 4.0',
    });
    expect(photos[1]!.credit).toBe('Wikimedia Commons');
  });
  it('ignore les pages sans image', () => {
    expect(parsePhotos({})).toEqual([]);
  });
});

describe('fetchPhotos', () => {
  it('met en cache et tolère les échecs', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchPhotos('Lieu cache')).toHaveLength(2);
    await fetchPhotos('Lieu cache');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(fetchPhotos('Lieu offline')).resolves.toEqual([]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    await expect(fetchPhotos('Lieu erreur')).resolves.toEqual([]);
  });
});
