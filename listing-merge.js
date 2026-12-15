/* CT 15 Dec 2026: industry cards
   - "可能是同一间" links (x.sim) for spec-similar cards that were not merged
   - CT 15 Dec 18:18: NO split/merge buttons; merging is fully automatic. */
(function () {
  var P = window.parent && window.parent !== window ? window.parent : null;
  var TPG = P && P.TPG;
  var BY_ID = {}, LID2CARD = {};
  function index() {
    var D = window.D || (typeof D !== "undefined" ? D : null);
    return D;
  }
  function build() {
    BY_ID = {}; LID2CARD = {};
    var lists = [];
    try { if (window.FDATA) { var D = window.FDATA; ["buy", "rent", "s", "r"].forEach(function (k) { if (Array.isArray(D[k])) lists.push(D[k]); }); if (Array.isArray(D.L)) lists.push(D.L); if (Array.isArray(D.list)) lists.push(D.list); } } catch (e) {}
    lists.forEach(function (L) { L.forEach(function (x) {
      if (!x || !x.id) return; BY_ID[x.id] = x; LID2CARD[x.id] = x.id;
      (x.mem || []).forEach(function (m) { LID2CARD[m] = x.id; });
    }); });
  }
  function brief(id) {
    var cid = LID2CARD[id] || id, x = BY_ID[cid];
    if (!x) return cid;
    return cid + (x.bu ? " · BU " + Number(x.bu).toLocaleString() : "") + (x.ld ? " · Land " + Number(x.ld).toLocaleString() : "");
  }
  function openCard(id) {
    var cid = LID2CARD[id] || id, q = document.getElementById("q");
    if (!q) return;
    q.value = cid;
    q.dispatchEvent(new Event("input", { bubbles: true }));
    try { q.scrollIntoView({ block: "start" }); } catch (e) {}
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var style = document.createElement("style");
  style.textContent = ".tpg-sim{margin:6px 0 2px;font-size:12px;color:var(--m)}.tpg-sim button{font:inherit;font-size:12px;border:1px solid var(--l,#ccc);background:transparent;border-radius:6px;padding:2px 7px;margin:2px 3px 2px 0;cursor:pointer;color:inherit}";
  document.head.appendChild(style);
  function decorate(card) {
    if (card.dataset.tpgMerge) return;
    card.dataset.tpgMerge = "1";
    if (!Object.keys(BY_ID).length) build();
    var x = BY_ID[card.dataset.sid];
    if (!x) return;
    var anchor = card.querySelector("details:last-of-type") || null;
    if (x.sim && x.sim.length) {
      var d = document.createElement("div"); d.className = "tpg-sim";
      d.innerHTML = "可能是同一间: " + x.sim.map(function (s) { return '<button type="button" data-sim="' + esc(s) + '">' + esc(brief(s)) + "</button>"; }).join("");
      card.insertBefore(d, anchor);
    }
    }
  function scan() { document.querySelectorAll("article.card[data-sid]").forEach(decorate); }
  var tmr = null;
  new MutationObserver(function () { clearTimeout(tmr); tmr = setTimeout(scan, 150); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-sim]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.sim) { openCard(b.dataset.sim); return; }
  });
  window.addEventListener("load", function () { setTimeout(scan, 500); });
})();
