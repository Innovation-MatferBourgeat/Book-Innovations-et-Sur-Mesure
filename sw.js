// ── Matfer Bourgeat Product Book — Service Worker ──
// rev 2026-09-17 : images raw GitHub mises en cache en mode CORS
var CACHE = 'mb-book-v2';
var SHELL = [
  '/Book-Innovations-et-Sur-Mesure/',
  '/Book-Innovations-et-Sur-Mesure/index.html',
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400&family=Jost:wght@200;300;400&display=swap'
];

// ── Install: pre-cache the app shell ──
self.addEventListener('install', function(e) {
  e.waitUntil(
    caches.open(CACHE).then(function(cache) {
      return cache.addAll(SHELL);
    }).then(function() {
      return self.skipWaiting();
    })
  );
});

// ── Activate: clean old caches ──
self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE; })
            .map(function(k) { return caches.delete(k); })
      );
    }).then(function() {
      return self.clients.claim();
    })
  );
});

// ── Fetch strategy ──
self.addEventListener('fetch', function(e) {
  var url = e.request.url;

  // GitHub API: network-first, cache successful responses
  if (url.indexOf('api.github.com') >= 0) {
    e.respondWith(
      fetch(e.request).then(function(res) {
        if (res.ok) {
          var clone = res.clone();
          caches.open(CACHE).then(function(c) { c.put(e.request, clone); });
        }
        return res;
      }).catch(function() {
        return caches.match(e.request).then(function(cached) {
          return cached || Response.error();
        });
      })
    );
    return;
  }

  // Raw GitHub images: cache-first
  if (url.indexOf('raw.githubusercontent.com') >= 0) {
    e.respondWith(
      // <img> sends a no-cors request -> opaque response (res.ok = false, never cached).
      // GitHub raw sends "Access-Control-Allow-Origin: *", so refetch in CORS mode
      // to get a normal, cacheable response (no opaque padding in the quota).
      caches.match(url, { ignoreVary: true }).then(function(cached) {
        if (cached) return cached;
        return fetch(new Request(url, { mode: 'cors', credentials: 'omit' })).then(function(res) {
          if (res.ok) {
            var clone = res.clone();
            caches.open(CACHE).then(function(c) { c.put(url, clone); });
          }
          return res;
        }).catch(function() { return Response.error(); });
      })
    );
    return;
  }

  // App shell (HTML + fonts): cache-first, network fallback
  // IMPORTANT: always serve index.html from cache when offline
  if (url.indexOf('/Book-Innovations-et-Sur-Mesure/') >= 0 &&
      (url.endsWith('/') || url.endsWith('index.html') || url.indexOf('?') > 0)) {
    e.respondWith(
      caches.match('/Book-Innovations-et-Sur-Mesure/index.html').then(function(cached) {
        if (cached) {
          // Also try network to update cache, but return cached immediately
          fetch(e.request).then(function(res) {
            if (res.ok) caches.open(CACHE).then(function(c) { c.put(e.request, res); });
          }).catch(function() {});
          return cached;
        }
        return fetch(e.request);
      })
    );
    return;
  }

  // Everything else: cache-first
  e.respondWith(
    caches.match(e.request).then(function(cached) {
      if (cached) return cached;
      return fetch(e.request).then(function(res) {
        if (res.ok && e.request.method === 'GET') {
          var clone = res.clone();
          caches.open(CACHE).then(function(c) { c.put(e.request, clone); });
        }
        return res;
      }).catch(function() { return Response.error(); });
    })
  );
});