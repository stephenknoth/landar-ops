/* global self, caches, URL, fetch, cacheName, shell */
// The build supplies the versioned cache name and the exact list of public files.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("landar-shell-") && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  const path =
    event.request.mode === "navigate" &&
    ["/", "/time", "/expenses", "/assets", "/revenue", "/admin"].includes(
      url.pathname,
    )
      ? "/index.html"
      : url.pathname;
  if (!shell.includes(path)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then(async (cache) => (await cache.match(path)) ?? fetch(event.request)),
  );
});
