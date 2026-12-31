/** Sortie sportive : suivi d'un sentier ou d'un GPX (ou sortie libre), chiffres en grand, alerte d'écart. */
import { el, mount } from '../fw/dom';
import { onCleanup } from '../fw/signal';
import { map } from '../map';
import { follow, followMode, keepAwake, lastFix, onFix, onModeChange, startWatching, type Fix } from '../location';
import { createOffTrack, locate } from '../hike/follow';
import { chrono, createSession, paceLabel } from '../hike/session';
import { climb, resample } from '../hike/stats';
import { elevations } from '../hike/dem';
import { sunTimes } from '../hike/sun';
import { saveTrip } from '../daily/trips';
import { createPath } from '../path';
import { buildManeuvers } from '../offline-route';
import { maneuverIcon, maneuverIconSvg } from '../maneuver';
import { formatDistance } from '../routing';
import { prefs, setPref } from '../prefs';
import type { LngLat } from '../geo';
import { actions, button, modal, facts, note, row } from './ui';
import { go, router } from './nav';
import { toast } from '../dom';
import { haptic } from '../haptics';
import { drawTrail, fitTrail } from './trail-map';
import { showSafety, shareText } from './safety';
import { clock, etaMessage } from './trip';
import { speak } from './voice';

let audio: AudioContext | null = null;
/** Deux bips. Le contexte audio est créé pendant un geste (obligatoire sur iPhone). */
function beep() {
  if (!prefs.alertSound || !audio) return;
  for (const at of [0, 0.35]) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain).connect(audio.destination);
    osc.start(audio.currentTime + at);
    osc.stop(audio.currentTime + at + 0.2);
  }
}
function say(text: string) {
  speak(text, false);
}

let onPosition: ((f: Fix) => void) | null = null;

/** Virages francs du tracé, à annoncer : les petites sinuosités d'un sentier n'en sont pas. */
export function bends(line: LngLat[]) {
  const path = createPath(line);
  return buildManeuvers(line, 0).filter((m) => m.type === 10 && !m.instruction.includes('légèrement'))
    .map((m) => ({ at: path.at[m.index]!, text: m.instruction }));
}

