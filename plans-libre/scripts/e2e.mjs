// Parcours complets dans Chrome, taille iPhone, avec fournisseurs simulés (voir mocks.mjs).
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { start, settle } from './harness.mjs';
import { requests } from './mocks.mjs';

mkdirSync('shots', { recursive: true });
const only = process.env.ONLY;
async function run(name, options, fn) {
  if (only && !name.includes(only)) return;
  const env = await start(options);
  try {
    await env.page.addInitScript(() => localStorage.setItem('plans.iosGuideSeen', 'true'));
    await fn(env);
    const errors = env.errors.filter((e) => !(options.serviceWorkers === 'allow' && /ERR_|Failed to|fetch|AJAX/i.test(e)));
    assert.deepEqual(errors, []);
    console.log('✓', name);
  } catch (e) {
    // On note l'échec et on continue : un parcours cassé ne doit pas cacher les suivants.
    process.exitCode = 1;
    await env.page.screenshot({ path: `shots/echec-${name.replace(/[^\p{L}\p{N}]+/gu, '-')}.png` });
    console.log('✗', name, '\n', e.message, env.errors);
  } finally { await env.close(); }
}
const HERE = '#16.3/28.4636/-16.2518';
const shot = (page, n) => page.screenshot({ path: `shots/${n}.png` });

await run('accueil, catégories, fiche, avis', {}, async ({ page, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 3000);
  await shot(page, '01-accueil');
  await page.locator('#categories').getByRole('button', { name: 'Restaurants' }).click();
  await page.getByRole('button', { name: /La Cazuela/ }).first().waitFor();
  await settle(page);
  await shot(page, '02-restaurants');
  await page.locator('.result', { hasText: 'La Cazuela' }).click();
  await page.locator('.rating b').waitFor();
  assert.equal(await page.locator('.rating b').innerText(), '4,5');
  await settle(page);
  assert.ok(await page.evaluate(() => !!window.__map.getLayer('selected')), 'le point choisi est agrandi');
  assert.equal(await page.locator('.maplibregl-marker svg').count(), 0, 'pas d’épingle par-dessus');
  await shot(page, '03-fiche');
  await page.getByRole('tab', { name: 'Avis' }).click();
  assert.match(await page.locator('#sheet').innerText(), /papas arrugadas/);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('.result').first().waitFor();
  await page.goBack();
  await settle(page);
  assert.equal(await page.isVisible('#sheet'), false);
  assert.ok(await page.isVisible('#categories'));
});

await run('recherche, enregistrer, liste', {}, async ({ page, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await page.click('#search-open');
  await settle(page, 700);
  await shot(page, '04-recherche');
  await page.fill('#search', 'chauss');
  await page.getByRole('button', { name: /Chaussures/ }).first().waitFor();
  await page.fill('#search', 'plaza');
  await page.getByRole('button', { name: /Plaza de España/ }).click();
  await settle(page);
  assert.equal(await page.locator('#sheet img[src="x"]').count(), 0, 'le texte externe reste du texte');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('button', { name: 'Domicile' }).click();
  await settle(page);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('#tabbar').getByRole('button', { name: 'Enregistrés' }).click();
  await settle(page);
  assert.match(await page.locator('#sheet').innerText(), /Domicile/);
  await shot(page, '05-enregistres');
  await page.getByRole('button', { name: 'Importer GPX, KML, CSV' }).or(page.locator('input[type=file]')).first().setInputFiles('tests/fixtures/points.gpx');
  await settle(page, 2000);
  assert.match(await page.locator('#sheet').innerText(), /points/);
});

await run('position : cercle de précision et anti-sauts', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 45 });
  await page.goto(url + 'old.html#17.5/28.4636/-16.2518');
  await settle(page, 2000);
  await page.click('#btn-locate');
  await settle(page, 2500);
  await shot(page, '06-precision');
  const circle = () => page.evaluate(async () => (await window.__map.getSource('accuracy').getData()).features.length);
  assert.equal(await circle(), 1);
  const before = await page.evaluate(() => window.__map.getCenter().toArray());
  await context.setGeolocation({ latitude: 28.4700, longitude: -16.2600, accuracy: 90 });
  await settle(page, 1200);
  const after = await page.evaluate(() => window.__map.getCenter().toArray());
  assert.ok(Math.abs(after[1] - before[1]) < 0.0005, 'un saut isolé est ignoré');
  await page.evaluate(() => window.__map.jumpTo({ zoom: 12 }));
  await settle(page, 500);
  assert.equal(await circle(), 0, 'pas de cercle quand on est loin');
});

await run('itinéraire, guidage, voiture 3D', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4622, longitude: -16.2530, accuracy: 8 });
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await page.click('#btn-directions');
  await page.fill('#search', 'plaza');
  await page.getByRole('button', { name: /Plaza de España/ }).click();
  await page.getByRole('button', { name: 'Démarrer' }).waitFor({ timeout: 10_000 });
  await settle(page);
  await shot(page, '07-itineraire');
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await context.setGeolocation({ latitude: 28.46265, longitude: -16.2530, accuracy: 6 });
  await settle(page, 3500);
  assert.match(await page.locator('#guide').innerText(), /Tournez à droite/);
  assert.ok(await page.evaluate(() => window.__map.getPitch() > 45 && !!window.__map.getLayer('car-3d')));
  await shot(page, '08-guidage');
  // La voiture garde la même taille quand on zoome très fort ou qu'on recule.
  for (const z of [20, 14]) {
    await page.evaluate((z) => window.__map.jumpTo({ zoom: z }), z);
    await settle(page, 1200);
    await shot(page, `08-voiture-z${z}`);
  }
  await page.getByRole('button', { name: 'Quitter' }).click();
  await settle(page, 1000);
  assert.equal(await page.evaluate(async () => (await window.__map.getSource('route').getData()).features.length), 0, 'plus de trait bleu');
  assert.ok(await page.isVisible('#search-open'));
  assert.equal(await page.isVisible('#guide'), false);
});

