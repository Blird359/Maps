import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyTheme, getTheme, initTheme, resolveMode, setThemeMode, setThemeStyle, THEME_MODES, THEME_STYLES,
} from '../src/theme';

const originalMatchMedia = window.matchMedia;
const stored = () => JSON.parse(localStorage.getItem('plans.theme') ?? 'null');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme-style');
  document.documentElement.removeAttribute('data-theme-mode');
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
});
afterEach(() => { window.matchMedia = originalMatchMedia; });

describe('référentiels de thèmes', () => {
  it('propose les six styles demandés', () => {
    expect(THEME_STYLES.map((s) => s.id)).toEqual(['liquid-glass', 'moderne', 'windows', 'breeze', 'neon', 'minimal']);
  });
  it('propose les modes Clair, Sombre et Auto', () => {
    expect(THEME_MODES.map((m) => [m.id, m.label])).toEqual([['light', 'Clair'], ['dark', 'Sombre'], ['auto', 'Auto']]);
  });
});

describe('préférences', () => {
  it('par défaut : style Moderne et mode Auto', () => {
    expect(getTheme()).toEqual({ style: 'moderne', mode: 'auto' });
  });
  it('mémorise le style choisi dans localStorage', () => {
    setThemeStyle('neon');
    expect(stored()).toEqual({ style: 'neon', mode: 'auto' });
    expect(getTheme().style).toBe('neon');
    expect(document.documentElement.dataset.themeStyle).toBe('neon');
  });
  it('mémorise le mode sans perdre le style', () => {
    setThemeStyle('breeze');
    setThemeMode('dark');
    expect(stored()).toEqual({ style: 'breeze', mode: 'dark' });
    expect(document.documentElement.dataset.themeMode).toBe('dark');
  });
  it('revient aux valeurs par défaut si le stockage est invalide ou corrompu', () => {
    localStorage.setItem('plans.theme', JSON.stringify({ style: 'introuvable', mode: 'parfois' }));
    expect(getTheme()).toEqual({ style: 'moderne', mode: 'auto' });
    localStorage.setItem('plans.theme', '{cassé');
    expect(getTheme()).toEqual({ style: 'moderne', mode: 'auto' });
  });
});

describe('résolution du mode', () => {
  it('Auto suit le schéma système', () => {
    expect(resolveMode('auto', true)).toBe('dark');
    expect(resolveMode('auto', false)).toBe('light');
  });
  it('Clair et Sombre sont imposés quel que soit le système', () => {
    expect(resolveMode('light', true)).toBe('light');
    expect(resolveMode('dark', false)).toBe('dark');
  });
  it('Auto réagit au matchMedia du navigateur', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
    setThemeMode('auto');
    expect(document.documentElement.dataset.themeMode).toBe('dark');
  });
});

describe('application du thème', () => {
  it('met à jour les attributs et la couleur de barre de statut', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000000" media="(prefers-color-scheme: light)" />';
    const mode = applyTheme({ style: 'minimal', mode: 'dark' });
    expect(mode).toBe('dark');
    expect(document.documentElement.dataset.themeStyle).toBe('minimal');
    const meta = document.head.querySelector('meta[name="theme-color"]')!;
    expect(meta.getAttribute('media')).toBeNull();
    expect(meta.getAttribute('content')).toBe(THEME_STYLES.find((s) => s.id === 'minimal')!.themeColor.dark);
  });
  it('initTheme suit les changements système tant qu’en mode Auto', () => {
    let listener: (() => void) | undefined;
    const mql = {
      matches: false,
      addEventListener: (_: string, cb: () => void) => { listener = cb; },
    };
    window.matchMedia = vi.fn().mockReturnValue(mql) as never;
    initTheme();
    expect(document.documentElement.dataset.themeMode).toBe('light');
    mql.matches = true;
    listener!();
    expect(document.documentElement.dataset.themeMode).toBe('dark');
  });
  it('initTheme ne suit pas le système en mode forcé', () => {
    let listener: (() => void) | undefined;
    const mql = {
      matches: false,
      addEventListener: (_: string, cb: () => void) => { listener = cb; },
    };
    window.matchMedia = vi.fn().mockReturnValue(mql) as never;
    localStorage.setItem('plans.theme', JSON.stringify({ style: 'moderne', mode: 'light' }));
    initTheme();
    mql.matches = true;
    listener!();
    expect(document.documentElement.dataset.themeMode).toBe('light');
  });
});
