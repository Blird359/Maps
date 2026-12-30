/** Fiche d'un lieu : ce qu'OpenStreetMap sait de l'accès, des chiens et des plats végétariens. */
import { h } from '../dom';
import { caption, heading } from './kit';
import { CRITERIA, LABELS, evaluate } from '../filters/criteria';
import type { Place } from '../place';

export function criteriaSection(place: Place): HTMLElement {
  return h('section', { className: 'criteria' }, heading('Critères'), ...CRITERIA.map((c) => {
    const { state, raw, date } = evaluate(place, c);
    return h('div', { className: 'criterion' },
      h('div', { className: 'criterion-head' }, h('span', { textContent: c.label }), h('b', { className: `state ${state}`, textContent: LABELS[state] })),
      caption(raw
        ? `OpenStreetMap (${c.key}=${raw})${date ? ` · fiche modifiée le ${new Date(date).toLocaleDateString('fr-FR')}` : ''}`
        : 'Aucune information.'));
  }));
}
