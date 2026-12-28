/** Suivi d'un sentier ou d'un GPX, avec alerte d'écart. */
import { $, h } from '../dom';
import { map } from '../map';
import { follow, followMode, keepAwake, lastFix, onFix, startWatching, type Fix } from '../location';
import { createOffTrack, locate } from '../hike/follow';
import { sunTimes } from '../hike/sun';
import { formatDistance } from '../routing';
import { prefs } from '../prefs';
import type { LngLat } from '../geo';
import { button } from './kit';
import { closeSheet } from './sheet';
import { push, reset } from './nav-stack';
import { haptic } from './haptics';
import { drawTrail, fitTrail } from './trail-map';
import { showSafety } from './safety';

export const clock = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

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

let onPosition: ((f: Fix) => void) | null = null;

export function followTrail(name: string, lines: LngLat[][]) {
  if (prefs.alertSound && 'AudioContext' in window) { audio ??= new AudioContext(); void audio.resume(); }
  const track = createOffTrack();
  let state: ReturnType<typeof locate> | null = null;
  let alert = false;
  let eco = false;

  const render = () => {
    const guide = $('guide');
    guide.classList.toggle('warn', alert);
    const title = !state ? 'Recherche de votre position…' : alert ? `Hors du tracé : à ${formatDistance(state.off, prefs.units)}` : name;
    guide.replaceChildren(h('div', {},
      h('div', { className: 'dist', textContent: state ? `${formatDistance(state.remaining, prefs.units)} restants` : '' }),
      h('div', { className: 'instr', role: alert ? 'alert' : 'status', textContent: title })));
    const sun = lastFix ? sunTimes(new Date(), lastFix.lat, lastFix.lon) : null;
    $('guide-bottom').replaceChildren(h('div', { className: 'rando' },
      h('div', { className: 'eta' },
        h('b', { textContent: state ? `${formatDistance(state.along, prefs.units)} faits` : '—' }),
        h('span', { className: 'muted', textContent: [lastFix ? `GPS ±${Math.round(lastFix.accuracy)} m` : null, sun ? `coucher du soleil ${clock(sun.sunset)}` : null].filter(Boolean).join(' · ') })),
      button('Sombre', () => { eco = !eco; haptic('tap'); render(); }, { aria: 'Affichage sombre et économe' }),
      button('SOS', showSafety, { aria: 'Sécurité et coordonnées' }),
      button('Arrêter', () => void reset(), { kind: 'danger' })));
    const veil = $('eco');
    veil.hidden = !eco;
    veil.classList.toggle('warn', alert);
    veil.replaceChildren(
      h('b', { textContent: state ? formatDistance(state.remaining, prefs.units) : '…' }),
      h('span', { textContent: alert ? title : 'restants' }),
      h('span', { textContent: clock(new Date()) }),
      h('small', { textContent: 'Touchez pour revenir à la carte.' }));
  };

  const update = (fix: Fix) => {
    state = locate(lines, [fix.lon, fix.lat]);
    const r = track(state.off, fix.accuracy);
    alert = r.alert;
    if (r.entered) { haptic('warn'); navigator.vibrate?.([300, 150, 300]); beep(); }
    render();
  };

  push({
    name: 'guidance',
    show: () => {
      onPosition = update;
      closeSheet();
      drawTrail(lines);
      $('guide').hidden = false;
      $('guide-bottom').hidden = false;
      $('eco').onclick = () => { eco = false; render(); };
      render();
      if (lastFix) { follow('follow'); map.jumpTo({ zoom: 16 }); update(lastFix); } else { fitTrail(lines); startWatching(); follow('follow'); }
      void keepAwake('rando', true);
    },
    hide: () => {
      onPosition = null;
      $('guide').hidden = $('guide-bottom').hidden = $('eco').hidden = $('recenter').hidden = true;
      $('guide').classList.remove('warn');
      drawTrail([]);
      if (followMode() !== 'off') follow('off');
      void keepAwake('rando', false);
    },
  });
}

export const initFollow = () => onFix((f) => onPosition?.(f));
