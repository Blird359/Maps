// Parcours complets dans Chrome, taille iPhone, avec fournisseurs simulés (voir mocks.mjs).
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { start, settle } from './harness.mjs';
import { requests } from './mocks.mjs';

async function run(name, options, fn) {
  const env = await start(options);
  try {
    await fn(env);
    const errors = env.errors.filter((e) => !(options.serviceWorkers === 'allow' && /ERR_|Failed to|fetch|AJAX/i.test(e)));
    assert.deepEqual(errors, []);
    console.log('✓', name);
  } finally { await env.close(); }
}
const seen = (page) => page.addInitScript(() => localStorage.setItem('plans.iosGuideSeen', 'true'));
const routeCalls = () => requests.filter((r) => r.includes('/route?'));

await run('étape 1 : guide iOS, 3D, position', {}, async ({ page, url }) => {
  await page.goto(url + '#16/28.4636/-16.2518');
  await settle(page, 2500);
  assert.ok(await page.isVisible('#ios-guide'));
  await page.screenshot({ path: 'shots/1-guide-ios.png' });
  await page.click('#ios-guide-close');
  await page.click('#btn-3d');
  await page.click('#btn-locate');
  await settle(page, 3000);
  assert.ok(await page.evaluate(() => !!window.__map.getTerrain() && window.__map.getPitch() > 50 && !!window.__map.getLayer('buildings-3d')));
  assert.ok(await page.isVisible('.me'));
  await page.screenshot({ path: 'shots/1-3d.png' });
});

await run('étape 2 : couches selon la couverture, import, export, stockage', {}, async ({ page, url }) => {
  await seen(page);
  await page.goto(url + '#14/28.4636/-16.2518');
  await settle(page, 2000);
  await page.click('#btn-layers');
  await page.getByLabel('Photos aériennes PNOA').first().check();
  await page.getByLabel('Photos aériennes IGN (France)').first().check();
  await settle(page);
  const layers = () => page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id).filter((i) => /^(ign|pnoa)/.test(i)));
  assert.deepEqual(await layers(), ['pnoa-canaries']);
  assert.equal(requests.filter((r) => r.includes('geopf')).length, 0, 'aucune requête IGN France à Tenerife');
  await page.screenshot({ path: 'shots/2-couches.png' });
  await page.evaluate(() => window.__map.jumpTo({ center: [2.35, 48.85] }));
  await settle(page);
  assert.deepEqual(await layers(), ['ign-photo-metropole']);
  await page.getByRole('button', { name: 'Sombre' }).click();
  await settle(page);
  assert.deepEqual(await layers(), ['ign-photo-metropole'], 'couches conservées après changement de fond');
  await page.click('#btn-places');
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/points.gpx');
  await settle(page, 6000);
  await page.screenshot({ path: 'shots/2-dossiers.png' });
  await page.getByRole('button', { name: /points/ }).last().click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'KML' }).click()]);
  assert.equal(download.suggestedFilename(), 'points.kml');
  await page.reload();
  await settle(page, 2000);
  await page.click('#btn-places');
  assert.equal(await page.locator('#panel .list li').count(), 1);
});

