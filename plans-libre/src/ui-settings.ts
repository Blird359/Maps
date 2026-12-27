import { h } from './dom';
import { openPanel } from './panel';
import { getTheme, setThemeMode, setThemeStyle, THEME_MODES, THEME_STYLES, type ThemeStyleDef } from './theme';

/** Mini-aperçu SVG généré à partir des couleurs constantes du style. */
function previewSvg({ bg, fg, accent }: ThemeStyleDef['preview']) {
  return `<svg viewBox="0 0 120 56" aria-hidden="true">`
    + `<rect width="120" height="56" rx="10" fill="${bg}"/>`
    + `<rect x="8" y="8" width="104" height="40" rx="8" fill="${fg}" opacity="0.14"/>`
    + `<circle cx="26" cy="28" r="7" fill="${accent}"/>`
    + `<rect x="40" y="20" width="54" height="6" rx="3" fill="${fg}" opacity="0.9"/>`
    + `<rect x="40" y="32" width="34" height="5" rx="2.5" fill="${fg}" opacity="0.45"/>`
    + `</svg>`;
}

/** Panneau « Réglages » : style visuel et mode clair/sombre, mémorisés localement. */
export function showSettings() {
  const prefs = getTheme();

  const styleButtons = THEME_STYLES.map((def) => {
    const btn = h('button', {
      className: 'theme-style', type: 'button',
      'aria-pressed': String(prefs.style === def.id),
      'aria-label': `Style ${def.label} : ${def.description}`,
    });
    btn.innerHTML = previewSvg(def.preview); // constantes internes uniquement
    btn.append(h('span', { className: 'theme-label', textContent: def.label }));
    btn.onclick = () => {
      setThemeStyle(def.id);
      styleButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    };
    return btn;
  });

  const modeButtons = THEME_MODES.map((def) => {
    const btn = h('button', {
      type: 'button', textContent: def.label,
      'aria-pressed': String(prefs.mode === def.id),
    });
    btn.onclick = () => {
      setThemeMode(def.id);
      modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    };
    return btn;
  });

  openPanel('Réglages', [
    h('h3', { textContent: 'Style visuel' }),
    h('div', { className: 'theme-grid', role: 'group', 'aria-label': 'Style visuel' }, ...styleButtons),
    h('h3', { textContent: 'Mode clair ou sombre' }),
    h('div', { className: 'row mode-group', role: 'group', 'aria-label': 'Mode clair ou sombre' }, ...modeButtons),
    h('p', { className: 'muted', textContent: 'Le choix est mémorisé sur cet appareil. « Auto » suit le réglage du système.' }),
  ]);
}
