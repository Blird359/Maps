/** Lever et coucher du soleil, position du soleil (algorithme NOAA simplifié, précis à quelques minutes). */
const RAD = Math.PI / 180;
const julian = (date: Date) => date.getTime() / 86_400_000 + 2440587.5;

function solar(jd: number) {
  const n = jd - 2451545;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  // Équation du temps en degrés.
  const eot = ((((L - ra / RAD) % 360) + 540) % 360) - 180;
  return { dec, ra, eot, n };
}

/** null là où le soleil ne se couche pas (ou ne se lève pas) ce jour-là. */
export function sunTimes(date: Date, lat: number, lon: number): { sunrise: Date; sunset: Date } | null {
  const noonUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const { dec, eot } = solar(julian(new Date(noonUtc - lon * 240_000)));
  const cosH = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec));
  if (Math.abs(cosH) > 1) return null;
  const transit = noonUtc - (lon + eot) * 240_000;
  const half = (Math.acos(cosH) / RAD) * 240_000;
  return { sunrise: new Date(transit - half), sunset: new Date(transit + half) };
}

/** Azimut (degrés depuis le nord, sens horaire) et hauteur (degrés) du soleil. */
export function sunPosition(date: Date, lat: number, lon: number): { azimuth: number; altitude: number } {
  const { dec, ra, n } = solar(julian(date));
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  const H = (gmst + lon) * RAD - ra;
  const phi = lat * RAD;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const azimuth = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { azimuth: ((azimuth / RAD) + 360) % 360, altitude: altitude / RAD };
}
