/** Soleil ou ombre : ombres au sol des bâtiments connus de la carte, à l'heure choisie. */
import { fromMeters, toMeters, type LngLat } from '../geo';

const cross = (o: number[], a: number[], b: number[]) => (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!);

export function hull(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Enveloppe de l'emprise et de sa copie décalée à l'opposé du soleil. null quand le soleil est couché. */
export function shadowRing(ring: LngLat[], height: number, sun: { azimuth: number; altitude: number }): LngLat[] | null {
  if (sun.altitude <= 0 || height <= 0 || ring.length < 3) return null;
  const length = Math.min(300, height / Math.tan((sun.altitude * Math.PI) / 180));
  const away = ((sun.azimuth + 180) * Math.PI) / 180;
  const o = ring[0]!;
  const base = ring.map((p) => toMeters(o, p));
  const moved = base.map(([x, y]): [number, number] => [x + length * Math.sin(away), y + length * Math.cos(away)]);
  const out = hull([...base, ...moved]).map((p) => fromMeters(o, p));
  return [...out, out[0]!];
}
