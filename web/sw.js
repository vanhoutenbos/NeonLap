/* Neon Lap service worker — cache-first voor de game-shell, tracks worden
   runtime gecached. Bump CACHE_VERSION bij elke release. */
var CACHE_VERSION = "neonlap-v31";
var CORE = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "game.js",
  "sim.js",
  "i18n.js",
  "api.js",
  "track-calendar.js",
  "ghost-link.js",
  "share-card.js",
  "clip.js",
  "car-design.js",
  // Scorebord + juridische pagina's: optioneel (bestanden komen van een
  // andere module/agent) — cache.add vangt ontbreken netjes op.
  "leaderboard.js",
  "leaderboard.css",
  "legal/privacy.html",
  "legal/terms.html",
  "legal/legal.css",
  "langs/index.json",
  "langs/en.json",
  "langs/nl.json",
  "langs/de.json",
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "tracks/library.json"
];

// Cloudflare Pages clean-URL redirects (.html -> extensionless) mark the
// followed response as `redirected`. A redirected response cannot be served
// to a navigation request from a service worker (the browser rejects it with
// a network error), so every cached navigation response is re-wrapped as a
// plain Response before it goes into the cache or back to the page.
function deRedirect(response) {
  if (!response || !response.redirected) return Promise.resolve(response);
  return response.blob().then(function (body) {
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    });
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      // Optional resources (e.g. ../share/ on a web-only deploy) must not
      // break the whole service-worker install.
      return Promise.all(CORE.map(function (url) {
        return fetch(url, {cache:'reload'})
          .then(function (response) {
            return response.ok ? deRedirect(response) : null;
          })
          .then(function (clean) {
            return clean ? cache.put(url, clean) : null;
          })
          .catch(function () {});
      }));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_VERSION; })
            .map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  var url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  var isNav = event.request.mode === "navigate";
  event.respondWith(
    Promise.resolve(caches.match(event.request, { ignoreSearch: true })).then(function (cached) {
      var network = fetch(event.request).then(function (response) {
        return deRedirect(response).then(function (clean) {
          if (clean && clean.ok && !clean.bodyUsed) {
            try {
              var copy = clean.clone();
              caches.open(CACHE_VERSION).then(function (cache) { cache.put(event.request, copy); });
            } catch (e) {}
          }
          // SPA fallback for routed paths (/play/*)
          if (isNav && (!clean || clean.status === 404)) {
            return caches.match("index.html", { ignoreSearch: true }).then(function (shell) { return shell || clean; });
          }
          return clean;
        });
      }).catch(function () {
        if (isNav) return caches.match("index.html", { ignoreSearch: true });
        return undefined;
      });
      return Promise.resolve(cached || network).then(function (r) {
        if (r) return r;
        if (isNav) return caches.match("index.html", { ignoreSearch: true });
        return new Response(null, { status: 503 });
      });
    })
  );
});
