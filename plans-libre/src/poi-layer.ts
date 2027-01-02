/** Icônes rondes colorées (dessinées sur place) pour les lieux de la carte et les résultats. */
import { CATEGORIES, GLYPHS } from './categories';
import { map, onStyle, applyLayers, styleReady } from './map';
import { NAME, PALETTES } from './map-style';
import { prefs, resolveMapStyle } from './prefs';
import { POI_PADDING, poiFilter } from './map-rules/density';
import { PIN_FOOT, pinImage } from './pins';
import { hidePin } from './places';

function draw(color: string, glyph: string, size = 56, scale = 1): ImageData | null {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 3 * scale, 0, 7);
  g.fillStyle = color;
  g.shadowColor = '#0006';
  g.shadowBlur = 3 * scale;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 3 * scale;
  g.strokeStyle = '#fff';
  g.stroke();
  const s = size * 0.6 / 256;
  g.translate(size / 2 - 128 * s, size / 2 - 128 * s);
  g.scale(s, s);
  g.fillStyle = '#fff';
  g.fill(new Path2D(GLYPHS[glyph]!));
  return g.getImageData(0, 0, size, size);
}

function ensureImages() {
  for (const cat of CATEGORIES) {
    const img = draw(cat.color, cat.glyph);
    if (img && !map.hasImage(`cat-${cat.id}`)) map.addImage(`cat-${cat.id}`, img, { pixelRatio: 2 });
  }
  for (const [id, color] of [['stop-rail', '#1565c0'], ['stop-ferry', '#0277bd'], ['stop-tram', '#00838f'], ['stop-bus', '#00897b']] as const) {
    const img = draw(color, 'dot', id === 'stop-bus' ? 24 : 34);
    if (img && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 });
  }
  const other = draw('#78849a', 'dot', 40);
  if (other && !map.hasImage('cat-other')) map.addImage('cat-other', other, { pixelRatio: 2 });
}

// ---------- Densité et doublons ----------

let hidden: string[] = [];
export function applyPoiFilter() {
  if (styleReady() && map.getLayer('poi') && prefs.poi !== 'aucun') map.setFilter('poi', poiFilter(prefs.poi, hidden));
}
/** Lieux déjà montrés par une autre couche (monuments en photo). */
export function setHiddenPois(names: string[]) {
  if (names.join('\n') === hidden.join('\n')) return;
  hidden = names;
  applyPoiFilter();
}

// ---------- Lieu sélectionné : son icône grandit ----------

export interface Selection { lon: number; lat: number; name: string; category?: string; saved?: boolean }
let selected: Selection | null = null;
let frame = 0;

function removeSelection() {
  cancelAnimationFrame(frame);
  if (map.getLayer('selected')) map.removeLayer('selected');
  if (map.getSource('selected')) map.removeSource('selected');
}

function drawSelection(animate: boolean) {
  removeSelection();
  if (!selected) return;
  const cat = CATEGORIES.find((c) => c.id === selected!.category);
  const image = `sel-${cat?.id ?? (selected.saved ? 'saved' : 'other')}`;
  // Un lieu enregistré garde son épingle, en plus grand ; les autres grandissent sur place.
  const pin = !cat && !!selected.saved;
  const img = pin ? pinImage('#f59f00', '', 4) : draw(cat?.color ?? '#78849a', cat?.glyph ?? 'dot', 112, 2);
  if (img && !map.hasImage(image)) map.addImage(image, img, { pixelRatio: 2 });
  // L'image de l'épingle est deux fois plus grande que nature.
  const anchor = pin ? { 'icon-anchor': 'bottom' as const, 'icon-offset': [0, PIN_FOOT * 2] as [number, number] } : {};
  const p = PALETTES[resolveMapStyle()];
  map.addSource('selected', { type: 'geojson', data: { type: 'Feature', properties: { name: selected.name },
    geometry: { type: 'Point', coordinates: [selected.lon, selected.lat] } } });
  // Au-dessus de tout : la collision masque la petite icône et son nom en dessous.
  map.addLayer({ id: 'selected', type: 'symbol', source: 'selected',
    layout: { ...anchor, 'icon-image': image, 'icon-size': animate ? 0.5 : 1, 'icon-allow-overlap': true, 'text-allow-overlap': true,
      'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, pin ? 0.6 : 2.3], 'text-max-width': 10 },
    paint: { 'text-color': p.poiText, 'text-halo-color': p.halo, 'text-halo-width': 2 } });
  if (!animate) return;
  const start = performance.now();
  const grow = (now: number) => {
    if (!map.getLayer('selected')) return;
    const t = Math.min(1, Math.max(0, (now - start) / 260));
    const back = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // léger rebond
    map.setLayoutProperty('selected', 'icon-size', 0.5 + 0.5 * back);
    if (t < 1) frame = requestAnimationFrame(grow);
  };
  frame = requestAnimationFrame(grow);
}

export function selectPlace(place: Selection | null) {
  selected = place;
  hidePin(place?.saved && !place.category ? [place.lon, place.lat] : null);
  if (styleReady()) drawSelection(!!place && prefs.animations);
}

export function initPoiLayer() {
  onStyle(() => {
    ensureImages();
    const p = PALETTES[resolveMapStyle()];
    const match: unknown[] = ['case'];
    for (const cat of CATEGORIES) {
      for (const [, value] of cat.tags) {
        match.push(['any', ['==', ['get', 'subclass'], value], ['==', ['get', 'class'], value]], `cat-${cat.id}`);
      }
    }
    // Les lieux sans catégorie (points gris) n'apparaissent que de très près, et jamais les arrêts de bus.
    const other = [...match, ''];
    match.push('cat-other');
    const known = ['!=', other, ''];
    const name = NAME;
    map.addLayer({
      id: 'poi', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 14,
      layout: {
        'icon-image': ['step', ['zoom'], other, 18, match] as never, 'icon-padding': POI_PADDING, 'icon-size': 0.8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
        'text-field': ['step', ['zoom'], '', 16, ['case', known, name, ''], 18, name] as never,
        'text-font': ['Noto Sans Regular'], 'text-size': 11 * (prefs.labelScale === 'grand' ? 1.3 : prefs.labelScale === 'petit' ? 0.85 : 1),
        'text-anchor': 'top', 'text-offset': [0, 1.2], 'text-optional': true, 'text-max-width': 8,
      },
      paint: { 'text-color': p.poiText, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
    });
    applyLayers();
    applyPoiFilter();
    queueMicrotask(() => drawSelection(false)); // après les autres couches ajoutées au changement de style
  });
}
