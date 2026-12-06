/* TPG service worker — deliberately minimal (2026-12-07).
   It only answers PAGE NAVIGATIONS, and only when the network is down, with a small offline page.
   It never touches scripts, styles, images, Supabase API / auth calls or sign-in redirects: every other request goes straight to
   the network exactly as without a service worker, so nothing stale can be served and updates ship instantly.
   Bumping OFFLINE cache name or deleting this file (see NOTES) fully removes it from agents' phones. */
var CACHE = "tpg-offline-v1", OFFLINE = "/offline.html";
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.add(new Request(OFFLINE, { cache: "reload" })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.mode !== "navigate" || r.method !== "GET") return;          // everything else: untouched
  e.respondWith(fetch(r).catch(function () { return caches.match(OFFLINE); }));
});