await run('étapes 3 et 4 : recherche, itinéraires, guidage', {}, async ({ page, context, url }) => {
  await seen(page);
  await page.goto(url + '#15/28.4636/-16.2518');
  await settle(page, 2000);
  await page.fill('#search', 'plaza');
  await page.getByRole('button', { name: /Plaza de España/ }).click();
  await settle(page);
  assert.equal(await page.locator('#panel img').count(), 0, 'le texte externe reste du texte');
  await page.screenshot({ path: 'shots/3-lieu.png' });
  await context.setGeolocation({ latitude: 28.46, longitude: -16.256, accuracy: 8 });
  await page.getByRole('button', { name: 'Itinéraire' }).click();
  for (const mode of ['À vélo', 'En voiture', 'À pied']) {
    await page.getByRole('button', { name: mode }).click();
    await page.getByRole('button', { name: 'Démarrer' }).waitFor();
  }
  assert.deepEqual([...new Set(routeCalls().map((r) => JSON.parse(new URL(r).searchParams.get('json')).costing))].sort(), ['auto', 'bicycle', 'pedestrian']);
  await settle(page);
  await page.screenshot({ path: 'shots/3-itineraire.png' });
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await context.setGeolocation({ latitude: 28.46, longitude: -16.2545, accuracy: 8 });
  await settle(page, 3000);
  assert.match(await page.locator('#guide').innerText(), /Tournez à gauche/);
  assert.ok(await page.evaluate(() => window.__map.getPitch() > 55));
  await page.screenshot({ path: 'shots/4-guidage.png' });
  const before = routeCalls().length;
  for (let i = 0; i < 4; i++) {
    await context.setGeolocation({ latitude: 28.462 + i * 1e-5, longitude: -16.2545, accuracy: 8 });
    await settle(page, 800);
  }
  await settle(page, 2000);
  assert.equal(routeCalls().length - before, 1, 'un seul recalcul');
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 8 });
  await settle(page, 2000);
  assert.match(await page.locator('#guide').innerText(), /Arrivé/);
  await page.getByRole('button', { name: 'Quitter' }).click();
  assert.ok(await page.isVisible('#search'));
});

await run('Android : Installer, appui long, thème sombre', { device: 'Pixel 7', colorScheme: 'dark' }, async ({ page, context, url }) => {
  await page.goto(url + '#15/28.4636/-16.2518');
  await settle(page, 2000);
  assert.equal(await page.isVisible('#ios-guide'), false);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => { window.__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(e);
  });
  await page.click('#install');
  assert.ok(await page.evaluate(() => window.__prompted));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 300 }] });
  await settle(page, 800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await settle(page);
  await page.screenshot({ path: 'shots/5-android-sombre.png' });
  await page.getByRole('button', { name: 'Partir d’ici' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await settle(page);
  await page.touchscreen.tap(180, 300);
  await page.getByRole('button', { name: 'Itinéraire' }).click();
  assert.match(await page.locator('#panel').innerText(), /Départ : Point sur la carte/);
});

await run('iOS installée : pas de guide', {}, async ({ page, url }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto(url);
  await settle(page);
  assert.equal(await page.isVisible('#ios-guide'), false);
});

await run('petit iPhone et ordinateur', { device: 'iPhone SE' }, async ({ page, url }) => {
  await seen(page);
  await page.goto(url + '#15/28.4636/-16.2518');
  await settle(page, 2000);
  await page.click('#btn-layers');
  await page.screenshot({ path: 'shots/5-iphone-se.png' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await settle(page);
  await page.screenshot({ path: 'shots/5-bureau.png' });
});

await run('PWA : hors connexion et mise à jour sans rechargement forcé', { serviceWorkers: 'allow' }, async ({ page, context, url }) => {
  await seen(page);
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await settle(page);
  await context.setOffline(true);
  await page.reload();
  await settle(page);
  assert.ok(await page.isVisible('#search'));
  assert.ok(await page.isVisible('#offline'));
  await context.setOffline(false);
  await page.evaluate(() => (window.__sameDocument = true));
  const original = readFileSync('index.html', 'utf8');
  try {
    writeFileSync('index.html', original.replace('<title>Plans libre</title>', '<title>Plans libre v2</title>'));
    execSync('npx vite build', { stdio: 'ignore' });
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#update').waitFor({ timeout: 15000 });
    assert.ok(await page.evaluate(() => window.__sameDocument === true));
    await Promise.all([page.waitForEvent('load'), page.click('#update-now')]);
    assert.equal(await page.title(), 'Plans libre v2');
  } finally {
    writeFileSync('index.html', original);
    execSync('npx vite build', { stdio: 'ignore' });
  }
});
