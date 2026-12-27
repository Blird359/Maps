import { h } from './dom';

const CAR_SVG = `<svg viewBox="0 0 44 72" aria-hidden="true">`
  + `<g fill="#16181d">`
  + `<rect x="2" y="12" width="6" height="14" rx="3"/><rect x="36" y="12" width="6" height="14" rx="3"/>`
  + `<rect x="2" y="46" width="6" height="14" rx="3"/><rect x="36" y="46" width="6" height="14" rx="3"/>`
  + `</g>`
  + `<rect x="7" y="3" width="30" height="66" rx="13" fill="var(--accent)" stroke="#ffffff66" stroke-width="1.5"/>`
  + `<rect x="12" y="16" width="20" height="16" rx="6" fill="#ffffff40"/>`
  + `<rect x="12" y="40" width="20" height="12" rx="5" fill="#00000030"/>`
  + `<circle cx="14" cy="8" r="2.4" fill="#fff8d0"/><circle cx="30" cy="8" r="2.4" fill="#fff8d0"/>`
  + `</svg>`;

/** Voiture vue du dessus pour le guidage en voiture ; elle suit le cap comme le point de position. */
export function createCarElement(): HTMLElement {
  const el = h('div', { className: 'me car' });
  el.innerHTML = CAR_SVG; // constante interne uniquement
  return el;
}
