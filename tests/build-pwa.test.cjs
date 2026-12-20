'use strict';
// Le build PWA (scripts/build-pwa.cjs) : ce qui entre dans une version, et ce qui doit faire échouer le déploiement.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compiler, TAILLE_MAX } = require('../scripts/build-pwa.cjs');

function site(modifier = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koki-build-'));
  const ecrire = (nom, contenu) => { fs.mkdirSync(path.dirname(path.join(dir, nom)), { recursive: true }); fs.writeFileSync(path.join(dir, nom), contenu); };
  ecrire('index.html', '<link rel="stylesheet" href="assets/a.css"><script defer src="assets/a.js"></script><script type="module" src="assets/m.mjs"></script>');
  ecrire('manifest.webmanifest', '{}');
  ecrire('sw.js', "const BUILD = /* BUILD_MANIFEST */ null;");
  for (const i of ['192', '512', 'maskable-512']) ecrire('assets/app-icon-' + i + '.png', 'icone');
  ecrire('assets/a.css', 'body{}'); ecrire('assets/a.js', 'v1'); ecrire('assets/m.mjs', "import './n.mjs';");
  ecrire('assets/n.mjs', 'export {}');
  ecrire('assets/data.json', '{"x":1}'); ecrire('assets/logo.webp', 'img'); ecrire('assets/dessin.svg', '<svg/>');
  ecrire('assets/portail/backend.json', '{}'); ecrire('assets/portail/environment.json', '{}'); ecrire('assets/business/config.json', '{}');
  modifier(ecrire, dir);
  return dir;
}
const nettoyer = (dir) => fs.rmSync(dir, { recursive: true, force: true });

test('une version contient le code ET les données et images (utilisables hors ligne)', () => {
  const dir = site();
  try {
    const { manifeste } = compiler(dir);
    for (const f of ['/index.html', '/manifest.webmanifest', '/assets/a.js', '/assets/a.css', '/assets/m.mjs', '/assets/n.mjs', '/assets/data.json', '/assets/logo.webp', '/assets/dessin.svg'])
      assert.ok(manifeste[f], f);
  } finally { nettoyer(dir); }
});
test('les fichiers de configuration d’environnement ne sont jamais figés dans une version', () => {
  const dir = site();
  try {
    const { manifeste } = compiler(dir);
    for (const f of ['/assets/portail/backend.json', '/assets/portail/environment.json', '/assets/business/config.json']) assert.equal(manifeste[f], undefined, f);
  } finally { nettoyer(dir); }
});
test('les très gros fichiers ne sont pas préchargés (installation légère sur connexion faible)', () => {
  const dir = site((ecrire) => ecrire('assets/gros.png', Buffer.alloc(TAILLE_MAX + 1)));
  try { assert.equal(compiler(dir).manifeste['/assets/gros.png'], undefined); } finally { nettoyer(dir); }
});
test('le build écrit le worker compilé et pwa-version.json avec la même version', () => {
  const dir = site();
  try {
    const { version } = compiler(dir);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'pwa-version.json'), 'utf8')).version, version);
    assert.ok(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').includes(version));
    assert.throws(() => compiler(dir), /Marqueur de compilation absent/, 'un worker déjà compilé est refusé');
  } finally { nettoyer(dir); }
});
test('la version change dès qu’un seul octet d’un fichier change, et pas autrement', () => {
  const a = site(), b = site(), c = site((ecrire) => ecrire('assets/a.js', 'v2'));
  try {
    assert.equal(compiler(a, { ecrire: false }).version, compiler(b, { ecrire: false }).version);
    assert.notEqual(compiler(a, { ecrire: false }).version, compiler(c, { ecrire: false }).version);
  } finally { nettoyer(a); nettoyer(b); nettoyer(c); }
});
test('un fichier référencé par index.html mais absent fait échouer le build (pas de version avec un trou)', () => {
  const dir = site((ecrire, d) => fs.rmSync(path.join(d, 'assets/a.js')));
  try { assert.throws(() => compiler(dir), /introuvable : assets\/a\.js/); } finally { nettoyer(dir); }
});
test('un module importé mais absent de la version fait échouer le build', () => {
  const dir = site((ecrire, d) => fs.rmSync(path.join(d, 'assets/n.mjs')));
  try { assert.throws(() => compiler(dir), /absent de la version : assets\/n\.mjs/); } finally { nettoyer(dir); }
});
test('le vrai site se compile : tous ses modules et fichiers référencés sont dans la version', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koki-reel-'));
  try {
    for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'favicon.ico']) fs.copyFileSync(f, path.join(dir, f));
    fs.cpSync('assets', path.join(dir, 'assets'), { recursive: true });
    const { manifeste, fichiers } = compiler(dir);
    assert.ok(fichiers > 90);
    for (const f of ['/assets/portail/numeros-utiles.json', '/assets/koki-carte.json', '/assets/commerce/catalogue.json', '/assets/transport/config.json', '/assets/entete-koki.webp', '/assets/portail/versions.css', '/favicon.ico'])
      assert.ok(manifeste[f], f);
    assert.equal(manifeste['/assets/portail/backend.json'], undefined);
    assert.equal(manifeste['/assets/business/config.json'], undefined);
  } finally { nettoyer(dir); }
});
