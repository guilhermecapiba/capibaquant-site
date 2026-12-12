self.addEventListener('install', function (event) {
  event.waitUntil(caches.open('capibaquant-shell-v1').then(function (cache) {
    return cache.addAll(['/', '/styles.css', '/app.js', '/manifest.webmanifest']);
  }));
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== 'capibaquant-shell-v1'; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  if (url.hostname === 'raw.githubusercontent.com' || url.pathname.indexOf('capibaquant_feed.json') >= 0) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }
  event.respondWith(caches.match(event.request).then(function (cached) {
    return cached || fetch(event.request);
  }));
});
