/**
 * Éléments réactifs, sans innerHTML : les données externes restent du texte.
 * Toute propriété ou tout enfant donné sous forme de fonction est tenu à jour.
 *
 *   el('button', { class: 'btn', onclick: save, disabled: () => busy() }, () => busy() ? '…' : 'Enregistrer')
 */
import { effect } from './signal';

export type Child = Node | string | number | null | undefined | false | Child[] | (() => Child);
export type Props = Record<string, unknown>;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value as EventListener);
    else if (typeof value === 'function') effect(() => setProp(node, key, (value as () => unknown)()));
    else setProp(node, key, value);
  }
  append(node, children);
  return node;
}

function setProp(node: HTMLElement, key: string, value: unknown) {
  if (key === 'class') node.className = String(value ?? '');
  else if (key === 'style') node.style.cssText = String(value ?? '');
  else if (key.startsWith('aria-') || key.startsWith('data-') || key === 'role') {
    if (value === undefined || value === null) node.removeAttribute(key);
    else node.setAttribute(key, String(value));
  } else if (value !== undefined) (node as unknown as Record<string, unknown>)[key] = value;
}

export function append(parent: Node, children: Child[]) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else if (typeof child === 'function') dynamic(parent, child);
    else parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Zone remplacée à chaque changement, délimitée par deux repères invisibles. */
function dynamic(parent: Node, fn: () => Child) {
  const start = document.createTextNode(''), end = document.createTextNode('');
  parent.appendChild(start);
  parent.appendChild(end);
  effect(() => {
    const fragment = document.createDocumentFragment();
    append(fragment, [fn()]);
    while (start.nextSibling && start.nextSibling !== end) start.nextSibling.remove();
    end.parentNode?.insertBefore(fragment, end);
  });
}

export function mount(target: Element, ...children: Child[]) {
  target.replaceChildren();
  append(target, children);
}
