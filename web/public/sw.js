// Service worker minimale per Quota.
//
// Strategia prudente: rete prima per le navigazioni (così un deploy si vede
// subito), cache solo come fallback offline; nessuna intercettazione delle API.
//
// Le cache HTML di `/quick` e dell'app principale sono separate: aprire la
// pagina di spesa rapida non deve sovrascrivere lo shell dell'app (e viceversa),
// altrimenti offline si vedrebbe il manifest o il titolo sbagliato.
const APP_CACHE = 'quota-app-v5';
const QUICK_CACHE = 'quota-quick-v5';
const ASSET_CACHE = 'quota-assets-v5';
const QUOTA_CACHES = new Set([APP_CACHE, QUICK_CACHE, ASSET_CACHE]);

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Pulizia limitata alle sole cache di Quota: non tocchiamo cache di altre
      // app ospitate sulla stessa origine.
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('quota-') && !QUOTA_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isQuickPath(pathname) {
  return pathname === '/quick' || pathname === '/quick/' || pathname === '/quick.html';
}

/** Scrive nella cache senza bloccare la risposta, ma tenendo vivo il worker. */
function putInCache(event, cacheName, key, response) {
  const copy = response.clone();
  event.waitUntil(caches.open(cacheName).then((cache) => cache.put(key, copy)));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Le API restano sempre in rete: nessun dato stantio.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    const quick = isQuickPath(url.pathname);
    const cacheName = quick ? QUICK_CACHE : APP_CACHE;
    const shellKey = quick ? '/quick.html' : '/index.html';
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) putInCache(event, cacheName, shellKey, response);
          return response;
        })
        .catch(() =>
          caches.match(shellKey).then(
            (hit) =>
              hit ??
              // Se manca lo shell specifico, l'app principale è comunque
              // un'interfaccia valida (i dati restano in rete).
              caches.match('/index.html').then((fallback) => fallback ?? Response.error()),
          ),
        ),
    );
    return;
  }

  // Gli asset in /assets/ hanno un hash nel nome: cache-first è sicuro.
  // Gli altri file (manifest, favicon, icone) non sono hashati: prima la rete,
  // così un aggiornamento si vede subito, con la cache solo come fallback offline.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((hit) => {
        if (hit) return hit;
        return fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            putInCache(event, ASSET_CACHE, request, response);
          }
          return response;
        });
      }),
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          putInCache(event, ASSET_CACHE, request, response);
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit ?? Response.error())),
  );
});

// Notifiche push: il server invia un JSON { title, body, url, tag }.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Quota', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Quota';
  const options = {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || undefined,
    data: { url: data.url || '/' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Tocco sulla notifica: riusa una finestra aperta dell'app o ne apre una nuova.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          if ('navigate' in client && client.url !== target) {
            try {
              await client.navigate(target);
            } catch {
              // Se la navigazione non è consentita, almeno porta in primo piano.
            }
          }
          return client.focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
    }),
  );
});
