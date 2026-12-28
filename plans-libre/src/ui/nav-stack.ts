/** Écrans empilés : le bouton « retour » d'Android (et le geste) referme le dernier. */
export interface Screen { name: string; show: () => void; hide?: () => void }
const stack: Screen[] = [];
let home: () => void = () => {};
export const onHome = (fn: () => void) => (home = fn);
export const current = () => stack[stack.length - 1]?.name ?? 'home';

export function push(screen: Screen) {
  const top = stack[stack.length - 1];
  top?.hide?.();
  // La recherche ne reste pas dans la pile : fermer la fiche ramène à la carte.
  if (top && (top.name === screen.name || top.name === 'search')) stack[stack.length - 1] = screen;
  else {
    stack.push(screen);
    history.pushState({ depth: stack.length }, '');
  }
  document.body.dataset.screen = screen.name;
  screen.show();
}

function pop() {
  const top = stack.pop();
  if (!top) return;
  top.hide?.();
  const next = stack[stack.length - 1];
  document.body.dataset.screen = next?.name ?? 'home';
  if (next) next.show(); else home();
}

export const back = () => { if (stack.length) history.back(); };

/** Retour direct à la carte. La promesse est tenue quand l'historique a fini de reculer. */
let settled: (() => void) | null = null;
export function reset(): Promise<void> {
  const depth = stack.length;
  stack.pop()?.hide?.();
  stack.length = 0;
  document.body.dataset.screen = 'home';
  home();
  if (!depth) return Promise.resolve();
  return new Promise((resolve) => { settled = resolve; history.go(-depth); });
}

addEventListener('popstate', () => {
  if (settled) { settled(); settled = null; } else pop();
});
