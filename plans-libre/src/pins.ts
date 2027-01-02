/** Épingles en relief (tête brillante, aiguille en métal, ombre au sol), dessinées sur place. */

/** Taille logique de l'image, en pixels CSS ; la pointe est à `PIN_FOOT` pixels du bas. */
export const PIN_WIDTH = 40;
export const PIN_HEIGHT = 50;
export const PIN_FOOT = 5;
const HEAD_Y = 15;
const HEAD_R = 12;
/** Hauteur du centre de la tête au-dessus de la pointe. */
export const PIN_HEAD = PIN_HEIGHT - PIN_FOOT - HEAD_Y;

/** Mélange une couleur #rrggbb avec du blanc (amount > 0) ou du noir (amount < 0). */
export function shade(color: string, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const k = Math.min(1, Math.abs(amount));
  const n = parseInt(color.slice(1), 16);
  const mix = (v: number) => Math.round(v + (target - v) * k).toString(16).padStart(2, '0');
  return `#${mix(n >> 16)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}

export function pinCanvas(color: string, glyph = '', scale = 2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PIN_WIDTH * scale;
  canvas.height = PIN_HEIGHT * scale;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.scale(scale, scale);
  const x = PIN_WIDTH / 2;
  const tip = PIN_HEIGHT - PIN_FOOT;

  // Ombre portée : couchée vers la droite, comme une lumière venant d'en haut à gauche.
  const ground = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    g.fillStyle = `rgba(0,0,0,${alpha})`;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, -0.25, 0, 2 * Math.PI);
    g.fill();
  };
  ground(x + 6, tip - 1.5, 9, 3.2, 0.14);
  ground(x + 1, tip, 3.5, 1.6, 0.3);

  // Aiguille métallique.
  const metal = g.createLinearGradient(x - 2, 0, x + 2, 0);
  metal.addColorStop(0, '#8d949c');
  metal.addColorStop(0.45, '#f4f6f8');
  metal.addColorStop(1, '#5f666e');
  g.fillStyle = metal;
  g.beginPath();
  g.moveTo(x - 2, HEAD_Y + HEAD_R - 2);
  g.lineTo(x + 2, HEAD_Y + HEAD_R - 2);
  g.lineTo(x + 0.4, tip);
  g.lineTo(x - 0.4, tip);
  g.fill();

  // Tête : une boule éclairée en haut à gauche.
  const ball = g.createRadialGradient(x - 4, HEAD_Y - 5, 1, x, HEAD_Y, HEAD_R + 2);
  ball.addColorStop(0, shade(color, 0.55));
  ball.addColorStop(0.45, color);
  ball.addColorStop(1, shade(color, -0.45));
  g.fillStyle = ball;
  g.beginPath();
  g.arc(x, HEAD_Y, HEAD_R, 0, 2 * Math.PI);
  g.fill();
  // Liseré clair : l'épingle reste lisible sur le satellite comme sur le fond sombre.
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.lineWidth = 1.5;
  g.stroke();

  // Reflet.
  g.fillStyle = 'rgba(255,255,255,.65)';
  g.beginPath();
  g.ellipse(x - 4.5, HEAD_Y - 6, 3.6, 2.2, -0.6, 0, 2 * Math.PI);
  g.fill();

  if (glyph) {
    g.fillStyle = '#fff';
    g.font = 'bold 13px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.45)';
    g.shadowBlur = 2;
    g.fillText(glyph, x, HEAD_Y + 1);
  }
  return canvas;
}

export function pinImage(color: string, glyph = '', scale = 2): ImageData | null {
  const canvas = pinCanvas(color, glyph, scale);
  return canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height) ?? null;
}

/** Options d'un `Marker` MapLibre : l'épingle, pointe posée sur la coordonnée. */
export function pinMarker(color: string, glyph = '') {
  const element = pinCanvas(color, glyph, 3);
  element.className = 'pin-3d';
  element.style.width = `${PIN_WIDTH * 1.15}px`;
  element.style.height = `${PIN_HEIGHT * 1.15}px`;
  return { element, anchor: 'bottom' as const, offset: [0, PIN_FOOT * 1.15] as [number, number] };
}
