/** Icônes rondes colorées (dessinées sur place) pour les lieux de la carte et les résultats. */
import { CATEGORIES, GLYPHS } from './categories';
import { map, onStyle, applyLayers } from './map';
import { PALETTES } from './map-style';
import { prefs, resolveMapStyle } from './prefs';

function draw(color: string, glyph: string, size = 56): ImageData | null {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 3, 0, 7);
  g.fillStyle = color;
  g.shadowColor = '#0006';
  g.shadowBlur = 3;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 3;
  g.strokeStyle = '#fff';
  g.stroke();
  const s = size * 0.56 / 24;
  g.translate(size / 2 - 12 * s, size / 2 - 12 * s);
  g.scale(s, s);
  g.lineWidth = 2.2;
  g.lineCap = g.lineJoin = 'round';
  g.stroke(new Path2D(GLYPHS[glyph]!));
  return g.getImageData(0, 0, size, size);
}

function ensureImages() {
  for (const cat of CATEGORIES) {
    const img = draw(cat.color, cat.glyph);
    if (img && !map.hasImage(`cat-${cat.id}`)) map.addImage(`cat-${cat.id}`, img, { pixelRatio: 2 });
  }
  const other = draw('#78849a', 'dot', 40);
  if (other && !map.hasImage('cat-other')) map.addImage('cat-other', other, { pixelRatio: 2 });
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
    match.push('cat-other');
    map.addLayer({
      id: 'poi', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 14,
      layout: {
        'icon-image': match as never, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
        'text-field': ['step', ['zoom'], '', 15.5, ['coalesce', ['get', 'name:latin'], ['get', 'name']]],
        'text-font': ['Noto Sans Bold'], 'text-size': 11 * (prefs.labelScale === 'grand' ? 1.3 : prefs.labelScale === 'petit' ? 0.85 : 1),
        'text-anchor': 'top', 'text-offset': [0, 1.2], 'text-optional': true, 'text-max-width': 8,
      },
      paint: { 'text-color': p.poiText, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
    });
    applyLayers();
  });
}