await run('trajets : autres itinéraires, vue d’ensemble, limitation, retour à la carte', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4622, longitude: -16.2530, accuracy: 8 });
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  assert.equal(await page.evaluate(() => location.hash), '', 'la position n’est plus suivie dans l’adresse');
  await page.click('#btn-directions');
  await page.fill('#search', 'plaza');
  await page.getByRole('button', { name: /Plaza de España/ }).click();
  await page.getByRole('button', { name: 'Démarrer' }).waitFor({ timeout: 10_000 });
  await settle(page, 1200);
  // Quitter le panneau laisse la carte là où il l'a mise.
  const onRoute = await page.evaluate(() => window.__map.getCenter().toArray());
  await page.goBack();
  await settle(page, 800);
  const after = await page.evaluate(() => window.__map.getCenter().toArray());
  assert.ok(Math.abs(after[0] - onRoute[0]) < 1e-4 && Math.abs(after[1] - onRoute[1]) < 1e-4, 'la carte ne revient pas en arrière');
  await page.goto(url + 'old.html');
  await settle(page, 2000);
  await page.click('#btn-directions');
  await page.fill('#search', 'plaza');
  await page.getByRole('button', { name: /Plaza de España/ }).click();
  await page.getByRole('button', { name: 'Démarrer' }).click({ timeout: 10_000 });
  await context.setGeolocation({ latitude: 28.46235, longitude: -16.2530, accuracy: 6 });
  await page.locator('.limit', { hasText: '50' }).waitFor({ timeout: 10_000 });
  await page.locator('.alt-label', { hasText: '+3 min' }).waitFor();
  await settle(page, 2500);
  await shot(page, '40-trajet');
  await page.getByRole('button', { name: 'Voir tout le trajet' }).click();
  await settle(page, 1500);
  assert.ok(await page.evaluate(() => window.__map.getPitch() < 1 && Math.abs(window.__map.getBearing()) < 1));
  await shot(page, '41-ensemble');
  await page.locator('.alt-label').click();
  await page.getByText('Itinéraire changé.').waitFor();
  assert.match(await page.locator('#guide').innerText(), /Tournez à gauche|Roulez/);
  await page.locator('#recenter').click();
  await settle(page, 1500);
  assert.ok(await page.evaluate(() => window.__map.getPitch() > 45 && window.__map.getZoom() > 16));
  await shot(page, '42-autre');
  await page.getByRole('button', { name: 'Quitter' }).click();
  await settle(page, 800);
  assert.equal(await page.locator('.alt-label').count(), 0);
  // Satellite au-dessus du Sahara : la mosaïque mondiale, qui laisse la carte de près.
  await page.click('#btn-layers');
  await page.locator('.preset', { hasText: 'Satellite' }).click();
  await page.locator('.dialog-head button').first().click();
  await page.evaluate(() => window.__map.jumpTo({ center: [5, 23], zoom: 9 }));
  await settle(page, 1500);
  assert.ok(requests.some((u) => u.includes('s2cloudless-2024')), 'images mondiales demandées');
  assert.ok(await page.evaluate(() => !window.__map.getStyle().layers.some((l) => /^(ign-photo|pnoa|usgs|swissimage)/.test(l.id))));
});

await run('départements et monuments : pastilles et fiches', {}, async ({ page, url }) => {
  await page.goto(url + 'old.html#14/28.4650/-16.2510');
  await settle(page, 2500);
  await page.locator('.monument', { hasText: 'Auditorio' }).click({ timeout: 8000 });
  await page.getByText('Texte simulé de Wikipédia.').waitFor();
  assert.match(await page.locator('#sheet').innerText(), /Ana · CC BY-SA 4.0/);
  await settle(page);
  await shot(page, '43-monument');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.evaluate(() => window.__map.jumpTo({ center: [5.6, 45.25], zoom: 8 }));
  await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: window.__map.getLayer('admin-names') ? ['admin-names'] : [] }).length > 0, null, { timeout: 10_000 });
  assert.equal(await page.locator('.monument').count(), 0, 'pas de monuments de si loin');
  const at = await page.evaluate(() => window.__map.project([5.6, 45.25]));
  await page.mouse.click(at.x, at.y);
  await page.getByText('Numéro').waitFor();
  assert.match(await page.locator('#sheet').innerText(), /38[^]*Numéro[^]*FR-38/);
  await settle(page);
  await shot(page, '44-departement');
});

