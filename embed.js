// Used inside /industry/ and /residential/: gets data from the portal (parent window), then starts the original page script.
(function () {
  var cat = document.currentScript.getAttribute("data-cat");
  document.documentElement.classList.add("in-portal");
  if (document.body) document.body.classList.add("in-portal");
  var P = null; try { P = window.parent !== window && window.parent.TPG ? window.parent.TPG : null; } catch (e) {}
  if (!P) { location.replace("../#" + (cat === "industry" ? "industry" : "residential")); return; }
  var cover = document.getElementById("cover");
  var searchBox = document.getElementById("q");
  var status = document.createElement("div");
  status.className = "empty";
  status.setAttribute("role", "status");
  status.hidden = true;
  searchBox.closest(".search-row").after(status);
  var list = document.getElementById("list"), more = document.getElementById("more");
  var priorMore = false, previousCode = "", pending = 0, retrySearch = null;
  function enabled() { return !!(window.parent.TPGSettings && window.parent.TPGSettings.listingIdEnabled && window.parent.TPGSettings.listingIdEnabled() && P.findListingId); }
  function code() {
    var value = searchBox.value.trim().toUpperCase();
    return enabled() && /^(?:L\d{5}|R\d{6})$/.test(value) ? value : "";
  }
  function t(key, vars) { return window.parent.TPG_I18N.tx(key, vars); }
  window.TPGMatchListingId = function (run) {
    retrySearch = run;
    var id = code();
    if (id === previousCode && (id || status.hidden)) return !!id;
    var request = ++pending;
    if (!id) {
      previousCode = "";
      list.hidden = false;
      more.hidden = priorMore;
      status.hidden = true;
      return false;
    }
    if (status.hidden) priorMore = more.hidden;
    previousCode = id;
    list.hidden = true;
    more.hidden = true;
    status.textContent = t("listingIdLoading");
    status.hidden = false;
    function open(result) {
      var alreadyOpen = new URLSearchParams(location.search).get("listing") === result.id && location.pathname.indexOf("/" + cat + "/") >= 0 &&
        (cat === "residential" ? result.tab === "residential" : result.tab !== "residential");
      if (alreadyOpen) {
        searchBox.value = "";
        run();
      } else P.openMeetingListing(result.tab, result.id);
    }
    P.findListingId(id).then(function (result) {
      if (request !== pending || code() !== id || (window.frameElement && window.frameElement.hidden)) {
        if (request === pending) previousCode = "";
        return;
      }
      if (result) open(result);
      else status.textContent = t("listingIdMissing", { id: id });
    }).catch(function () {
      if (request !== pending || code() !== id) return;
      previousCode = "";
      status.textContent = t("listingIdUnavailable");
    });
    return true;
  };
  var lastEnabled = enabled();
  window.addEventListener("message", function (event) {
    if (event.origin !== location.origin || event.source !== window.parent || !event.data || event.data.type !== "tpg-settings") return;
    var current = enabled();
    if (current !== lastEnabled && retrySearch) retrySearch();
    lastEnabled = current;
  });
  function start() { var s = document.createElement("script"); s.textContent = document.getElementById("app").textContent; document.body.appendChild(s); }
  Promise.all([
    P.getData(cat, function (c, n) { if (cover) cover.textContent = "Loading… " + n.toLocaleString("en-US"); }),
    P.loadTeamContacts()
  ]).then(function (results) {
    var d = results[0];
    var listing = new URLSearchParams(location.search).get("listing");
    var index = listing === null ? -1 : d.listingIds.indexOf(listing);
    if (cat === "industry") {
      if (listing === null) {
        window.FDATA = d.FDATA;
        (d.FDATA.L || []).forEach(function (x, i) { x.portalId = d.listingIds[i]; });
      } else {
        window.FDATA = Object.assign({}, d.FDATA, { L: index < 0 ? [] : [d.FDATA.L[index]] });
        if (index >= 0) window.FDATA.L[0].portalId = listing;
      }
    } else {
      if (listing === null) {
        window.RES = d.RES;
        (d.RES.L || []).forEach(function (x, i) { x.portalId = d.listingIds[i]; });
      } else {
        window.RES = Object.assign({}, d.RES, { L: index < 0 ? [] : [d.RES.L[index]] });
        if (index >= 0) window.RES.L[0].portalId = listing;
      }
      window.RAW = listing === null ? d.RAW : (index < 0 ? [] : [d.RAW[index]]);
      window.LMC = d.LMC;
    }
    start();
  }).catch(function (e) {
    if (cover) cover.textContent = "Data failed to load: " + (e && e.message || e);
  });
})();
