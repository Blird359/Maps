import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: {
  __WB_MANIFEST: (string | { url: string; revision: string | null })[];
  skipWaiting(): Promise<void>;
  addEventListener(type: 'message', fn: (e: { data?: { type?: string } }) => void): void;
  location: Location;
};

self.addEventListener('message', (e) => { if (e.data?.type === 'SKIP_WAITING') void self.skipWaiting(); });
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/\/(old|next)\.html/] }));

const OFFLINE = 'plans-offline';
const offline = async (key: string) => (await caches.open(OFFLINE)).match(key);
const bounded = (cacheName: string, maxEntries: number) => new CacheFirst({
  cacheName,
  plugins: [
    new CacheableResponsePlugin({ statuses: [200] }),
    new ExpirationPlugin({ maxEntries, maxAgeSeconds: 7 * 24 * 3600, purgeOnQuotaError: true }),
  ],
});

// Tuiles : réseau/cache courant d'abord, zone téléchargée en secours (même après une mise à jour des données).
const ofm = bounded('ofm', 800);
registerRoute(/^https:\/\/tiles\.openfreemap\.org\/planet\/.+\/\d+\/\d+\/\d+\.pbf$/, async (args) => {
  const [, z, x, y] = /\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(args.url.pathname)!;
  const saved = () => offline(`/__offline__/tile/${z}/${x}/${y}`);
  try { return await ofm.handle(args); }
  catch (e) { const hit = await saved(); if (hit) return hit; throw e; }
});

const meta = new NetworkFirst({ cacheName: 'map-meta', networkTimeoutSeconds: 4, plugins: [new ExpirationPlugin({ maxEntries: 40 })] });
registerRoute(/^https:\/\/tiles\.(openfreemap\.org\/(planet$|fonts\/)|mapterhorn\.com\/tilejson\.json)/, async (args) => {
  try { return await meta.handle(args); }
  catch (e) { const hit = await offline(args.url.href); if (hit) return hit; throw e; }
});

const terrain = bounded('terrain', 150);
registerRoute(/^https:\/\/tiles\.mapterhorn\.com\//, async (args) => {
  try { return await terrain.handle(args); }
  catch (e) {
    const m = /\/(\d+)\/(\d+)\/(\d+)\.webp$/.exec(args.url.pathname);
    const hit = m && await offline(`/__offline__/dem/${m[1]}/${m[2]}/${m[3]}`);
    if (hit) return hit;
    throw e;
  }
});
registerRoute(/^https:\/\/data\.geopf\.fr\/wmts/, bounded('ign-fr', 600));
registerRoute(/^https:\/\/www\.ign\.es\/wmts/, bounded('ign-es', 600));
registerRoute(/^https:\/\/tiles\.maps\.eox\.at\//, bounded('satellite', 400));
registerRoute(/^https:\/\/wmts\.geo\.admin\.ch\//, bounded('swissimage', 400));
registerRoute(/^https:\/\/basemap\.nationalmap\.gov\//, bounded('usgs', 400));
