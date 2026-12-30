/* TPG Favorites (收藏) — 2026-12-07. Table public.favorites (sql/024_favorites.sql): (user_id, category, src_id) + a small display snapshot.
   Listing key = the bots' src_id (L03079 / R004937), which survives re-ingests; the portal's numeric id is only used to open a listing.
   Own rows only (RLS). If a favorited listing is no longer in the portal data it is shown as "no longer available" (never an error).
   Stars live in the listing cards (iframes, via assets/fav-frame.js), in the My Matches cards, and the header button opens this panel. */
(function () {
  var I = window.TPG_I18N, sb = null, disabled = false, loaded = false, ready = false, favs = new Map(), idx = {}, panelOpen = false;
  function $(id) { return document.getElementById(id); }
  function t(k, v) { return I ? I.tx(k, v) : k; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function key(c, s) { return c + ":" + s; }
  function okKey(c, s) { return (c === "industry" || c === "residential") && typeof s === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(s); }
  function clip(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, 120); }
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.3l2.55 5.35 5.85.78-4.3 4.07 1.08 5.8L12 16.4l-5.18 2.9 1.08-5.8-4.3-4.07 5.85-.78z"/></svg>';

  function has(c, s) { return favs.has(key(c, s)); }
  function label(on) { return t(on ? "favRemove" : "favAdd"); }
  function btnHtml(c, s) {
    if (disabled || !ready || !okKey(c, s)) return "";
    var on = has(c, s), l = label(on);
    return '<button type="button" class="fav-btn' + (on ? " on" : "") + '" data-fav-cat="' + esc(c) + '" data-fav-sid="' + esc(s) + '" aria-pressed="' + on + '" aria-label="' + esc(l) + '" title="' + esc(l) + '">' + STAR + '</button>';
  }
  function syncDoc(doc) {
    if (!doc) return;
    [].forEach.call(doc.querySelectorAll(".fav-btn[data-fav-sid]"), function (b) {
      var on = has(b.getAttribute("data-fav-cat"), b.getAttribute("data-fav-sid")), l = label(on);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", l); b.title = l;
    });
  }
  function syncAll() {
    if (disabled) { [].forEach.call(document.querySelectorAll(".fav-btn"), function (b) { b.remove(); }); }
    syncDoc(document);
    ["fr-industry", "fr-residential"].forEach(function (id) {
      var fr = $(id);
      try {
        if (!fr || !fr.contentDocument) return;
        if (disabled) [].forEach.call(fr.contentDocument.querySelectorAll(".fav-btn"), function (b) { b.remove(); });
        else if (fr.contentWindow.TPGFavFrame) fr.contentWindow.TPGFavFrame.decorate();
        syncDoc(fr.contentDocument);
      } catch (e) {}
    });
    var hb = $("fav-btn"); if (hb) { hb.classList.toggle("has", favs.size > 0); hb.setAttribute("aria-label", t("favTitle") + (favs.size ? " (" + favs.size + ")" : "")); }
    if (panelOpen) render();
  }

  // ---------- load / save ----------
  function bind(client) {
    sb = client; if (!sb || loaded) return; loaded = true;
    sb.from("favorites").select("category,src_id,snapshot,created_at").order("created_at", { ascending: false }).limit(1000).then(function (r) {
      if (r.error) { disabled = true; syncAll(); return; }   // table missing (rolled back) or no access: the feature quietly hides itself
      (r.data || []).forEach(function (x) { if (okKey(x.category, x.src_id)) favs.set(key(x.category, x.src_id), x); });
      ready = true;
      var hb = $("fav-btn"); if (hb) hb.hidden = false;
      syncAll();
    }, function () { disabled = true; });
  }
  var toastT = 0;
  function toast(msg) {
    var el = $("fav-toast");
    if (!el) { el = document.createElement("div"); el.id = "fav-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false; el.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("show"); el.hidden = true; }, 1800);
  }
  function toggle(c, s, snap) {
    if (disabled || !sb || !okKey(c, s)) return;
    var k = key(c, s), was = favs.get(k);
    if (was) {
      favs.delete(k); syncAll();
      sb.from("favorites").delete().eq("category", c).eq("src_id", s).then(function (r) {
        if (r.error) { favs.set(k, was); syncAll(); toast(t("favFail")); } else toast(t("favRemoved"));
      }, function () { favs.set(k, was); syncAll(); toast(t("favFail")); });
    } else {
      var sn = { t: clip(snap && snap.t), y: clip(snap && snap.y), p: clip(snap && snap.p) };
      var row = { category: c, src_id: s, snapshot: sn, created_at: new Date().toISOString() };
      favs.set(k, row); syncAll();
      sb.from("favorites").insert({ category: c, src_id: s, snapshot: sn }).then(function (r) {
        if (r.error && r.error.code !== "23505") { favs.delete(k); syncAll(); toast(t("favFail")); } else toast(t("favSaved"));
      }, function () { favs.delete(k); syncAll(); toast(t("favFail")); });
    }
  }

  // ---------- availability (is the listing still in the portal data?) ----------
  function srcOf(cat, d, i) { var L = cat === "industry" ? d.FDATA && d.FDATA.L : d.RES && d.RES.L; var x = L && L[i]; return x ? (cat === "industry" ? x.id : x[0]) : null; }
  function resolve(cat) {
    if (idx[cat] && idx[cat].state !== "fail") return;
    if (!window.TPG || !TPG.getData) return;
    idx[cat] = { state: "pending", map: {} };
    TPG.getData(cat).then(function (d) {
      var ids = d.listingIds || [], m = {};
      for (var i = 0; i < ids.length; i++) { var s = srcOf(cat, d, i); if (s != null) m[String(s)] = String(ids[i]); }
      idx[cat] = { state: "ok", map: m };
      if (panelOpen) render();
    }).catch(function () { idx[cat] = { state: "fail", map: {} }; if (panelOpen) render(); });
  }

  // ---------- panel ----------
  function items() { return Array.from(favs.values()).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }); }
  function render() {
    var box = $("fav-list"); if (!box) return;
    var list = items();
    if ($("fav-count")) $("fav-count").textContent = list.length ? t("favCount", { n: list.length }) : "";
    if (!list.length) { box.innerHTML = '<p class="empty-note">' + esc(t("favEmpty")) + '</p>'; return; }
    box.innerHTML = list.map(function (f) {
      var ix = idx[f.category] || { state: "pending", map: {} }, pid = ix.state === "ok" ? ix.map[f.src_id] : null;
      var gone = ix.state === "ok" && !pid, sn = f.snapshot || {};
      var catLab = f.category === "residential" ? t("favCatRes") : t("favCatInd");
      return '<div class="item fav-item' + (gone ? " gone" : "") + '" data-cat="' + esc(f.category) + '" data-sid="' + esc(f.src_id) + '">' +
        '<div class="fav-item-top"><span class="tag">' + esc(catLab) + '</span>' + (gone ? ' <span class="tag off">' + esc(t("favGone")) + '</span>' : "") + '</div>' +
        '<div class="t">' + esc(sn.t || f.src_id) + '</div>' +
        (sn.y ? '<div class="sp">' + esc(sn.y) + '</div>' : "") +
        (sn.p ? '<div class="p">' + esc(sn.p) + '</div>' : "") +
        (gone ? '<div class="sp muted">' + esc(t("favGoneNote")) + '</div>' : "") +
        '<div class="fav-actions">' +
          (pid ? '<button type="button" class="btn sm" data-fav-open="' + esc(pid) + '">' + esc(t("favView")) + '</button>' : "") +
          (ix.state === "pending" ? '<span class="sp muted">' + esc(t("favChecking")) + '</span>' : "") +
          '<button type="button" class="btn sm grey" data-fav-del>' + esc(gone ? t("favRemoveGone") : t("favRemove")) + '</button>' +
        '</div></div>';
    }).join("");
  }
  function place() {
    var panel = $("fav-panel"), btn = $("fav-btn");
    if (window.innerWidth < 760) { panel.style.top = ""; panel.style.right = ""; return; }
    var r = btn.getBoundingClientRect();
    panel.style.top = Math.round(r.bottom + 6) + "px";
    panel.style.right = Math.round(Math.max(8, window.innerWidth - r.right)) + "px";
  }
  function close() {
    if (!panelOpen) return; panelOpen = false;
    $("fav-panel").hidden = true; $("fav-backdrop").hidden = true; $("fav-btn").setAttribute("aria-expanded", "false");
  }
  function open() {
    var ib = $("inbox-backdrop"); if (ib && !ib.hidden) ib.click();   // one sheet at a time
    panelOpen = true;
    $("fav-backdrop").hidden = false; $("fav-panel").hidden = false; $("fav-btn").setAttribute("aria-expanded", "true");
    place(); render();
    ["industry", "residential"].forEach(function (c) { if (Array.from(favs.values()).some(function (f) { return f.category === c; })) resolve(c); });
    $("fav-close").focus();
  }

  function snapFrom(el) {
    var q = function (s) { var n = el.querySelector(s); return n ? n.textContent : ""; };
    return { t: q("h3") || q(".t"), y: q(".type") || q(".sp"), p: q(".amt") || q(".p") };
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".fav-btn[data-fav-sid]");
    if (b) { e.preventDefault(); e.stopPropagation(); toggle(b.getAttribute("data-fav-cat"), b.getAttribute("data-fav-sid"), snapFrom(b.closest(".item,.card") || document.body)); return; }
    var o = e.target.closest && e.target.closest("[data-fav-open]");
    if (o) {
      var it = o.closest(".fav-item"); close();
      if (window.TPG && TPG.openMeetingListing) TPG.openMeetingListing(it.getAttribute("data-cat"), o.getAttribute("data-fav-open"));
      return;
    }
    var d = e.target.closest && e.target.closest("[data-fav-del]");
    if (d) { var it2 = d.closest(".fav-item"); toggle(it2.getAttribute("data-cat"), it2.getAttribute("data-sid")); }
  }, true);
  document.addEventListener("DOMContentLoaded", function () {
    if (!$("fav-btn")) return;
    $("fav-btn").addEventListener("click", function (e) { e.stopPropagation(); if (panelOpen) close(); else open(); });
    $("fav-close").addEventListener("click", close);
    $("fav-backdrop").addEventListener("click", close);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  window.addEventListener("resize", function () { if (panelOpen) place(); });
  document.addEventListener("tpg-langchange", function () { syncAll(); });

  window.TPGFav = { list: items, bind: bind, has: has, toggle: toggle, btnHtml: btnHtml, sync: syncAll, snapFrom: snapFrom, open: open, close: close, count: function () { return favs.size; }, disabled: function () { return disabled; } };
})();
