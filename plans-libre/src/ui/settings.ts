import { $, h, settings, toast } from '../dom';
import { DEFAULTS, prefs, setPref, type Prefs } from '../prefs';
import { DEFAULT_VALHALLA_URL } from '../config';
import { install, isStandalone } from '../pwa';
import { iconButton, button, row, segmented, toggle } from './kit';
import { back, push } from './nav-stack';
import { clearRecent } from './search';
import { forgetPace } from '../eta';

type Bool = { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs];

const sw = (key: Bool, label: string, hint?: string) => toggle(label, prefs[key], (v) => setPref(key, v), hint);
const seg = <K extends keyof Prefs>(key: K, label: string, options: [Prefs[K] & string, string][]) =>
  segmented(label, options, prefs[key] as Prefs[K] & string, (v) => setPref(key, v));
const section = (title: string, ...items: Node[]) => h('section', {}, h('h3', { textContent: title }), ...items);
const size: ['petit' | 'normal' | 'grand', string][] = [['petit', 'Petit'], ['normal', 'Normal'], ['grand', 'Grand']];

function content() {
  const server = h('input', { type: 'url', value: settings.get('valhalla', ''), placeholder: DEFAULT_VALHALLA_URL, 'aria-label': 'Serveur d’itinéraires (Valhalla)' });
  server.onchange = () => {
    const value = server.value.trim();
    if (value && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(value)) return toast('L’adresse doit commencer par https://');
    settings.set('valhalla', value);
    toast('Serveur enregistré.');
  };
  return [
    section('Apparence',
      seg('theme', 'Thème', [['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']]),
      seg('accent', 'Couleur', [['bleu', 'Bleu'], ['vert', 'Vert'], ['violet', 'Violet'], ['orange', 'Orange'], ['rose', 'Rose']]),
      seg('uiScale', 'Taille de l’interface', size),
      sw('animations', 'Animations'),
      sw('haptics', 'Vibrations', 'Sur iPhone : seulement jusqu’à iOS 26.4, sauf sur les interrupteurs.')),
    section('Carte',
      seg('mapStyle', 'Style de carte', [['auto', 'Auto'], ['vif', 'Vif'], ['doux', 'Doux'], ['sombre', 'Sombre'], ['contraste', 'Contraste']]),
      seg('labelScale', 'Taille des noms', size),
      seg('poi', 'Lieux affichés', [['aucun', 'Aucun'], ['peu', 'Peu'], ['beaucoup', 'Beaucoup']]),
      sw('satellite', 'Vue satellite', 'France et Espagne uniquement.'),
      sw('globe', 'Terre ronde', 'En dézoomant, la carte devient un globe.'),
      sw('transit', 'Transports en commun'),
      sw('buildings3d', 'Bâtiments en relief (en 3D)'),
      sw('hillshade', 'Ombrage du relief'),
      sw('scaleBar', 'Barre d’échelle'),
      sw('zoomButtons', 'Boutons + et −'),
      sw('rotate', 'Rotation à deux doigts')),
    section('Gestes',
      h('p', { className: 'muted gestures', textContent: [
        'Toucher deux fois : zoomer. Toucher avec deux doigts : dézoomer.',
        'Toucher deux fois puis glisser : zoomer d’un seul doigt.',
        'Glisser deux doigts vers le haut : vue 3D. Vers le bas : à plat.',
        'Tourner deux doigts : pivoter la carte.',
        'Appui long : placer un repère.',
        'Tirer un panneau ou une fenêtre vers le bas : fermer.',
      ].join('\n') })),
    section('Position',
      sw('accuracyCircle', 'Cercle de précision'),
      sw('smoothing', 'Déplacement fluide'),
      sw('prediction', 'Anticiper le mouvement', 'Le point avance entre deux signaux GPS.'),
      sw('compass', 'Utiliser la boussole'),
      sw('keepAwake', 'Garder l’écran allumé'),
      sw('alertSound', 'Son en cas d’écart en randonnée')),
    section('Navigation',
      sw('voice', 'Guidage vocal'),
      seg('units', 'Unités', [['km', 'Kilomètres'], ['mi', 'Miles']]),
      sw('avoidTolls', 'Éviter les péages'),
      sw('avoidHighways', 'Éviter les autoroutes'),
      sw('avoidFerries', 'Éviter les ferries'),
      sw('autoZoom', 'Zoom automatique'),
      sw('navPitch', 'Vue inclinée pendant le guidage'),
      h('div', { className: 'setting column' },
        h('span', { className: 'muted', textContent: 'Les durées s’ajustent à votre rythme observé pendant le guidage (gardé sur cet appareil).' }),
        button('Oublier mon rythme', () => { forgetPace(); toast('Rythme oublié.'); }))),
    section('Véhicule',
      seg('vehicle', 'Icône en voiture', [['voiture', 'Voiture 3D'], ['fleche', 'Flèche']]),
      seg('carColor', 'Couleur', [['modele', 'Origine'], ['bleu', 'Bleu'], ['rouge', 'Rouge'], ['blanc', 'Blanc'], ['noir', 'Noir']]),
      seg('carSize', 'Taille', size),
      sw('alwaysCar', 'Voiture aussi hors guidage')),
    section('Confidentialité',
      sw('history', 'Garder les recherches récentes'),
      row('history', 'Effacer les recherches récentes', null, () => { clearRecent(); toast('Historique effacé.'); }),
      sw('details', 'Horaires et contacts', 'Envoie la position du lieu consulté à Overpass.'),
      sw('photos', 'Photos des lieux', 'Envoie le nom du lieu à Wikimedia Commons.'),
      sw('reviews', 'Avis Mangrove', 'Envoie le nom et la position du lieu à mangrove.reviews.'),
      sw('externalLinks', 'Liens vers Google et Tripadvisor', 'Ouverts seulement si vous les touchez.'),
      sw('trailSearch', 'Recherche de sentiers', 'Envoie la zone affichée à Overpass quand vous ouvrez Randonnée.'),
      sw('speedLimit', 'Limitations de vitesse', 'Pendant un trajet en voiture, envoie le tracé à venir au serveur d’itinéraires.'),
      sw('adminNames', 'Régions et départements', 'Envoie la zone affichée à Overpass ; leurs fiches interrogent Wikipédia et Wikidata.'),
      sw('monuments', 'Grands monuments', 'Envoie la zone affichée à Wikidata ; les photos viennent de Wikimedia Commons.'),
      sw('transitOnline', 'Lignes et horaires des transports', 'En mode Transports : la zone affichée est envoyée à Overpass (lignes) et à Transitous (arrêts, horaires).'),
      sw('routeSearch', 'Arrêts, eau et refuges', 'Envoie le tracé ou votre position à Overpass, seulement à la demande.'),
      row('trash', 'Réinitialiser les réglages', null, () => {
        if (!confirm('Remettre tous les réglages par défaut ?')) return;
        (Object.keys(DEFAULTS) as (keyof Prefs)[]).forEach((k) => setPref(k, DEFAULTS[k] as never));
        render();
      })),
    section('Serveur d’itinéraires', server,
      h('p', { className: 'muted', textContent: 'Il reçoit le départ et l’arrivée. Le serveur public FOSSGIS est réservé aux essais.' })),
    section('Application',
      ...(isStandalone() ? [] : [button('Installer sur l’écran d’accueil', () => void install(), { icon: 'download' })]),
      h('p', { className: 'muted', textContent: 'Plans libre · AGPL-3.0 · aucun compte, aucun pistage. Cartes © OpenStreetMap, OpenFreeMap, IGN.' })),
  ];
}

function render() {
  const page = $('settings-page');
  const scroll = page.scrollTop;
  page.replaceChildren(h('header', {}, iconButton('back', 'Retour', back), h('h2', { textContent: 'Réglages' })), ...content());
  page.scrollTop = scroll;
}

export const showSettings = () => push({
  name: 'settings',
  show: () => { render(); $('settings-page').hidden = false; },
  hide: () => { $('settings-page').hidden = true; },
});
