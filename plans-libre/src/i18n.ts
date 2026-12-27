/**
 * Module i18n minimal pour Plans libre.
 * Supporte le français (défaut) et l'anglais.
 */

export type Locale = 'fr' | 'en';

type Translations = Record<string, string>;

const translations: Record<Locale, Translations> = {
  fr: {
    // Génériques
    'common.cancel': 'Annuler',
    'common.confirm': 'Confirmer',
    'common.save': 'Enregistrer',
    'common.delete': 'Supprimer',
    'common.export': 'Exporter',
    'common.import': 'Importer',
    'common.close': 'Fermer',
    'common.loading': 'Chargement…',
    'common.error': 'Erreur',
    'common.success': 'Succès',

    // Carte
    'map.locate': 'Ma position',
    'map.locate.follow': 'Suivre ma position',
    'map.locate.followHeading': 'Suivre ma position avec le cap',
    'map.north': 'Remettre le nord en haut',
    'map.3d.enable': 'Activer la 3D',
    'map.3d.disable': 'Désactiver la 3D',
    'map.theme.light': 'Activer le mode clair',
    'map.theme.dark': 'Activer le mode sombre',
    'map.webgl.error': 'Cet appareil ne peut pas afficher la carte (WebGL indisponible).',
    'map.tiles.error': 'Le fond de carte ne répond pas. Vérifiez la connexion.',

    // Lieux
    'places.title': 'Mes lieux',
    'places.add': 'Ajouter un lieu',
    'places.export': 'Exporter',
    'places.import': 'Importer',
    'places.empty': 'Aucun lieu enregistré',

    // Itinéraires
    'route.title': 'Itinéraire',
    'route.from': 'Départ',
    'route.to': 'Arrivée',
    'route.calculate': 'Calculer',
    'route.offline': 'Hors connexion',
    'route.downloadZone': 'Télécharger la zone affichée',

    // Recherche
    'search.placeholder': 'Rechercher un lieu…',
    'search.noResults': 'Aucun résultat',

    // Paramètres
    'settings.title': 'Paramètres',
    'settings.language': 'Langue',
    'settings.theme': 'Thème',
    'settings.basemap': 'Fond de carte',

    // Sauvegarde
    'backup.export': 'Exporter une sauvegarde',
    'backup.import': 'Importer une sauvegarde',
    'backup.success': 'Sauvegarde exportée',
    'backup.importSuccess': 'Sauvegarde importée',
    'backup.error': 'Erreur lors de la sauvegarde',

    // Partage
    'share.location': 'Partager la position',
    'share.copied': 'Lien copié !',
  },
  en: {
    // Generic
    'common.cancel': 'Cancel',
    'common.confirm': 'Confirm',
    'common.save': 'Save',
    'common.delete': 'Delete',
    'common.export': 'Export',
    'common.import': 'Import',
    'common.close': 'Close',
    'common.loading': 'Loading…',
    'common.error': 'Error',
    'common.success': 'Success',

    // Map
    'map.locate': 'My location',
    'map.locate.follow': 'Follow my position',
    'map.locate.followHeading': 'Follow my position with heading',
    'map.north': 'Reset north',
    'map.3d.enable': 'Enable 3D',
    'map.3d.disable': 'Disable 3D',
    'map.theme.light': 'Switch to light mode',
    'map.theme.dark': 'Switch to dark mode',
    'map.webgl.error': 'This device cannot display the map (WebGL unavailable).',
    'map.tiles.error': 'The map tiles are not responding. Check your connection.',

    // Places
    'places.title': 'My places',
    'places.add': 'Add a place',
    'places.export': 'Export',
    'places.import': 'Import',
    'places.empty': 'No saved places',

    // Routes
    'route.title': 'Route',
    'route.from': 'From',
    'route.to': 'To',
    'route.calculate': 'Calculate',
    'route.offline': 'Offline',
    'route.downloadZone': 'Download visible area',

    // Search
    'search.placeholder': 'Search for a place…',
    'search.noResults': 'No results',

    // Settings
    'settings.title': 'Settings',
    'settings.language': 'Language',
    'settings.theme': 'Theme',
    'settings.basemap': 'Basemap',

    // Backup
    'backup.export': 'Export backup',
    'backup.import': 'Import backup',
    'backup.success': 'Backup exported',
    'backup.importSuccess': 'Backup imported',
    'backup.error': 'Backup error',

    // Share
    'share.location': 'Share location',
    'share.copied': 'Link copied!',
  },
};

let currentLocale: Locale = 'fr';

/**
 * Initialise la locale depuis localStorage ou le navigateur.
 */
export function initI18n(): void {
  const saved = localStorage.getItem('plans.locale') as Locale | null;
  if (saved && (saved === 'fr' || saved === 'en')) {
    currentLocale = saved;
  } else {
    const browserLang = navigator.language.split('-')[0];
    currentLocale = browserLang === 'en' ? 'en' : 'fr';
  }
}

/**
 * Obtient la locale courante.
 */
export function getLocale(): Locale {
  return currentLocale;
}

/**
 * Change la locale et la sauvegarde.
 */
export function setLocale(locale: Locale): void {
  currentLocale = locale;
  localStorage.setItem('plans.locale', locale);
  // Recharger la page pour appliquer les changements
  window.location.reload();
}

/**
 * Traduit une clé. Retourne la clé si la traduction n'existe pas.
 */
export function t(key: string, params?: Record<string, string | number>): string {
  let text = translations[currentLocale][key] ?? translations.fr[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * Obtient la liste des locales supportées.
 */
export function getSupportedLocales(): { id: Locale; label: string }[] {
  return [
    { id: 'fr', label: 'Français' },
    { id: 'en', label: 'English' },
  ];
}