await run('zone dessinée hors ligne', {}, async ({ page, url }) => {
  await page.goto(url + 'old.html#14/28.4636/-16.2518');
  await settle(page, 2000);
  await page.locator('#tabbar').getByRole('button', { name: 'Hors ligne' }).click();
  await page.getByRole('button', { name: 'Sélectionner une zone' }).click();
  await page.mouse.move(70, 180);
  await page.mouse.down();
  await page.mouse.move(320, 430, { steps: 8 });
  await page.mouse.up();
  await settle(page, 500);
  await shot(page, '09-rectangle');
  const routeCalls = () => requests.filter((r) => r.includes('/route?')).length;
  const before = routeCalls();
  await page.getByRole('button', { name: 'Télécharger' }).click();
  await page.getByText('Zone 1').waitFor({ timeout: 15_000 });
  assert.equal(routeCalls(), before, 'aucun itinéraire demandé');
  const keys = await page.evaluate(async () => (await (await caches.open('plans-offline')).keys()).filter((r) => r.url.includes('/__offline__/')).length);
  assert.ok(keys > 14, `tuiles stockées : ${keys}`);
  await settle(page);
  await shot(page, '10-zones');
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Supprimer Zone 1' }).click();
  await settle(page, 1000);
  assert.equal(await page.evaluate(() => caches.has('plans-offline')), false);
});

await run('réglages et thème sombre', { colorScheme: 'dark' }, async ({ page, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 3000);
  await shot(page, '11-sombre');
  await page.click('#btn-settings');
  await settle(page, 500);
  await shot(page, '12-reglages');
  await page.getByRole('button', { name: 'Contraste' }).click();
  await page.getByRole('button', { name: 'Retour' }).click();
  await settle(page, 2000);
  await shot(page, '13-contraste');
  await page.click('#btn-layers');
  await shot(page, '14-couches');
});

