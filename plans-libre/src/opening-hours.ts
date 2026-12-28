/** Lecture des horaires OSM courants. Renvoie null dès qu'une règle n'est pas comprise. */
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export type Week = [number, number][][]; // par jour (lundi = 0), intervalles en minutes

export function parseHours(value: string): Week | null {
  if (value.trim() === '24/7') return DAYS.map(() => [[0, 1440]]);
  const week: Week = DAYS.map(() => []);
  for (const rule of value.split(';').map((r) => r.trim()).filter(Boolean)) {
    if (/^PH\b|^SH\b/.test(rule)) continue;
    const m = /^(?:((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:[-,](?:Mo|Tu|We|Th|Fr|Sa|Su|PH))*)\s+)?(off|closed|[\d:,\s-]+\+?)$/.exec(rule);
    if (!m) return null;
    let days: number[] = [0, 1, 2, 3, 4, 5, 6];
    if (m[1]) {
      days = [];
      for (const part of m[1].split(',')) {
        const [a, b] = part.split('-');
        if (a === 'PH') continue;
        const from = DAYS.indexOf(a!), to = b ? DAYS.indexOf(b) : from;
        for (let d = from; ; d = (d + 1) % 7) { days.push(d); if (d === to) break; }
      }
    }
    const spans: [number, number][] = [];
    if (m[2] !== 'off' && m[2] !== 'closed') {
      for (const span of m[2]!.split(',')) {
        const t = /^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\+?\s*$/.exec(span);
        if (!t) return null;
        const start = +t[1]! * 60 + +t[2]!;
        let end = +t[3]! * 60 + +t[4]!;
        if (end <= start) end += 1440;
        spans.push([start, end]);
      }
    }
    for (const d of days) week[d] = spans;
  }
  return week;
}

const hm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export const dayLine = (spans: [number, number][]) => spans.length ? spans.map(([a, b]) => `${hm(a)} – ${hm(b)}`).join(', ') : 'Fermé';

export function openState(value: string | undefined, now = new Date()): { open: boolean; label: string } | null {
  const week = value ? parseHours(value) : null;
  if (!week) return null;
  const day = (now.getDay() + 6) % 7;
  const min = now.getHours() * 60 + now.getMinutes();
  const current = week[day]!.find(([a, b]) => min >= a && min < b)
    ?? week[(day + 6) % 7]!.find(([, b]) => min + 1440 < b)?.map((x) => x - 1440);
  if (current) {
    const end = current[1]!;
    if (value!.trim() === '24/7') return { open: true, label: 'Ouvert 24 h/24' };
    return { open: true, label: `Ouvert · ferme à ${hm(end)}` };
  }
  for (let i = 0; i < 8; i++) {
    const d = (day + i) % 7;
    const next = week[d]!.find(([a]) => i > 0 || a > min);
    if (next) return { open: false, label: `Fermé · ouvre ${i === 0 ? '' : i === 1 ? 'demain ' : `${DAY_NAMES[d]!.toLowerCase()} `}à ${hm(next[0])}` };
  }
  return { open: false, label: 'Fermé' };
}
