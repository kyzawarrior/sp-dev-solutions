/*
 * Kurz opcí — service worker. Díky němu kurz funguje i bez připojení.
 * Při instalaci uloží index.html a všechny místní soubory, na které index odkazuje
 * (seznam se čte přímo z index.html, takže nové lekce není potřeba sem dopisovat).
 * Soubory se servírují z mezipaměti a na pozadí se obnovují; nová verze se projeví
 * při dalším otevření. Písmo z Google Fonts se ukládá, jakmile se jednou načte.
 * Při větší změně stačí zvýšit VERSION.
 */
var VERSION = '1.0.0-r1';
var CACHE = 'kurz-opci-' + VERSION;
var FONT_CACHE = 'kurz-opci-fonts-1';
var CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

function localAssets(html) {
  var out = [];
  var re = /\s(?:src|href)="([^"#?]+)"/g;
  var m;
  while ((m = re.exec(html))) {
    var u = m[1];
    if (/^(?:[a-z]+:)?\/\//i.test(u) || /^(?:data|mailto|javascript):/i.test(u)) continue;
    if (out.indexOf(u) < 0) out.push(u);
  }
  return out;
}

function store(cache, url) {
  return fetch(url, { cache: 'no-cache' }).then(function (res) {
    if (res && res.ok) return cache.put(url, res.clone()).then(function () { return res; });
    return null;
  }).catch(function () { return null; });
}

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return store(cache, 'index.html').then(function (res) {
      var more = [];
      var parse = res ? res.text().then(function (t) { more = localAssets(t); }) : Promise.resolve();
      return parse.then(function () {
        var all = CORE.concat(more).filter(function (u, i, a) { return u !== 'index.html' && a.indexOf(u) === i; });
        return Promise.all(all.map(function (u) { return store(cache, u); }));
      });
    });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) {
      if (k.indexOf('kurz-opci-') === 0 && k !== CACHE && k !== FONT_CACHE) return caches.delete(k);
      return null;
    }));
  }).then(function () { return self.clients.claim(); }));
});

function staleWhileRevalidate(event, cacheName, request, key) {
  return caches.open(cacheName).then(function (cache) {
    var lookup = key ? cache.match(key) : cache.match(request, { ignoreSearch: true });
    return lookup.then(function (hit) {
      var update = fetch(request).then(function (res) {
        // Ukládáme jen úspěšné odpovědi (u písem i „opaque“ odpovědi z cizí domény).
        if (res && (res.ok || res.type === 'opaque')) {
          return cache.put(key || request, res.clone()).then(function () { return res; });
        }
        return res;
      }).catch(function () { return null; });
      if (hit) {
        event.waitUntil(update);
        return hit;
      }
      return update.then(function (res) { return res || Response.error(); });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(event, FONT_CACHE, req));
    return;
  }
  if (url.origin !== self.location.origin) return;

  var scope = new URL(self.registration.scope).pathname;
  if (req.mode === 'navigate' && (url.pathname === scope || url.pathname === scope + 'index.html')) {
    // Kořen aplikace i index.html sdílejí jednu uloženou stránku (trasy jsou v #hashi).
    event.respondWith(staleWhileRevalidate(event, CACHE, req, 'index.html'));
    return;
  }

  event.respondWith(staleWhileRevalidate(event, CACHE, req));
});
