/**
 * Krikbuzz Live — Offline Scorecard Service Worker (Bonus B1)
 *
 * Strategy:
 *   - App shell & hashed assets: cache-first with background refresh
 *   - GET /api/matches/* (scorecard snapshot): network-first, falls back to cached
 *     snapshot with `X-Krikbuzz-Cached: true` so the UI clearly marks it stale!
 *   - Never caches /ws or POST mutations (auth, predictions, chat, ask).
 */
const SHELL_CACHE = 'krikbuzz-shell-v1';
const DATA_CACHE = 'krikbuzz-data-v1';
const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== DATA_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/ws')) return;

  // Network-first for live match JSON so offline users can still inspect last known scorecard.
  if (url.pathname.startsWith('/api/matches/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('X-Krikbuzz-Cached', 'true');
            const body = await cached.blob();
            return new Response(body, { status: cached.status, statusText: cached.statusText, headers });
          }
          return new Response(JSON.stringify({ error: 'Offline and no cached scorecard available' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }),
    );
    return;
  }

  // Never cache other /api endpoints.
  if (url.pathname.startsWith('/api/')) return;

  // Cache-first for app shell & static assets.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
