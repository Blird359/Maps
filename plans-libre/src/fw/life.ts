/** Ressources liées à l'écran courant : retirées toutes seules quand il se ferme. */
import { onCleanup } from './signal';

/** Signal d'abandon pour `fetch` : les réponses en retard sont ignorées. */
export function abortSignal(): AbortSignal {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  return controller.signal;
}

export function timeout(fn: () => void, ms: number) {
  const id = setTimeout(fn, ms);
  onCleanup(() => clearTimeout(id));
}

interface Emitter { on(type: string, fn: (e: never) => void): unknown; off(type: string, fn: (e: never) => void): unknown }

/** Écouteur sur la carte (ou tout objet à `on`/`off`). */
export function listen<E>(target: unknown, type: string, fn: (e: E) => void) {
  const t = target as Emitter;
  t.on(type, fn as (e: never) => void);
  onCleanup(() => void t.off(type, fn as (e: never) => void));
}

/** Regroupe des appels rapprochés (saisie, déplacement de carte). */
export function debounce(fn: () => void, ms: number) {
  let id: ReturnType<typeof setTimeout> | undefined;
  const run = () => { clearTimeout(id); id = setTimeout(fn, ms); };
  onCleanup(() => clearTimeout(id));
  return run;
}
