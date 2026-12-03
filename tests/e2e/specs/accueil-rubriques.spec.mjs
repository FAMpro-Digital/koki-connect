import { test, expect } from '../helpers/isolation.mjs';

// « Votre quotidien à Koki » : bloc vert Koki, 8 cartes identiques à icônes vectorielles.
// Garde-fous d'affichage uniquement : les destinations des tuiles sont vérifiées par les parcours existants.
const LARGEURS = [320, 360, 390, 430];

for (const largeur of LARGEURS) {
  test(`rubriques à ${largeur} px : 8 cartes identiques, aucun nom coupé ni débordant`, async ({ page }) => {
    await page.setViewportSize({ width: largeur, height: 844 });
    await page.goto('/index.html');
    const tuiles = page.locator('#tableau-de-bord button.raccourci');
    await expect(tuiles).toHaveCount(8);
    // Largeur réelle du texte (et non de la boîte du nom, qui peut grandir avec un mot trop long), comparée à la carte.
    const mesures = await tuiles.evaluateAll((els) => els.map((b) => {
      const r = b.getBoundingClientRect(), plage = document.createRange();
      plage.selectNodeContents(b.querySelector('strong'));
      const lignes = [...plage.getClientRects()];
      return { w: Math.round(r.width), h: Math.round(r.height), deborde: lignes.some((l) => l.left < r.left - 0.5 || l.right > r.right + 0.5) };
    }));
    expect(new Set(mesures.map((m) => m.w + 'x' + m.h)).size, JSON.stringify(mesures)).toBe(1);
    expect(mesures.filter((m) => m.deborde)).toEqual([]);
    expect(mesures[0].w).toBeGreaterThanOrEqual(44);
    expect(mesures[0].h).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('rubriques : icônes SVG décoratives, noms accessibles, couleur du contrat', async ({ page }) => {
  await page.goto('/index.html');
  for (const nom of ['Transport', 'Commerces & Services', 'Éducation', 'Emplois & Opportunités', 'Sport', 'Santé', 'Événements', 'Services publics']) {
    const tuile = page.locator(`#tableau-de-bord button.raccourci[data-recherche="${nom}"]`);
    await expect(tuile).toHaveAccessibleName(nom);
    await expect(tuile.locator('.raccourci-icone[aria-hidden="true"] > svg')).toHaveCount(1);
  }
  const titre = page.locator('.quotidien > h2');
  await expect(titre).toHaveText('Votre quotidien à Koki');
  await expect(titre).toHaveCSS('color', 'rgb(255, 255, 255)');
});

test('rubriques : mouvement réduit, aucun rétrécissement à l’appui', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'pointeur souris requis');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html');
  const tuile = page.locator('button.raccourci[data-recherche="Santé"]');
  await tuile.hover();
  await page.mouse.down();
  await expect(tuile).toHaveCSS('transform', 'none');
  await page.mouse.up();
});
