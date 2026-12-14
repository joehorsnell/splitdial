"use strict";

const prefix = "splitdial-" + self.registration.scope + "-";
const version = 23;
const cacheName = prefix + "v" + version;
const shell = new URL("./", self.registration.scope).href;
const assets = ["./index.html", "./site.webmanifest", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(asset => new Request(new URL(asset, shell), {cache: "reload"})))
  ).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("message", event => {
  if (event.data?.type === "splitdial-version") {
    event.source?.postMessage({type: "splitdial-version", version});
  }
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(shell)) return;

  if (request.mode === "navigate" && [new URL(shell).pathname, new URL("index.html", shell).pathname].includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const page = new URL("index.html", shell);
      try {
        // Revalidate even within the host's HTTP cache lifetime. The offline
        // copy remains available if the network is unreachable.
        const response = await fetch(request, {cache: "no-cache"});
        if (response.ok && !response.redirected && response.headers.get("Content-Type")?.includes("text/html")) {
          await cache.put(page, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return cache.match(page);
      }
    })());
    return;
  }

  if (assets.some(asset => new URL(asset, shell).href === url.href)) {
    event.respondWith(caches.open(cacheName).then(cache =>
      cache.match(request).then(cached => cached || fetch(request))
    ));
  }
});
