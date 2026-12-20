'use strict';
// Replaced during the deployment build. An unbuilt worker never installs.
const BUILD = /* BUILD_MANIFEST */ null;
const PREFIX = 'koki-release-';
const CACHE = BUILD && PREFIX + BUILD.version;
const FILES = BUILD && BUILD.files;
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
async function installRelease() {
  if (!BUILD) throw Error('Compilation PWA requise');
  const cache = await caches.open(CACHE);
  const entries = Object.entries(FILES);
  let next = 0;
  async function consume() {
    while (next < entries.length) {
      const [url, digest] = entries[next++];
      const response = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
      if (!response.ok || response.redirected || /\b(private|no-store)\b/i.test(response.headers.get('cache-control') || ''))
        throw Error('Fichier indisponible : ' + url);
      const actual = hex(await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer()));
      if (actual !== digest) throw Error('Version incohérente : ' + url);
      await cache.put(url, response);
    }
  }
  // Wait for every worker before deleting a failed installation.
  const results = await Promise.allSettled(Array.from({ length: 8 }, consume));
  if (results.some(r => r.status === 'rejected')) {
    await caches.delete(CACHE);
    throw Error('Installation incomplète');
  }
}
// Migration unique : un appareil qui a encore l'ancien worker (caches koki-shell-/koki-runtime-, copies mélangées)
// ne doit pas attendre la fermeture de toutes ses fenêtres. Une version déjà « release » attend, elle, la page.
async function ancienWorkerPresent() {
  return (await caches.keys()).some(k => /^koki-(shell|runtime)-/.test(k));
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const migration = await ancienWorkerPresent();
  await installRelease();
  if (migration) await self.skipWaiting();
})()));
// Pas de skipWaiting automatique : la page choisit le bon moment (aucun formulaire en cours) et demande l'activation.
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if ((key.startsWith(PREFIX) && key !== CACHE) || /^koki-(shell|runtime)-/.test(key))
      await caches.delete(key);
  }
  await self.clients.claim();
})()));
async function releaseFile(path, request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(path);
  if (saved) return saved;
  // Storage may have been evicted. Never cache an unverified replacement.
  const response = await fetch(request, { cache: 'no-store' });
  if (!response.ok || hex(await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())) !== FILES[path])
    return Response.error();
  return response;
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (!BUILD || req.method !== 'GET' || url.origin!==self.location.origin) return;
  if (req.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
    e.respondWith(releaseFile('/index.html', req));
  } else if (Object.prototype.hasOwnProperty.call(FILES, url.pathname)) {
    e.respondWith(releaseFile(url.pathname, req));
  } else if (req.mode === 'navigate' && /^\/(p|f)\/[a-f0-9-]{36}$/.test(url.pathname)) {
    e.respondWith(fetch(req).catch(() => {
      const [, type, id] = url.pathname.split('/');
      return Response.redirect(new URL('/?' + (type === 'p' ? 'publication' : 'fiche') + '=' + id, url.origin).href, 302);
    }));
  }
});
// Push volontaire : aucun contenu de commande sur l'écran verrouillé et aucune URL fournie par le message.
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{};}catch{}
 event.waitUntil(self.registration.showNotification('Koki Connect',{
  body:'Une nouvelle information vous attend. Ouvrez vos notifications.',
  tag:typeof data.tag==='string'?data.tag.slice(0,100):'koki-notification',
  data:{url:new URL('./?notifications=1',self.registration.scope).href}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=new URL('./?notifications=1',self.registration.scope).href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
  for(const client of clients){if(new URL(client.url).origin===self.location.origin){await client.focus();client.postMessage({type:'koki-notifications-open'});return;}}
  await self.clients.openWindow(url);
 }));
});

