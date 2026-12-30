import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { actions, button, chip, fileButton, linkButton, plural, row, segmented, step, tabs, textField, toggle } from '../src/ui/kit';

describe('librairie d’interface', () => {
  it('accorde les noms sans « (s) »', () => {
    expect(plural(1, 'élément')).toBe('1 élément');
    expect(plural(3, 'élément')).toBe('3 éléments');
    expect(plural(0, 'autre', 'autres')).toBe('0 autre');
  });
  it('construit les variantes de bouton', () => {
    const click = vi.fn();
    const b = button('Partir', click, { variant: 'primary', block: true });
    b.click();
    expect([b.className, b.type, click.mock.calls.length]).toEqual(['btn primary block', 'button', 1]);
    expect(button('Non', click, { disabled: true }).disabled).toBe(true);
    expect(linkButton('Site', 'https://exemple.org').rel).toBe('noopener noreferrer');
    expect(linkButton('Appeler', 'tel:112').target).toBe('');
    expect(actions([b, null]).children.length).toBe(1);
  });
  it('transmet les fichiers choisis', () => {
    const got = vi.fn();
    const input = fileButton('Photo', got, { accept: 'image/*', capture: true }).querySelector('input')!;
    input.dispatchEvent(new Event('change'));
    expect([input.accept, input.getAttribute('capture'), got.mock.calls.length]).toEqual(['image/*', 'environment', 1]);
  });
  it('garde les textes externes en texte', () => {
    const line = row('pin', '<img src=x onerror=alert(1)>', '<b>x</b>');
    expect(line.querySelector('img, b')).toBeNull();
    expect(step('Tournez à droite <img>').querySelector('img')).toBeNull();
  });
  it('sépare la ligne et ce qui la termine', () => {
    const open = vi.fn(), remove = vi.fn();
    const line = row('map', 'Zone 1', null, open, button('Supprimer', remove));
    line.querySelector<HTMLButtonElement>('.row-end button')!.click();
    expect([open.mock.calls.length, remove.mock.calls.length]).toEqual([0, 1]);
    expect(row('pin', 'Fixe').querySelector('button')).toBeNull();
  });
  it('reflète l’état des champs', () => {
    const change = vi.fn();
    const control = segmented('Choix', [['a', 'A'], ['b', 'B']], 'a', change);
    control.querySelectorAll('button')[1]!.click();
    expect([...control.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(toggle('Voix', true, change).querySelector('input')!.checked).toBe(true);
    expect(chip('Filtre', change, { pressed: false }).getAttribute('aria-pressed')).toBe('false');
    expect(chip('Raccourci', change).hasAttribute('aria-pressed')).toBe(false);
    const field = textField('Note', ' x ', change);
    field.dispatchEvent(new Event('change'));
    expect(change).toHaveBeenLastCalledWith('x');
  });
  it('n’affiche qu’un onglet à la fois', () => {
    const panels = [document.createElement('div'), document.createElement('div')];
    const bar = tabs(panels.map((panel, i) => ({ label: `O${i}`, panel })));
    bar.querySelectorAll('button')[1]!.click();
    expect(panels.map((p) => p.hidden)).toEqual([true, false]);
  });

  it('aucun écran ne refait un composant à la main', () => {
    // Classes que seule la librairie a le droit d'écrire.
    const reserved = /className\s*[:=]\s*['"`](btn|chip|chips|actions|icon-btn|row|row-line|row-text|row-title|result|note|caption|heading|title|place-head|setting|segmented|switch|facts|fact|metrics|metric|step|line-badge|tabs|tile|cat-grid|dialog|backdrop)(?=[\s'"`$])/;
    const files = [...readdirSync('src/ui').filter((f) => f.endsWith('.ts')).map((f) => `src/ui/${f}`), 'src/main.ts'];
    const found = files.flatMap((f) => readFileSync(f, 'utf8').split('\n')
      .flatMap((line, i) => (reserved.test(line) ? [`${f}:${i + 1} ${line.trim()}`] : [])));
    expect(found).toEqual([]);
  });
});
