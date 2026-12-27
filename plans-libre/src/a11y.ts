/**
 * Utilitaires d'accessibilité (a11y) pour Plans libre.
 */

/**
 * Announce un message aux lecteurs d'écran via une région aria-live.
 */
export function announceToScreenReader(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
  let region = document.getElementById('a11y-announcer');
  if (!region) {
    region = document.createElement('div');
    region.id = 'a11y-announcer';
    region.setAttribute('aria-live', priority);
    region.setAttribute('aria-atomic', 'true');
    region.style.cssText = 'position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;';
    document.body.appendChild(region);
  }
  region.setAttribute('aria-live', priority);
  region.textContent = message;
  // Clear après 1s pour permettre la même annonce tekrar
  setTimeout(() => { region!.textContent = ''; }, 1000);
}

/**
 * Traps le focus dans un élément (pour les modales).
 */
export function trapFocus(container: HTMLElement): () => void {
  const focusableSelectors = [
    'a[href]',
    'button:not([disabled])',
    'textarea:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');

  const focusableElements = container.querySelectorAll<HTMLElement>(focusableSelectors);
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  const handleTabKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;

    if (e.shiftKey) {
      if (document.activeElement === firstElement) {
        lastElement?.focus();
        e.preventDefault();
      }
    } else {
      if (document.activeElement === lastElement) {
        firstElement?.focus();
        e.preventDefault();
      }
    }
  };

  container.addEventListener('keydown', handleTabKey);
  firstElement?.focus();

  // Retourne une fonction pour libérer le trap
  return () => container.removeEventListener('keydown', handleTabKey);
}

/**
 * Vérifie si l'utilisateur préfère la réduction des animations.
 */
export function prefersReducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Vérifie si l'utilisateur préfère un contraste élevé.
 */
export function prefersHighContrast(): boolean {
  return matchMedia('(prefers-contrast: more)').matches;
}

/**
 * Applique les préférences d'accessibilité au document.
 */
export function applyAccessibilityPreferences(): void {
  const root = document.documentElement;

  if (prefersReducedMotion()) {
    root.classList.add('reduce-motion');
  }
  if (prefersHighContrast()) {
    root.classList.add('high-contrast');
  }
}

/**
 * Initialise les écouteurs pour les changements de préférences.
 */
export function initAccessibility(): void {
  applyAccessibilityPreferences();

  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', applyAccessibilityPreferences);
  matchMedia('(prefers-contrast: more)').addEventListener('change', applyAccessibilityPreferences);
}

/**
 * Crée un bouton accessible avec label et icône.
 */
export function createAccessibleButton(
  icon: string,
  label: string,
  onClick: () => void,
  options?: { pressed?: boolean; disabled?: boolean }
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = 'icon-btn';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.innerHTML = icon;
  if (options?.pressed !== undefined) {
    btn.setAttribute('aria-pressed', String(options.pressed));
  }
  if (options?.disabled) {
    btn.disabled = true;
  }
  btn.addEventListener('click', onClick);
  return btn;
}

/**
 * Crée un lien accessible qui s'ouvre dans un nouvel onglet de façon sûre.
 */
export function createExternalLink(href: string, label: string, text?: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', `${label} (opens in new tab)`);
  link.textContent = text ?? label;
  return link;
}
