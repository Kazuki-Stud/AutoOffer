const CACHE_NAME = 'autooffer-pwa-v8';
const PRECACHE_BUILD_ASSETS = [];
const ASSETS = Array.from(new Set([
    './',
    './index.html',
    './manifest.webmanifest',
    './image.svg',
    './icon-192.png',
    './icon-512.png',
    ...PRECACHE_BUILD_ASSETS,
]));

self.addEventListener('install', (event) => {
event.waitUntil(
caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
);
self.skipWaiting();
});

self.addEventListener('activate', (event) => {
event.waitUntil(
caches.keys().then((keys) =>
Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
)
);
self.clients.claim();
});

self.addEventListener('fetch', (event) => {
if (event.request.method !== 'GET') return;
if (!event.request.url.startsWith('http')) return;

    const reqUrl = new URL(event.request.url);
    if (
        reqUrl.origin !== self.location.origin ||
        reqUrl.pathname.includes('/api/') ||
        reqUrl.pathname.includes('/@vite') ||
        reqUrl.pathname.includes('/node_modules/')
    ) {
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then((networkResponse) => {
                if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
                }
                return networkResponse;
            })
            .catch(async () => {
                const cached = await caches.match(event.request, { ignoreSearch: true });
                if (cached) return cached;
                if (event.request.mode === 'navigate') {
                    const fallback = await caches.match('./index.html');
                    if (fallback) return fallback;
                }
                return Response.error();
            })
    );
});