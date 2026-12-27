/** Photos d’un lieu via l’API Wikimedia Commons (images libre de droits, attribution requise). */

export interface Photo {
  thumb: string;
  url: string;
  credit: string;
  license: string;
}

interface CommonsPage {
  imageinfo?: {
    thumburl?: string;
    url?: string;
    descriptionurl?: string;
    extmetadata?: { Artist?: { value?: string }; LicenseShortName?: { value?: string } };
  }[];
}
interface CommonsResponse { query?: { pages?: Record<string, CommonsPage> } }

export function photoSearchUrl(name: string): string {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6'); // espace de noms Fichier
  url.searchParams.set('gsrlimit', '3');
  url.searchParams.set('gsrsearch', `${name} filetype:bitmap`);
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|extmetadata');
  url.searchParams.set('iiurlwidth', '320');
  return url.toString();
}

const strip = (html: string | undefined) =>
  html?.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim() || '';

export function parsePhotos(data: CommonsResponse): Photo[] {
  return Object.values(data.query?.pages ?? {}).flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info?.thumburl) return [];
    return [{
      thumb: info.thumburl,
      url: info.descriptionurl ?? info.url ?? '#',
      credit: strip(info.extmetadata?.Artist?.value) || 'Wikimedia Commons',
      license: strip(info.extmetadata?.LicenseShortName?.value),
    }];
  });
}

const cache = new Map<string, Promise<Photo[]>>();

/** Trois photos maximum ; tableau vide hors connexion ou sans résultat. */
export function fetchPhotos(name: string): Promise<Photo[]> {
  let pending = cache.get(name);
  if (!pending) {
    pending = fetch(photoSearchUrl(name))
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))) as Promise<CommonsResponse>)
      .then(parsePhotos)
      .catch(() => [] as Photo[]);
    cache.set(name, pending);
  }
  return pending;
}
