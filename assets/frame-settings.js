/* TPG Settings inside the listing iframes (2026-12-06, from the TA-20 mockup).
   Industry/Commercial/Land: translate fixed chrome only (area names, titles, agent names, original posts stay).
   Residential: font size + default sort only.
   The shell posts {type:"tpg-settings", lang, font, sort}; same-origin messages only. */
(function () {
  var lang = "en", font = "std", sortPref = "new", hooked = false, everZh = false, sortDone = false, gotMsg = false, appliedSort = "";
  var IS_RES = /\/residential\//.test(location.pathname);

  function I() {
    return (window.parent && window.parent.TPG_I18N) || window.TPG_I18N;
  }
  function t(key) {
    var api = I();
    return api ? api.t(lang, key) : key;
  }

  var TYPE_CODE = {
    D: "typDetached", S: "typSemi", C: "typCluster", T: "typTerrace",
    W: "typWarehouse", F: "typFactory", L: "tabLand", P: "Shoplot",
    K: "Commercial Bldg", E: "Office", H: "Hostel", B: "tabCommercial",
    O: "Open Shed", X: "Data Centre"
  };
  var TN_KEY = {
    "Detached factory": "typDetachedF",
    "Semi-D factory": "typSemiF",
    "Cluster factory": "typClusterF",
    "Terrace factory": "typTerraceF",
    Warehouse: "typWh",
    Factory: "typFac",
    Land: "tabLand",
    "Unspecified": "typUns",
    Other: "typOth",
    "独立厂房": "typDetachedF",
    "半独立厂房": "typSemiF",
    "组屋厂房": "typClusterF",
    "排屋厂房": "typTerraceF",
    "仓库": "typWh",
    "厂房": "typFac",
    "土地": "tabLand",
    "未注明": "typUns",
    "其他": "typOth"
  };
  var TEN_KEY = { Freehold: "freehold", Leasehold: "leasehold", "永久地权": "freehold", "租地权": "leasehold" };
  var IND_KEY = {
    "Light industry": "light", "Medium industry": "medium", "Heavy industry": "heavy",
    "轻工业": "light", "中工业": "medium", "重工业": "heavy"
  };

  function applyFont() {
    document.documentElement.classList.remove("font-lg", "font-xl");
    if (font === "lg") document.documentElement.classList.add("font-lg");
    if (font === "xl") document.documentElement.classList.add("font-xl");
  }

  function transStatic() {
    var q = document.getElementById("q");
    if (q) q.setAttribute("placeholder", t("searchPh"));
    var ft = document.getElementById("filt-toggle");
    if (ft) ft.textContent = t("filters");
    var sr = document.getElementById("sr");
    if (sr) {
      sr.querySelectorAll("button").forEach(function (b) {
        var v = b.getAttribute("data-v");
        if (v === "") b.textContent = t("all");
        else if (v === "s") b.textContent = t("buy");
        else if (v === "r") b.textContent = t("rent");
        else if (v === "t") b.textContent = lang === "zh" ? "顶手" : "Takeover";
      });
    }
    var types = document.getElementById("types");
    if (types) {
      types.querySelectorAll("button[data-v]").forEach(function (b) {
        var code = b.getAttribute("data-v");
        var key = TYPE_CODE[code];
        var count = (b.textContent.match(/(\d+)\s*$/) || [])[1] || "";
        var label;
        if (key && key.indexOf("typ") === 0 || key === "tabLand" || key === "tabCommercial") label = t(key);
        else label = key || b.textContent.replace(/\s*\d+\s*$/, "");
        if (code === "P") label = lang === "zh" ? "店屋" : "Shoplot";
        if (code === "K") label = lang === "zh" ? "商业楼" : "Commercial Bldg";
        if (code === "E") label = lang === "zh" ? "办公" : "Office";
        if (code === "H") label = lang === "zh" ? "宿舍" : "Hostel";
        if (code === "O") label = lang === "zh" ? "敞棚" : "Open Shed";
        if (code === "X") label = lang === "zh" ? "数据中心" : "Data Centre";
        if (code === "B") label = lang === "zh" ? "顶手" : "Business Takeover";
        b.textContent = count ? (label + " " + count) : label;
      });
    }
    var sortEl = document.getElementById("sort");
    if (sortEl) {
      var map = { new: "newest", pa: "sortPa", pd: "sortPd", amp: "power", bu: "builtup", ceil: "ceiling" };
      // labels for extras
      [].forEach.call(sortEl.options, function (opt) {
        if (opt.value === "new") opt.textContent = t("newest");
        else if (opt.value === "pa") opt.textContent = t("sortPa");
        else if (opt.value === "pd") opt.textContent = t("sortPd");
        else if (opt.value === "amp") opt.textContent = lang === "zh" ? "电量从高到低" : "Power: High to Low";
        else if (opt.value === "bu") opt.textContent = lang === "zh" ? "建筑面积从大到小" : "Built-up: Large to Small";
        else if (opt.value === "ceil") opt.textContent = lang === "zh" ? "楼高从高到低" : "Ceiling: High to Low";
      });
    }
    var more = document.getElementById("more");
    if (more && more.textContent) {
      more.textContent = lang === "zh" ? more.textContent.replace(/Show More|显示更多/g, "显示更多") : more.textContent.replace(/Show More|显示更多/g, "Show More");
    }
  }

  function transCoverAndCount() {
    var cover = document.getElementById("cover");
    if (cover) {
      var txt = cover.textContent || "";
      if (lang === "zh") {
        txt = txt.replace(/Industry listings|个工业盘/g, "个工业盘")
          .replace(/Commercial listings|个商业盘/g, "个商业盘")
          .replace(/Land listings|个土地盘/g, "个土地盘")
          .replace(/\blistings\b|个盘/g, "个盘")
          .replace(/Updated|更新/g, "更新")
          .replace(/Loading…|载入中…/g, "载入中…");
      } else {
        txt = txt.replace(/个工业盘/g, "Industry listings")
          .replace(/个商业盘/g, "Commercial listings")
          .replace(/个土地盘/g, "Land listings")
          .replace(/个盘/g, "listings")
          .replace(/更新/g, "Updated")
          .replace(/载入中…/g, "Loading…");
      }
      cover.textContent = txt;
    }
    var cnt = document.getElementById("cnt");
    if (cnt) {
      var n = (cnt.textContent.match(/[\d,]+/) || [])[0] || "";
      cnt.textContent = lang === "zh" ? (n + " " + t("found")) : (n + " " + t("found"));
    }
    var go = document.getElementById("go");
    if (go) {
      var gn = (go.textContent.match(/[\d,]+/) || [])[0] || "";
      go.textContent = lang === "zh" ? ("显示 " + gn + " 个结果") : ("Show " + gn + " Results");
    }
  }

  function transTypeLine(txt) {
    var parts = txt.split(" · ");
    return parts.map(function (p) {
      p = p.trim();
      if (TN_KEY[p]) return t(TN_KEY[p]);
      if (TEN_KEY[p]) return t(TEN_KEY[p]);
      if (IND_KEY[p]) return t(IND_KEY[p]);
      return p;
    }).join(" · ");
  }

  function transPrice(txt) {
    if (!txt) return txt;
    if (lang === "zh") {
      return txt
        .replace(/Takeover Fee|顶手费/g, "顶手费")
        .replace(/Rent & Sale|租售/g, "租售")
        .replace(/\bSale\b|\b卖\b/g, "卖")
        .replace(/\bRent\b|\b租\b/g, "租")
        .replace(/Ask agent for price|向经纪人询价/g, "向经纪人询价");
    }
    return txt
      .replace(/顶手费/g, "Takeover Fee")
      .replace(/租售/g, "Rent & Sale")
      .replace(/\b卖\b/g, "Sale")
      .replace(/\b租\b/g, "Rent")
      .replace(/向经纪人询价/g, "Ask agent for price");
  }

  function transCards() {
    document.querySelectorAll(".badge.new").forEach(function (el) {
      el.textContent = t("newBadge");
    });
    document.querySelectorAll(".badge.sale, .badge.rent").forEach(function (el) {
      var x = el.textContent;
      if (/Rent & Sale|租售/.test(x)) el.textContent = t("rentSale");
      else if (/Rent|租/.test(x) && !/Sale|卖/.test(x)) el.textContent = t("rent");
      else if (/Sale|卖/.test(x)) el.textContent = t("sale");
    });
    document.querySelectorAll(".repost-lbl").forEach(function (el) {
      el.textContent = t("latestRepost");
    });
    document.querySelectorAll("p.type").forEach(function (el) {
      el.textContent = transTypeLine(el.textContent);
    });
    document.querySelectorAll("ul.specs li").forEach(function (el) {
      var html = el.innerHTML;
      if (lang === "zh") {
        html = html.replace(/sf BU|sf 建筑面积|平方尺建筑面积/g, "sf 建筑面积")
          .replace(/sf Land Area|sf 土地面积|平方尺土地面积/g, "sf 土地面积")
          .replace(/Floor Load|楼面荷载/g, "楼面荷载");
      } else {
        html = html.replace(/sf 建筑面积|平方尺建筑面积/g, "sf BU")
          .replace(/sf 土地面积|平方尺土地面积/g, "sf Land Area")
          .replace(/楼面荷载/g, "Floor Load");
      }
      el.innerHTML = html;
    });
    document.querySelectorAll(".price-row .amt, .price-row .psf").forEach(function (el) {
      el.textContent = transPrice(el.textContent);
    });
    document.querySelectorAll(".ag .small").forEach(function (el) {
      el.textContent = el.textContent.replace(/First posted|首发/g, t("firstPosted"));
    });
    document.querySelectorAll(".listing-latest").forEach(function (el) {
      el.textContent = el.textContent.replace(/Latest|最近/g, lang === "zh" ? "最近" : "Latest");
    });
    document.querySelectorAll(".listing-sources-label").forEach(function (el) {
      el.textContent = lang === "zh" ? "来源群" : "Source groups";
    });
    document.querySelectorAll("details.oth > summary").forEach(function (el) {
      el.textContent = el.textContent.replace(/Other agents|其他经纪人/g, lang === "zh" ? "其他经纪人" : "Other agents");
    });
    document.querySelectorAll("details > summary").forEach(function (el) {
      if (/Original Post|原文/.test(el.textContent)) {
        el.textContent = lang === "zh" ? el.textContent.replace(/Original Post ▾|原文 ▾/g, "原文 ▾") : el.textContent.replace(/Original Post ▾|原文 ▾/g, "Original Post ▾");
      }
    });
    document.querySelectorAll(".copy-orig").forEach(function (el) {
      if (el.classList.contains("copy-agent-orig")) {
        el.textContent = lang === "zh" ? "复制全文" : "Copy";
      } else {
        el.textContent = lang === "zh" ? "复制原文" : "Copy Post";
      }
    });
    document.querySelectorAll(".view-orig").forEach(function (el) {
      var open = el.getAttribute("aria-expanded") === "true";
      var arrow = open ? "▴" : "▾";
      el.innerHTML = (open
        ? (lang === "zh" ? "收起原文" : "Hide original")
        : t("viewOriginal")) + ' <span class="arrow">' + arrow + "</span>";
    });
    document.querySelectorAll(".hide-all-orig").forEach(function (el) {
      el.textContent = lang === "zh" ? "全部收起" : "Hide all";
    });
  }

  // Default sort from Settings: applied while the page is still on its own default or on the last Settings sort
  // (a sort in the URL or picked by hand wins). A change event on #sort makes the page re-sort itself.
  function applySortOnce() {
    if (!gotMsg || !document.querySelector("article.card")) return; // page script has rendered (it lives in a closure)
    var el = document.getElementById("sort");
    if (!el || el.dataset.userChanged) { sortDone = true; return; }
    var map = IS_RES ? { new: "n", pa: "p", pd: "pd" } : { new: "new", pa: "pa", pd: "pd" };
    var want = map[sortPref] || map.new, dflt = map.new;
    if (sortDone && want === appliedSort) return;
    // first time: only move off the page's own default (a sort in the URL wins); later: follow Settings changes
    var cur = el.value;
    sortDone = true;
    if (!(cur === dflt || cur === appliedSort)) return;
    appliedSort = want;
    if (cur === want || ![].some.call(el.options, function (o) { return o.value === want; })) return;
    el.value = want;
    try { el.dispatchEvent(new Event("change", { bubbles: true })); } catch (e) {}
  }

  function apply() {
    applyFont();
    applySortOnce();
    if (IS_RES || (lang !== "zh" && !everZh)) return; // English stays the page's own text until 中文 was chosen once
    transStatic();
    transCoverAndCount();
    transCards();
  }

  // The page script runs inside a closure, so re-apply after it re-renders: watch the DOM, batch to one frame,
  // and pause the observer while translating so our own edits don't loop.
  var mo = null, queued = false;
  function hookRender() {
    if (hooked || !document.body || typeof MutationObserver !== "function") return hooked;
    hooked = true;
    mo = new MutationObserver(function () {
      if (queued) return; queued = true;
      requestAnimationFrame(function () { queued = false; mo.disconnect(); try { apply(); } finally { mo.observe(document.body, { childList: true, subtree: true }); } });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return true;
  }

  function onMsg(ev) {
    if (ev.origin !== location.origin) return;
    var d = ev.data;
    if (!d || d.type !== "tpg-settings") return;
    gotMsg = true;
    if (d.lang) { lang = d.lang === "zh" ? "zh" : "en"; if (lang === "zh") everZh = true; }
    if (d.font) font = d.font;
    if (d.sort) sortPref = d.sort;
    hookRender();
    if (mo) mo.disconnect();
    try { apply(); } finally { if (mo) mo.observe(document.body, { childList: true, subtree: true }); }
  }

  window.addEventListener("message", onMsg);
  document.addEventListener("change", function (e) { if (e.isTrusted && e.target && e.target.id === "sort") e.target.dataset.userChanged = "1"; }, true);
  // ask the shell for the current settings once this frame is ready
  try { if (window.parent !== window) window.parent.postMessage({ type: "tpg-settings-hello" }, location.origin); } catch (e) {}
  window.TPGApplyLang = function (l, f, s) {
    gotMsg = true;
    if (l) { lang = l === "zh" ? "zh" : "en"; if (lang === "zh") everZh = true; }
    if (f) font = f;
    if (s) sortPref = s;
    hookRender();
    apply();
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hookRender); else hookRender();
})();