await run('petit iPhone et ordinateur', { device: 'iPhone SE' }, async ({ page, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await shot(page, '15-iphone-se');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('#categories').getByRole('button', { name: 'Restaurants' }).click();
  await settle(page, 2000);
  await shot(page, '16-bureau');
});

await run('randonnée : sentiers, fiche, suivi, alerte', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(url + 'old.html#15/28.4650/-16.2515');
  await settle(page, 2000);
  await page.locator('#categories').getByRole('button', { name: 'Randonnée' }).click();
  await page.getByRole('switch', { name: /Pentes raides/ }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Chercher les sentiers ici' }).click();
  await page.getByRole('button', { name: /Sendero de Anaga/ }).waitFor();
  await settle(page);
  assert.ok(await page.evaluate(() => !!window.__map.getLayer('trails')), 'sentiers trouvés dessinés');
  await shot(page, '19-sentiers');
  await page.getByRole('button', { name: /Sendero de Anaga/ }).click();
  await page.getByText(/Altitude :/).waitFor({ timeout: 15_000 });
  assert.match(await page.locator('#sheet').innerText(), /T2[^]*Coucher du soleil/);
  await settle(page);
  await shot(page, '20-sentier');
  assert.ok(await page.evaluate(() => ['trail', 'slopes'].every((l) => window.__map.getLayer(l))), 'couches de rando');
  await page.getByRole('button', { name: 'Suivre' }).click();
  await page.getByText(/restants/).first().waitFor();
  await settle(page);
  await shot(page, '21-suivi');
  for (const d of [30, 31, 32, 33, 34, 35]) {
    await context.setGeolocation({ latitude: 28.4640, longitude: -16.2518 + d * 1e-4, accuracy: 6 });
    await settle(page, 1100);
  }
  await page.getByText(/Hors du tracé/).first().waitFor({ timeout: 8000 });
  await shot(page, '22-ecart');
  await page.getByRole('button', { name: 'Chiffres en grand sur fond sombre' }).first().click();
  await shot(page, '23-grand-ecran');
  await page.locator('#eco').getByRole('button', { name: 'Chiffres en grand sur fond sombre' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await page.getByRole('button', { name: 'Sécurité et coordonnées' }).click();
  await settle(page, 800);
  await shot(page, '24-securite');
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await page.getByRole('button', { name: 'Terminer' }).click();
  await settle(page);
  assert.equal(await page.isVisible('#guide'), false);
});

await run('filtres précis et réponse sur place', {}, async ({ page, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await page.locator('#categories').getByRole('button', { name: 'Restaurants' }).click();
  await page.locator('.result').first().waitFor();
  await page.getByRole('button', { name: 'Chiens' }).click();
  assert.match(await page.locator('#sheet').innerText(), /0 Oui · 4 à vérifier/);
  await page.locator('.result', { hasText: 'La Cazuela' }).click();
  await page.locator('.criteria').waitFor();
  assert.match(await page.locator('.criteria').innerText(), /Chiens[^]*Aucune information/);
  assert.doesNotMatch(await page.locator('#sheet').innerText(), /terrasse/i);
  await page.locator('#sheet .handle').click();
  await settle(page);
  await shot(page, '25-criteres');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByText(/0 Oui · 4 à vérifier/).waitFor();
  await settle(page);
  await shot(page, '26-filtre');
});

await run('au quotidien : voiture, arrivée, arrêt, autour de moi', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await page.click('#btn-locate');
  await settle(page, 1500);
  const chips = page.locator('#categories');
  await chips.getByRole('button', { name: 'Ma voiture' }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Mémoriser ma place' }).click();
  await page.getByText(/Garée depuis/).waitFor();
  await page.getByRole('textbox', { name: 'Note' }).fill('Niveau -2');
  await page.locator('.dialog input[type=file]').setInputFiles('tests/fixtures/dem.png');
  await page.locator('.car-photo:visible').waitFor();
  await shot(page, '27-voiture');
  await page.getByRole('button', { name: 'Fermer' }).click();
  assert.equal(await page.locator('.car-pin').count(), 1);
  await chips.getByRole('button', { name: 'Restaurants' }).dispatchEvent('click');
  await page.locator('.result', { hasText: 'La Cazuela' }).click();
  await page.getByRole('button', { name: 'Itinéraire' }).click();
  await page.getByText(/Ouvert à votre arrivée/).waitFor();
  await page.locator('#sheet .handle').click();
  await settle(page);
  await page.getByRole('button', { name: 'Arrêt' }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Boulangeries' }).click();
  await page.locator('.stops .row').first().waitFor();
  await settle(page, 6000);
  await shot(page, '28-arrets');
  await page.locator('.stops .row').first().click();
  await page.getByText(/Arrêt : /).waitFor();
  await page.goto(url + 'old.html' + HERE);
  await page.reload();
  await settle(page, 2000);
  await chips.getByRole('button', { name: 'Autour de moi' }).dispatchEvent('click');
  await settle(page, 700);
  await shot(page, '29-autour');
  await page.locator('.dialog').getByRole('button', { name: 'Fontaines' }).click();
  await page.locator('.result').first().waitFor();
});

await run('le reste : listes, balade, carnet, profil, ombres', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await page.click('#btn-locate');
  await settle(page, 1500);
  const chips = page.locator('#categories');
  await chips.getByRole('button', { name: 'Restaurants' }).dispatchEvent('click');
  await page.locator('.result', { hasText: 'La Cazuela' }).click();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('button', { name: 'À essayer' }).click();
  await settle(page);
  assert.ok(await page.evaluate(() => window.__map.hasImage('list-todo') && !!window.__map.getLayer('places-marked')), 'icône de liste');
  await page.getByRole('button', { name: 'Itinéraire' }).click();
  await page.locator('#route-top').getByRole('button', { name: 'À pied' }).click();
  await page.getByText(/Arrivée vers/).waitFor();
  await page.locator('#sheet .handle').click();
  await settle(page);
  await page.getByRole('button', { name: 'Profil d’altitude' }).dispatchEvent('click');
  await page.getByText(/Altitude :/).waitFor({ timeout: 15_000 });
  await shot(page, '30-profil');
  await page.reload();
  await settle(page, 2000);
  await chips.getByRole('button', { name: 'Randonnée' }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Boucles' }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Proposer des boucles' }).dispatchEvent('click');
  await page.getByRole('button', { name: /Proposer d’autres boucles/ }).waitFor({ timeout: 60_000 });
  await settle(page);
  await shot(page, '31-boucles');
  await page.locator('#sheet .row:has(.line-badge)').first().dispatchEvent('click');
  await page.getByRole('heading', { name: /Boucle 1/ }).waitFor();
  await settle(page);
  await shot(page, '31b-boucle');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await settle(page);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await settle(page);
  await page.getByRole('button', { name: 'Carnet' }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Enregistrer un trajet' }).click();
  for (const d of [1, 2, 3]) {
    await context.setGeolocation({ latitude: 28.4636 + d * 2e-4, longitude: -16.2518, accuracy: 6 });
    await settle(page, 1200);
  }
  await page.getByRole('button', { name: /Arrêter le trajet/ }).click();
  await page.getByRole('button', { name: 'Carnet' }).dispatchEvent('click');
  await page.getByText(/Trajet du/).first().waitFor();
  await shot(page, '32-carnet');
  await page.locator('.dialog').getByRole('button', { name: 'Fermer' }).click();
  await page.goto(url + 'old.html' + HERE);
  await page.reload();
  await settle(page, 2500);
  await page.click('#btn-layers');
  await page.locator('.preset', { hasText: 'Manuel' }).click();
  await page.locator('.dialog').getByRole('button', { name: 'Soleil et ombres' }).click();
  await page.locator('.dialog').getByRole('button', { name: 'Fermer' }).click();
  await page.locator('.shadow-bar input').fill('600');
  await settle(page, 1500);
  await shot(page, '33-ombres');
  assert.ok(await page.evaluate(async () => (await window.__map.getSource('shadows').getData()).features.length > 0), 'ombres calculées');
});

await run('fonds de carte, globe et gestes', {}, async ({ page, context, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2500);
  const has = (id) => page.evaluate((id) => !!window.__map.getLayer(id), id);
  await page.click('#btn-layers');
  await settle(page, 600);
  await shot(page, '34-fonds');
  assert.equal(await page.locator('.dialog [role=switch]').count(), 0, 'plus d’interrupteurs');
  await page.locator('.preset', { hasText: 'Transports' }).click();
  await settle(page);
  assert.ok(await has('transit-rail'));
  await shot(page, '34-transports');
  await page.locator('.preset', { hasText: 'Satellite' }).click();
  await settle(page);
  assert.equal(await has('transit-rail'), false);
  assert.ok(await has('pnoa-canarias') || await page.evaluate(() => window.__map.getStyle().layers.some((l) => l.id.startsWith('pnoa'))), 'photos aériennes');
  await page.locator('.preset', { hasText: 'Manuel' }).click();
  await shot(page, '35-manuel');
  await page.locator('.preset', { hasText: 'Explorer' }).click();
  // Tirer la fenêtre vers le bas la ferme.
  const cdp = await context.newCDPSession(page);
  const swipe = async (x, from, to) => {
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', from);
    for (let i = 1; i <= 8; i++) await touch('touchMove', from + ((to - from) * i) / 8);
    await touch('touchEnd', to);
  };
  const head = await page.locator('.dialog-head').boundingBox();
  await swipe(head.x + 60, head.y + 20, head.y + 320);
  await page.locator('.dialog').waitFor({ state: 'detached' });
  // De même pour le panneau du bas.
  await page.locator('#categories').getByRole('button', { name: 'Restaurants' }).click();
  await page.locator('.result').first().waitFor();
  await settle(page);
  const sheet = await page.locator('#sheet-header').boundingBox();
  await swipe(sheet.x + 80, sheet.y + 20, page.viewportSize().height - 5);
  await page.locator('#sheet').waitFor({ state: 'hidden', timeout: 5000 });
  // Terre ronde quand on recule.
  await page.evaluate(() => window.__map.jumpTo({ center: [-16, 28], zoom: 1.6 }));
  await settle(page, 2500);
  assert.equal(await page.evaluate(() => window.__map.getProjection().type), 'globe');
  await shot(page, '36-globe');
});

await run('transports : lignes en couleur et horaires', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(url + 'old.html#15/28.4650/-16.2505');
  await settle(page, 2000);
  await page.locator('#btn-layers').click();
  await page.locator('.preset', { hasText: 'Transports' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: /lignes? ici/ }).waitFor({ timeout: 15_000 });
  await settle(page);
  await shot(page, '40-lignes');
  await page.getByRole('button', { name: /lignes? ici/ }).click();
  await settle(page, 600);
  await shot(page, '41-liste');
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await settle(page, 600);
  const at = await page.evaluate(() => window.__map.project([-16.2521, 28.4644]));
  await page.mouse.click(at.x, at.y);
  await page.getByText(/Intercambiador/).first().waitFor();
  await page.getByText(/en direct/).first().waitFor();
  await settle(page, 700);
  await shot(page, '42-horaires');
  // Les sorties de la station sont listées sous les horaires, et posées sur la carte de près.
  await page.locator('.dialog').getByText('Sortie 1').waitFor();
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await page.evaluate(() => window.__map.jumpTo({ center: [-16.2521, 28.4644], zoom: 17.3 }));
  await page.waitForFunction(() => window.__map.getLayer('exits') && window.__map.queryRenderedFeatures({ layers: ['exits'] }).length === 2);
  await settle(page, 1500);
  await shot(page, '42b-sorties');
  const exit = await page.evaluate(() => window.__map.project([-16.2525, 28.4647]));
  await page.mouse.click(exit.x, exit.y);
  await page.locator('.dialog').getByText('Sortie 1').waitFor();
  await page.locator('.dialog').getByRole('button', { name: 'Itinéraire' }).waitFor();
});

await run('points enregistrés : regroupés de loin', {}, async ({ page, url }) => {
  await page.goto(url + 'old.html' + HERE);
  await settle(page, 2000);
  await page.locator('#tabbar button[data-tab="saved"]').dispatchEvent('click');
  const rows = Array.from({ length: 6 }, (_, i) => `Point ${i},${28.4636 + i * 0.0003},${-16.2518 + i * 0.0004}`);
  await page.locator('#sheet input[type=file]').setInputFiles({ name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from(['name,lat,lon', ...rows].join('\n')) });
  await page.getByRole('button', { name: /points 6 éléments/ }).waitFor();
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await settle(page);
  await page.evaluate(() => window.__map.jumpTo({ center: [-16.2508, 28.4643], zoom: 11 }));
  await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ['places-clusters'] })[0]?.properties.point_count === 6);
  await settle(page);
  await shot(page, '45-regroupes');
  const at = await page.evaluate(() => window.__map.project(window.__map.queryRenderedFeatures({ layers: ['places-clusters'] })[0].geometry.coordinates));
  await page.mouse.click(at.x, at.y);
  await page.waitForFunction(() => window.__map.getZoom() > 13 && window.__map.queryRenderedFeatures({ layers: ['places-points'] }).length === 6);
});

