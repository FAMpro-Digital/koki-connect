'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { execFileSync } = require('node:child_process');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koki-pwa-'));
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'scripts'));
  for (const name of ['app-icon-192.png', 'app-icon-512.png', 'app-icon-maskable-512.png'])
    fs.writeFileSync(path.join(dir, 'assets', name), 'icon');
  fs.writeFileSync(path.join(dir, 'index.html'), '<script src="assets/app.js"></script>');
  fs.writeFileSync(path.join(dir, 'assets/app.js'), 'version 1');
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), '{}');
  for (const name of ['sw.js', 'scripts/build-pwa.cjs'])
    fs.copyFileSync(path.resolve(name), path.join(dir, name));
  execFileSync(process.execPath, ['scripts/build-pwa.cjs'], { cwd: dir });
  return dir;
}
function worker(dir, fetchFile) {
  const stores = new Map(), events = {};
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const m = stores.get(name);
      return { async put(key, res) { m.set(key, res.clone()); }, async match(key) { return m.get(key)?.clone(); } };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); }
  };
  const skips = [];
  const self = { location: { origin: 'https://koki.test' }, clients: { async claim() {} },
    skipWaiting() { skips.push(true); return Promise.resolve(); },
    addEventListener(name, fn) { events[name] = fn; } };
  vm.runInNewContext(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'), {
    self, caches, crypto: webcrypto, URL, Response, Uint8Array, fetch: fetchFile
  });
  async function lifecycle(name) {
    let pending;
    events[name]({ waitUntil(p) { pending = p; } });
    await pending;
  }
  async function request(url, mode = 'cors', method = 'GET') {
    let pending;
    events.fetch({ request: { url, mode, method }, respondWith(p) { pending = p; } });
    return pending ? await pending : undefined;
  }
  const message = data => events.message({ data });
  return { stores, lifecycle, request, skips, message };
}
function localFetch(dir) {
  return async input => {
    const url = typeof input === 'string' ? input : input.url;
    const pathname = new URL(url, 'https://koki.test').pathname;
    return new Response(fs.readFileSync(path.join(dir, pathname)));
  };
}
test('installation complète puis navigation cohérente hors ligne', async () => {
  const dir = fixture();
  try {
    let online = true;
    const sw = worker(dir, async (...args) => {
      if (!online) throw Error('hors ligne');
      return localFetch(dir)(...args);
    });
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    online = false;
    assert.match(await (await sw.request('https://koki.test/', 'navigate')).text(), /assets\/app.js/);
    assert.equal(await (await sw.request('https://koki.test/assets/app.js')).text(), 'version 1');
    assert.equal(await sw.request('https://koki.test/api/data'), undefined);
    assert.equal(await sw.request('https://other.test/assets/app.js'), undefined);
    assert.equal(await sw.request('https://koki.test/assets/app.js', 'cors', 'POST'), undefined);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('une réponse d’une autre version annule l’installation', async () => {
  const dir = fixture();
  try {
    const sw = worker(dir, async input => input === '/assets/app.js' ? new Response('version 2') : localFetch(dir)(input));
    await assert.rejects(sw.lifecycle('install'));
    assert.equal(sw.stores.size, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('une coupure pendant installation conserve les caches précédents', async () => {
  const dir = fixture();
  try {
    const sw = worker(dir, async () => { throw Error('connexion coupée'); });
    sw.stores.set('koki-release-old', new Map());
    await assert.rejects(sw.lifecycle('install'));
    assert.ok(sw.stores.has('koki-release-old'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('activation préserve les livres et supprime les anciennes copies', async () => {
  const dir = fixture();
  try {
    const sw = worker(dir, localFetch(dir));
    sw.stores.set('koki-livres-v1', new Map());
    sw.stores.set('koki-shell-v5', new Map());
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    assert.ok(sw.stores.has('koki-livres-v1'));
    assert.ok(!sw.stores.has('koki-shell-v5'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('installation neuve : le worker attend la page (pas de skipWaiting automatique)', async () => {
  const dir = fixture();
  try {
    const sw = worker(dir, localFetch(dir));
    await sw.lifecycle('install');
    assert.equal(sw.skips.length, 0);
    sw.message({ type: 'autre' });
    assert.equal(sw.skips.length, 0);
    sw.message({ type: 'SKIP_WAITING' });
    assert.equal(sw.skips.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('migration : un appareil qui a encore l’ancien worker prend la nouvelle version sans attendre', async () => {
  const dir = fixture();
  try {
    const sw = worker(dir, localFetch(dir));
    sw.stores.set('koki-runtime-v5', new Map());
    await sw.lifecycle('install');
    assert.equal(sw.skips.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('migration : si l’installation échoue, l’ancien worker n’est pas remplacé', async () => {
  const dir = fixture();
  try {
    const sw = worker(dir, async () => { throw Error('connexion coupée'); });
    sw.stores.set('koki-shell-v5', new Map());
    await assert.rejects(sw.lifecycle('install'));
    assert.equal(sw.skips.length, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
