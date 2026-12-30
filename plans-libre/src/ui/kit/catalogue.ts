/** Vitrine de la librairie (`/kit.html` en développement, absente de l'application publiée). */
import '../../style.css';
import { h } from '../../dom';
import * as kit from './index';

const nothing = () => {};
const part = (name: string, ...items: (Node | null)[]) => h('section', {}, kit.heading(name), ...items);
const hidden = () => h('div', {}, kit.note('Contenu de l’onglet.'));

const [first, second] = [hidden(), hidden()];

const samples = () => [
  part('En-tête', kit.header('Titre du panneau', { onBack: nothing, onClose: nothing })),
  part('Texte', kit.note('Note : une explication en gris.'), kit.note('Ouvert à votre arrivée.', { tone: 'ok', strong: true }),
    kit.note('Ferme bientôt.', { tone: 'warn', strong: true }), kit.note('Fermé.', { tone: 'danger', strong: true }),
    kit.paragraph(`Texte courant. ${kit.plural(1, 'lieu', 'lieux')}, ${kit.plural(3, 'lieu', 'lieux')}.`)),
  part('Boutons', kit.button('Action principale', nothing, { variant: 'primary', block: true, icon: 'navigation' }),
    kit.actions([kit.button('Secondaire', nothing, { icon: 'share' }), kit.button('Retirer', nothing, { variant: 'danger', icon: 'trash' }),
      kit.button('Désactivé', nothing, { disabled: true }), kit.linkButton('Appeler', 'tel:112', { icon: 'phone' })]),
    kit.actions(['Pause', 'Grand écran', 'SOS', 'Options'].map((l) => kit.button(l, nothing, { compact: true }))),
    h('div', { className: 'pad' }, kit.iconButton('copy', 'Copier', nothing), kit.iconButton('close', 'Fermer', nothing, { round: true }))),
  part('Puces', kit.chips([kit.chip('Ouvert maintenant', nothing, { pressed: true }), kit.chip('Chiens', nothing, { pressed: false })]),
    kit.chips([kit.chip('Satellite', nothing, { pressed: true }), kit.chip('Relief', nothing, { pressed: false })], { solid: true })),
  part('Lignes', kit.row('pin', 'Ligne simple', 'Avec un sous-titre', nothing),
    kit.row('map', 'Ligne avec une fin', null, nothing, kit.iconButton('trash', 'Supprimer', nothing)),
    kit.row(kit.badge('L1', '#e30613'), 'Tranvía L1', 'Tramway', nothing),
    kit.row('bookmark', 'Liste affichée', kit.plural(2, 'élément'), nothing, kit.switchInput('Afficher', true, nothing)),
    kit.linkRow('globe', 'exemple.org', 'https://exemple.org'),
    kit.resultRow('La Cazuela', '130 m · cuisine locale', nothing, { status: { text: 'Ouvert', tone: 'ok' } }),
    kit.step('Tournez à droite sur la rue du Port', '120 m')),
  part('Champs', kit.toggle('Interrupteur', true, nothing, 'Avec une explication.'),
    kit.segmented('Choix', [['a', 'Auto'], ['b', 'Clair'], ['c', 'Sombre']], 'a', nothing),
    kit.textField('Note', '', nothing, { type: 'multiline', placeholder: 'Étage, allée…' })),
  part('Chiffres', kit.facts([['Distance', '8,4 km'], ['Montée', '320 m'], ['Durée', '2 h 40']]),
    kit.metrics([['en mouvement', '42:10'], ['faits', '3,1 km'], ['allure /km', '13:36']])),
  part('Onglets', kit.tabs([{ label: 'Aperçu', panel: first }, { label: 'Avis', panel: second }]), first, second),
];

const root = document.getElementById('kit')!;
document.documentElement.dataset.theme = new URLSearchParams(location.search).get('theme') ?? 'light';
root.append(...samples(), kit.actions([kit.button('Ouvrir une fenêtre', () => kit.dialog('Fenêtre', kit.row('pin', 'Un choix', null, nothing)))]));