await run('options du trajet', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4622, longitude: -16.2530, accuracy: 6 });
  await page.addInitScript(() => { window.__shared = []; navigator.share = async (d) => { window.__shared.push(d.text); }; });
  await page.goto(url + 'old.html#16/28.4640/-16.2515');
  await settle(page, 2000);
  await page.locator('#btn-directions').click();
  await page.getByRole('searchbox').fill('Plaza');
  await page.getByRole('button', { name: /Plaza de España/ }).first().click();
  await page.getByRole('button', { name: 'Démarrer' }).click({ timeout: 10_000 });
  await settle(page);
  await page.getByRole('button', { name: 'Options du trajet' }).click();
  await settle(page, 600);
  await shot(page, '43-options');
  await page.getByRole('button', { name: 'Envoyer l’heure d’arrivée', exact: true }).click();
  assert.match((await page.evaluate(() => window.__shared))[0], /J’arrive à .* vers/);
  // Sur place, le menu ne propose plus que ce qui a encore un sens.
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.getByRole('button', { name: 'Options du trajet' }).filter({ hasText: 'Arrivé' }).click({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Prévenir que je suis arrivé', exact: true }).waitFor();
  assert.equal(await page.locator('.dialog').getByText('Recalculer l’itinéraire').count(), 0);
  await settle(page, 600);
  await shot(page, '43b-arrive');
});

