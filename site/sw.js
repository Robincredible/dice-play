// The service worker: lets the dice work without a connection. It asks the website first, so updates
// arrive as usual (the browser's own short-term copy is skipped for that: it can be ten minutes old), and uses the copy saved in this browser when that fails or takes too long. (main.ts
// saves the files the first time.) Plain JavaScript, because browsers load this file directly.
const CACHE = 'polydice-goblin';
/** How long to wait for the website before using the saved copy (milliseconds). */
const PATIENCE = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** Gets a file from the website and saves it, or gives the saved copy. */
async function answer(request) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) void cache.put(request, res.clone());
    return res;
  });
  fresh.catch(() => {}); // (when nobody waits for it any more)
  const late = new Promise((done) => setTimeout(done, PATIENCE));
  const res = await Promise.race([fresh, late]).catch(() => null);
  return res || (await cache.match(request, { ignoreSearch: true })) || fresh;
}

self.addEventListener('fetch', (e) => {
  if (e.request.cache === 'no-store') return; // (src/update.ts wants the website itself, and never a saved copy)
  if (e.request.method === 'GET' && new URL(e.request.url).origin === self.location.origin) e.respondWith(answer(e.request));
});
