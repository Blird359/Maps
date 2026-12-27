import { settings } from './dom';

export interface Preferences {
  animations: boolean;
  haptics: boolean;
  highAccuracy: boolean;
  smoothLocation: boolean;
  accuracyCircle: boolean;
  buildings3d: boolean;
}

const DEFAULTS: Preferences = {
  animations: true,
  haptics: true,
  highAccuracy: true,
  smoothLocation: true,
  accuracyCircle: true,
  buildings3d: true,
};

export function getPreferences(): Preferences {
  return { ...DEFAULTS, ...settings.get<Partial<Preferences>>('preferences', {}) };
}

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  const next = { ...getPreferences(), [key]: value };
  settings.set('preferences', next);
  window.dispatchEvent(new CustomEvent('plans:preferences', { detail: next }));
}

export function applyPreferences() {
  document.body.classList.toggle('reduce-motion', !getPreferences().animations);
}

export function motionDuration(duration: number) {
  return getPreferences().animations ? duration : 0;
}

export function haptic(pattern: number | number[] = 8) {
  if (getPreferences().haptics) navigator.vibrate?.(pattern);
}