await run('PWA : hors connexion et mise à jour', { serviceWorkers: 'allow' }, async ({ page, context, url }) => {
  await page.goto(url + 'old.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await settle(page);
  await context.setOffline(true);
  await page.reload();
  await settle(page);
  assert.ok(await page.isVisible('#search-open'));
  assert.ok(await page.isVisible('#offline'));
  // Une zone téléchargée est servie sans réseau, même si l'adresse des tuiles a changé entre-temps.
  await context.route('**/planet/autre-version/**', (r) => r.abort());
  const served = await page.evaluate(async () => {
    await (await caches.open('plans-offline')).put('/__offline__/tile/3/1/2', new Response('zone'));
    return (await fetch('https://tiles.openfreemap.org/planet/autre-version/3/1/2.pbf')).text();
  });
  assert.equal(served, 'zone');
  await context.setOffline(false);
  await page.evaluate(() => (window.__sameDocument = true));
  const original = readFileSync('old.html', 'utf8');
  try {
    writeFileSync('old.html', original.replace('<title>Plans libre</title>', '<title>Plans libre v2</title>'));
    execSync('npx vite build', { stdio: 'ignore' });
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#update').waitFor({ timeout: 15000 });
    assert.ok(await page.evaluate(() => window.__sameDocument === true));
    await Promise.all([page.waitForEvent('load'), page.click('#update-now')]);
    assert.equal(await page.title(), 'Plans libre v2');
  } finally {
    writeFileSync('old.html', original);
    execSync('npx vite build', { stdio: 'ignore' });
  }
});

// ---------- Nouvelle interface (index.html) ----------
const next = (url, hash = HERE) => `${url}${hash}`;

await run('nouvelle : catégorie, fiche, avis, retour', {}, async ({ page, url }) => {
  await page.goto(next(url));
  await settle(page, 3000);
  await shot(page, 'n01-accueil');
  await page.getByRole('button', { name: 'Restaurants' }).click();
  await page.locator('.result', { hasText: 'La Cazuela' }).waitFor();
  await settle(page);
  assert.equal(await page.locator('.result-pin').count(), 4);
  await shot(page, 'n02-restaurants');
  await page.locator('.result', { hasText: 'La Cazuela' }).click();
  await page.locator('.rating b').waitFor();
  assert.equal(await page.locator('.rating b').innerText(), '4,5');
  assert.equal(await page.locator('.result-pin').count(), 0, 'les pastilles sont retirées sous la fiche');
  await settle(page);
  await shot(page, 'n03-fiche');
  await page.getByRole('tab', { name: 'Avis' }).click();
  assert.match(await page.locator('.sheet').innerText(), /papas arrugadas/);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('.result').first().waitFor();
  assert.equal(await page.locator('.result-pin').count(), 4);
  await page.goBack();
  await settle(page);
  assert.equal(await page.isVisible('.sheet'), false);
  assert.ok(await page.isVisible('.searchbox'));
  assert.equal(await page.locator('.result-pin').count(), 0);
});

await run('nouvelle : recherche, fiche, enregistrer', {}, async ({ page, url }) => {
  await page.goto(next(url));
  await settle(page, 2000);
  await page.click('.searchbox');
  await settle(page, 500);
  await shot(page, 'n04-recherche');
  await page.fill('.search-input', 'chauss');
  await page.locator('.page .row', { hasText: 'Chaussures' }).waitFor();
  await page.fill('.search-input', 'plaza');
  await page.locator('.page .row', { hasText: 'Plaza de España' }).click();
  await settle(page);
  assert.equal(await page.locator('img[src="x"]').count(), 0, 'le texte externe reste du texte');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.locator('.dialog .row', { hasText: 'Domicile' }).click();
  await page.getByText('Enregistré dans « Domicile ».').waitFor();
  await shot(page, 'n05-enregistre');
  await page.getByRole('button', { name: 'Fermer' }).click();
  // Retour à la recherche, saisie conservée.
  assert.equal(await page.inputValue('.search-input'), 'plaza');
  await page.getByRole('button', { name: 'Retour' }).click();
  await settle(page, 500);
  await page.click('.searchbox');
  await page.getByRole('button', { name: 'Retour' }).click();
  await page.locator('.quick', { hasText: 'Domicile' }).locator('small', { hasText: /\d/ }).waitFor();
});

await run('nouvelle : monument, thème sombre, petit écran', { colorScheme: 'dark', device: 'iPhone SE' }, async ({ page, url }) => {
  await page.goto(next(url, '#14/28.4650/-16.2510'));
  await settle(page, 2500);
  await page.locator('.monument', { hasText: 'Auditorio' }).click({ timeout: 8000 });
  await page.getByText('Texte simulé de Wikipédia.').waitFor();
  assert.ok(await page.locator('.sheet').getByRole('button', { name: 'Itinéraire' }).isVisible());
  await settle(page);
  await shot(page, 'n06-monument-sombre');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Restaurants' }).click();
  await page.locator('.result').first().waitFor();
  await settle(page);
  await shot(page, 'n07-resultats-sombre');
});

await run('nouvelle : service worker, hors connexion, ancienne adresse', { serviceWorkers: 'allow' }, async ({ page, context, url }) => {
  await page.goto(next(url));
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await settle(page);
  await page.goto(url + 'next.html' + HERE);
  await page.locator('.searchbox').waitFor();
  assert.ok(!page.url().includes('next.html'), 'ancienne adresse de l’aperçu redirigée');
  await page.goto(url + 'old.html' + HERE);
  await page.locator('#search-open').waitFor();
  await context.setOffline(true);
  await page.goto(next(url));
  await page.locator('.searchbox').waitFor();
  await context.setOffline(false);
});

// Chaque fonction a un seul chemin : un onglet, puis au plus une ligne.
const go = async (page, tab, row) => {
  await page.locator('.tabbar button', { hasText: tab }).click();
  if (row) await page.locator('.sheet .row', { hasText: row }).click();
  await settle(page, 700);
};

await run('nouvelle : itinéraire et guidage', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4622, longitude: -16.2530, accuracy: 8 });
  await page.goto(next(url));
  await settle(page, 2000);
  await page.getByRole('button', { name: 'Itinéraire' }).click();
  await page.fill('.search-input', 'plaza');
  await page.locator('.page .row', { hasText: 'Plaza de España' }).click();
  await page.getByRole('button', { name: 'Démarrer' }).waitFor({ timeout: 10_000 });
  await settle(page);
  await shot(page, 'n08-itineraire');
  // Départ, arrivée et modes de transport doivent être à l'écran ; la position doit se voir.
  for (const name of [/^Départ :/, /^Arrivée :/, 'À pied', 'Vélo']) assert.ok(await page.getByRole('button', { name }).isVisible(), `bouton ${name} absent`);
  const dot = await page.locator('.me-dot').boundingBox();
  assert.ok(dot && dot.width >= 14, 'point de position invisible');
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await context.setGeolocation({ latitude: 28.46265, longitude: -16.2530, accuracy: 6 });
  await settle(page, 3500);
  assert.match(await page.locator('.maneuver').innerText(), /Tournez à droite/);
  await shot(page, 'n09-guidage');
  await page.getByRole('button', { name: 'Options du trajet' }).click();
  await shot(page, 'n10-options');
  await page.locator('.dialog').getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Quitter' }).click();
  await settle(page, 1000);
  assert.equal(await page.locator('.maneuver').count(), 0);
  assert.ok(await page.isVisible('.searchbox'));
  assert.equal(await page.evaluate(async () => (await window.__map.getSource('route').getData()).features.length), 0, 'plus de trait bleu');
});

