// Service worker that makes opening the diary skip the network: it answers with
// the copy of the page saved on the last visit, and fetches a fresh copy in the
// background for the next one. It also keeps every build file the app loads, so
// the saved page's scripts are there even if the browser has evicted them.
// Everything else goes to the network as usual.
//
// It's served at /serwist/sw.js because a Serwist worker removed in Aug 2026 was
// registered at this URL, and browsers keep running a worker whose script 404s.
// They pick this up as its update, and activating it deletes that worker's caches.

const PAGE_CACHE = "io-pages-v1";
const STATIC_CACHE = "io-static-v1";
const OUR_CACHES = [PAGE_CACHE, STATIC_CACHE];
// Pages opened from the saved copy. Their content is all fetched in the browser,
// so the saved copy is only the app shell and never shows stale data.
const SAVED_PAGES = ["/diary"];
// Build files are named by content hash, so each deploy adds new ones
const MAX_STATIC_FILES = 300;

self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => !OUR_CACHES.includes(name))
          .map((name) => caches.delete(name)),
      );
      // Starts page requests while the worker boots, instead of after
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      SAVED_PAGES.includes(url.pathname) && !url.search
        ? openSavedPage(event, url.pathname)
        : fromNetwork(event),
    );
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(fromStaticCache(event, request));
  }
});

// The navigation preload response when there is one, so a page isn't requested twice
async function fromNetwork(event) {
  return (await event.preloadResponse) ?? fetch(event.request);
}

async function openSavedPage(event, path) {
  const cache = await caches.open(PAGE_CACHE);
  const fresh = fromNetwork(event).then((response) => {
    if (response.ok && !response.redirected) {
      event.waitUntil(cache.put(path, response.clone()));
    }
    return response;
  });

  const saved = await cache.match(path);
  if (!saved) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return saved;
}

async function fromStaticCache(event, request) {
  const cache = await caches.open(STATIC_CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;

  const response = await fetch(request);
  if (response.ok) {
    event.waitUntil(
      (async () => {
        await cache.put(request, response.clone());
        // Keys come back oldest first
        const keys = await cache.keys();
        await Promise.all(
          keys
            .slice(0, Math.max(0, keys.length - MAX_STATIC_FILES))
            .map((key) => cache.delete(key)),
        );
      })(),
    );
  }
  return response;
}
