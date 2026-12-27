import { preview } from 'vite';
import { chromium, devices } from 'playwright-core';
import { mockProviders } from './mocks.mjs';

export async function start({ serviceWorkers = 'block', device = 'iPhone 13', colorScheme = 'light', extra = {} } = {}) {
  const server = await preview({ preview: { port: 4173, strictPort: false } });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({ ...devices[device], colorScheme, serviceWorkers, locale: 'fr-FR',
    permissions: ['geolocation'], geolocation: { latitude: 28.4636, longitude: -16.2518 }, ...extra });
  await mockProviders(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => { errors.push(`dialogue inattendu: ${d.message()}`); d.dismiss(); });
  const url = server.resolvedUrls.local[0];
  const close = async () => { await browser.close(); await new Promise((r) => server.httpServer.close(r)); };
  return { page, context, browser, errors, url, close };
}
export const settle = (page, ms = 1500) => page.waitForTimeout(ms);