await run('nouvelle : retour avec fenêtre ouverte, paysage, serveurs en panne', {}, async ({ page, context, url, errors }) => {
  await context.setGeolocation({ latitude: 28.4622, longitude: -16.2530, accuracy: 8 });
  await page.goto(next(url));
  await settle(page, 2000);
  await page.getByRole('button', { name: 'Restaurants' }).click();
  await settle(page, 700);
  await page.getByRole('button', { name: 'Type de carte' }).click();
  await page.goBack();
  await settle(page, 700);
  assert.equal(await page.locator('dialog').count(), 0, '« retour » ferme la fenêtre ouverte');
  // Paysage : le bandeau ne doit pas recouvrir « Démarrer ».
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'Itinéraire' }).click();
  await page.fill('.search-input', 'plaza');
  await page.locator('.page .row', { hasText: 'Plaza de España' }).click();
  await page.getByRole('button', { name: 'Démarrer' }).waitFor({ timeout: 10_000 });
  await settle(page);
  await shot(page, 'n50-paysage');
  await page.getByRole('button', { name: 'Démarrer' }).click({ timeout: 5000 });
  await page.getByRole('button', { name: 'Quitter' }).click();
  await settle(page, 700);
  // Panne du serveur de recherche : un message en français.
  await page.route(/photon/i, (r) => r.abort());
  await page.locator('.searchbox').click();
  await page.fill('.search-input', 'mairie');
  await page.getByText('Service injoignable').waitFor({ timeout: 8000 });
  errors.length = 0; // la requête coupée exprès laisse une trace dans la console
});

await run('nouvelle : zone hors ligne', {}, async ({ page, url }) => {
  await page.goto(next(url, '#14/28.4636/-16.2518'));
  await settle(page, 2000);
  await go(page, 'Enregistrés', 'Cartes hors ligne');
  await page.getByRole('button', { name: 'Sélectionner une zone' }).click();
  await settle(page, 500);
  await page.mouse.move(70, 180);
  await page.mouse.down();
  await page.mouse.move(320, 430, { steps: 8 });
  await page.mouse.up();
  await settle(page, 500);
  await shot(page, 'n11-rectangle');
  await page.getByRole('button', { name: 'Télécharger' }).click();
  await page.getByText('Zone 1').waitFor({ timeout: 15_000 });
  await settle(page);
  await shot(page, 'n12-zones');
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Supprimer Zone 1' }).click();
  await settle(page, 1000);
  assert.equal(await page.evaluate(() => caches.has('plans-offline')), false);
});

await run('nouvelle : randonnée et suivi', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(next(url, '#15/28.4650/-16.2515'));
  await settle(page, 2000);
  await go(page, 'Rando');
  await page.getByRole('switch', { name: /Pentes raides/ }).dispatchEvent('click');
  await page.waitForFunction(() => !!window.__map.getLayer('slopes'));
  await page.getByRole('button', { name: 'Chercher les sentiers ici' }).click();
  await page.locator('.sheet .row', { hasText: 'Sendero de Anaga' }).click();
  await page.locator('.profile').waitFor({ timeout: 15_000 });
  await settle(page);
  await shot(page, 'n13-sentier');
  await page.getByRole('button', { name: 'Suivre' }).click();
  await page.getByText('restants').first().waitFor();
  await settle(page);
  await shot(page, 'n14-suivi');
  await page.getByRole('button', { name: 'Grand écran' }).click();
  await shot(page, 'n15-grand-ecran');
  assert.equal(await page.isVisible('.sport'), false, 'rien ne recouvre le grand écran');
  await page.locator('.eco').getByRole('button', { name: 'Carte' }).click();
  const end = await page.getByRole('button', { name: 'Terminer' }).boundingBox();
  assert.ok(end && end.x >= 0 && end.x + end.width <= page.viewportSize().width, '« Terminer » est à l’écran');
  await page.getByRole('button', { name: 'Terminer' }).click();
  await settle(page);
  assert.equal(await page.locator('.sport').count(), 0);
});

