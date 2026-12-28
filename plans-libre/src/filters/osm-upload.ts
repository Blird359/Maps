/**
 * Envoi facultatif d'une correction à OpenStreetMap avec le compte de l'utilisateur (OAuth 2 + PKCE).
 * Nécessite VITE_OSM_CLIENT_ID (application déclarée sur openstreetmap.org, permission « modifier la carte »).
 */
import type { Osm } from './criteria';

export const OSM = (import.meta.env.VITE_OSM_URL as string | undefined) || 'https://www.openstreetmap.org';
const API = (import.meta.env.VITE_OSM_API_URL as string | undefined) || 'https://api.openstreetmap.org/api/0.6';
export const CLIENT_ID = (import.meta.env.VITE_OSM_CLIENT_ID as string | undefined) || '';

export interface Pending { type: Osm['type']; id: number; name: string; key: string; value: 'yes' | 'no'; label: string }

const redirectUri = () => location.origin + location.pathname;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const token = () => sessionStorage.getItem('plans.osmToken');

export async function login(pending: Pending) {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(32)));
  const state = b64(crypto.getRandomValues(new Uint8Array(12)));
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  localStorage.setItem('plans.osmLogin', JSON.stringify({ verifier, state, pending }));
  location.assign(`${OSM}/oauth2/authorize?${new URLSearchParams({ response_type: 'code', client_id: CLIENT_ID,
    redirect_uri: redirectUri(), scope: 'write_api', state, code_challenge: challenge, code_challenge_method: 'S256' })}`);
}

/** Au retour d'OpenStreetMap : échange le code et rend la correction en attente (à confirmer). */
export async function completeLogin(): Promise<Pending | null> {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const raw = localStorage.getItem('plans.osmLogin');
  if (!code || !raw) return null;
  const saved = JSON.parse(raw) as { verifier: string; state: string; pending: Pending };
  localStorage.removeItem('plans.osmLogin');
  history.replaceState(history.state, '', location.pathname + location.hash);
  if (params.get('state') !== saved.state) return null;
  const res = await fetch(`${OSM}/oauth2/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code',
    code, redirect_uri: redirectUri(), client_id: CLIENT_ID, code_verifier: saved.verifier }) });
  if (!res.ok) throw new Error('Connexion à OpenStreetMap refusée.');
  sessionStorage.setItem('plans.osmToken', ((await res.json()) as { access_token: string }).access_token);
  return saved.pending;
}

interface Element { type: string; id: number; version: number; lat?: number; lon?: number; nodes?: number[]; members?: { type: string; ref: number; role: string }[]; tags?: Record<string, string> }

export function elementXml(el: Element, changeset: string, key: string, value: string) {
  const tags = Object.entries({ ...el.tags, [key]: value }).map(([k, v]) => `<tag k="${xml(k)}" v="${xml(v)}"/>`).join('');
  const attrs = `id="${el.id}" version="${el.version}" changeset="${changeset}"`;
  if (el.type === 'node') return `<osm><node ${attrs} lat="${el.lat}" lon="${el.lon}">${tags}</node></osm>`;
  const inner = el.type === 'way' ? (el.nodes ?? []).map((n) => `<nd ref="${n}"/>`).join('')
    : (el.members ?? []).map((m) => `<member type="${xml(m.type)}" ref="${m.ref}" role="${xml(m.role)}"/>`).join('');
  return `<osm><${el.type} ${attrs}>${inner}${tags}</${el.type}></osm>`;
}

export async function current(p: Pick<Pending, 'type' | 'id'>): Promise<Element> {
  const res = await fetch(`${API}/${p.type}/${p.id}.json`);
  if (!res.ok) throw new Error('Lieu introuvable sur OpenStreetMap.');
  return ((await res.json()) as { elements: Element[] }).elements[0]!;
}

/** À n'appeler qu'après une confirmation explicite. */
export async function upload(p: Pending) {
  const call = async (path: string, body?: string) => {
    const res = await fetch(`${API}/${path}`, { method: 'PUT', headers: { authorization: `Bearer ${token()}`, 'content-type': 'text/xml' }, body });
    if (!res.ok) {
      if (res.status === 401) sessionStorage.removeItem('plans.osmToken');
      throw new Error(res.status === 409 ? 'La fiche a changé entre-temps : recommencez.' : `OpenStreetMap a refusé l’envoi (${res.status}).`);
    }
    return res.text();
  };
  const el = await current(p);
  const tags = { created_by: 'Plans libre', comment: `${p.label} : constaté sur place (${p.name})`, source: 'survey' };
  const changeset = (await call('changeset/create', `<osm><changeset>${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${xml(v)}"/>`).join('')}</changeset></osm>`)).trim();
  try { await call(`${p.type}/${p.id}`, elementXml(el, changeset, p.key, p.value)); }
  finally { await call(`changeset/${changeset}/close`).catch(() => {}); }
}
