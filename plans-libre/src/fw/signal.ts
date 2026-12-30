/**
 * Réactivité : un `signal` contient une valeur, un `effect` se relance quand les signaux qu'il a lus changent.
 * Un `scope` possède tout ce qui est créé en son sein ; le détruire retire effets, écouteurs et requêtes.
 */
export interface Scope { cleanups: (() => void)[]; dead: boolean }
export interface Signal<T> { (): T; set(value: T): void; update(fn: (value: T) => T): void; peek(): T }

let scope: Scope | null = null;
let listener: Effect | null = null;
interface Effect { run(): void; deps: Set<Set<Effect>> }

export const onCleanup = (fn: () => void) => void scope?.cleanups.push(fn);
export const currentScope = () => scope;

/** Exécute `fn` dans un nouveau scope (enfant du courant) et rend sa valeur et de quoi tout détruire. */
export function createScope<T>(fn: () => T): { value: T; dispose: () => void; scope: Scope } {
  const own: Scope = { cleanups: [], dead: false };
  const dispose = () => {
    if (own.dead) return;
    own.dead = true;
    for (const c of own.cleanups.splice(0).reverse()) c();
  };
  onCleanup(dispose);
  return { value: runIn(own, fn), dispose, scope: own };
}

export function runIn<T>(target: Scope, fn: () => T): T {
  const prevScope = scope, prevListener = listener;
  scope = target;
  listener = null;
  try { return fn(); } finally { scope = prevScope; listener = prevListener; }
}

export function signal<T>(value: T, equals: (a: T, b: T) => boolean = Object.is): Signal<T> {
  const subs = new Set<Effect>();
  const read = (() => {
    if (listener) { subs.add(listener); listener.deps.add(subs); }
    return value;
  }) as Signal<T>;
  read.set = (next) => {
    if (equals(value, next)) return;
    value = next;
    for (const e of [...subs]) if (subs.has(e)) e.run();
  };
  read.update = (fn) => read.set(fn(value));
  read.peek = () => value;
  return read;
}

export function effect(fn: () => void): () => void {
  let inner: (() => void) | null = null;
  let dead = false, running = false;
  const node: Effect = {
    deps: new Set(),
    run() {
      // Un effet qui écrit un signal qu'il lit ne se rappelle pas lui-même.
      if (dead || running) return;
      running = true;
      unlink();
      inner?.();
      const own: Scope = { cleanups: [], dead: false };
      inner = () => { own.dead = true; for (const c of own.cleanups.splice(0).reverse()) c(); };
      const prevScope = scope, prevListener = listener;
      scope = own;
      listener = node;
      try { fn(); } finally { scope = prevScope; listener = prevListener; running = false; }
    },
  };
  const unlink = () => { for (const subs of node.deps) subs.delete(node); node.deps.clear(); };
  const dispose = () => { dead = true; unlink(); inner?.(); inner = null; };
  onCleanup(dispose);
  node.run();
  return dispose;
}

export function computed<T>(fn: () => T): () => T {
  const out = signal<T>(undefined as T);
  effect(() => out.set(fn()));
  return out;
}

/** Lit sans s'abonner. */
export function untrack<T>(fn: () => T): T {
  const prev = listener;
  listener = null;
  try { return fn(); } finally { listener = prev; }
}
