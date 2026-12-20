// Scénarios PWA en vrai navigateur (Service Worker actif) : connexion lente, coupure, mise à jour après déploiement.
// Chaque test démarre son propre serveur local (tests/e2e/pwa/helpers/serveur-pwa.mjs) : aucun accès distant.
// Navigateur : celui de Playwright, ou Chrome/Chromium indiqué par KOKI_CHROME_PATH (ex. /usr/bin/google-chrome).
import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.KOKI_CHROME_PATH || undefined;
const lancement = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: './pwa',
  testMatch: '**/*.spec.mjs',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results-pwa',
  use: { serviceWorkers: 'allow', trace: 'retain-on-failure', locale: 'fr-SN', timezoneId: 'Africa/Dakar' },
  projects: [
    { name: 'bureau-chrome', use: { ...devices['Desktop Chrome'], launchOptions: lancement } },
    // Émulation d'un téléphone Android sous Chromium (écran, agent, tactile). Ce n'est pas un appareil réel.
    { name: 'android-chrome', use: { ...devices['Pixel 7'], launchOptions: lancement } },
  ],
});
