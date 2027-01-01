import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: './', name: 'Plans libre', short_name: 'Plans', lang: 'fr',
        description: 'Carte 3D, couches IGN, points GPX/KML/CSV et itinéraires. Sans compte ni pistage.',
        start_url: './', scope: './', display: 'standalone', orientation: 'any',
        theme_color: '#ffffff', background_color: '#ffffff', categories: ['navigation', 'travel'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,mjs,css,html,svg}', '**/*-latin-*.woff2', 'icons/*.png', 'models/**/*.glb'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: { main: 'index.html', old: 'old.html', next: 'next.html' } } },
  test: { environment: 'jsdom' },
} as never);
