/* TPG home-screen app support (2026-12-07): marks standalone mode and registers the minimal service worker (sw.js).
   The service worker only serves an offline page when a page navigation fails; it never caches scripts or API / auth calls. */
(function () {
  var standalone = false;
  try { standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches); } catch (e) {}
  window.TPG_STANDALONE = standalone;
  if (standalone) document.documentElement.classList.add("tpg-standalone");
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {}); });
  }
})();
