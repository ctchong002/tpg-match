/* TPG Settings inside the listing iframes (2026-12-06).
   Industry, Commercial, Land and Residential: translate fixed chrome only
   (area names, titles, agent names, original posts stay as written).
   The shell posts {type:"tpg-settings", lang, font, sort}; same-origin messages only. */
(function () {
  var lang = "en", font = "std", sortPref = "new", hooked = false, everZh = false, sortDone = false, gotMsg = false, appliedSort = "";
  var IS_RES = /\/residential\//.test(location.pathname);

  function I() {
    return (window.parent && window.parent.TPG_I18N) || window.TPG_I18N;
  }
  function t(key, vars) {
    var api = I();
    return api ? api.t(lang, key, vars) : key;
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
    Landed: "typLanded",
    Highrise: "typHighrise",
    "Low Medium Cost": "typLmc",
    Bungalow: "typBungalow",
    Apartment: "typApt",
    Townhouse: "typTownhouse",
    Condo: "typCondo",
    "Serviced Apt": "typServiced",
    Flat: "typFlat",
    Penthouse: "typPenthouse",
    "Duplex/Loft": "typDuplex",
    "Residential Land": "typResLand",
    Room: "typRoom",
    Residential: "typRes",
    "Fully Furnished": "fullyFur",
    "Partly Furnished": "partlyFur",
    Bare: "bare",
    "Non-Bumi": "nonBumi",
    Bumi: "bumi",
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
      var m;
      if ((m = p.match(/^(\d+(?:\.\d+)?)(?:-storey|\s*层楼)$/))) return t("nStorey", { n: m[1] });
      if ((m = p.match(/^Level\s+(.+)$/))) return t("nLevel", { n: m[1] });
      // CT 17 Dec 2026: apartment floor band shown as 高层 / 中层 / 低层 (penthouse 顶楼) in Chinese; display only, no filter.
      if ((m = p.match(/^(high|mid|low|penthouse)(?: floor)?$/i)) || (m = p.match(/^(高层|中层|低层|顶楼)$/))) {
        var band = { high: "floorHigh", mid: "floorMid", low: "floorLow", penthouse: "floorPenthouse", "高层": "floorHigh", "中层": "floorMid", "低层": "floorLow", "顶楼": "floorPenthouse" }[m[1].toLowerCase()];
        return t(band);
      }
      if ((m = p.match(/^(.+) floor$/))) return t("nFloor", { n: m[1] });
      if ((m = p.match(/^(\d+) bath$/))) return t("nBath", { n: m[1] });
      if (p === "Studio") return t("studio");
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
        .replace(/Sale price: see original|售价：见原文/g, "售价：见原文")
        .replace(/Rent price: see original|租金：见原文/g, "租金：见原文")
        .replace(/Ground floor only/g, "仅租底层")
        .replace(/Ask agent for price|向经纪人询价/g, "向经纪人询价");
    }
    return txt
      .replace(/顶手费/g, "Takeover Fee")
      .replace(/租售/g, "Rent & Sale")
      .replace(/\b卖\b/g, "Sale")
      .replace(/\b租\b/g, "Rent")
      .replace(/售价：见原文/g, "Sale price: see original")
      .replace(/租金：见原文/g, "Rent price: see original")
      .replace(/仅租底层/g, "Ground floor only")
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
          .replace(/sf Whole building/g, "sf 整栋建筑面积")
          .replace(/Floor Load|楼面荷载/g, "楼面荷载")
          .replace(/\bbath\b|卫/g, "卫")
          .replace(/\bbed\b|房(?!间)/g, "房");
      } else {
        html = html.replace(/sf 建筑面积|平方尺建筑面积/g, "sf BU")
          .replace(/sf 土地面积|平方尺土地面积/g, "sf Land Area")
          .replace(/sf 整栋建筑面积/g, "sf Whole building")
          .replace(/楼面荷载/g, "Floor Load")
          .replace(/\b卫\b/g, "bath")
          .replace(/\b房\b/g, "bed");
      }
      el.innerHTML = html;
    });
    document.querySelectorAll(".price-row .amt, .price-row .psf").forEach(function (el) {
      el.textContent = transPrice(el.textContent);
    });
    document.querySelectorAll(".ag .small").forEach(function (el) {
      el.textContent = el.textContent.replace(/Latest post|最近发布/g, t("latestPost")).replace(/First posted|首发/g, t("firstPosted"));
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
      el.textContent = t("hideAll");
    });
    document.querySelectorAll("details.oth > summary, details.listing-other-agents > summary").forEach(function (el) {
      var m = el.textContent.match(/Also posted by \((\d+)\)|其他经纪人也发过（(\d+)）/);
      if (m) { el.textContent = t("alsoPostedBy", { n: m[1] || m[2] }); return; }
      if (/Other agents|其他经纪人/.test(el.textContent)) el.textContent = t("otherAgents");
    });
    document.querySelectorAll(".card .small, .ag .small").forEach(function (el) {
      var html = el.innerHTML;
      html = lang === "zh"
        ? html.replace(/\(no phone\)|（没有电话）/g, "（没有电话）")
              .replace(/Tenanted|有租客/g, "有租客")
              .replace(/\(indicative rent on a sale listing\)|（售盘参考租金）/g, "（售盘参考租金）")
              .replace(/Posted (\d+) times|已发布 (\d+) 次/g, function (_, a, b) { return "已发布 " + (a || b) + " 次"; })
              .replace(/Rent RM|租 RM/g, "租 RM")
              .replace(/\bLatest\b|最近(?!重发)/g, "最近")
        : html.replace(/（没有电话）/g, "(no phone)")
              .replace(/有租客/g, "Tenanted")
              .replace(/（售盘参考租金）/g, "(indicative rent on a sale listing)")
              .replace(/已发布 (\d+) 次|Posted (\d+) times/g, function (_, a, b) { return "Posted " + (a || b) + " times"; })
              .replace(/租 RM/g, "Rent RM")
              .replace(/最近(?!重发)/g, "Latest");
      // only write if this node does not look like an area line starting with a pin of only names
      if (html !== el.innerHTML) el.innerHTML = html;
    });
    document.querySelectorAll(".price-row .amt").forEach(function (el) {
      if (/Price n\/a|价格未提供/.test(el.textContent)) el.textContent = t("priceNa");
    });
    document.querySelectorAll(".empty").forEach(function (el) {
      if (/No matching listings|没有符合的盘/.test(el.textContent)) el.textContent = t("noMatching");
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

  function setSh(sec, label) {
    var sh = sec.querySelector(".sh");
    if (!sh) return;
    var sv = sh.querySelector(".sv"), ar = sh.querySelector(".ar");
    sh.textContent = "";
    sh.appendChild(document.createTextNode(label));
    if (sv) sh.appendChild(sv);
    if (ar) sh.appendChild(ar);
  }
  function transResStatic() {
    if (!IS_RES) return;
    var h1 = document.querySelector("header h1");
    if (h1) h1.textContent = t("resFinder");
    document.querySelectorAll("#cat button").forEach(function (b) {
      var v = b.getAttribute("data-v");
      var small = b.querySelector("small");
      var ic = b.querySelector(".ic");
      var count = small ? small.textContent : "";
      var label = (v === "" || b.classList.contains("all")) ? t("typAllTypes")
        : v === "ld" ? t("typLanded")
        : v === "hr" ? t("typHighrise")
        : null;
      if (!label) return;
      b.textContent = "";
      if (ic) b.appendChild(ic);
      b.appendChild(document.createTextNode(label + " "));
      if (small) { small.textContent = transSaleRentCount(count); b.appendChild(small); }
    });
    document.querySelectorAll("#chips-ld button[data-v], #chips-hr button[data-v]").forEach(function (b) {
      var map = { lmc: "typLmc", terrace: "typTerrace", cluster: "typCluster", semi: "typSemi", bung: "typBungalow", apt: "typApt", townhouse: "typTownhouse" };
      var key = map[b.getAttribute("data-v")];
      if (key) b.textContent = t(key);
    });
    var hs = document.querySelectorAll("#filt-body > h2");
    if (hs[0]) hs[0].textContent = t("propertyType");
    if (hs[1]) {
      hs[1].textContent = "";
      hs[1].appendChild(document.createTextNode(t("priceRm") + " "));
      var sm = document.createElement("small"); sm.textContent = t("rentMonthly"); hs[1].appendChild(sm);
    }
    if (hs[2]) hs[2].textContent = t("moreFilters");
    var shMap = { ar: "area", bu: "builtupSf", ld: "landAreaLbl", beds: "bedrooms", ten: "tenure", kw: "keywords", furn: "furnishing", bumi: "bumiNonBumi", gr: "sourceGroup" };
    document.querySelectorAll(".sec[data-k]").forEach(function (sec) {
      var key = shMap[sec.getAttribute("data-k")];
      if (key) setSh(sec, key === "landAreaLbl" ? t("landAreaLbl") + " (sf)" : key === "builtupSf" ? t("builtupSf") : t(key));
    });
    document.querySelectorAll("#beds button[data-v]").forEach(function (b) {
      if (b.getAttribute("data-v") === "0") b.textContent = t("studioPlus");
    });
    document.querySelectorAll("#ten option, #furn option, #bumi option").forEach(function (opt) {
      var v = opt.value;
      if (v === "") opt.textContent = t("any");
      else if (v === "FH") opt.textContent = t("freehold");
      else if (v === "LH") opt.textContent = t("leasehold");
      else if (v === "F") opt.textContent = t("fullyFur");
      else if (v === "P") opt.textContent = t("partlyFur");
      else if (v === "B") opt.textContent = t("bare");
      else if (v === "N") opt.textContent = t("nonBumi");
    });
    var kw = document.getElementById("kw");
    if (kw) kw.setAttribute("placeholder", t("keywordsPh"));
    var hint = document.querySelector("[data-k='kw'] .hint");
    if (hint) hint.textContent = t("keywordsHint");
    document.querySelectorAll("#minP, #maxP, #bumin, #bumax, #landmin, #landmax").forEach(function (el) {
      var key = /max|Max/.test(el.id) || el.getAttribute("aria-label") === "Max" || el.id.indexOf("max") >= 0 || el.id.slice(-3) === "max" ? "max" : "min";
      if (/max$/i.test(el.id)) key = "max"; else key = "min";
      el.setAttribute("placeholder", t(key));
      el.setAttribute("aria-label", t(key));
    });
    var reset = document.getElementById("reset");
    if (reset) reset.textContent = t("reset");
    var sortEl = document.getElementById("sort");
    if (sortEl) {
      [].forEach.call(sortEl.options, function (opt) {
        if (opt.value === "n") opt.textContent = t("newest");
        else if (opt.value === "p") opt.textContent = t("sortPa");
        else if (opt.value === "pd") opt.textContent = t("sortPd");
        else if (opt.value === "psf") opt.textContent = t("sortPsf");
        else if (opt.value === "bu") opt.textContent = t("sortBu");
        else if (opt.value === "ld") opt.textContent = t("sortLand");
      });
    }
    document.querySelectorAll(".sec .sv").forEach(function (sv) {
      var x = sv.textContent;
      var map = { Any: "any", Freehold: "freehold", Leasehold: "leasehold", Fully: "fullyShort", Partly: "partlyShort", Bare: "bare", "Non-Bumi": "nonBumi", Bumi: "bumi",
        "不限": "any", "永久地权": "freehold", "租地权": "leasehold", "全装": "fullyShort", "部分": "partlyShort", "空房": "bare", "非土著": "nonBumi", "土著": "bumi" };
      if (map[x]) sv.textContent = t(map[x]);
    });
  }
  function transSaleRentCount(txt) {
    var m = String(txt || "").match(/Sale\s+([\d,]+)\s*·\s*Rent\s+([\d,]+)|卖\s+([\d,]+)\s*·\s*租\s+([\d,]+)/);
    if (m) return t("saleRentCount", { s: m[1] || m[3], r: m[2] || m[4] });
    return txt;
  }
  function apply() {
    applyFont();
    document.documentElement.classList.toggle("lang-zh", lang === "zh");
    document.documentElement.classList.toggle("lang-en", lang === "en");
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    applySortOnce();
    transStatic();
    transResStatic();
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
