'use strict';
// Vercel runs this after checkout. Embed hashes so each deployment has a distinct worker.
const process = require('node:process');
const { console } = require('node:console');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.cwd();
const files = ['index.html', 'manifest.webmanifest'];
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const name = dir + '/' + entry.name;
    if (entry.isDirectory()) walk(name);
    else if (/\.(js|mjs|css|woff2|woff)$/.test(name)) files.push(name);
  }
}
walk('assets');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const match of html.matchAll(/(?:src|href)="(assets\/[^"?#]+)"/g)) {
  if (fs.existsSync(path.join(root, match[1]))) files.push(match[1]);
}
files.push('assets/app-icon-192.png', 'assets/app-icon-512.png', 'assets/app-icon-maskable-512.png');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const manifest = {};
for (const name of [...new Set(files)].sort()) {
  manifest['/' + name] = hash(fs.readFileSync(path.join(root, name)));
}
const workerPath = path.join(root, 'sw.js');
const worker = fs.readFileSync(workerPath, 'utf8');
const version = hash(JSON.stringify(manifest) + worker);
const marker = '/* BUILD_MANIFEST */ null';
if (!worker.includes(marker)) throw Error('Marqueur de compilation absent');
fs.writeFileSync(workerPath, worker.replace(marker, JSON.stringify({ version, files: manifest })));
console.log('PWA compilée : ' + version.slice(0, 12) + ', ' + Object.keys(manifest).length + ' fichiers');
