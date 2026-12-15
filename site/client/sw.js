/* Keeps a copy of the game on the device, so the installed app opens and plays without internet.
   build.mjs fills in the file list; a new build gets a new VERSION and replaces the old copy. */
const VERSION = '__VERSION__', FILES = __FILES__, CACHE = 'playordie-' + VERSION;

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));   // all files or none
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('playordie-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/ws/')) return;
  if (r.mode === 'navigate') { if (u.pathname === '/') e.respondWith(page(r)); return; }
  // file addresses carry their fingerprint, so a saved copy is always the right one
  e.respondWith(caches.match(r).then(hit => hit || fetch(r)));
});

/* the newest page when there is internet, the saved one when there is none or it is very slow */
async function page(r) {
  const saved = () => caches.open(CACHE).then(c => c.match('/'));
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 4000);
  try { const res = await fetch('/', { signal: stop.signal, cache: 'no-cache' }); if (res.ok) return res; throw 0; }
  catch { return (await saved()) || Response.error(); }
  finally { clearTimeout(t); }
}
