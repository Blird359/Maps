/** Points d’intérêt de la carte (schéma OpenMapTiles, source-layer « poi »). */

export interface PoiFeature {
  sourceLayer?: string;
  geometry?: { type: string; coordinates?: unknown };
  properties?: { name?: unknown; class?: unknown; subclass?: unknown; brand?: unknown; rank?: unknown };
}

export interface PoiHit {
  name: string;
  class?: string;
  subclass?: string;
  brand?: string;
  rank: number;
  /** Position exacte de l'icône sur la carte. */
  at?: [number, number];
}

/** POI nommé le plus important au point touché (rank OpenMapTiles : 1 = le plus visible). */
export function bestPoi(features: PoiFeature[]): PoiHit | null {
  let best: PoiHit | null = null;
  for (const f of features) {
    const p = f.properties;
    if (f.sourceLayer !== 'poi' || !p || typeof p.name !== 'string' || !p.name.trim()) continue;
    const rank = typeof p.rank === 'number' ? p.rank : 999;
    if (best && rank >= best.rank) continue;
    best = {
      name: p.name.trim(),
      class: typeof p.class === 'string' ? p.class : undefined,
      subclass: typeof p.subclass === 'string' ? p.subclass : undefined,
      brand: typeof p.brand === 'string' ? p.brand : undefined,
      rank,
      ...(f.geometry?.type === 'Point' ? { at: f.geometry.coordinates as [number, number] } : {}),
    };
  }
  return best;
}

const CLASS_LABELS: Record<string, string> = {
  shop: 'Commerce', restaurant: 'Restaurant', cafe: 'Café', fast_food: 'Fast-food', bar: 'Bar', pub: 'Pub',
  hotel: 'Hôtel', attraction: 'Attraction', museum: 'Musée', viewpoint: 'Belvédère', park: 'Parc',
  playground: 'Aire de jeux', hospital: 'Hôpital', pharmacy: 'Pharmacie', doctors: 'Médecin',
  school: 'École', university: 'Université', library: 'Bibliothèque', theatre: 'Théâtre', cinema: 'Cinéma',
  fuel: 'Station-service', parking: 'Parking', bank: 'Banque', marketplace: 'Marché',
};

const SUBCLASS_LABELS: Record<string, string> = {
  bakery: 'Boulangerie', supermarket: 'Supermarché', convenience: 'Supérette', butcher: 'Boucherie',
  greengrocer: 'Primeur', alcohol: 'Caviste', clothes: 'Vêtements', shoes: 'Chaussures',
  furniture: 'Meubles', electronics: 'Électronique', books: 'Librairie', beauty: 'Beauté',
  hairdresser: 'Coiffeur', chemist: 'Pharmacie', florist: 'Fleuriste', kiosk: 'Kiosque',
  department_store: 'Grand magasin', mall: 'Centre commercial', mobile_phone: 'Téléphonie',
};

/** Détail lisible : marque et type du lieu, en français quand c’est connu. */
export function poiDetail(poi: PoiHit): string | undefined {
  const label = (poi.subclass && SUBCLASS_LABELS[poi.subclass])
    || (poi.class && CLASS_LABELS[poi.class])
    || poi.subclass || poi.class;
  return [poi.brand, label].filter(Boolean).join(' · ') || undefined;
}
