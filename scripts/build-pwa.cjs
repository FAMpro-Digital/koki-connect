'use strict';
// Exécuté par Vercel après le checkout (vercel.json : buildCommand).
// Calcule l'empreinte SHA-256 de chaque fichier de l'application et l'incruste dans sw.js :
// chaque déploiement a ainsi un Service Worker distinct, qui installe TOUS ses fichiers ou AUCUN.
// Écrit aussi pwa-version.json (tout petit, jamais mis en cache) : la page s'en sert pour tester la connexion
// et détecter une nouvelle version sans télécharger sw.js.
// Usage : node scripts/build-pwa.cjs [dossier-du-site]   (par défaut : le dossier courant)
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MARQUEUR = '/* BUILD_MANIFEST */ null';
// Fichiers de configuration propres à l'environnement : jamais figés dans une version.
const CONFIGURATION = /(^|\/)(backend|environment)\.json$|^assets\/business\/config\.json$/;
// Les très gros fichiers ne sont pas préchargés (installation trop lourde sur une connexion faible).
const TAILLE_MAX = 400 * 1024;
const EXTENSIONS = /\.(js|mjs|css|json|webp|svg|png|jpe?g|gif|ico|woff2?)$/i;
const FIXES = ['index.html', 'manifest.webmanifest', 'favicon.ico',
  'assets/app-icon-180.png', 'assets/app-icon-192.png', 'assets/app-icon-512.png', 'assets/app-icon-maskable-512.png'];

const empreinte = (data) => crypto.createHash('sha256').update(data).digest('hex');

function parcourir(racine, dossier, sortie) {
  for (const entree of fs.readdirSync(path.join(racine, dossier), { withFileTypes: true })) {
    const nom = dossier + '/' + entree.name;
    if (entree.isDirectory()) parcourir(racine, nom, sortie);
    else if (EXTENSIONS.test(nom) && !CONFIGURATION.test(nom) && fs.statSync(path.join(racine, nom)).size <= TAILLE_MAX) sortie.push(nom);
  }
}

// Une référence (index.html, import de module) vers un fichier absent est une erreur de déploiement :
// mieux vaut un build qui échoue qu'une version qui s'installe avec un trou.
function verifierReferences(racine, fichiers) {
  const presents = new Set(fichiers);
  const html = fs.readFileSync(path.join(racine, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="(assets\/[^"?#]+)"/g)) {
    if (!fs.existsSync(path.join(racine, m[1]))) throw Error('Fichier référencé par index.html introuvable : ' + m[1]);
  }
  for (const f of fichiers.filter((x) => /\.mjs$/.test(x))) {
    const source = fs.readFileSync(path.join(racine, f), 'utf8');
    for (const m of source.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const cible = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
      if (!presents.has(cible)) throw Error('Module importé par ' + f + ' absent de la version : ' + cible);
    }
  }
}

function compiler(racine, { ecrire = true } = {}) {
  // favicon et icône Apple sont facultatifs ; les autres fichiers fixes sont obligatoires (la lecture échoue sinon).
  const fichiers = FIXES.filter((f) => !/favicon|app-icon-180/.test(f) || fs.existsSync(path.join(racine, f)));
  parcourir(racine, 'assets', fichiers);
  const uniques = [...new Set(fichiers)].sort();
  verifierReferences(racine, uniques);
  const manifeste = {};
  for (const nom of uniques) manifeste['/' + nom] = empreinte(fs.readFileSync(path.join(racine, nom)));
  const chemin = path.join(racine, 'sw.js');
  const worker = fs.readFileSync(chemin, 'utf8');
  if (!worker.includes(MARQUEUR)) throw Error('Marqueur de compilation absent (sw.js est-il déjà compilé ?)');
  const version = empreinte(JSON.stringify(manifeste) + worker);
  if (ecrire) {
    fs.writeFileSync(chemin, worker.replace(MARQUEUR, JSON.stringify({ version, files: manifeste })));
    fs.writeFileSync(path.join(racine, 'pwa-version.json'), JSON.stringify({ version }));
  }
  return { version, fichiers: Object.keys(manifeste).length, manifeste };
}

module.exports = { compiler, CONFIGURATION, TAILLE_MAX };

if (require.main === module) {
  const racine = path.resolve(process.argv[2] || process.cwd());
  const r = compiler(racine);
  console.log('PWA compilée : ' + r.version.slice(0, 12) + ', ' + r.fichiers + ' fichiers');
}
