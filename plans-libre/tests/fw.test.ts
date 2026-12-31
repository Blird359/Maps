import { describe, expect, it, vi } from 'vitest';
import { computed, createScope, effect, onCleanup, signal } from '../src/fw/signal';
import { el } from '../src/fw/dom';
import { createRouter } from '../src/fw/router';
import { listen } from '../src/fw/life';

describe('signaux', () => {
  it('relance les effets qui ont lu la valeur, pas les autres', () => {
    const a = signal(1), b = signal(10);
    const seen: number[] = [];
    effect(() => seen.push(a()));
    a.set(2);
    a.set(2);
    b.set(11);
    expect(seen).toEqual([1, 2]);
  });
  it('oublie les dépendances qui ne sont plus lues', () => {
    const flag = signal(true), x = signal('x');
    let runs = 0;
    effect(() => { runs++; if (flag()) x(); });
    flag.set(false);
    x.set('y');
    expect(runs).toBe(2);
  });
  it('détruit tout ce que le scope possède', () => {
    const a = signal(0);
    const spy = vi.fn(), cleaned = vi.fn();
    const { dispose } = createScope(() => { effect(() => spy(a())); onCleanup(cleaned); });
    dispose();
    a.set(1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(cleaned).toHaveBeenCalledTimes(1);
  });
  it('computed suit ses sources', () => {
    const a = signal(2);
    const double = computed(() => a() * 2);
    a.set(5);
    expect(double()).toBe(10);
  });
});

describe('éléments réactifs', () => {
  it('met à jour propriétés et enfants, sans interpréter le HTML', () => {
    const name = signal('<img src=x>');
    const node = el('p', { 'aria-label': () => name() }, 'Salut ', () => name(), ' !');
    expect(node.querySelector('img')).toBeNull();
    name.set('Léa');
    expect(node.textContent).toBe('Salut Léa !');
    expect(node.getAttribute('aria-label')).toBe('Léa');
  });
});

describe('écrans', () => {
  const fake = () => {
    const events = new EventTarget();
    const history = { pushState: vi.fn(), go: (n: number) => { for (let i = 0; i < (n === -1 ? 1 : 1); i++) events.dispatchEvent(new Event('popstate')); } };
    return createRouter<string>(history, events);
  };
  it('retire les écouteurs de l’écran recouvert puis reconstruit au retour', () => {
    const map = { on: vi.fn(), off: vi.fn() };
    const router = fake();
    router.push({ name: 'a', view: () => { listen(map, 'click', () => {}); return 'A'; } });
    router.push({ name: 'b', view: () => 'B' });
    expect(map.off).toHaveBeenCalledTimes(1);
    router.back();
    expect(router.name()).toBe('a');
    expect(map.on).toHaveBeenCalledTimes(2);
    router.home();
    expect(router.name()).toBe('home');
    expect(map.off).toHaveBeenCalledTimes(2);
  });
});

it('la feuille se range au cran le plus proche', async () => {
  const { nearestSnap } = await import('../src/fw/sheet');
  const heights = { peek: 150, half: 400, full: 800 };
  expect(nearestSnap(heights, 100)).toBe('peek');
  expect(nearestSnap(heights, 330)).toBe('half');
  expect(nearestSnap(heights, 700)).toBe('full');
});
