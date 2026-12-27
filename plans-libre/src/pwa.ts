import { registerSW } from 'virtual:pwa-register';
import { $, settings, toast } from './dom';

interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const isIos = (ua = navigator.userAgent, touch = navigator.maxTouchPoints) =>
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);

export function initPwa() {
  const update = registerSW({
    onNeedRefresh() {
      $('update').hidden = false;
      $('update-now').onclick = () => void update(true);
      $('update-later').onclick = () => ($('update').hidden = true);
    },
    onOfflineReady() { toast('Interface disponible hors connexion.'); },
  });

  const online = () => ($('offline').hidden = navigator.onLine);
  addEventListener('online', online);
  addEventListener('offline', online);
  online();

  if (isStandalone()) return;

  let deferred: InstallPrompt | null = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    $('install').hidden = false;
  });
  addEventListener('appinstalled', () => { $('install').hidden = true; });
  $('install').onclick = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    $('install').hidden = true;
  };

  if (isIos() && !settings.get('iosGuideSeen', false)) $('ios-guide').hidden = false;
  $('ios-guide-close').onclick = () => {
    $('ios-guide').hidden = true;
    settings.set('iosGuideSeen', true);
  };
}