await run('nouvelle : menu, réglages, calques, enregistrés, voiture', { device: 'iPhone SE' }, async ({ page, url }) => {
  await page.goto(next(url));
  await settle(page, 2000);
  await go(page, 'Urgence');
  await page.getByRole('link', { name: 'Appeler le 112' }).waitFor();
  await shot(page, 'n16-urgence');
  await go(page, 'Carte');
  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.locator('summary', { hasText: 'Apparence' }).click();
  await page.locator('.segmented button', { hasText: 'Sombre' }).first().click();
  await settle(page, 700);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await shot(page, 'n17-reglages');
  await page.getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('button', { name: 'Type de carte' }).click();
  await page.locator('.preset', { hasText: 'Transports' }).click();
  await settle(page, 700);
  await shot(page, 'n18-calques');
  await page.locator('.dialog').getByRole('button', { name: 'Fermer' }).click();
  await go(page, 'Enregistrés');
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/points.gpx');
  await page.locator('.sheet .row', { hasText: 'points' }).waitFor();
  await shot(page, 'n19-enregistres');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await shot(page, 'n19b-liste');
  await go(page, 'Enregistrés', 'Ma voiture');
  await page.getByRole('button', { name: 'Mémoriser ma place' }).click();
  await page.locator('.car-pin').waitFor();
  await shot(page, 'n20-voiture');
});

await run('nouvelle : transports, lignes, horaires, sorties', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(next(url, '#15/28.4650/-16.2505'));
  await settle(page, 2000);
  await page.getByRole('button', { name: 'Type de carte' }).click();
  await page.locator('.preset', { hasText: 'Transports' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: /lignes? ici/ }).waitFor({ timeout: 15_000 });
  await settle(page);
  await shot(page, 'n40-lignes');
  await page.getByRole('button', { name: /lignes? ici/ }).click();
  await settle(page, 600);
  await shot(page, 'n41-liste');
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await settle(page, 600);
  const at = await page.evaluate(() => window.__map.project([-16.2521, 28.4644]));
  await page.mouse.click(at.x, at.y);
  await page.getByText(/Intercambiador/).first().waitFor();
  await page.getByText(/en direct/).first().waitFor();
  await settle(page, 700);
  await shot(page, 'n42-horaires');
  // Les sorties de la station sont listées sous les horaires, et posées sur la carte de près.
  await page.locator('.dialog').getByText('Sortie 1').waitFor();
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await page.evaluate(() => window.__map.jumpTo({ center: [-16.2521, 28.4644], zoom: 17.3 }));
  await page.waitForFunction(() => window.__map.getLayer('exits') && window.__map.queryRenderedFeatures({ layers: ['exits'] }).length === 2);
  await settle(page, 1500);
  await shot(page, 'n42b-sorties');
  const exit = await page.evaluate(() => window.__map.project([-16.2525, 28.4647]));
  await page.mouse.click(exit.x, exit.y);
  await page.locator('.dialog').getByText('Sortie 1').waitFor();
  await page.locator('.dialog').getByRole('button', { name: 'Itinéraire' }).waitFor();
});

await run('nouvelle : boucles, ombres et lien partagé', {}, async ({ page, context, url }) => {
  await context.setGeolocation({ latitude: 28.4636, longitude: -16.2518, accuracy: 6 });
  await page.goto(next(url, '#16/28.4640/-16.2515'));
  await settle(page, 2000);
  const centre = await page.evaluate(() => window.__map.getCenter().toArray());
  assert.ok(Math.abs(centre[0] + 16.2515) < 0.001 && Math.abs(centre[1] - 28.464) < 0.001, 'le lien ouvre le bon endroit');
  await go(page, 'Rando');
  await page.getByRole('button', { name: 'Boucles' }).click();
  await page.getByRole('button', { name: 'Proposer des boucles' }).click();
  await page.getByRole('button', { name: 'Proposer d’autres boucles' }).waitFor({ timeout: 60_000 });
  await settle(page);
  await shot(page, 'n21-boucles');
  await page.locator('.sheet .row:has(.badge)').first().click();
  await page.getByRole('heading', { name: /Boucle 1/ }).waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Proposer d’autres boucles' }).waitFor();
  await page.goto(next(url, '#16/28.4640/-16.2515'));
  await page.reload();
  await settle(page, 2500);
  await page.getByRole('button', { name: 'Type de carte' }).click();
  await page.locator('.dialog').getByRole('button', { name: 'Soleil et ombres' }).click();
  await page.locator('.dialog').getByRole('button', { name: 'Fermer' }).click();
  await page.locator('.shadow-bar input').fill('600');
  await page.waitForFunction(async () => (await window.__map.getSource('shadows')?.getData())?.features.length > 0);
  await shot(page, 'n22-ombres');
});
