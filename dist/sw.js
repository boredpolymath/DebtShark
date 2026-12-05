const scope = new URL(self.registration.scope);
const scriptDirectory = new URL('./', self.location.href);
const isPages = scope.hostname === 'boredpolymath.github.io';
const isAppScope = scope.href === scriptDirectory.href &&
  (!isPages || scope.pathname === '/DebtShark/');

if (!isAppScope) {
  // Replace an older worker registered at the wrong scope without claiming clients.
  self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
  self.addEventListener('activate', event => event.waitUntil(self.registration.unregister()));
} else {
  const CACHE_PREFIX = 'debtshark:' + scope.href + ':';
  const cacheName = CACHE_PREFIX + 'v7';
  const shellFiles = [
    './', './index.html', './analytics.js', './analytics.css', './styles.css?v=release-v3', './app.js?v=3', './storage.js', './manifest.webmanifest',
    './assets/debtshark-check-32.png?v=4', './assets/debtshark-check-192.png',
    './assets/debtshark-check-512.png', './assets/debtshark-check-512.png?v=4',
    './assets/debtshark-lockup-original.png',
  ];
  const shellUrls = new Set(shellFiles.map(file => new URL(file, scope).href));

  self.addEventListener('install', event => event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...shellUrls].map(url => new Request(url, { cache: 'reload', redirect: 'error' })));
    await self.skipWaiting();
  })()));

  self.addEventListener('activate', event => event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })()));

  self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const isShellFile = shellUrls.has(url.href);
    const pageUrl = url.origin + url.pathname;
    const isLaunch = request.mode === 'navigate' &&
      (pageUrl === scope.href || pageUrl === new URL('index.html', scope).href);
    if (!isShellFile && !isLaunch) return;

    event.respondWith((async () => {
      let response;
      try {
        response = await fetch(request);
      } catch {
        const cache = await caches.open(cacheName);
        return (await cache.match(isShellFile ? request : pageUrl)) || Response.error();
      }
      if (isShellFile && response.ok && !response.redirected) {
        try {
          const cache = await caches.open(cacheName);
          await cache.put(request, response.clone());
        } catch {
          // A full or unavailable cache must not interrupt a network response.
        }
      }
      return response;
    })());
  });
}
