// Scénarios réels (Service Worker actif) : connexion lente, coupure Internet, mise à jour après déploiement.
// Règle vérifiée partout : la page n'affiche JAMAIS des morceaux de versions différentes (html, css, js, module, données).
import { test, expect } from '@playwright/test';
import { demarrer, etiquettes, tout } from './helpers/serveur-pwa.mjs';

let site;
test.beforeEach(async () => { site = await demarrer(); });
test.afterEach(async () => { await site.arreter(); });

const lire = async (page) => { try { return await etiquettes(page); } catch { return null; } };
const attendreVersion = (page, v) => expect.poll(async () => { const e = await lire(page); return !!e && tout(e, v); }, { timeout: 45_000, intervals: [300] }).toBe(true);
async function controle(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}
const majManuelle = (page) => page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
async function premiereVisite(page, v = 'v1', options) {
  site.deployer(v, options);
  await page.goto(site.adresse + '/');
  await controle(page);
  await attendreVersion(page, v);
}
const ecouter = (page) => page.evaluate(() => navigator.serviceWorker.controller.scriptURL);

test('première visite : la version est installée en entier puis servie sans réseau, avec « Connexion faible »', async ({ page, context }) => {
  await premiereVisite(page);
  const caches = await page.evaluate(() => caches.keys());
  expect(caches.filter((c) => c.startsWith('koki-release-'))).toHaveLength(1);
  site.etat.coupure = true; // coupure d'Internet : les connexions sont rompues
  const autre = await context.newPage(); // fenêtre rouverte pendant la coupure
  await autre.goto(site.adresse + '/');
  await attendreVersion(autre, 'v1');
  await expect(autre.locator('#koki-connexion-faible')).toContainText('Connexion faible', { timeout: 12_000 });
  await expect(autre.locator('#koki-connexion-faible')).toContainText('dernière version enregistrée');
});

test('retour d’Internet : le bandeau « Connexion faible » disparaît', async ({ page, context }) => {
  await premiereVisite(page);
  await context.setOffline(true);
  await expect(page.locator('#koki-connexion-faible')).toContainText('Connexion faible');
  await page.reload();
  await attendreVersion(page, 'v1'); // hors ligne : la dernière version cohérente
  await context.setOffline(false);
  await expect(page.locator('#koki-connexion-faible')).toHaveCount(0, { timeout: 12_000 });
});

test('connexion lente après un déploiement : jamais de mélange de versions, « Connexion faible » affiché', async ({ page }) => {
  await premiereVisite(page);
  site.deployer('v2');
  // Un seul fichier est très lent, comme sur une connexion qui s'étrangle : l'ancien worker bascule alors fichier par fichier.
  site.etat.delaiPar = { '/assets/app.js': 6000, '/pwa-version.json': 6000 };
  await page.reload();
  for (let i = 0; i < 6; i++) { // la page reste cohérente pendant toute la lenteur
    const e = await lire(page);
    if (e) expect(new Set(Object.values(e).filter(Boolean)).size, JSON.stringify(e)).toBeLessThanOrEqual(1);
    await page.waitForTimeout(1000);
  }
  await expect(page.locator('#koki-connexion-faible')).toContainText('Connexion faible', { timeout: 12_000 });
});

test('mise à jour après déploiement : la nouvelle version s’applique d’elle-même quand aucun formulaire n’est rempli', async ({ page }) => {
  await premiereVisite(page);
  site.deployer('v2');
  await page.reload();
  await attendreVersion(page, 'v2');
  const caches = await page.evaluate(() => caches.keys());
  expect(caches.filter((c) => c.startsWith('koki-release-'))).toHaveLength(1); // l'ancienne version est supprimée
});

