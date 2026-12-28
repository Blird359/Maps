/** Fiche d'un lieu : état de chaque critère, sources, question sur place, partage facultatif. */
import { h, toast } from '../dom';
import { CRITERIA, LABELS, type Criterion } from '../filters/criteria';
import { answersFor, evaluate, setAnswer } from '../filters/answers';
import { prefs } from '../prefs';
import { CLIENT_ID, OSM, completeLogin, current, login, token, upload, type Pending } from '../filters/osm-upload';
import type { Place } from '../place';
import { button, dialog } from './kit';

const day = (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : 'date inconnue');

async function confirmUpload(p: Pending) {
  let before: string | undefined;
  try { before = (await current(p)).tags?.[p.key]; } catch (e) { return toast((e as Error).message); }
  if (before === p.value) return toast('OpenStreetMap dit déjà la même chose.');
  const d = dialog('Envoyer à OpenStreetMap ?',
    h('p', { className: 'pad', textContent: `« ${p.name} » : ${before ? `remplacer ${p.key}=${before} par` : 'ajouter'} ${p.key}=${p.value}.` }),
    h('p', { className: 'muted pad', textContent: 'Publié sous votre compte, visible de tous. N’envoyez que ce que vous avez constaté vous-même sur place.' }),
    h('div', { className: 'chips' },
      button('Annuler', () => d.close()),
      button('Envoyer', () => { d.close(); upload(p).then(() => toast('Correction envoyée. Merci !'), (e: Error) => toast(e.message, 6000)); }, { kind: 'primary' })));
}

function shareLink(place: Place, c: Criterion, value: 'oui' | 'non'): Node | null {
  if (!place.osm) return null;
  const pending: Pending = { type: place.osm.type, id: place.osm.id, name: place.name, key: c.key, value: value === 'oui' ? 'yes' : 'no', label: c.label };
  if (!prefs.osmShare) return null;
  if (!CLIENT_ID) return h('a', { className: 'btn', href: `${OSM}/edit?${place.osm.type}=${place.osm.id}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Corriger sur openstreetmap.org' });
  return button('Partager avec OpenStreetMap', () => void (token() ? confirmUpload(pending) : login(pending)), { icon: 'upload' });
}

export function criteriaSection(place: Place): HTMLElement {
  const box = h('section', { className: 'criteria' });
  const render = () => {
    box.replaceChildren(h('h3', { textContent: 'Critères' }), ...CRITERIA.map((c) => {
      const { claims, state } = evaluate(place, c);
      const mine = answersFor(place)[c.id];
      const answer = (v: 'oui' | 'non' | null) => { setAnswer(place, c.id, v); render(); };
      return h('div', { className: 'criterion' },
        h('div', { className: 'criterion-head' }, h('span', { textContent: c.label }), h('b', { className: `state ${state.state}`, textContent: LABELS[state.state] })),
        state.conflict ? h('p', { className: 'conflict', textContent: 'Les sources se contredisent.' }) : null,
        ...(claims.length ? claims.map((x) => h('p', { className: 'muted', textContent: `${x.source} : ${LABELS[x.state]}${x.raw ? ` (${c.key}=${x.raw})` : ''} · ${x.source === 'OpenStreetMap' ? 'fiche modifiée le ' : ''}${day(x.date)}` }))
          : [h('p', { className: 'muted', textContent: 'Aucune information.' })]),
        mine
          ? h('div', { className: 'chips' }, button('Effacer ma réponse', () => answer(null)), shareLink(place, c, mine.state))
          : state.state === 'verifier'
            ? h('div', { className: 'chips', role: 'group', 'aria-label': c.question }, h('span', { textContent: c.question }),
              button('Oui', () => answer('oui')), button('Non', () => answer('non')),
              button('Je ne sais pas', () => toast('Rien n’a été enregistré.')))
            : null);
    }), h('p', { className: 'muted pad', textContent: 'Vos réponses restent sur cet appareil.' }));
  };
  render();
  return box;
}

/** Après la connexion à OpenStreetMap : on redemande confirmation avant tout envoi. */
export function resumeUpload() {
  completeLogin().then((p) => { if (p) void confirmUpload(p); }, (e: Error) => toast(e.message, 6000));
}