export function followTrail(name: string, lines: LngLat[][]) {
  go({ name: 'session', view: () => {
  if (prefs.alertSound && 'AudioContext' in window) { audio ??= new AudioContext(); void audio.resume(); }
  const session = createSession();
  const offTrack = createOffTrack();
  const free = !lines.length;
  let flat = lines.flat();
  let path = free ? null : createPath(flat);
  let turns = free ? [] : bends(flat);
  let profile: { at: number; ele: number }[] = [];
  let state: { off: number; along: number } | null = null;
  let first: number | null = null;
  let reversed = false;
  let alert = false;
  let full = false;
  let ele: number | null = null;
  let announced = -1;

  const loadProfile = async () => {
    if (!path) return;
    const points = resample(flat, 60, 300);
    const eles = await elevations(points.map((p) => p.at)).catch(() => []);
    profile = eles.length && eles.every((e) => e !== null) ? points.map((p, i) => ({ at: p.d, ele: eles[i]! })) : [];
    render();
  };
  const reverse = () => {
    if (!path) return;
    reversed = true;
    flat = flat.slice().reverse();
    path = createPath(flat);
    turns = bends(flat);
    state = null;
    first = null;
    announced = -1;
    if (lastFix) locateOn(lastFix);
    void loadProfile();
  };

  const locateOn = (fix: Fix) => {
    if (!path) return;
    const p: LngLat = [fix.lon, fix.lat];
    const off = locate(lines, p).off;
    const along = path.project(p, state?.along).s;
    state = { off, along };
    if (off < 40) first ??= along;
    // On recule nettement le long du tracé : on le parcourt à l'envers.
    if (!reversed && first !== null && off < 40 && along < first - 120) reverse();
  };

  const left = () => (path && state ? Math.max(0, path.total - state.along) : null);
  const climbLeft = () => {
    const along = state?.along ?? 0;
    const rest = profile.filter((p) => p.at >= along).map((p) => p.ele);
    return rest.length > 1 ? climb(rest) ?? { up: 0, down: 0 } : null;
  };
  const eta = () => {
    const d = left(), c = climbLeft();
    return d === null ? null : session.remaining(d, c?.up ?? 0, c?.down ?? 0);
  };
  const nextTurn = () => {
    if (!state || alert) return null;
    const turn = turns.find((t) => t.at > state!.along + 5);
    return turn && turn.at - state.along < 120 ? { text: turn.text, at: turn.at, in: turn.at - state.along } : null;
  };

  const metric = (label: string, value: string): [string, string] => [label, value];
  const miles = prefs.units === 'mi';
  const figures = () => {
    const c = climbLeft(), d = left(), seconds = eta();
    return [
      metric('en mouvement', chrono(session.moving)),
      metric('faits', formatDistance(session.meters, prefs.units)),
      metric(miles ? 'allure /mi' : 'allure /km', paceLabel(session.pace(), miles)),
      metric('montée', `${Math.round(session.up)} m`),
      ...(d === null ? [metric('altitude', ele === null ? '–' : `${ele} m`)] : [
        metric('restants', formatDistance(d, prefs.units)),
        metric('à monter', c ? `${c.up} m` : '–'),
        metric('arrivée vers', seconds === null ? '–' : clock(new Date(Date.now() + seconds * 1000))),
        metric('altitude', ele === null ? '–' : `${ele} m`),
      ]),
    ];
  };

  /** Profil du tracé avec la position. */
  const chart = () => {
    if (profile.length < 2) return null;
    const min = Math.min(...profile.map((p) => p.ele)), span = Math.max(50, Math.max(...profile.map((p) => p.ele)) - min);
    const total = profile[profile.length - 1]!.at || 1;
    const x = (d: number) => ((d / total) * 300).toFixed(1), y = (e: number) => (46 - ((e - min) / span) * 42).toFixed(1);
    const d = profile.map((p) => `${x(p.at)},${y(p.ele)}`).join(' L');
    const box = el('div', { class: 'mini-profile' });
    // Seuls des nombres calculés sont insérés ici.
    box.innerHTML = `<svg viewBox="0 0 300 48" preserveAspectRatio="none" role="img" aria-label="Profil et position"><path class="area" d="M${d} L300,48 L0,48 Z"/>` +
      `<path class="line" d="M${x(state?.along ?? 0)},0 V48"/></svg>`;
    return box;
  };

  const top = el('div', { class: 'maneuver' });
  const bottom = el('div', { class: 'sport' });
  const eco = el('div', { class: 'eco', hidden: true });

  const render = () => {
    const turn = nextTurn();
    const title = !lastFix ? 'Recherche de votre position…' : alert && state ? `Hors du tracé : à ${formatDistance(state.off, prefs.units)}`
      : session.paused ? 'En pause' : turn ? `${turn.text} dans ${formatDistance(turn.in, prefs.units)}` : name;
    const sun = lastFix ? sunTimes(new Date(), lastFix.lat, lastFix.lon) : null;
    const seconds = eta();
    const late = sun && seconds !== null && Date.now() + seconds * 1000 > sun.sunset.getTime();
    top.classList.toggle('warn', alert);
    const glyph = turn ? el('span', { class: 'maneuver-icon' }) : null;
    if (glyph && turn) glyph.innerHTML = maneuverIconSvg(maneuverIcon(turn.text));
    mount(top, glyph, el('div', null,
      el('b', { role: alert ? 'alert' : 'status' }, title),
      el('span', null, [late ? 'Arrivée après le coucher du soleil' : sun ? `coucher du soleil ${clock(sun.sunset)}` : null,
        lastFix ? `GPS ±${Math.round(lastFix.accuracy)} m` : null].filter(Boolean).join(' · '))));
    const controls = () => actions(
      button(session.paused ? 'Reprendre' : 'Pause', () => { session.pause(!session.paused); render(); }, { kind: session.paused ? 'primary' : 'plain' }),
      button(full ? 'Carte' : 'Grand écran', () => { full = !full; render(); }),
      button('SOS', showSafety, { props: { 'aria-label': 'Sécurité et coordonnées' } }),
      button('Options', options),
      button('Terminer', finish, { kind: 'danger' }));
    mount(bottom, facts(figures().slice(0, free ? 4 : 6)), chart(), controls());
    eco.hidden = !full;
    eco.classList.toggle('warn', alert);
    mount(eco, full ? [
      el('p', null, `${title} · ${clock(new Date())}`),
      facts(figures()),
      session.splits.length ? el('p', null, session.splits.slice(-3).map((s) => `km ${s.km} : ${chrono(s.seconds)}`).join(' · ')) : null,
      controls(),
    ] : null);
  };

  const options = () => {
    const seconds = eta(), d = left();
    const box = modal('Options de la sortie',
      d !== null && seconds !== null ? row('share', 'Envoyer l’heure d’arrivée', null, () => void shareText(etaMessage('la fin du sentier', seconds, d))) : null,
      path ? row('swap', 'Sens inverse', null, () => { box.close(); reverse(); render(); }) : null,
      row('route', 'Voir tout le tracé', null, () => { box.close(); follow('off'); fitTrail(lines.length ? lines : [session.points]); }),
      row(prefs.voice ? 'mute' : 'volume', prefs.voice ? 'Couper la voix' : 'Activer la voix', null, () => { box.close(); setPref('voice', !prefs.voice); if (!prefs.voice) speechSynthesis?.cancel(); }),
      session.splits.map((s) => note(`Kilomètre ${s.km} : ${chrono(s.seconds)} · montée ${s.up} m`)));
  };

  const finish = () => {
    const done = { meters: session.meters, moving: session.moving, up: Math.round(session.up), splits: session.splits.slice() };
    let saved = false;
    if (session.points.length > 1) {
      const end = Date.now();
      saved = saveTrip({ id: crypto.randomUUID(), start: startedAt, end, points: session.points.map(([a, b]) => [+a.toFixed(6), +b.toFixed(6)]) });
    }
    router.home();
    if (done.meters >= 50) {
      const summary = `${formatDistance(done.meters, prefs.units)} en ${chrono(done.moving)}, montée ${done.up} m`;
      modal('Sortie terminée',
        note(`${summary}. Allure moyenne ${paceLabel((done.moving * 1000) / done.meters, miles)} ${miles ? '/mi' : '/km'}.`),
        done.splits.map((s) => note(`Kilomètre ${s.km} : ${chrono(s.seconds)} · montée ${s.up} m`)),
        note(saved ? 'Enregistrée dans le carnet.' : 'Non enregistrée : stockage plein.'),
        button('Partager', () => void shareText(`Ma sortie « ${name} » : ${summary}.`), { icon: 'share', kind: 'primary', wide: true }));
    }
  };

  const startedAt = Date.now();
  let queue = Promise.resolve();
  const update = (fix: Fix) => {
    locateOn(fix);
    if (path && state) {
      const r = offTrack(state.off, fix.accuracy);
      alert = r.alert;
      if (r.entered) { haptic('warn'); navigator.vibrate?.([300, 150, 300]); beep(); }
      const turn = nextTurn();
      if (turn && turn.in < 35 && turn.at !== announced) { announced = turn.at; say(turn.text); navigator.vibrate?.(200); }
    }
    render();
    // Une position après l'autre : le relief peut mettre un moment à arriver.
    queue = queue.then(async () => {
      const [e] = await elevations([[fix.lon, fix.lat]]).catch(() => [null]);
      ele = e ?? ele;
      const split = session.add(fix, e ?? null);
      if (split) {
        say(`Kilomètre ${split.km}, en ${Math.floor(split.seconds / 60)} minutes ${Math.round(split.seconds % 60)}.`);
        navigator.vibrate?.([150, 100, 150]);
        toast(`Kilomètre ${split.km} : ${chrono(split.seconds)}`);
      }
      if (onPosition === update) render();
    });
  };

  onPosition = update;
  // La carte déplacée à la main : un bouton pour revenir sur soi.
  const recenter = el('button', { type: 'button', class: 'button primary', hidden: true, onclick: () => follow('follow') }, 'Recentrer');
  onMode = () => { recenter.hidden = followMode() !== 'off'; };
  drawTrail(lines);
  render();
  const timer = window.setInterval(render, 5000);
  onCleanup(() => {
    onPosition = onMode = null;
    clearInterval(timer);
    drawTrail([]);
    if (followMode() !== 'off') follow('off');
    void keepAwake('rando', false);
  });
  // Après l'affichage de l'écran : les marges de la carte sont alors connues.
  queueMicrotask(() => {
    if (lastFix) { follow('follow'); map.jumpTo({ zoom: 16 }); update(lastFix); }
    else { if (lines.length) fitTrail(lines); startWatching(); follow('follow'); }
  });
  void loadProfile();
  void keepAwake('rando', true);
  return { top, bottom: [recenter, bottom], overlay: eco };
  } });
}

// Un seul abonnement : `onFix` et `onModeChange` ne se désabonnent pas.
let onMode: (() => void) | null = null;
export function initSession() {
  onFix((f) => onPosition?.(f));
  onModeChange(() => onMode?.());
}
