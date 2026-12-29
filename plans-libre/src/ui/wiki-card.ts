/** Fiche d'une région, d'un département ou d'un monument : faits connus, résumé Wikipédia, photos. */
import { h } from '../dom';
import { fetchArticle, type Article, type WikiRef } from '../wiki';
import { button, iconButton } from './kit';
import { openSheet } from './sheet';
import { back, current, push } from './nav-stack';

export interface WikiSubject extends WikiRef { name: string; facts?: [string, string][]; go?: () => void }

export function showWiki(subject: WikiSubject) {
  let article: Article | null = null;
  let message = 'Chargement de Wikipédia…';
  const render = () => openSheet([
    subject.facts ? h('div', { className: 'facts' }, ...subject.facts.map(([label, value]) =>
      h('div', { className: 'fact' }, h('b', { textContent: value }), h('span', { className: 'muted', textContent: label })))) : null,
    subject.go ? h('div', { className: 'chips' }, button('Itinéraire', subject.go, { icon: 'directions', kind: 'primary' })) : null,
    article?.photos.length ? h('div', { className: 'wiki-photos' }, ...article.photos.map((p) =>
      h('figure', {},
        h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, h('img', { src: p.thumb, alt: subject.name, loading: 'lazy' })),
        h('figcaption', { textContent: [p.credit, p.license].filter(Boolean).join(' · ') })))) : null,
    article ? h('p', { className: 'pad', textContent: article.extract }) : h('p', { className: 'muted pad', role: 'status', textContent: message }),
    article ? h('p', { className: 'muted pad' }, h('a', { href: article.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Lire sur Wikipédia' }), ' · texte CC BY-SA 4.0') : null,
  ], { snap: 'half', peek: 150, header: h('div', { className: 'place-head' }, h('h2', { textContent: subject.name }), iconButton('close', 'Fermer', back, 'round')) });

  push({ name: 'wiki', show: render });
  fetchArticle(subject).then((a) => { article = a; message = 'Pas d’article Wikipédia en français.'; },
    () => { message = 'Wikipédia ne répond pas. Vérifiez la connexion.'; })
    .then(() => { if (current() === 'wiki') render(); });
}
