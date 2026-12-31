/**
 * Pile d'écrans reliée au bouton « retour ». Un écran est une fonction qui construit sa vue ;
 * tout ce qu'elle crée (effets, écouteurs, requêtes) est détruit quand l'écran est quitté ou recouvert.
 * Son état durable se garde dans la fermeture extérieure, pas dans la fonction de vue.
 */
import { createScope, runIn, signal, type Scope } from './signal';

export interface Screen<V> { name: string; view: () => V }
export interface Router<V> {
  readonly current: () => { name: string; view: V } | null;
  name(): string;
  push(screen: Screen<V>): void;
  /** Remplace l'écran du dessus sans ajouter d'entrée à l'historique. */
  replace(screen: Screen<V>): void;
  back(): void;
  /** Revient à l'accueil. */
  home(): void;
}

interface HistoryLike { pushState(data: unknown, unused: string): void; go(delta: number): void }

export function createRouter<V>(history: HistoryLike = window.history, events: EventTarget = window): Router<V> {
  const stack: Screen<V>[] = [];
  const current = signal<{ name: string; view: V } | null>(null);
  const root: Scope = { cleanups: [], dead: false };
  let dispose: (() => void) | null = null;
  let skip = 0; // retours provoqués par `home`, déjà traités

  const show = () => {
    dispose?.();
    dispose = null;
    const top = stack[stack.length - 1];
    if (!top) return current.set(null);
    const made = runIn(root, () => createScope(top.view));
    root.cleanups.length = 0; // on garde `dispose` nous-mêmes : rien à accumuler
    dispose = made.dispose;
    current.set({ name: top.name, view: made.value });
  };

  events.addEventListener('popstate', () => {
    if (skip) { skip--; return; }
    if (stack.pop()) show();
  });

  const push = (screen: Screen<V>) => {
    if (stack[stack.length - 1]?.name === screen.name) stack[stack.length - 1] = screen;
    else { stack.push(screen); history.pushState({ depth: stack.length }, ''); }
    show();
  };

  return {
    current,
    name: () => current()?.name ?? 'home',
    push,
    replace(screen) {
      if (!stack.length) return push(screen);
      stack[stack.length - 1] = screen;
      show();
    },
    back() { if (stack.length) history.go(-1); },
    home() {
      const depth = stack.length;
      if (!depth) return;
      stack.length = 0;
      show();
      skip++;
      history.go(-depth);
    },
  };
}
