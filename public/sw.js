/* Keeps Koban's own files on the phone, so it opens with no signal. Money data is not here: app.js keeps that.
   build.js writes FILES (every file with its hash) when the site is deployed, so any change to the site changes this
   file, and the browser then fetches the new version in the background. A version is kept whole or not at all. */
const FILES = {/*FILES*/};
const NAME = 'koban-/*VERSION*/';

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function get(u) {
  const r = await fetch(u, { cache: 'reload' });
  if (!r.ok || r.redirected) throw new Error(u + ' ' + r.status);
  if (!hex(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer())).startsWith(FILES[u])) throw new Error(u + ' is from another version');
  return r;
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const all = await Promise.all(Object.keys(FILES).map(async u => [u, await get(u)]));
  const c = await caches.open(NAME);
  await Promise.all(all.map(([u, r]) => c.put(u, r)));
  await self.skipWaiting(); // never waits for the open page to agree, so an old version cannot hold on
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('koban-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Plain /config.js is left alone on purpose: inside the Android app, the app answers it.
  const key = e.request.mode === 'navigate' && u.pathname === '/' ? '/' : u.pathname + u.search;
  if (!(key in FILES)) return;
  e.respondWith(caches.open(NAME).then(c => c.match(key)).then(r => r || fetch(e.request)));
});
