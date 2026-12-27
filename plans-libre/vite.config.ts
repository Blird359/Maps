import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const days = (n: number) => n * 24 * 3600;

/** Cache des tuiles déjà consultées : borné en nombre et en durée. Aucun préchargement. */
const tiles = (cacheName: string, pattern: RegExp, maxEntries: number, maxAge = days(7)) => ({
  urlPattern: pattern,
  handler: 'CacheFirst' as const,
  options: {
    cacheName,
    expiration: { maxEntries, maxAgeSeconds: maxAge, purgeOnQuotaError: true },
    cacheableResponse: { statuses: [200] },
  },
});

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: './', name: 'Plans libre', short_name: 'Plans', lang: 'fr',
        description: 'Carte 3D, couches IGN, points GPX/KML/CSV et itinéraires. Sans compte ni pistage.',
        start_url: './', scope: './', display: 'standalone', orientation: 'any',
        theme_color: '#f3f6fb', background_color: '#f3f6fb', categories: ['navigation', 'travel'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg}', 'icons/*.png', 'models/**/*.glb'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          // Descriptions de style et TileJSON : réseau d'abord, pour suivre les mises à jour.
          {
            urlPattern: /^https:\/\/tiles\.(openfreemap\.org\/(styles\/|planet$)|mapterhorn\.com\/tilejson\.json)/,
            handler: 'NetworkFirst',
            options: { cacheName: 'map-meta', networkTimeoutSeconds: 4, expiration: { maxEntries: 20 } },
          },
          tiles('ofm', /^https:\/\/tiles\.openfreemap\.org\//, 800),
          tiles('terrain', /^https:\/\/tiles\.mapterhorn\.com\//, 150),
          tiles('ign-fr', /^https:\/\/data\.geopf\.fr\/wmts/, 600),
          tiles('ign-es', /^https:\/\/www\.ign\.es\/wmts/, 600),
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom' },
} as never);
