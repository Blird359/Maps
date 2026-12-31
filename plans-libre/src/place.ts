export interface Place {
  lon: number; lat: number; name: string; detail?: string;
  category?: string;
  /** Point déjà dessiné sur la carte : on l'agrandit au lieu d'ajouter une épingle. */
  spot?: 'poi' | 'saved';
  /** Point d'une liste : la fiche propose de l'en retirer. */
  remove?: () => void;
  tags?: Record<string, string>;
  /** Objet OpenStreetMap correspondant, quand il est connu. */
  osm?: import('./filters/criteria').Osm;
}
