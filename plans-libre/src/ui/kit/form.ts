import { h } from '../../dom';
import { haptic } from '../../haptics';
import { caption } from './text';

/** Interrupteur seul, pour la fin d'une ligne. */
export function switchInput(aria: string, checked: boolean, onChange: (v: boolean) => void) {
  const input = h('input', { type: 'checkbox', checked, className: 'switch', role: 'switch', 'aria-label': aria });
  input.setAttribute('switch', ''); // interrupteur natif avec retour tactile sur iPhone
  input.onchange = () => { haptic('tap'); onChange(input.checked); };
  return input;
}

export function toggle(label: string, checked: boolean, onChange: (v: boolean) => void, hint?: string) {
  const input = switchInput(label, checked, onChange);
  input.removeAttribute('aria-label'); // le texte de l'étiquette le nomme déjà, indication comprise
  return h('label', { className: 'setting' },
    h('span', { className: 'row-text' }, h('span', { className: 'row-title', textContent: label }), hint ? caption(hint) : null), input);
}

export function segmented<T extends string>(label: string, options: [T, string][], value: T, onChange: (v: T) => void) {
  const buttons = options.map(([id, text]) => h('button', { type: 'button', textContent: text, 'aria-pressed': String(id === value),
    onclick: () => {
      haptic('tap');
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i]![0] === id)));
      onChange(id);
    } }));
  return h('div', { className: 'setting column' }, h('span', { className: 'row-title', textContent: label }),
    h('div', { className: 'segmented', role: 'group', 'aria-label': label }, ...buttons));
}

/** Saisie sur une ou plusieurs lignes, enregistrée quand on la quitte. */
export function textField(aria: string, value: string, onChange: (v: string) => void, o: { type?: 'url' | 'multiline'; placeholder?: string } = {}) {
  const props = { className: 'text-field', value, placeholder: o.placeholder ?? '', 'aria-label': aria };
  const input = o.type === 'multiline' ? h('textarea', { ...props, rows: 2 }) : h('input', { ...props, type: o.type ?? 'text' });
  input.onchange = () => onChange(input.value.trim());
  return input;
}
