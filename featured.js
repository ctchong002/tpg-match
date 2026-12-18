/* Featured Credit — Meeting Hub > Solid Good Deal (2026-12-18). Data via public.featured_* RPCs. */
(function () {
  var TPG = window.TPG, sb = TPG.sb;
  var state = { list: null, credit: null, error: false, picking: false, choices: null, busy: false, note: "", order: null, cat: "all", listError: false, creditError: false };
  var seen = new Set();

  function zh() {
    if (window.TPGSettings && TPGSettings.lang) return TPGSettings.lang() === "zh";
    return document.documentElement.lang.toLowerCase().startsWith("zh");
  }
  function L(cn, en) { return zh() ? cn : en; }
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function btn(text, cls, fn) {
    var b = el("button", text, cls || "btn sm");
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  var nf = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
  function rm(n) { return "RM" + nf.format(Number(n)); }
  function monthName(ym) {
    var m = Number(ym.slice(5, 7));
    return zh() ? m + "月" : new Intl.DateTimeFormat("en-MY", { month: "long", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z"));
  }
  function dateLabel(d) {
    if (!d) return "";
    var p = String(d).slice(0, 10).split("-");
    if (zh()) return Number(p[1]) + "月" + Number(p[2]) + "日";
    return new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
      .format(new Date(String(d).slice(0, 10) + "T00:00:00Z"));
  }
  var TYPES = {
    "semi-d factory": ["半独立工厂", "Semi-D Factory"], "detached factory": ["独立工厂", "Detached Factory"],
    "terrace factory": ["排屋工厂", "Terrace Factory"], "cluster factory": ["Cluster 工厂", "Cluster Factory"],
    "factory": ["工厂", "Factory"], "warehouse": ["仓库", "Warehouse"], "shoplot": ["店面", "Shoplot"],
    "commercial building": ["商业楼", "Commercial Building"], "office": ["办公室", "Office"], "land": ["地皮", "Land"],
    "business takeover": ["出顶", "Business Takeover"], "hostel": ["宿舍", "Hostel"], "open shed": ["开放式棚", "Open Shed"],
    "terrace": ["排屋", "Terrace"], "semi-d": ["半独立", "Semi-D"], "bungalow": ["独立洋房", "Bungalow"],
    "cluster": ["Cluster 住宅", "Cluster House"], "condo": ["公寓", "Condo"], "serviced apartment": ["服务式公寓", "Serviced Apartment"],
    "apartment": ["公寓", "Apartment"], "flat": ["组屋", "Flat"], "townhouse": ["Townhouse", "Townhouse"],
    "penthouse": ["顶楼单位", "Penthouse"], "duplex/loft": ["复式", "Duplex/Loft"], "highrise (unspecified)": ["高楼住宅", "High-rise"]
  };
  function typeLabel(c) {
    var raw = c.ptype || c.type || "";
    var hit = TYPES[String(raw).toLowerCase()];
    return hit ? hit[zh() ? 0 : 1] : raw;
  }
  function place(c) {
    if (c.category === "residential") return [c.location, c.area].filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ") || c.area || "";
    return c.area || c.location || "";
  }
  function heading(c) { return [place(c), typeLabel(c)].filter(Boolean).join(" · "); }
  function codes(c) {
    var list = Array.isArray(c.codes) && c.codes.length ? c.codes.slice() : [c.src_id];
    if (list.indexOf(c.src_id) < 0) list.unshift(c.src_id);
    return list;
  }
  function prices(c) {
    var out = [];
    var sale = Number(c.price_sale) > 0, rent = Number(c.price_rent) > 0;
    if (c.deal === "rent" || c.deal === "both" || (!sale && rent)) {
      if (rent) out.push([L("出租", "For Rent"), rm(c.price_rent) + L(" / 月", " / month")]);
    }
    if (c.deal === "sale" || c.deal === "both" || (sale && !rent)) {
      if (sale) out.push([L("出售", "For Sale"), rm(c.price_sale)]);
    }
    if (!out.length) out.push(["", L("价钱请看原文", "Price: see original post")]);
    return out;
  }
  function priceText(c) { return prices(c).map(function (p) { return (p[0] ? p[0] + " " : "") + p[1]; }).join(" · "); }
  var FURN = { F: ["全家具", "Fully furnished"], P: ["部分家具", "Partly furnished"], B: ["无家具", "Unfurnished"] };
  function specs(c) {
    var s = [];
    function add(cn, en, v) { if (v) s.push([L(cn, en), v]); }
    var sf = function (n) { return nf.format(Number(n)) + " sqft"; };
    if (c.category === "residential") {
      if (c.bedrooms != null) add("房间", "Bedrooms", Number(c.bedrooms) === 0 ? "Studio" : c.bedrooms + L(" 房", " rooms"));
      add("土地", "Land", c.land ? sf(c.land) : "");
      add("建坪", "Built-up", c.built_up ? sf(c.built_up) : "");
      if (c.furnishing && FURN[c.furnishing]) add("家具", "Furnishing", FURN[c.furnishing][zh() ? 0 : 1]);
    } else {
      add("土地", "Land", c.land ? sf(c.land) : "");
      add("建坪", "Built-up", c.built_up ? sf(c.built_up) : "");
      add("电力", "Power", c.amp ? nf.format(Number(c.amp)) + " Amp" : "");
      add("层高", "Ceiling", !c.amp && c.ceiling_m ? Number(c.ceiling_m) + " m" : "");
    }
    return s.slice(0, 3);
  }
  function photoFor(c) {
    var map = { L00790: "featured-photos/L00790.jpg", L02430: "featured-photos/L02430.jpg", L08984: "featured-photos/L08984.jpg" };
    var hit = codes(c).map(function (k) { return map[k]; }).filter(Boolean)[0];
    return hit || null;
  }

  function openOriginal(c) {
    var go = function (found) {
      if (found && TPG.openMeetingListing) TPG.openMeetingListing(found.tab, String(found.id));
      else if (TPG.openMeetingListing) TPG.openMeetingListing(c.category, String(c.listing_id));
    };
    if (TPG.findListingId) TPG.findListingId(String(c.src_id).toUpperCase()).then(go).catch(function () { go(null); });
    else go(null);
  }

  function track(id, kind) {
    return sb.rpc("featured_track", { p_id: id, p_kind: kind }).then(function () {}, function () {});
  }

  // Same grouping as the portal's top category tabs (industry/index.html listingTypes):
  // Industry D S C T W F O X -> 工厂, Commercial P K E H + takeover B -> 店面, Land L -> 土地, residential -> 住宅.
  var SHOP = ["shoplot", "commercial building", "office", "hostel", "business takeover"];
  function catOf(c) {
    if (c.category === "residential") return "residential";
    var p = String(c.ptype || "").toLowerCase();
    if (p === "land") return "land";
    if (SHOP.indexOf(p) >= 0) return "shop";
    return "factory";
  }
  var CATS = [["all", "全部", "All"], ["shop", "店面", "Shops"], ["land", "土地", "Land"], ["residential", "住宅", "Residential"], ["factory", "工厂", "Factory"]];

  function card(f) {
    var a = el("article", null, "item featured-card");
    a.appendChild(el("span", "⭐ Featured · " + monthName(f.month), "featured-tag"));
    var photo = photoFor(f);
    if (photo) {
      var img = el("img", null, "featured-photo");
      img.src = photo; img.alt = heading(f); img.loading = "lazy";
      a.appendChild(img);
    }
    a.appendChild(el("h4", heading(f), "t featured-title"));
    prices(f).forEach(function (p) {
      var row = el("p", null, "featured-price");
      if (p[0]) row.appendChild(el("span", p[0], "muted"));
      row.appendChild(el("strong", p[1]));
      a.appendChild(row);
    });
    var sp = specs(f);
    if (sp.length) {
      var dl = el("dl", null, "featured-specs");
      sp.forEach(function (s) { dl.append(el("dt", s[0]), el("dd", s[1])); });
      a.appendChild(dl);
    }
    var q = el("blockquote", null, "featured-reason");
    q.appendChild(el("p", "“" + f.reason + "”"));
    q.appendChild(el("footer", f.agent_name + " · " + L("为什么是好货", "Why it's a good deal"), "muted"));
    a.appendChild(q);
    var who = el("p", null, "featured-who");
    var av = el("span", String(f.agent_name || "?").trim().charAt(0).toUpperCase(), "featured-avatar");
    av.setAttribute("aria-hidden", "true");
    who.append(av, el("span", f.agent_name, "featured-agent"), el("span", L("编号 ", "Code ") + codes(f).join(" / "), "muted"));
    a.appendChild(who);
    var actions = el("div", null, "featured-actions");
    if (f.agent_phone) {
      var wa = el("a", "WhatsApp", "btn sm featured-wa");
      var intro = L("你好 " + f.agent_name + "，请问 " + f.src_id + " 这个 Featured 货还在吗？",
        "Hi " + f.agent_name + ", is your featured listing " + f.src_id + " still available?");
      wa.href = "https://wa.me/" + String(f.agent_phone).replace(/\D/g, "") + "?text=" + encodeURIComponent(intro);
      wa.target = "_blank"; wa.rel = "noopener";
      wa.addEventListener("click", function () { track(f.id, "whatsapp"); });
      actions.appendChild(wa);
    }
    actions.appendChild(btn(L("看原文", "Original Post"), "btn sm featured-orig", function () { openOriginal(f); }));
    a.appendChild(actions);
    a.appendChild(el("p", "👁 " + L(f.views + " 人看过", f.views + (f.views === 1 ? " view" : " views")) + " · 💬 "
      + L(f.wa_clicks + " 人点 WhatsApp", f.wa_clicks + " WhatsApp " + (f.wa_clicks === 1 ? "click" : "clicks")), "muted featured-stats"));
    return a;
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function creditPanel(rerender) {
    var box = el("section", null, "item featured-credit");
    box.appendChild(el("h3", L("我的 Featured Credit", "My Featured Credit"), "t"));
    var c = state.credit;
    if (!c) {
      box.appendChild(el("p", L("暂时无法读取你的 Featured Credit。", "Your Featured Credit is unavailable right now."), "muted"));
      box.appendChild(btn(L("重新载入", "Retry"), "btn sm", async function () {
        var r = await rpcRetry("featured_my_credit");
        if (!r.error && r.data) { state.credit = r.data; state.creditError = false; }
        rerender();
      }));
      return box;
    }
    var dl = el("dl", null, "featured-specs featured-credit-specs");
    function row(cn, en, v) { dl.append(el("dt", L(cn, en)), el("dd", v)); }
    var unl = c.unlimited === true;
    row("本月剩余", "Left this month", unl ? L("无限 credit（试用）", "Unlimited credit (trial)") : c.remaining + " / 1");
    row("重置", "Resets", zh() ? dateLabel(c.next_reset) + "重置" : dateLabel(c.next_reset));
    if (unl && Array.isArray(c.items) && c.items.length) {
      c.items.forEach(function (it, i) {
        if (!it.listing) return;
        var li0 = it.listing;
        row("已打的货 " + (i + 1), "Featured listing " + (i + 1), codes(li0).join(" / ") + " · " + heading(li0) + " · " + priceText(li0));
        row("推荐理由", "Why it's a good deal", it.reason);
        row("看过 / 点 WhatsApp", "Views / WhatsApp clicks", L(it.views + " 人 / " + it.wa_clicks + " 人", it.views + " / " + it.wa_clicks));
        if (!it.live) row("状态", "Status", L("已下架（货已售出、隐藏或过期）", "Removed (sold, hidden or expired)"));
      });
    } else if (c.used && c.listing) {
      var li = c.listing;
      row("已打的货", "Featured listing", codes(li).join(" / ") + " · " + heading(li) + " · " + priceText(li));
      row("推荐理由", "Why it's a good deal", c.reason);
      row("本月看过", "Views this month", L(c.views + " 人", String(c.views)));
      row("本月点 WhatsApp", "WhatsApp clicks", L(c.wa_clicks + " 人", String(c.wa_clicks)));
      row("状态", "Status", c.live
        ? L("展示中，" + dateLabel(c.month_end) + "自动下架", "Showing, removed automatically on " + dateLabel(c.month_end))
        : L("已下架（货已售出、隐藏或过期），credit 不退", "Removed (sold, hidden or expired); the credit is not refunded"));
    }
    box.appendChild(dl);
    if (unl || !c.used) {
      if (!state.picking) {
        var again = unl && Array.isArray(c.items) && c.items.length;
        box.appendChild(btn("＋ " + (again ? L("再选一个货打出", "Feature another listing") : L("选择我的最好货", "Choose my best listing")), "btn", function () {
          state.picking = true; state.note = ""; rerender();
          if (!state.choices) sb.rpc("featured_my_listings").then(function (r) {
            state.choices = r.error ? [] : (r.data || []);
            if (r.error) state.note = L("无法读取你的 listing。", "Could not load your listings.");
            rerender();
          });
        }));
      } else {
        box.appendChild(picker(rerender));
      }
    }
    if (state.note) box.appendChild(el("p", state.note, "msg"));
    box.appendChild(el("p", unl
      ? L("试用期间：你的 admin 账号有无限 credit，可以打多个不同的货；同一个货同一个月只能打一次。只能打自己名下、还在架的 listing；打出后直接上架，当月展示。",
          "Trial: your admin account has unlimited credit and can feature several different listings; the same listing can be featured only once a month. You can only feature your own live listing; it goes live straight away for the month.")
      : L("每月 1 个 credit，每月 1 号重置，没用的不会累积。只能打自己名下、还在架的 listing；打出后直接上架，当月展示。",
      "1 credit per month, reset on the 1st; unused credits don't carry over. You can only feature your own live listing; it goes live straight away for the month."), "muted featured-rules"));
    return box;
  }

  function picker(rerender) {
    var wrap = el("div", null, "featured-picker");
    if (state.choices === null) { wrap.appendChild(el("p", L("正在读取你的 listing…", "Loading your listings…"), "muted")); return wrap; }
    if (!state.choices.length) {
      wrap.appendChild(el("p", L("找不到你名下还在架的 listing。系统按你登记的电话号码对上你放过的货。", "No live listings found under your name. Listings are matched by your registered phone number."), "muted"));
      wrap.appendChild(btn(L("取消", "Cancel"), "btn sm", function () { state.picking = false; rerender(); }));
      return wrap;
    }
    var search = el("input"); search.type = "search";
    search.placeholder = L("搜索编号、地区或类型", "Search code, area or type");
    var sel = el("select"); sel.size = 6;
    var done = (state.credit && Array.isArray(state.credit.featured_listing_ids)) ? state.credit.featured_listing_ids.map(String) : [];
    function fill() {
      var q = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      sel.replaceChildren();
      state.choices.forEach(function (c) {
        if (done.indexOf(String(c.listing_id)) >= 0) return;
        var label = codes(c).join(" / ") + " · " + heading(c) + " · " + priceText(c);
        if (q.every(function (w) { return label.toLowerCase().includes(w); })) {
          var o = new Option(label, String(c.listing_id));
          sel.add(o);
        }
      });
      if (sel.options.length) sel.selectedIndex = 0;
    }
    search.addEventListener("input", fill);
    fill();
    var reasonLabel = el("label", L("为什么是好货（最多 60 字）", "Why it's a good deal (max 60 characters)"), "featured-reason-label");
    var reason = el("textarea"); reason.maxLength = 60; reason.rows = 2;
    var count = el("span", "0 / 60", "muted");
    reason.addEventListener("input", function () { count.textContent = Array.from(reason.value).length + " / 60"; });
    reasonLabel.append(reason, count);
    var preview = el("p", "", "muted");
    sel.addEventListener("change", function () { preview.textContent = ""; });
    var unlP = !!(state.credit && state.credit.unlimited === true);
    var confirm = btn(unlP ? L("确认打出", "Confirm") : L("确认打出（用掉本月 credit）", "Confirm (uses this month's credit)"), "btn", async function () {
      var id = sel.value, text = reason.value.trim();
      if (!id) { state.note = L("请先选一个 listing。", "Please choose a listing."); rerender(); return; }
      if (!text || Array.from(text).length > 60) { state.note = L("请写 1–60 字的推荐理由。", "Please write a reason of 1–60 characters."); rerender(); return; }
      var chosen = state.choices.find(function (c) { return String(c.listing_id) === id; });
      if (!window.confirm(unlP ? L("确定把 " + codes(chosen).join(" / ") + " 打成本月 Featured？", "Feature " + codes(chosen).join(" / ") + " this month?")
        : L("确定把 " + codes(chosen).join(" / ") + " 打成本月 Featured？每月只有 1 个 credit，打出后不能更换，下架也不退。",
        "Feature " + codes(chosen).join(" / ") + " this month? You have only 1 credit per month; it can't be changed and isn't refunded."))) return;
      confirm.disabled = true;
      var r = await sb.rpc("featured_use", { p_listing_id: Number(id), p_reason: text });
      confirm.disabled = false;
      if (r.error) {
        var m = String(r.error.message || "");
        state.note = /already featured/i.test(m) ? L("这个 listing 本月已经打过了。", "This listing is already featured this month.")
          : /already used|duplicate/i.test(m) ? L("本月的 credit 已经用了。", "This month's credit is already used.")
          : /not yours/i.test(m) ? L("这个 listing 不是你的，或已经不在架。", "This listing isn't yours or is no longer live.")
          : L("打出失败，请稍后再试。", "Could not feature this listing. Please try again.");
        var mc = await sb.rpc("featured_my_credit"); if (!mc.error) state.credit = mc.data;
        rerender(); return;
      }
      state.credit = r.data; state.picking = false; state.note = L("已打出，现在展示在 Solid Good Deal。", "Featured. It is now showing in Solid Good Deal.");
      var lr = await sb.rpc("featured_list"); if (!lr.error) { state.list = lr.data || []; state.order = null; }
      rerender();
    });
    var cancel = btn(L("取消", "Cancel"), "btn sm", function () { state.picking = false; state.note = ""; rerender(); });
    wrap.append(search, sel, reasonLabel);
    var tools = el("div", null, "featured-actions"); tools.append(confirm, cancel);
    wrap.appendChild(tools);
    return wrap;
  }

  async function rpcRetry(name) {
    var r = await sb.rpc(name);
    if (r.error) { await new Promise(function (ok) { setTimeout(ok, 800); }); r = await sb.rpc(name); }
    if (!r.error && typeof r.data === "string") { try { r = { data: JSON.parse(r.data), error: null }; } catch (_) {} }
    return r;
  }

  TPG.featured = {
    load: async function () {
      state.note = ""; state.picking = false; state.order = null; state.cat = "all";
      var rs = await Promise.all([rpcRetry("featured_list"), rpcRetry("featured_my_credit")]);
      state.listError = !!rs[0].error;
      state.error = state.listError;
      state.list = rs[0].error ? [] : (rs[0].data || []);
      state.creditError = !!rs[1].error || !rs[1].data;
      state.credit = state.creditError ? null : rs[1].data;
      if (rs[1].error) console.warn("featured_my_credit", rs[1].error.message || rs[1].error);
    },
    clear: function () { state.list = null; state.credit = null; state.choices = null; state.picking = false; state.note = ""; state.order = null; seen.clear(); },
    render: function (container, rerender) {
      if (state.list === null && !state.error) return;
      var wrap = el("div", null, "featured-wrap");
      var head = el("div", null, "featured-head");
      head.appendChild(el("h3", "⭐ Featured · " + L("Solid Good Deal", "Solid Good Deal"), "t"));
      wrap.appendChild(head);
      if (!state.order) state.order = shuffle(state.list || []);
      var byId = new Map((state.list || []).map(function (f) { return [f.id, f]; }));
      var ordered = state.order.map(function (f) { return byId.get(f.id); }).filter(Boolean);
      var nav = el("div", null, "tabs-top tabs-types featured-cats");
      nav.setAttribute("role", "tablist");
      nav.setAttribute("aria-label", L("Featured 分类", "Featured categories"));
      CATS.forEach(function (c) {
        var n = c[0] === "all" ? ordered.length : ordered.filter(function (f) { return catOf(f) === c[0]; }).length;
        var b = el("button", L(c[1], c[2]), state.cat === c[0] ? "on" : "");
        b.type = "button"; b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", state.cat === c[0] ? "true" : "false");
        b.appendChild(el("small", String(n)));
        b.addEventListener("click", function () { if (state.cat !== c[0]) { state.cat = c[0]; rerender(); } });
        nav.appendChild(b);
      });
      if (!state.listError) wrap.appendChild(nav);
      if (state.listError) {
        wrap.appendChild(el("p", L("Featured 暂时无法读取。", "Featured listings are unavailable right now."), "muted"));
      } else {
        var shown = state.cat === "all" ? ordered : ordered.filter(function (f) { return catOf(f) === state.cat; });
        if (!ordered.length) {
          wrap.appendChild(el("p", L("本月还没有 agent 打出 Featured 货。", "No agent has featured a listing this month yet."), "muted"));
        } else if (!shown.length) {
          wrap.appendChild(el("p", L("这一类本月还没有 Featured 货。", "No featured listing in this category this month."), "muted"));
        } else {
          var strip = el("div", null, "featured-strip");
          shown.forEach(function (cur) {
            strip.appendChild(card(cur));
            if (!seen.has(cur.id)) { seen.add(cur.id); track(cur.id, "view"); }
          });
          wrap.appendChild(strip);
        }
      }
      wrap.appendChild(creditPanel(rerender));
      container.insertBefore(wrap, container.firstChild);
    }
  };
})();
