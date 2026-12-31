/** Annonce vocale et lecteur d'écran. */
import { prefs } from '../prefs';

export function speak(text: string, cancel = true) {
  const live = document.getElementById('live');
  if (live) live.textContent = text;
  if (!prefs.voice || !('speechSynthesis' in window)) return;
  if (cancel) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR';
  speechSynthesis.speak(u);
}
