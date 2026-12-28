import { registerSW } from 'virtual:pwa-register';
import { $, settings, toast } from './dom';

interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const isIos = (ua = navigator.userAgent, touch = navigator.maxTouchPoints) =>
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);

let deferred: InstallPrompt | null = null;

export async function install() {
  if (deferred) {
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
  } else if (isIos()) $('ios-guide').hidden = false;
  else toast('Ouvrez le menu du navigateur puis « Installer l’application ».', 5000);
}

export function initPwa() {
  const update = registerSW({
    onNeedRefresh() {
      $('update').hidden = false;
      $('update-now').onclick = () => void update(true);
      $('update-later').onclick = () => ($('update').hidden = true);
    },
    onOfflineReady() { toast('Application disponible hors connexion.'); },
  });
  const online = () => ($('offline').hidden = navigator.onLine);
  addEventListener('online', online);
  addEventListener('offline', online);
  online();
  $('ios-guide-close').onclick = () => {
    $('ios-guide').hidden = true;
    settings.set('iosGuideSeen', true);
  };
  if (isStandalone()) return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPrompt; });
  if (isIos() && !settings.get('iosGuideSeen', false)) $('ios-guide').hidden = false;
}
