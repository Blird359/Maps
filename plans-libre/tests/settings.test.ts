import { beforeEach, describe, expect, it } from 'vitest';
import { getTheme } from '../src/theme';
import { showSettings } from '../src/ui-settings';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme-style');
  document.documentElement.removeAttribute('data-theme-mode');
  document.body.innerHTML = '<section id="sheet"><div id="panel" hidden></div></section>';
});

describe('panneau Réglages', () => {
  it('affiche un aperçu par style et les trois modes', () => {
    showSettings();
    expect(document.querySelectorAll('.theme-style')).toHaveLength(6);
    expect(document.querySelectorAll('.theme-style svg')).toHaveLength(6);
    expect(document.querySelectorAll('.mode-group button')).toHaveLength(3);
    expect(document.getElementById('panel')!.hidden).toBe(false);
  });
  it('marque le style et le mode actifs avec aria-pressed', () => {
    showSettings();
    const pressed = () => [...document.querySelectorAll('.theme-style')].filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed()).toHaveLength(1);
    expect(pressed()[0]!.textContent).toContain('Moderne');
    const modes = [...document.querySelectorAll('.mode-group button')];
    expect(modes.find((b) => b.getAttribute('aria-pressed') === 'true')!.textContent).toBe('Auto');
  });
  it('applique et mémorise le style d’un clic', () => {
    showSettings();
    const neon = [...document.querySelectorAll('.theme-style')].find((b) => b.textContent!.includes('Néon')) as HTMLButtonElement;
    neon.click();
    expect(getTheme().style).toBe('neon');
    expect(document.documentElement.dataset.themeStyle).toBe('neon');
    expect(neon.getAttribute('aria-pressed')).toBe('true');
  });
  it('applique et mémorise le mode d’un clic', () => {
    showSettings();
    const dark = [...document.querySelectorAll('.mode-group button')].find((b) => b.textContent === 'Sombre') as HTMLButtonElement;
    dark.click();
    expect(getTheme().mode).toBe('dark');
    expect(document.documentElement.dataset.themeMode).toBe('dark');
    expect(JSON.parse(localStorage.getItem('plans.theme')!)).toEqual({ style: 'moderne', mode: 'dark' });
  });
});
