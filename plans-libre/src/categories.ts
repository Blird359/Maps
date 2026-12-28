/** Catégories de recherche, traduites en filtres OpenStreetMap. */
export interface Category { id: string; label: string; color: string; glyph: string; tags: [string, string][]; words: string[] }

const c = (id: string, label: string, color: string, glyph: string, tags: string, words = ''): Category => ({
  id, label, color, glyph,
  tags: tags.split(' ').map((t) => t.split('=') as [string, string]),
  words: [label, ...words.split(',')].filter(Boolean),
});

export const GLYPHS: Record<string, string> = {
  food: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 21V3c-2 1-3 4-3 7s1 4 3 4',
  cafe: 'M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2M4 21h14',
  bar: 'M5 4h14l-7 8zM12 12v8M8 20h8',
  bread: 'M5 9a4 4 0 0 1 4-4h6a4 4 0 0 1 2 7.5V19H7v-6.5A4 4 0 0 1 5 9zM10 9v3M14 9v3',
  cart: 'M3 4h3l2 11h10l3-8H7M9 20h.01M17 20h.01',
  parking: 'M8 20V4h5a5 5 0 0 1 0 10H8',
  fuel: 'M5 21V4h9v17M3 21h13M8 8h3M14 10h3v7a2 2 0 0 0 3 0V8l-3-3',
  charge: 'M13 2 5 13h6l-1 9 8-12h-6z',
  bed: 'M3 19V5M3 15h18v4M21 15v-4a3 3 0 0 0-3-3h-7v7M7 11h.01',
  shoe: 'M3 17v-7l5 1 3 3 8 2a2 2 0 0 1 2 2v1H3zM8 11l2-2M11 14l2-2',
  shirt: 'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  cash: 'M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  tree: 'M12 3 6 12h3l-4 5h14l-4-5h3zM12 17v4',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 8l12 10M8 16 20 6',
  wc: 'M8 4h.01M16 4h.01M8 8v13M5 9h6l1 6H4zM16 8v13M13 9h6v6h-6z',
  bag: 'M5 8h14l1 13H4zM9 10V6a3 3 0 0 1 6 0v4',
  drop: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  bench: 'M4 11h16M4 15h16M6 11V6h12v5M6 15v5M18 15v5',
  heart: 'M12 20C4 14 3 10 5 7s5-2 7 1c2-3 5-4 7-1s1 7-7 13zM12 9v5M9.5 11.5h5',
  hut: 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6',
  dot: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
};

export const CATEGORIES: Category[] = [
  c('restaurant', 'Restaurants', '#e8710a', 'food', 'amenity=restaurant', 'resto,manger,pizzeria,pizza,sushi'),
  c('cafe', 'Cafés', '#a5673f', 'cafe', 'amenity=cafe', 'café,coffee'),
  c('courses', 'Courses', '#1a73e8', 'cart', 'shop=supermarket shop=convenience shop=greengrocer', 'supermarché,supérette,épicerie'),
  c('parking', 'Parkings', '#4659c7', 'parking', 'amenity=parking', 'parking,stationnement,se garer'),
  c('carburant', 'Essence', '#5f6b7a', 'fuel', 'amenity=fuel', 'station-service,station service,gazole,carburant'),
  c('hotel', 'Hôtels', '#c2417a', 'bed', 'tourism=hotel tourism=guest_house tourism=hostel', 'hébergement,dormir,auberge'),
  c('chaussures', 'Chaussures', '#7b52c4', 'shoe', 'shop=shoes', 'chaussure,basket,baskets,sneakers'),
  c('vetements', 'Vêtements', '#7b52c4', 'shirt', 'shop=clothes shop=boutique', 'vêtement,habits,mode'),
  c('pharmacie', 'Pharmacies', '#1e8e3e', 'cross', 'amenity=pharmacy', 'pharmacie'),
  c('boulangerie', 'Boulangeries', '#c98a10', 'bread', 'shop=bakery', 'boulangerie,pain,pâtisserie'),
  c('fastfood', 'Fast-food', '#d93025', 'food', 'amenity=fast_food', 'burger,kebab,fastfood'),
  c('bar', 'Bars', '#8e3ab8', 'bar', 'amenity=bar amenity=pub', 'bar,pub,bière'),
  c('banque', 'Distributeurs', '#2b7a78', 'cash', 'amenity=atm amenity=bank', 'banque,dab,distributeur,retrait'),
  c('recharge', 'Bornes de recharge', '#0b8a5a', 'charge', 'amenity=charging_station', 'borne,recharge,électrique'),
  c('hopital', 'Hôpitaux', '#c5221f', 'cross', 'amenity=hospital amenity=clinic amenity=doctors', 'hôpital,médecin,urgences,clinique'),
  c('visiter', 'À visiter', '#00897b', 'eye', 'tourism=attraction tourism=museum tourism=viewpoint', 'musée,monument,attraction,tourisme'),
  c('parc', 'Parcs', '#2e7d32', 'tree', 'leisure=park leisure=playground', 'jardin,parc,aire de jeux'),
  c('coiffeur', 'Coiffeurs', '#b0466b', 'scissors', 'shop=hairdresser', 'coiffeur,coiffure,barbier'),
  c('toilettes', 'Toilettes', '#3b7ea1', 'wc', 'amenity=toilets', 'wc,toilettes'),
  c('eau', 'Fontaines', '#0277bd', 'drop', 'amenity=drinking_water', 'eau,eau potable,point d’eau,boire'),
  c('banc', 'Bancs', '#6d4c41', 'bench', 'amenity=bench', 'banc,s’asseoir'),
  c('defibrillateur', 'Défibrillateurs', '#c62828', 'heart', 'emergency=defibrillator', 'défibrillateur,dae'),
  c('refuge', 'Refuges', '#558b2f', 'hut', 'tourism=alpine_hut tourism=wilderness_hut', 'refuge,cabane'),
  c('boutiques', 'Boutiques', '#1967d2', 'bag', 'shop=mall shop=department_store', 'centre commercial,magasin,shopping'),
];

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/s\b/g, '').replace(/\s+/g, ' ').trim();

/** Catégories dont un mot-clé commence par la saisie (« chauss » → Chaussures). */
export function matchCategories(query: string): Category[] {
  const q = norm(query);
  if (q.length < 3) return [];
  return CATEGORIES.filter((cat) => cat.words.some((w) => norm(w).startsWith(q)));
}
export const exactCategory = (query: string) => CATEGORIES.find((cat) => cat.words.some((w) => norm(w) === norm(query)));

/** Catégorie d'un lieu d'après ses étiquettes OSM. */
export const categoryOf = (tags: Record<string, string | undefined>) =>
  CATEGORIES.find((cat) => cat.tags.some(([k, v]) => tags[k] === v));
