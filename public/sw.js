const VERSION = "1.2.1";
const CACHE_NAME = `ridecare-shell-v${VERSION}`;
const STATIC_ASSETS = ["/manifest.json", "/icons/icon-192.png", "/icons/icon-512.png"];
const APP_ROUTES = ["/", "/customers", "/messages", "/reports", "/settings"];
const MAX_STATIC_ENTRIES = 160;

function isAppRoute(pathname) {
  return APP_ROUTES.includes(pathname) || /^\/customers\/[^/]+(\/receipt)?$/.test(pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(cache, max) {
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((key) => cache.delete(key)));
}

async function notifySignedOut() {
  const clients = await self.clients.matchAll({ type: "window" });
  clients.forEach((client) => client.postMessage({ type: "auth-required" }));
}

function routeKey(url) {
  return new Request(url.origin + url.pathname);
}

// App pages are static shells (data loads client-side), so show the cached shell instantly and
// refresh it in the background. A redirect to /login means the session ended: drop the shell and
// tell the open page to leave.
async function appPage(event, url) {
  const cache = await caches.open(CACHE_NAME);
  const key = routeKey(url);
  const cached = await cache.match(key);

  const refresh = fetch(event.request)
    .then(async (response) => {
      if (response.type === "opaqueredirect") {
        await cache.delete(key);
        if (cached) await notifySignedOut();
        return response;
      }
      if (response.ok && !response.redirected) {
        await cache.put(key, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  const network = await refresh;
  if (network) return network;
  return (await cache.match(routeKey(new URL("/", url.origin)))) || Response.error();
}

async function otherPage(request, url) {
  try {
    const response = await fetch(request);
    if (response.type === "opaqueredirect") {
      await notifySignedOut();
    }
    return response;
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return (
      (await cache.match(routeKey(url))) ||
      (await cache.match(routeKey(new URL("/", url.origin)))) ||
      Response.error()
    );
  }
}

// Hashed build assets never change for a given URL, so the cache wins.
async function immutableAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && !response.redirected) {
    await cache.put(request, response.clone());
    trimCache(cache, MAX_STATIC_ENTRIES).catch(() => undefined);
  }
  return response;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(event.request);
  const network = fetch(event.request)
    .then(async (response) => {
      if (response.ok && !response.redirected) await cache.put(event.request, response.clone());
      return response;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/webpack-hmr")) {
    return;
  }

  if (request.mode === "navigate") {
    if (url.pathname === "/login") return;
    event.respondWith(
      isAppRoute(url.pathname) ? appPage(event, url) : otherPage(request, url)
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(immutableAsset(request));
    return;
  }

  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.json") {
    event.respondWith(staleWhileRevalidate(event));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "RideCare";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "Open RideCare to see today's reminders.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || `ridecare-daily-${new Date().toISOString().slice(0, 10)}`,
      renotify: true,
      data: { url: payload.url || "/messages" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/messages", self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const client = windows.find((w) => new URL(w.url).origin === target.origin);
      if (client) {
        let navigated = false;
        try {
          if ("navigate" in client) {
            await client.navigate(target.href);
            navigated = true;
          }
        } catch {
          // Some clients refuse programmatic navigation; fall through to opening a window.
        }
        try {
          await client.focus();
        } catch {
          // Focus can be refused outside a real tap; the navigation above still applied.
        }
        if (navigated) return;
      }
      await self.clients.openWindow(target.href);
    })
  );
});
