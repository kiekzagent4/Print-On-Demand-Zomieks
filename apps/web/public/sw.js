const CACHE_VERSION = "zomieks-v3";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

// Core assets to precache (always available offline)
const PRECACHE_ASSETS = [
  "/",
  "/manifest.json",
  "/icon.svg",
  "/offline.html",
];

// Max entries per cache to prevent unbounded growth
const MAX_RUNTIME_ENTRIES = 100;
const MAX_RESPONSE_SIZE = 5 * 1024 * 1024; // 5MB

// Install: pre-cache core assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean old caches and enable navigation preload
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      // Delete old versioned caches
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => !k.startsWith(CACHE_VERSION))
            .map((k) => caches.delete(k))
        )
      ),
      // Enable navigation preload if supported
      self.registration.navigationPreload?.enable().catch(() => {}),
    ])
  );
  self.clients.claim();
});

/**
 * Stale-while-revalidate: serve cached, then update cache in background.
 * Better UX than cache-first (users get updates faster).
 */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  const fetchPromise = fetch(request).then((networkResponse) => {
    if (networkResponse.ok && networkResponse.status === 200) {
      // Skip caching large responses
      const contentLength = networkResponse.headers.get("content-length");
      if (!contentLength || parseInt(contentLength, 10) <= MAX_RESPONSE_SIZE) {
        cache.put(request, networkResponse.clone());
      }
    }
    return networkResponse;
  }).catch(() => cachedResponse);

  return cachedResponse || fetchPromise;
}

/**
 * Network-first with cache fallback (for API requests).
 */
async function networkFirst(request, preloadResponse) {
  const cache = await caches.open(RUNTIME_CACHE);

  try {
    // Use navigation preload response if available
    const response = preloadResponse || await fetch(request);

    if (response.ok) {
      const contentLength = response.headers.get("content-length");
      if (!contentLength || parseInt(contentLength, 10) <= MAX_RESPONSE_SIZE) {
        cache.put(request, response.clone());
      }
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;

    // Offline fallback for navigation
    if (request.mode === "navigate") {
      return caches.match("/offline.html") || caches.match("/");
    }

    return new Response(
      JSON.stringify({ error: "offline", message: "You are currently offline" }),
      { headers: { "Content-Type": "application/json" }, status: 503 }
    );
  }
}

// Fetch handler
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== "GET") return;

  // Skip chrome-extension and other non-http(s) schemes
  if (!url.protocol.startsWith("http")) return;

  // Navigation requests: network-first with preload
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const preloadResponse = await event.preloadResponse;
        return networkFirst(request, preloadResponse);
      })()
    );
    return;
  }

  // API requests: network-first
  if (url.pathname.startsWith("/api") || url.origin !== self.location.origin) {
    event.respondWith(networkFirst(request));
    return;
  }

  // Hashed static assets (Vite output): cache-first (immutable)
  // Validate content-type to avoid caching HTML fallback for missing JS chunks
  if (url.pathname.startsWith("/assets/") && url.pathname.match(/\.[a-f0-9]{8}\./)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            // Don't cache if server returned HTML for a JS/CSS request (SPA fallback)
            const ct = response.headers.get("content-type") || "";
            const isHtmlFallback = (url.pathname.endsWith(".js") || url.pathname.endsWith(".css")) && ct.includes("text/html");
            if (!isHtmlFallback) {
              const clone = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
            }
          }
          return response;
        });
      })
    );
    return;
  }

  // Font files: cache-first (immutable)
  if (url.pathname.startsWith("/fonts/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Everything else: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
});

// Periodic cache cleanup — evict oldest entries when over limit
async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(
      keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key))
    );
  }
}

// Run cleanup on message from main thread
self.addEventListener("message", (event) => {
  if (event.data === "TRIM_CACHES") {
    trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
  }
});

// Web Push: show notification when push received (works with app closed)
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { data = { title: "Zomieks", body: event.data?.text() || "" }; }
  const options = {
    body: data.body || "",
    icon: data.icon || "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || "zomieks-" + Date.now(),
    data: { url: data.url || "/" },
    vibrate: [100, 50, 100],
  };
  event.waitUntil(self.registration.showNotification(data.title || "Zomieks", options));
});

// Notification click: open/focus the app and navigate to the relevant page
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          client.focus();
          client.navigate(url);
          return;
        }
      }
      return clients.openWindow(url);
    })
  );
});
