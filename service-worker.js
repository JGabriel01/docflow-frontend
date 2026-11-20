/**
 * DocFlow PWA — Service Worker
 * Cache estático do App Shell e proteção Network-Only para chamadas à docflow-api.
 */

const CACHE_NAME = 'docflow-pwa-v2.0.6';

const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/design-system.css',
  '/css/style.css',
  '/css/app-shell.css',
  '/css/liquid-glass.css',
  '/js/config.js',
  '/js/main.js',
  '/js/api.js',
  '/js/app.js',
  '/assets/icons/icon-192x192.png',
  '/assets/icons/icon-512x512.png',
  '/assets/icons/folder.svg',
  '/assets/icons/moon.svg',
  '/assets/icons/sun.svg',
  '/assets/icons/arrow-white.svg',
  '/assets/icons/arrow-light.svg',
  '/assets/icons/arrow-dark.svg',
  '/assets/icons/back-light.svg',
  '/assets/icons/back-dark.svg',
  '/assets/icons/building-light.svg',
  '/assets/icons/building-dark.svg',
  '/assets/icons/check-sm.svg',
  '/assets/icons/close-light.svg',
  '/assets/icons/close-dark.svg',
  '/assets/icons/lock-light.svg',
  '/assets/icons/lock-dark.svg',
  '/assets/icons/plus.svg',
  '/assets/icons/search-light.svg',
  '/assets/icons/search-dark.svg',
  '/assets/icons/share-light.svg',
  '/assets/icons/share-dark.svg',
  '/assets/icons/download-light.svg',
  '/assets/icons/download-dark.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Nunca intercepta/cacheia métodos mutáveis (POST, PUT, PATCH, DELETE)
  if (request.method !== 'GET') {
    event.respondWith(fetch(request));
    return;
  }

  // Chamadas externas à docflow-api ou requisições JSON: Network-Only
  const acceptHeader = request.headers.get('accept') || '';
  const isCrossOrigin = url.origin !== self.location.origin;
  const isApiJsonRequest = acceptHeader.includes('application/json');

  if (isCrossOrigin || isApiJsonRequest) {
    event.respondWith(fetch(request));
    return;
  }

  // Navegação SPA (rotas de página): Network-First com fallback para /index.html em 404 ou offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            return networkResponse;
          }
          return caches.match('/index.html').then((cached) => cached || caches.match('/') || networkResponse);
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Assets estáticos locais (CSS, JS, ícones, manifest): Cache-First com atualização em segundo plano
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, networkResponse.clone());
              });
            }
          })
          .catch(() => {});
        return cachedResponse;
      }

      return fetch(request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, clone);
          });
        }
        return networkResponse;
      });
    })
  );
});
