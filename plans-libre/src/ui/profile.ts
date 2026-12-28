/** Profil d'altitude en SVG. Les distances sont en mètres. */
import { h } from '../dom';
import type { Sample } from '../hike/stats';

export function profilePath(samples: Sample[], width = 300, height = 90) {
  const pts = samples.filter((s): s is Sample & { ele: number } => s.ele !== null);
  if (pts.length < 2) return null;
  const min = Math.min(...pts.map((p) => p.ele)), max = Math.max(...pts.map((p) => p.ele));
  const total = pts[pts.length - 1]!.d || 1, span = Math.max(50, max - min);
  const line = pts.map((p) => `${((p.d / total) * width).toFixed(1)},${(height - 4 - ((p.ele - min) / span) * (height - 8)).toFixed(1)}`).join(' L');
  return { d: `M${line}`, min, max };
}

export function profileChart(samples: Sample[]) {
  const p = profilePath(samples);
  if (!p) return h('p', { className: 'muted pad', textContent: 'Profil d’altitude : inconnu (relief indisponible).' });
  const box = h('figure', { className: 'profile' });
  // Seuls des nombres calculés sont insérés ici.
  box.innerHTML = `<svg viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="Profil d’altitude, de ${p.min} à ${p.max} mètres">
    <path class="area" d="${p.d} L300,90 L0,90 Z"/><path class="line" d="${p.d}"/></svg>`;
  box.append(h('figcaption', { className: 'muted', textContent: `Altitude : ${p.min} m à ${p.max} m` }));
  return box;
}
