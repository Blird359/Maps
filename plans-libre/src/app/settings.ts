/** Réglages, groupés par ce qu'on cherche à faire ; les détails rares sont repliés. */
import { el, type Child } from '../fw/dom';
import { signal } from '../fw/signal';
import { settings } from '../dom';
import { DEFAULTS, prefs, setPref, type Prefs } from '../prefs';
import { DEFAULT_VALHALLA_URL } from '../config';
import { install, isStandalone } from '../pwa';
import { forgetPace } from '../eta';
import { button, field, iconButton, note, row, segmented, toggle } from './ui';
import { go, router } from './nav';
import { toast } from '../dom';
import { clearRecent } from '../recent';

type Bool = { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs];
const sw = (key: Bool, label: string, hint?: string) => toggle(label, prefs[key], (v) => setPref(key, v), hint);
const seg = <K extends keyof Prefs>(key: K, label: string, options: [Prefs[K] & string, string][]) =>
  segmented(label, options, prefs[key] as Prefs[K] & string, (v) => setPref(key, v));
const group = (title: string, ...items: Child[]) => el('details', { class: 'group' }, el('summary', null, title), ...items);
const size: ['petit' | 'normal' | 'grand', string][] = [['petit', 'Petit'], ['normal', 'Normal'], ['grand', 'Grand']];

function content() {
  return [
    group('Apparence',
      seg('theme', 'Thème', [['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']]),
      seg('accent', 'Couleur', [['bleu', 'Citron'], ['vert', 'Vert'], ['violet', 'Violet'], ['orange', 'Orange'], ['rose', 'Rose']]),
      seg('uiScale', 'Taille de l’interface', size),
      sw('animations', 'Animations'),
      sw('haptics', 'Vibrations', 'Sur iPhone : seulement jusqu’à iOS 26.4, sauf sur les interrupteurs.')),
    group('Carte',
      seg('mapStyle', 'Couleurs de la carte', [['auto', 'Auto'], ['vif', 'Vif'], ['doux', 'Doux'], ['sombre', 'Sombre'], ['contraste', 'Contraste']]),
      seg('labelScale', 'Taille des noms', size),
      seg('poi', 'Lieux affichés', [['aucun', 'Aucun'], ['peu', 'Peu'], ['beaucoup', 'Beaucoup']]),
      sw('scaleBar', 'Barre d’échelle'), sw('zoomButtons', 'Boutons + et −'), sw('rotate', 'Rotation à deux doigts'),
      el('p', { class: 'note' }, 'Gestes : toucher deux fois pour zoomer, deux doigts vers le haut pour la 3D, appui long pour placer un repère, tirer le panneau vers le bas pour fermer.')),
    group('Position et guidage',
      seg('units', 'Unités', [['km', 'Kilomètres'], ['mi', 'Miles']]),
      sw('voice', 'Guidage vocal'), sw('autoZoom', 'Zoom automatique'), sw('navPitch', 'Vue inclinée pendant le guidage'), sw('keepAwake', 'Garder l’écran allumé'),
      sw('avoidTolls', 'Éviter les péages'), sw('avoidHighways', 'Éviter les autoroutes'), sw('avoidFerries', 'Éviter les ferries'),
      sw('accuracyCircle', 'Cercle de précision'), sw('smoothing', 'Déplacement fluide'), sw('prediction', 'Anticiper le mouvement', 'Le point avance entre deux signaux GPS.'),
      sw('compass', 'Utiliser la boussole'), sw('alertSound', 'Son en cas d’écart en randonnée'),
      button('Oublier mon rythme', () => { forgetPace(); toast('Rythme oublié.'); }, { wide: true })),
    group('Véhicule',
      seg('vehicle', 'Icône en voiture', [['voiture', 'Voiture 3D'], ['fleche', 'Flèche']]),
      seg('carColor', 'Couleur', [['modele', 'Origine'], ['bleu', 'Bleu'], ['rouge', 'Rouge'], ['blanc', 'Blanc'], ['noir', 'Noir']]),
      seg('carSize', 'Taille', size), sw('alwaysCar', 'Voiture aussi hors guidage')),
    group('Confidentialité',
      sw('history', 'Garder les recherches récentes'),
      row('history', 'Effacer les recherches récentes', null, () => { clearRecent(); toast('Historique effacé.'); }),
      sw('details', 'Horaires et contacts', 'Envoie la position du lieu consulté à Overpass.'),
      sw('photos', 'Photos des lieux', 'Envoie le nom du lieu à Wikimedia Commons.'),
      sw('reviews', 'Avis Mangrove', 'Envoie le nom et la position du lieu à mangrove.reviews.'),
      sw('externalLinks', 'Liens vers Google et Tripadvisor', 'Ouverts seulement si vous les touchez.'),
      sw('trailSearch', 'Recherche de sentiers', 'Envoie la zone affichée à Overpass quand vous ouvrez Randonnée.'),
      sw('speedLimit', 'Limitations de vitesse', 'En voiture, envoie le tracé à venir au serveur d’itinéraires.'),
      sw('adminNames', 'Régions et départements', 'Envoie la zone affichée à Overpass.'),
      sw('monuments', 'Grands monuments', 'Envoie la zone affichée à Wikidata ; photos de Wikimedia Commons.'),
      sw('transitOnline', 'Lignes et horaires des transports', 'En mode Transports : la zone affichée est envoyée à Overpass et à Transitous.'),
      sw('routeSearch', 'Arrêts, eau et refuges', 'Envoie le tracé ou votre position à Overpass, à la demande.')),
    group('Avancé',
      field('Serveur d’itinéraires (Valhalla)', settings.get('valhalla', ''), (value) => {
        if (value && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(value)) return toast('L’adresse doit commencer par https://');
        settings.set('valhalla', value);
        toast('Serveur enregistré.');
      }, { type: 'url', placeholder: DEFAULT_VALHALLA_URL }),
      el('p', { class: 'note' }, 'Il reçoit le départ et l’arrivée. Le serveur public FOSSGIS est réservé aux essais.'),
      row('trash', 'Réinitialiser les réglages', null, () => {
        if (!confirm('Remettre tous les réglages par défaut ?')) return;
        (Object.keys(DEFAULTS) as (keyof Prefs)[]).forEach((k) => setPref(k, DEFAULTS[k] as never));
        refresh.update((v) => v + 1);
      })),
    isStandalone() ? null : button('Installer sur l’écran d’accueil', () => void install(), { icon: 'download', wide: true }),
    el('p', { class: 'note' }, el('a', { href: './old.html' }, 'Revenir à l’ancienne interface')),
    note('Plans libre · AGPL-3.0 · aucun compte, aucun pistage. Cartes © OpenStreetMap, OpenFreeMap, IGN.'),
  ];
}
const refresh = signal(0);

export const showSettings = () => go({ name: 'settings', view: () => ({
  page: [el('header', { class: 'page-head' }, iconButton('back', 'Retour', () => router.back()), el('h2', null, 'Réglages')),
    el('div', { class: 'page-body' }, () => (refresh(), content()))],
}) });
