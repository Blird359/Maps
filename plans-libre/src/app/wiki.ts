/** Fiche d'une ville, d'une région ou d'un monument : faits connus, résumé Wikipédia, photos. */
import { el, type Child } from '../fw/dom';
import { signal } from '../fw/signal';
import { fetchArticle, type Article, type WikiSubject } from '../wiki';
import type { App } from './context';
import { button, header, link, note } from './ui';

export function wikiScreen(app: App, subject: WikiSubject) {
  const article = signal<Article | null>(null);
  const message = signal('Chargement de Wikipédia…');
  Promise.resolve(subject.resolve?.()).then((ref) => fetchArticle(ref ?? subject)).then(
    (a) => { message.set('Pas d’article Wikipédia en français.'); article.set(a); },
    () => message.set('Wikipédia ne répond pas. Vérifiez la connexion.'));

  const text = (): Child => {
    const a = article();
    if (!a) return note(message());
    return [
      a.photos.length ? el('div', { class: 'gallery scroll-x' }, a.photos.map((p) => el('figure', null,
        el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, el('img', { src: p.thumb, alt: subject.name, loading: 'lazy' })),
        el('figcaption', null, [p.credit, p.license].filter(Boolean).join(' · '))))) : null,
      el('p', { class: 'text' }, a.extract),
      el('p', { class: 'note' }, link('Lire sur Wikipédia', a.url, { class: 'inline' }), ' · texte CC BY-SA 4.0'),
    ];
  };

  return () => ({
    kind: 'sheet' as const, snap: 'half' as const, peek: 150,
    header: header(subject.name, () => app.router.back()),
    body: el('div', null,
      subject.facts ? el('dl', { class: 'facts' }, subject.facts.map(([k, v]) => el('div', null, el('dt', null, k), el('dd', null, v)))) : null,
      subject.go ? el('div', { class: 'actions' }, button('Itinéraire', subject.go, { icon: 'directions', primary: true })) : null,
      el('div', null, text)),
  });
}