test('mise à jour pendant la saisie d’un formulaire : rien n’est perdu, la mise à jour suit dès que la saisie est finie', async ({ page }) => {
  await premiereVisite(page);
  await page.locator('#note').fill('Brouillon très important');
  site.deployer('v2');
  await majManuelle(page);
  await expect(page.locator('#koki-update')).toContainText('Terminez votre saisie');
  await page.waitForTimeout(7000); // plusieurs cycles de contrôle : la page ne doit pas se recharger
  await expect(page.locator('#note')).toHaveValue('Brouillon très important');
  expect(tout(await etiquettes(page), 'v1')).toBe(true);
  await page.locator('#note').fill(''); // saisie terminée (envoi du formulaire)
  await attendreVersion(page, 'v2');
});

test('mise à jour pendant la saisie : le bouton « Mettre à jour maintenant » reste un choix de l’utilisateur', async ({ page }) => {
  await premiereVisite(page);
  await page.locator('#note').fill('texte');
  site.deployer('v2');
  await majManuelle(page);
  await page.getByRole('button', { name: 'Mettre à jour maintenant' }).click();
  await attendreVersion(page, 'v2');
});

test('fichier en panne pendant la mise à jour : l’ancienne version reste complète, puis la mise à jour réussit', async ({ page }) => {
  await premiereVisite(page);
  site.deployer('v2');
  site.etat.enPanne.add('/assets/data.json');
  await majManuelle(page);
  await expect.poll(() => site.etat.requetes.filter((r) => r === '/assets/data.json').length, { timeout: 20_000 }).toBeGreaterThan(1);
  await page.waitForTimeout(1500);
  await expect(page.locator('#koki-update')).toHaveCount(0);
  await page.reload();
  await attendreVersion(page, 'v1');
  site.etat.enPanne.clear();
  await majManuelle(page);
  await attendreVersion(page, 'v2');
});

test('déploiement en cours de propagation (fichiers de deux versions) : la version incohérente est refusée', async ({ page }) => {
  await premiereVisite(page);
  site.deployer('v2', { melange: { fichiers: new Set(['/assets/app.js']), depuis: 'v1' } });
  await majManuelle(page);
  await page.waitForTimeout(3000);
  await expect(page.locator('#koki-update')).toHaveCount(0);
  await page.reload();
  await attendreVersion(page, 'v1');
  site.deployer('v2'); // la propagation est terminée
  await majManuelle(page);
  await attendreVersion(page, 'v2');
});

test('coupure d’Internet pendant l’installation d’une mise à jour : l’ancienne version continue de fonctionner', async ({ page }) => {
  await premiereVisite(page);
  site.deployer('v2');
  site.etat.delai = 1500;
  const avant = site.etat.requetes.length;
  await majManuelle(page).catch(() => {});
  await expect.poll(() => site.etat.requetes.slice(avant).includes('/assets/style.css'), { timeout: 20_000 }).toBe(true);
  site.etat.coupure = true;
  await page.waitForTimeout(3000);
  await page.reload();
  await attendreVersion(page, 'v1');
  await expect(page.locator('#koki-update')).toHaveCount(0);
});

test('migration : un appareil qui a encore l’ancien worker passe à la nouvelle version, sans mélange', async ({ page }) => {
  await premiereVisite(page, 'v1', { ancien: true });
  expect((await page.evaluate(() => caches.keys())).some((c) => c.startsWith('koki-shell-'))).toBe(true);
  site.deployer('v2');
  await page.reload();
  await attendreVersion(page, 'v2');
  await expect.poll(() => page.evaluate(() => caches.keys()).catch(() => []), { timeout: 20_000 }).toEqual([expect.stringMatching(/^koki-release-/)]);
  expect(await ecouter(page)).toContain('/sw.js');
});

test('REPRODUCTION : l’ancien worker (v5) mélangeait les versions sur connexion lente', async ({ page }) => {
  await premiereVisite(page, 'v1', { ancien: true });
  site.deployer('v2', { ancien: true });
  site.etat.delaiPar = { '/assets/app.js': 6000 }; // un fichier lent, les autres rapides
  await page.reload();
  await expect.poll(async () => { const e = await lire(page); return e ? new Set(Object.values(e).filter(Boolean)).size : 0; }, { timeout: 20_000, intervals: [500] }).toBeGreaterThan(1);
});
