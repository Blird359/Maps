import { h } from './dom';
import { openPanel } from './panel';
import { getTheme, setThemeMode, setThemeStyle, THEME_MODES, THEME_STYLES, type ThemeStyleDef } from './theme';
import { applyPreferences, getPreferences, setPreference, type Preferences } from './preferences';

function previewSvg({ bg, fg, accent }: ThemeStyleDef['preview']) {
  return `<svg viewBox="0 0 120 56" aria-hidden="true">`
    + `<rect width="120" height="56" rx="10" fill="${bg}"/>`
    + `<rect x="8" y="8" width="104" height="40" rx="8" fill="${fg}" opacity="0.14"/>`
    + `<circle cx="26" cy="28" r="7" fill="${accent}"/>`
    + `<rect x="40" y="20" width="54" height="6" rx="3" fill="${fg}" opacity="0.9"/>`
    + `<rect x="40" y="32" width="34" height="5" rx="2.5" fill="${fg}" opacity="0.45"/>`
    + `</svg>`;
}

function preferenceRow(key: keyof Preferences, title: string, description: string) {
  const input = h('input', { type: 'checkbox', checked: getPreferences()[key] });
  input.onchange = () => {
    setPreference(key, input.checked);
    applyPreferences();
  };
  return h('label', { className: 'setting-row' },
    h('span', { className: 'setting-copy' }, h('strong', { textContent: title }), h('span', { textContent: description })), input);
}

export function showSettings() {
  const prefs = getTheme();

  const styleButtons = THEME_STYLES.map((def) => {
    const button = h('button', {
      className: 'theme-style', type: 'button',
      'aria-pressed': String(prefs.style === def.id),
      'aria-label': `Style ${def.label} : ${def.description}`,
    });
    button.innerHTML = previewSvg(def.preview);
    button.append(h('span', { className: 'theme-label', textContent: def.label }));
    button.onclick = () => {
      setThemeStyle(def.id);
      styleButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    };
    return button;
  });

  const modeButtons = THEME_MODES.map((def) => {
    const button = h('button', {
      type: 'button', textContent: def.label,
      'aria-pressed': String(prefs.mode === def.id),
    });
    button.onclick = () => {
      setThemeMode(def.id);
      modeButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    };
    return button;
  });

  openPanel('Réglages', [
    h('p', { className: 'muted settings-intro', textContent: 'Personnalisez la carte et votre expérience. Tout reste sur cet appareil.' }),
    h('h3', { textContent: 'Interface' }),
    h('div', { className: 'settings-group' },
      preferenceRow('animations', 'Animations fluides', 'Transitions et déplacements adoucis'),
      preferenceRow('haptics', 'Vibrations', 'Un retour tactile court sur les boutons')),
    h('h3', { textContent: 'Position' }),
    h('div', { className: 'settings-group' },
      preferenceRow('highAccuracy', 'Haute précision', 'Utilise le GPS et le réseau si disponibles'),
      preferenceRow('smoothLocation', 'Lisser le point bleu', 'Réduit les sauts du marqueur'),
      preferenceRow('accuracyCircle', 'Cercle de précision', 'Affiche la marge d’erreur à zoom rapproché')),
    h('h3', { textContent: 'Carte 3D' }),
    h('div', { className: 'settings-group' },
      preferenceRow('buildings3d', 'Bâtiments en relief', 'Affiche les volumes quand la vue 3D est active')),
    h('h3', { textContent: 'Style visuel' }),
    h('div', { className: 'theme-grid', role: 'group', 'aria-label': 'Style visuel' }, ...styleButtons),
    h('h3', { textContent: 'Mode clair ou sombre' }),
    h('div', { className: 'row mode-group', role: 'group', 'aria-label': 'Mode clair ou sombre' }, ...modeButtons),
    h('p', { className: 'muted', textContent: '« Auto » suit le réglage du système. Les fond de carte et les couches sont dans le panneau Couches.' }),
  ]);
}
