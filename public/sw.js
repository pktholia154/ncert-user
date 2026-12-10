/* NCERT+ Studio Service Worker — Zero-Conflict Network-First PWA Runtime (v7) */
const CACHE_VERSION = 'ncert-plus-pwa-v7';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PAGE_CACHE = `${CACHE_VERSION}-pages`;

// Never precache HTML documents or /_next/ bundles — only immutable PWA icons.
const PRECACHE_ASSETS = [
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
];

const TRACKING_PARAMS = [
  'source',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
];

function toCanonicalCacheKey(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    for (const param of TRACKING_PARAMS) {
      parsed.searchParams.delete(param);
    }
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    if (parsed.pathname === '/en') {
      parsed.pathname = '/';
    } else if (parsed.pathname.startsWith('/en/')) {
      parsed.pathname = parsed.pathname.slice(3) || '/';
    }
    return parsed.origin + parsed.pathname.toLowerCase() + parsed.search;
  } catch {
    return rawUrl;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            // Always clear prior version caches AND reset PAGE_CACHE on every SW activation
            // so pre-deploy offline HTML can never conflict with fresh deployments.
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'CLEAR_PAGE_CACHE') {
    event.waitUntil(caches.delete(PAGE_CACHE));
  } else if (type === 'CLEAR_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle same-origin GET requests
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Never intercept Next.js runtime/static chunks (browser HTTP cache + CDN handle immutable hashed chunks),
  // API routes, private student routes, sitemaps/robots, OG images, or Next.js RSC wire payloads.
  if (
    url.pathname.startsWith('/_next/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/progress' ||
    url.pathname === '/profile' ||
    url.pathname === '/saved' ||
    url.pathname.endsWith('/progress') ||
    url.pathname.endsWith('/profile') ||
    url.pathname.endsWith('/saved') ||
    url.pathname.startsWith('/.well-known/') ||
    url.pathname === '/og' ||
    url.pathname === '/sitemap.xml' ||
    url.pathname.startsWith('/sitemaps/') ||
    url.pathname === '/robots.txt' ||
    url.searchParams.has('_rsc') ||
    request.headers.get('rsc') === '1' ||
    request.headers.has('next-router-state-tree') ||
    request.headers.has('next-router-prefetch') ||
    request.headers.has('next-router-segment-prefetch')
  ) {
    return;
  }

  // Web App Manifest: Network-First with cache revalidation so PWA updates propagate immediately
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(request.url, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-cache',
      })
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(STATIC_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(STATIC_CACHE);
          const cached = await cache.match(request);
          return cached || new Response('', { status: 503 });
        }),
    );
    return;
  }

  // Static PWA icons: Stale-While-Revalidate
  const isPwaIcon =
    url.pathname === '/favicon.svg' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname.startsWith('/pwa-');

  if (isPwaIcon) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
    return;
  }

  // HTML Document navigations: STRICT Network-First with `cache: 'no-cache'` and `redirect: 'manual'`.
  // - Never serves stale cached HTML while online.
  // - Falls back to canonical PAGE_CACHE entry ONLY when genuinely offline.
  if (request.mode === 'navigate') {
    const cacheKey = toCanonicalCacheKey(request.url);
    event.respondWith(
      fetch(request.url, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-cache',
        redirect: 'manual',
        headers: {
          Accept:
            request.headers.get('Accept') ||
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      })
        .then((response) => {
          if (response && response.type === 'opaqueredirect') {
            return response;
          }
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(PAGE_CACHE)
              .then((cache) => cache.put(cacheKey, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(PAGE_CACHE);
          const cachedPage = await cache.match(cacheKey);
          if (cachedPage) return cachedPage;
          const fallbackHome = await cache.match(`${self.location.origin}/`);
          if (fallbackHome) return fallbackHome;
          return new Response(
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — NCERT+ Studio</title><style>body{font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;background:#f8fafc;color:#0f172a;text-align:center}main{max-width:400px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px}h1{font-size:1.125rem;margin:0 0 8px}p{font-size:.875rem;color:#475569;margin:0 0 18px;line-height:1.5}a{display:inline-block;background:#4338ca;color:#fff;text-decoration:none;border-radius:8px;padding:10px 18px;font-weight:600}</style></head><body><main><h1>You are offline</h1><p>Reconnect to the internet to load new chapters. Previously visited chapters remain available offline.</p><a href="">Try Again</a></main></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          );
        }),
    );
  }
});
