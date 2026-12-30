/** Fiche d'une région, d'un département ou d'un monument : faits connus, résumé Wikipédia, photos. */
import { h } from '../dom';
import { fetchArticle, type Article, type WikiRef } from '../wiki';
import { actions, button, facts, header, note, noteWith, paragraph } from './kit';
import { openSheet } from './sheet';
import { back, current, push } from './nav-stack';

export interface WikiSubject extends WikiRef { name: string; facts?: [string, string][]; go?: () => void; resolve?: () => Promise<WikiRef> }

export function showWiki(subject: WikiSubject) {
  let article: Article | null = null;
  let message = 'Chargement de Wikipédia…';
  const render = () => openSheet([
    subject.facts ? facts(subject.facts) : null,
    subject.go ? actions([button('Itinéraire', subject.go, { icon: 'directions', variant: 'primary' })]) : null,
    article?.photos.length ? h('div', { className: 'wiki-photos' }, ...article.photos.map((p) =>
      h('figure', {},
        h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, h('img', { src: p.thumb, alt: subject.name, loading: 'lazy' })),
        h('figcaption', { textContent: [p.credit, p.license].filter(Boolean).join(' · ') })))) : null,
    article ? paragraph(article.extract) : note(message, { live: true }),
    article ? noteWith(h('a', { href: article.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Lire sur Wikipédia' }), ' · texte CC BY-SA 4.0') : null,
  ], { snap: 'half', peek: 150, header: header(subject.name, { onClose: back }) });

  push({ name: 'wiki', show: render });
  Promise.resolve(subject.resolve?.()).then((ref) => fetchArticle(ref ?? subject)).then((a) => { article = a; message = 'Pas d’article Wikipédia en français.'; },
    () => { message = 'Wikipédia ne répond pas. Vérifiez la connexion.'; })
    .then(() => { if (current() === 'wiki') render(); });
}
