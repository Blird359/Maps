import { settings } from './dom';

export type ThemeStyleId = 'liquid-glass' | 'moderne' | 'windows' | 'breeze' | 'neon' | 'minimal';
export type ThemeMode = 'light' | 'dark' | 'auto';
export type ResolvedMode = 'light' | 'dark';

export interface ThemeStyleDef {
  id: ThemeStyleId;
  label: string;
  description: string;
  /** Couleurs du mini-aperçu affiché dans les réglages. */
  preview: { bg: string; fg: string; accent: string };
  /** Couleur de la barre de statut de l'application installée. */
  themeColor: Record<ResolvedMode, string>;
}

export const THEME_STYLES: readonly ThemeStyleDef[] = [
  {
    id: 'liquid-glass', label: 'Liquid Glass',
    description: 'panneaux translucides, flou d’arrière-plan et coins arrondis',
    preview: { bg: '#dfe7f2', fg: '#17202b', accent: '#0a7cff' },
    themeColor: { light: '#eef1f6', dark: '#101826' },
  },
  {
    id: 'moderne', label: 'Moderne',
    description: 'interface épurée et accents francs',
    preview: { bg: '#f9f8f6', fg: '#1c1d1f', accent: '#1667d9' },
    themeColor: { light: '#f9f8f6', dark: '#1c1f25' },
  },
  {
    id: 'windows', label: 'Windows',
    description: 'inspiration Fluent, contours doux et accents bleus',
    preview: { bg: '#f3f3f3', fg: '#1b1b1b', accent: '#0067c0' },
    themeColor: { light: '#f3f3f3', dark: '#202020' },
  },
  {
    id: 'breeze', label: 'Breeze',
    description: 'couleurs douces et espaces généreux',
    preview: { bg: '#f2f8fc', fg: '#22333f', accent: '#1c6ea4' },
    themeColor: { light: '#f2f8fc', dark: '#16232e' },
  },
  {
    id: 'neon', label: 'Néon',
    description: 'accents lumineux sur fond sombre',
    preview: { bg: '#090d14', fg: '#e8f1f8', accent: '#00e5ff' },
    themeColor: { light: '#f4f6fb', dark: '#090d14' },
  },
  {
    id: 'minimal', label: 'Minimal',
    description: 'interface sobre, monochrome et peu d’ombres',
    preview: { bg: '#fafafa', fg: '#1a1a1a', accent: '#1a1a1a' },
    themeColor: { light: '#fafafa', dark: '#141414' },
  },
];

export const THEME_MODES: readonly { id: ThemeMode; label: string }[] = [
  { id: 'light', label: 'Clair' },
  { id: 'dark', label: 'Sombre' },
  { id: 'auto', label: 'Auto' },
];

export interface ThemePrefs { style: ThemeStyleId; mode: ThemeMode }

const DEFAULTS: ThemePrefs = { style: 'moderne', mode: 'auto' };

const isStyle = (v: unknown): v is ThemeStyleId => THEME_STYLES.some((s) => s.id === v);
const isMode = (v: unknown): v is ThemeMode => THEME_MODES.some((m) => m.id === v);

export function getTheme(): ThemePrefs {
  const raw = settings.get<Partial<ThemePrefs>>('theme', {});
  return {
    style: isStyle(raw.style) ? raw.style : DEFAULTS.style,
    mode: isMode(raw.mode) ? raw.mode : DEFAULTS.mode,
  };
}

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;

/** « Auto » suit le schéma système ; le paramètre système est injectable pour les tests. */
export function resolveMode(mode: ThemeMode, systemDark = darkQuery()?.matches ?? false): ResolvedMode {
  if (mode === 'auto') return systemDark ? 'dark' : 'light';
  return mode;
}

/** Applique les attributs de thème sur <html> et la couleur de la barre de statut. */
export function applyTheme(prefs: ThemePrefs = getTheme()): ResolvedMode {
  const mode = resolveMode(prefs.mode);
  const root = document.documentElement;
  root.dataset.themeStyle = prefs.style;
  root.dataset.themeMode = mode;
  const def = THEME_STYLES.find((s) => s.id === prefs.style) ?? THEME_STYLES[1]!;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.removeAttribute('media');
    meta.content = def.themeColor[mode];
  });
  return mode;
}

export function setThemeStyle(style: ThemeStyleId) {
  settings.set('theme', { ...getTheme(), style });
  applyTheme();
}

export function setThemeMode(mode: ThemeMode) {
  settings.set('theme', { ...getTheme(), mode });
  applyTheme();
}

/** Applique le thème mémorisé et suit le système tant que le mode « Auto » est actif. */
export function initTheme() {
  applyTheme();
  darkQuery()?.addEventListener('change', () => {
    if (getTheme().mode === 'auto') applyTheme();
  });
}
