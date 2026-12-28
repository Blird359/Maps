/** Retour tactile : Vibration API (Android) ; sur iPhone, bascule d'un interrupteur caché (iOS ≤ 26.4). */
import { prefs } from '../prefs';

let label: HTMLLabelElement | null = null;
export function haptic(kind: 'tap' | 'snap' | 'success' | 'warn' = 'tap') {
  if (!prefs.haptics) return;
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(kind === 'tap' ? 8 : kind === 'snap' ? 12 : kind === 'success' ? [12, 60, 18] : [30, 60, 30]);
    return;
  }
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) return;
  if (!label) {
    label = document.createElement('label');
    label.className = 'haptic-proxy';
    label.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.tabIndex = -1;
    input.setAttribute('switch', '');
    label.append(input);
    document.body.append(label);
  }
  label.click();
}
