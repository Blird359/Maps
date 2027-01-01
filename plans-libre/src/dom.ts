type Props = Partial<Omit<HTMLElement, 'style'>> & Record<string, unknown>;

/** Création d'éléments sans innerHTML : les données externes restent du texte. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props = {}, ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role') el.setAttribute(k, String(v));
    else (el as unknown as Record<string, unknown>)[k] = v;
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let toastTimer: number | undefined;
export function toast(message: string, ms = 3500) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), ms);
}

export const settings = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`plans.${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch { return fallback; }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(`plans.${key}`, JSON.stringify(value)); } catch { /* stockage indisponible */ }
  },
};

/** Message à montrer pour une erreur : les pannes réseau du navigateur sont en anglais (« Failed to fetch »). */
export const errorText = (e: unknown) => {
  const error = e as Error;
  return error.name === 'TypeError' || error.name === 'TimeoutError' ? 'Service injoignable : vérifiez la connexion.' : error.message;
};
