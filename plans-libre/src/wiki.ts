/** Article Wikipédia en français d'un élément OpenStreetMap ou Wikidata : résumé et quelques photos. */
import { parsePhotos, type Photo } from './photos';
import { OVERPASS_URL } from './config';

export interface WikiRef { wikidata?: string; wikipedia?: string }
/** Ce qu'il faut pour ouvrir une fiche (région, département, ville, monument). */
export interface WikiSubject extends WikiRef { name: string; facts?: [string, string][]; go?: () => void; resolve?: () => Promise<WikiRef> }
export interface Article { title: string; extract: string; url: string; photos: Photo[] }

const json = async <T>(url: string): Promise<T> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json() as Promise<T>;
};

export async function frenchTitle({ wikidata, wikipedia }: WikiRef): Promise<string | null> {
  if (wikipedia?.startsWith('fr:')) return wikipedia.slice(3);
  if (!wikidata || !/^Q\d+$/.test(wikidata)) return null;
  const data = await json<{ entities?: Record<string, { sitelinks?: { frwiki?: { title?: string } } }> }>(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=sitelinks&sitefilter=frwiki&ids=${wikidata}`);
  return data.entities?.[wikidata]?.sitelinks?.frwiki?.title ?? null;
}

/** Les drapeaux, blasons et cartes de situation ne disent rien du lieu : on garde les photos. */
export const isPhoto = (url: string) => /\.jpe?g(\?|$)/i.test(url) && !/blason|flag|logo|locator|carte|map|armoiries|drapeau/i.test(decodeURIComponent(url));

async function photos(title: string): Promise<Photo[]> {
  const url = new URL('https://fr.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({ action: 'query', format: 'json', origin: '*', titles: title, generator: 'images',
    gimlimit: '40', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '480' }).toString();
  return parsePhotos(await json(url.toString())).filter((p) => isPhoto(p.thumb)).slice(0, 4);
}

/** null : pas d'article en français. Une panne réseau lève une erreur, pour ne pas la confondre. */
export async function fetchArticle(ref: WikiRef): Promise<Article | null> {
  const title = await frenchTitle(ref);
  if (!title) return null;
  const summary = await json<{ title: string; extract?: string; content_urls?: { desktop?: { page?: string } } }>(
    `https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
  return { title: summary.title, extract: summary.extract ?? '',
    url: summary.content_urls?.desktop?.page ?? `https://fr.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    photos: await photos(title).catch(() => []) };
}

/** Étiquettes Wikipédia du lieu habité dont on a touché le nom : lues dans OpenStreetMap, jamais devinées. */
export async function placeRef(name: string, lon: number, lat: number): Promise<WikiRef & { population?: string }> {
  const query = `[out:json][timeout:15];node["place"]["name"=${JSON.stringify(name)}](around:20000,${lat},${lon});out tags 1;`;
  const res = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: query }) });
  if (!res.ok) throw new Error(String(res.status));
  const tags = ((await res.json()) as { elements?: { tags?: Record<string, string> }[] }).elements?.[0]?.tags ?? {};
  return { wikidata: tags.wikidata, wikipedia: tags.wikipedia, population: tags.population };
}
