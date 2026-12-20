// Serveur de test pilotable pour les scénarios PWA : un mini-site publié en plusieurs « déploiements » (v1, v2…),
// compilé avec le VRAI scripts/build-pwa.cjs, servi avec le VRAI sw.js et le VRAI assets/portail/sw-register.js.
// Le test peut ralentir le réseau, le couper, mettre un fichier en panne, ou publier un nouveau déploiement.
// Écoute sur 127.0.0.1 uniquement. Aucun accès à Supabase ni à la production.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const RACINE = fileURLToPath(new URL('../../../../', import.meta.url));
const { compiler } = require(path.join(RACINE, 'scripts/build-pwa.cjs'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp' };

// Contenu d'un déploiement : toutes les parties affichent la même étiquette (« v1 », « v2 »…).
// Si deux parties affichent des étiquettes différentes, des fichiers de versions différentes ont été mélangés.
function ecrireSite(dir, v, { worker, register, compile }) {
  const ecrire = (nom, contenu) => { fs.mkdirSync(path.dirname(path.join(dir, nom)), { recursive: true }); fs.writeFileSync(path.join(dir, nom), contenu); };
  ecrire('index.html', `<!doctype html><html lang="fr" data-v="${v}"><head><meta charset="utf-8"><title>Koki ${v}</title>
<link rel="manifest" href="manifest.webmanifest"><link rel="stylesheet" href="assets/style.css"></head><body>
<main><h1 id="v-html">${v}</h1><p id="v-css"></p><p id="v-js"></p><p id="v-data"></p><p id="v-module"></p>
<form id="formulaire"><label for="note">Note</label><textarea id="note"></textarea><button type="submit">Envoyer</button></form></main>
<script defer src="assets/app.js"></script><script type="module" src="assets/module.mjs"></script>
<script defer src="assets/portail/sw-register.js"></script></body></html>`);
  ecrire('manifest.webmanifest', JSON.stringify({ name: 'Koki test', start_url: '/', display: 'standalone', icons: [] }));
  for (const i of ['192', '512', 'maskable-512']) ecrire(`assets/app-icon-${i}.png`, 'icone');
  ecrire('assets/style.css', `#v-css::before{content:"${v}"}`);
  ecrire('assets/app.js', `document.getElementById('v-js').textContent='${v}';fetch('assets/data.json').then(r=>r.json()).then(d=>{document.getElementById('v-data').textContent=d.v}).catch(()=>{document.getElementById('v-data').textContent='erreur'});`);
  ecrire('assets/module.mjs', `import {etiquette} from './etiquette.mjs';document.getElementById('v-module').textContent=etiquette;`);
  ecrire('assets/etiquette.mjs', `export const etiquette='${v}';`);
  ecrire('assets/data.json', JSON.stringify({ v }));
  ecrire('assets/portail/sw-register.js', fs.readFileSync(register, 'utf8'));
  ecrire('sw.js', fs.readFileSync(worker, 'utf8'));
  if (compile) compiler(dir);
}

export async function demarrer() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'koki-pwa-e2e-'));
  const etat = { delai: 0, delaiPar: {}, coupure: false, enPanne: new Set(), courant: null, melange: null, requetes: [] };
  const deploiements = new Map();
  const serveur = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    etat.requetes.push(url.pathname);
    const repondre = () => {
      if (etat.coupure) { req.socket.destroy(); return; }
      if (etat.enPanne.has(url.pathname)) { res.writeHead(500).end('panne'); return; }
      let nom = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
      // Propagation en cours : un fichier peut encore venir d'un autre déploiement.
      const dossier = etat.melange && etat.melange.fichiers.has('/' + nom) ? deploiements.get(etat.melange.depuis) : deploiements.get(etat.courant);
      const complet = path.normalize(path.join(dossier, nom));
      if (!complet.startsWith(dossier) || !fs.existsSync(complet) || !fs.statSync(complet).isFile()) { res.writeHead(404).end('absent'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(complet)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(fs.readFileSync(complet));
    };
    const attente = etat.delaiPar[url.pathname] ?? etat.delai;
    if (attente) setTimeout(repondre, attente); else repondre();
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const adresse = 'http://127.0.0.1:' + serveur.address().port;
  return {
    adresse, etat,
    // Publie un déploiement. options.ancien = ancien worker + ancien enregistrement (ceux d'avant la correction).
    deployer(v, { ancien = false, melange = null } = {}) {
      const dir = path.join(base, v + (ancien ? '-ancien' : ''));
      if (!deploiements.has(v + (ancien ? '-ancien' : ''))) {
        fs.mkdirSync(dir, { recursive: true });
        ecrireSite(dir, v, ancien
          ? { worker: path.join(RACINE, 'tests/e2e/pwa/fixtures/ancien-sw.js'), register: path.join(RACINE, 'tests/e2e/pwa/fixtures/ancien-register.js'), compile: false }
          : { worker: path.join(RACINE, 'sw.js'), register: path.join(RACINE, 'assets/portail/sw-register.js'), compile: true });
        deploiements.set(v + (ancien ? '-ancien' : ''), dir);
      }
      etat.courant = v + (ancien ? '-ancien' : '');
      etat.melange = melange;
    },
    async arreter() { await new Promise((ok) => serveur.close(ok)); serveur.closeAllConnections?.(); fs.rmSync(base, { recursive: true, force: true }); },
  };
}

// Étiquettes affichées par chaque partie de la page : toutes identiques = une seule version.
export async function etiquettes(page) {
  return page.evaluate(() => ({
    html: document.getElementById('v-html')?.textContent,
    css: getComputedStyle(document.getElementById('v-css'), '::before').content.replaceAll('"', ''),
    js: document.getElementById('v-js')?.textContent,
    data: document.getElementById('v-data')?.textContent,
    module: document.getElementById('v-module')?.textContent,
  }));
}
export const tout = (e, v) => Object.values(e).every((x) => x === v);
