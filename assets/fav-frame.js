/* TPG Favorites — star button for the listing cards inside the Industry / Residential iframes (and the single-listing detail view).
   Cards carry data-sid = the listing's src_id (set in each page's card()). The star is added to .card-top; state and saving live in the portal (parent TPGFav). */
(function () {
  var s = document.querySelector("script[data-cat]"), cat = s && s.getAttribute("data-cat");
  if (cat !== "industry" && cat !== "residential") return;
  var F = null; try { F = window.parent !== window && window.parent.TPGFav ? window.parent.TPGFav : null; } catch (e) {}
  if (!F) return;
  function decorate() {
    if (F.disabled()) return;
    [].forEach.call(document.querySelectorAll("article.card[data-sid]"), function (c) {
      if (c.querySelector(".fav-btn")) return;
      var top = c.querySelector(".card-top"); if (!top) return;
      top.insertAdjacentHTML("beforeend", F.btnHtml(cat, c.getAttribute("data-sid")));
    });
  }
  var q = 0;
  function soon() { if (q) return; q = requestAnimationFrame(function () { q = 0; decorate(); }); }
  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".fav-btn[data-fav-sid]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    F.toggle(b.getAttribute("data-fav-cat"), b.getAttribute("data-fav-sid"), F.snapFrom(b.closest(".card")));
  }, true);
  window.addEventListener("message", function (e) { if (e.data && e.data.type === "tpg-settings") setTimeout(function () { F.sync(); }, 60); });
  window.TPGFavFrame = { decorate: decorate };
  decorate();
})();
