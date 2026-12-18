/* Featured Credit — Meeting Hub > Solid Good Deal (2026-12-18). Data via public.featured_* RPCs. */
(function () {
  var TPG = window.TPG, sb = TPG.sb;
  var state = { editing: null, list: null, credit: null, error: false, picking: false, choices: null, busy: false, note: "", order: null, cat: "all", listError: false, creditError: false };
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
  // Agent-written details (CT 18 Dec): use them when present, otherwise the library values.
  function det(f) { return f.details && typeof f.details === "object" ? f.details : null; }
  function cardHeading(f) { var d = det(f); return d && d.title ? d.title : heading(f); }
  function dealLabel(dl) { return dl === "rent" ? L("出租", "For Rent") : dl === "sale" ? L("出售", "For Sale") : dl === "both" ? L("出租/出售", "For Rent/Sale") : ""; }
  function cardPrices(f) {
    var d = det(f);
    if (d && (d.price || d.deal)) return [[dealLabel(d.deal), d.price || L("价钱请看原文", "Price: see original post")]];
    return prices(f);
  }
  function cardSpecs(f) {
    var d = det(f);
    if (d && Array.isArray(d.specs) && d.specs.length) return d.specs.filter(function (s) { return s && s.value; }).map(function (s) { return [s.label || "", s.value]; });
    return specs(f);
  }
  var photoUrls = {};
  function loadPhoto(img, path) {
    if (photoUrls[path]) { img.src = photoUrls[path]; return; }
    sb.storage.from("featured-photos").createSignedUrl(path, 3600).then(function (r) {
      if (r.error || !r.data || !r.data.signedUrl) { img.remove(); return; }
      photoUrls[path] = r.data.signedUrl; img.src = r.data.signedUrl;
    }, function () { img.remove(); });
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
    var tagRow = el("div", null, "featured-tags");
    tagRow.appendChild(el("span", "⭐ Featured · " + monthName(f.month), "featured-tag"));
    if (f.status === "sold" || f.status === "onhold") {
      tagRow.appendChild(el("span", f.status === "sold" ? "SOLD · " + L("已售出", "Sold") : "ONHOLD · " + L("暂停", "On hold"), "featured-stamp featured-stamp-" + f.status));
      a.classList.add("featured-card-" + f.status);
    }
    a.appendChild(tagRow);
    var photo = f.photo_path ? null : photoFor(f);
    if (f.photo_path || photo) {
      var img = el("img", null, "featured-photo");
      if (f.photo_path) loadPhoto(img, f.photo_path); else img.src = photo;
      img.alt = cardHeading(f); img.loading = "lazy";
      a.appendChild(img);
    }
    a.appendChild(el("h4", cardHeading(f), "t featured-title"));
    cardPrices(f).forEach(function (p) {
      var row = el("p", null, "featured-price");
      if (p[0]) row.appendChild(el("span", p[0], "muted"));
      row.appendChild(el("strong", p[1]));
      a.appendChild(row);
    });
    var sp = cardSpecs(f);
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
    if (state.credit && state.credit.staff === true && !isMine(f.id) && state.rerender) {
      var sadm = el("div", null, "featured-actions featured-staff");
      sadm.appendChild(el("span", "admin:", "muted"));
      [["sold", "Sold"], ["onhold", "Onhold"], ["available", L("可售 / 可租", "Available")]].forEach(function (o) {
        if ((f.marked_status || "available") === o[0]) return;
        sadm.appendChild(btn(o[1], "btn sm", async function () {
          var r = await sb.rpc("featured_set_status", { p_id: f.id, p_status: o[0] });
          state.note = r.error ? errText(r.error.message) : L("状态已更新。", "Status updated.");
          if (!r.error) state.credit = r.data;
          await refreshList(); state.rerender();
        }));
      });
      a.appendChild(sadm);
    }
    a.appendChild(el("p", "👁 " + L(f.views + " 人看过", f.views + (f.views === 1 ? " view" : " views")) + " · 💬 "
      + L(f.wa_clicks + " 人点 WhatsApp", f.wa_clicks + " WhatsApp " + (f.wa_clicks === 1 ? "click" : "clicks")), "muted featured-stats"));
    return a;
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---------- details form (prefilled from the library listing, agent may edit) ----------
  var SPEC_MAX = 6;
  function libDeal(c) {
    var sale = Number(c.price_sale) > 0, rent = Number(c.price_rent) > 0;
    if (c.deal === "both" || (sale && rent)) return "both";
    if (c.deal === "rent" || (!sale && rent)) return "rent";
    if (c.deal === "sale" || sale) return "sale";
    return "";
  }
  function libPrice(c) {
    return prices(c).filter(function (p) { return p[0]; }).map(function (p) { return p[1]; }).join(" · ");
  }
  function prefill(c, d, reason) {
    var sp = d && Array.isArray(d.specs) ? d.specs.map(function (s) { return { label: s.label || "", value: s.value || "" }; })
      : specs(c).map(function (s) { return { label: s[0], value: String(s[1]) }; });
    while (sp.length < 3) sp.push({ label: "", value: "" });
    return {
      title: d && d.title ? d.title : heading(c),
      deal: d && d.deal != null && d.deal !== "" ? d.deal : (d ? "" : libDeal(c)),
      price: d && d.price ? d.price : (d ? "" : libPrice(c)),
      specs: sp.slice(0, SPEC_MAX), reason: reason || ""
    };
  }
  function field(labelText, input) {
    var lb = el("label", null, "featured-field");
    lb.append(el("span", labelText, "muted"), input);
    return lb;
  }
  function detailsForm(draft) {
    var box = el("div", null, "featured-details");
    box.appendChild(el("p", L("卡片资料（已从库里带出，可以自己修改）", "Card details (filled from the listing; you can edit them)"), "featured-details-head"));
    var title = el("input"); title.maxLength = 80; title.value = draft.title;
    var deal = el("select");
    [["", L("— 不显示 —", "— none —")], ["rent", L("出租", "For Rent")], ["sale", L("出售", "For Sale")], ["both", L("出租/出售", "For Rent/Sale")]].forEach(function (o) {
      deal.add(new Option(o[1], o[0]));
    });
    deal.value = draft.deal || "";
    var price = el("input"); price.maxLength = 80; price.value = draft.price;
    price.placeholder = L("例如 RM13,000,000 或 RM46,000 / 月", "e.g. RM13,000,000 or RM46,000 / month");
    box.append(field(L("标题（地区 · 类型，最多 80 字）", "Title (area · type, max 80 characters)"), title),
      field(L("出租 / 出售", "Rent / Sale"), deal), field(L("价钱（最多 80 字）", "Price (max 80 characters)"), price));
    var specsBox = el("div", null, "featured-spec-edit");
    var rows = [];
    function addRow(s) {
      var r = el("div", null, "featured-spec-row");
      var lb = el("input"); lb.maxLength = 20; lb.value = s.label; lb.placeholder = L("项目，例如 土地", "Label, e.g. Land");
      var vl = el("input"); vl.maxLength = 40; vl.value = s.value; vl.placeholder = L("内容，例如 10,000 sqft", "Value, e.g. 10,000 sqft");
      r.append(lb, vl); specsBox.appendChild(r); rows.push([lb, vl]);
    }
    draft.specs.forEach(addRow);
    var addBtn = btn("＋ " + L("加一项资料", "Add a detail"), "btn sm", function () {
      if (rows.length < SPEC_MAX) addRow({ label: "", value: "" });
      addBtn.hidden = rows.length >= SPEC_MAX;
    });
    addBtn.hidden = rows.length >= SPEC_MAX;
    box.append(el("span", L("重点资料（最多 6 项）", "Key details (max 6)"), "muted"), specsBox, addBtn);
    var photo = el("input"); photo.type = "file"; photo.accept = "image/jpeg,image/png,image/webp";
    var prev = el("img", null, "featured-photo-preview"); prev.hidden = true;
    var photoNote = el("span", "", "muted");
    photo.addEventListener("change", function () {
      var f = photo.files && photo.files[0];
      photoNote.textContent = "";
      if (!f) { prev.hidden = true; return; }
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { photoNote.textContent = L("只接受 JPG、PNG、WebP 照片。", "Only JPG, PNG or WebP photos."); photo.value = ""; prev.hidden = true; return; }
      prev.src = URL.createObjectURL(f); prev.hidden = false;
    });
    box.append(field(L("照片（1 张，可选）", "Photo (1, optional)"), photo), prev, photoNote);
    var reason = el("textarea"); reason.maxLength = 60; reason.rows = 2; reason.value = draft.reason;
    var count = el("span", Array.from(reason.value).length + " / 60", "muted");
    reason.addEventListener("input", function () { count.textContent = Array.from(reason.value).length + " / 60"; });
    var rl = field(L("为什么是好货（最多 60 字）", "Why it's a good deal (max 60 characters)"), reason);
    rl.appendChild(count);
    box.appendChild(rl);
    return {
      node: box,
      file: function () { return photo.files && photo.files[0] ? photo.files[0] : null; },
      reason: function () { return reason.value.trim(); },
      details: function () {
        return {
          title: title.value.trim(), deal: deal.value, price: price.value.trim(),
          specs: rows.map(function (r) { return { label: r[0].value.trim(), value: r[1].value.trim() }; }).filter(function (s) { return s.value; })
        };
      }
    };
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error("blob")); }, "image/jpeg", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }
  // Upload 1 photo for a featured listing and attach it. Returns true on success. Never deletes older photos.
  async function uploadPhoto(fid, file) {
    try {
      var blob = await compressImage(file);
      if (blob.size > 3 * 1024 * 1024) return false;
      var path = fid + "/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + ".jpg";
      var up = await sb.storage.from("featured-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) { console.warn("featured photo upload", up.error.message || up.error); return false; }
      var set = await sb.rpc("featured_set_photo", { p_id: fid, p_path: path });
      if (set.error) { console.warn("featured_set_photo", set.error.message || set.error); return false; }
      if (set.data) state.credit = set.data;
      return true;
    } catch (e) { console.warn("featured photo", e); return false; }
  }
  async function refreshList() {
    var lr = await sb.rpc("featured_list"); if (!lr.error) { state.list = lr.data || []; state.order = null; }
  }
  function localNote(wrap, text) {
    var n = wrap.querySelector(".featured-local-note");
    if (!n) { n = el("p", "", "msg featured-local-note"); wrap.appendChild(n); }
    n.textContent = text;
  }
  function errText(m) {
    m = String(m || "");
    return /already featured/i.test(m) ? L("这个 listing 本月已经打过了。", "This listing is already featured this month.")
      : /already used|duplicate/i.test(m) ? L("本月的 credit 已经用了。", "This month's credit is already used.")
      : /not yours/i.test(m) ? L("这个 listing 不是你的，或已经不在架。", "This listing isn't yours or is no longer live.")
      : /too long|reason must/i.test(m) ? L("有资料超过字数限制，请缩短。", "Some details are too long. Please shorten them.")
      : L("操作失败，请稍后再试。", "Something went wrong. Please try again.");
  }
  function statusLabel(s) {
    return s === "sold" ? L("已售出 SOLD", "SOLD") : s === "onhold" ? L("暂停 ONHOLD", "ON HOLD") : L("展示中", "Showing");
  }

  function myItems() {
    var c = state.credit;
    return c && Array.isArray(c.items) ? c.items : [];
  }
  function isMine(fid) { return myItems().some(function (it) { return it.featured_id === fid; }); }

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
    box.appendChild(dl);

    var items = myItems().filter(function (it) { return it.listing; });
    items.forEach(function (it, i) {
      var li = it.listing, d = it.details;
      var cardBox = el("div", null, "featured-mine");
      var t = el("p", null, "featured-mine-title");
      t.append(el("strong", (items.length > 1 ? (i + 1) + ". " : "") + codes(li).join(" / ") + " · " + (d && d.title ? d.title : heading(li))));
      var st = it.status || "available";
      t.appendChild(el("span", statusLabel(st), "featured-status featured-status-" + st));
      if (it.this_month === false) t.appendChild(el("span", " · " + monthName(it.month), "muted"));
      cardBox.appendChild(t);
      var info = el("p", null, "muted");
      info.textContent = L("推荐理由：", "Reason: ") + it.reason + " · " + L(it.views + " 人看过 / " + it.wa_clicks + " 人点 WhatsApp", it.views + " views / " + it.wa_clicks + " WhatsApp clicks")
        + (it.photo_path ? " · " + L("已有照片", "Photo added") : "");
      cardBox.appendChild(info);
      if (state.editing === it.featured_id) {
        cardBox.appendChild(editForm(it, rerender));
      } else {
        var acts = el("div", null, "featured-actions");
        acts.appendChild(btn(L("修改资料 / 照片", "Edit details / photo"), "btn sm", function () { state.editing = it.featured_id; state.note = ""; rerender(); }));
        function setSt(s, ask) {
          return async function () {
            if (ask && !window.confirm(ask)) return;
            var r = await sb.rpc("featured_set_status", { p_id: it.featured_id, p_status: s });
            if (r.error) { state.note = errText(r.error.message); }
            else {
              state.credit = r.data;
              state.note = s === "sold" ? L("已标记 Sold，卡片会继续显示并标上 SOLD。", "Marked Sold. The card stays visible with a SOLD label.")
                : s === "onhold" ? L("已标记 Onhold，卡片会继续显示并标上 ONHOLD。", "Marked On hold. The card stays visible with an ON HOLD label.")
                : L("已改回可售 / 可租。", "Marked available again.");
            }
            await refreshList(); rerender();
          };
        }
        if (st !== "sold") acts.appendChild(btn(L("标记 Sold", "Mark Sold"), "btn sm featured-st-sold", setSt("sold", L("确定标记为 Sold？卡片会保留并显示 SOLD。", "Mark as Sold? The card stays and shows SOLD."))));
        if (st !== "onhold") acts.appendChild(btn(L("标记 Onhold", "Mark Onhold"), "btn sm featured-st-hold", setSt("onhold", null)));
        if ((it.marked_status || "available") !== "available") acts.appendChild(btn(L("改回可售 / 可租", "Mark available"), "btn sm", setSt("available", null)));
        cardBox.appendChild(acts);
      }
      box.appendChild(cardBox);
    });

    if (unl || !c.used) {
      if (!state.picking) {
        var again = items.some(function (it) { return it.this_month !== false; });
        box.appendChild(btn("＋ " + (again ? L("再选一个货打出", "Feature another listing") : L("选择我的最好货", "Choose my best listing")), "btn", function () {
          state.picking = true; state.editing = null; state.note = ""; rerender();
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
      ? L("试用期间：你的 admin 账号有无限 credit，可以打多个不同的货；同一个货同一个月只能打一次。只能打自己名下、还在架的 listing；打出后直接上架，当月展示。卖出或暂停时，按「标记 Sold」或「标记 Onhold」，卡片会保留并显示状态。",
          "Trial: your admin account has unlimited credit and can feature several different listings; the same listing can be featured only once a month. You can only feature your own live listing; it goes live straight away for the month. When it is sold or on hold, tap Mark Sold or Mark Onhold; the card stays with that label.")
      : L("每月 1 个 credit，每月 1 号重置，没用的不会累积。只能打自己名下、还在架的 listing；打出后直接上架，当月展示。卖出或暂停时，按「标记 Sold」或「标记 Onhold」，卡片会保留并显示状态。",
      "1 credit per month, reset on the 1st; unused credits don't carry over. You can only feature your own live listing; it goes live straight away for the month. When it is sold or on hold, tap Mark Sold or Mark Onhold; the card stays with that label."), "muted featured-rules"));
    return box;
  }

  function editForm(it, rerender) {
    var wrap = el("div", null, "featured-picker");
    var form = detailsForm(prefill(it.listing, it.details, it.reason));
    wrap.appendChild(form.node);
    if (it.photo_path) wrap.appendChild(el("p", L("已有照片；选新照片会换成新的，旧照片保留。", "A photo is already added; choosing a new one replaces it on the card, and the old photo is kept."), "muted"));
    var save = btn(L("保存", "Save"), "btn", async function () {
      var text = form.reason();
      if (!text || Array.from(text).length > 60) { state.note = L("请写 1–60 字的推荐理由。", "Please write a reason of 1–60 characters."); rerender(); return; }
      save.disabled = true;
      var r = await sb.rpc("featured_update_details", { p_id: it.featured_id, p_reason: text, p_details: form.details() });
      if (r.error) { save.disabled = false; state.note = errText(r.error.message); rerender(); return; }
      state.credit = r.data;
      var f = form.file(), ok = true;
      if (f) ok = await uploadPhoto(it.featured_id, f);
      save.disabled = false;
      state.editing = null;
      state.note = ok ? L("已保存。", "Saved.") : L("资料已保存，但照片上传失败，可以再按「修改资料 / 照片」重试。", "Details saved, but the photo upload failed. Use Edit details / photo to try again.");
      await refreshList(); rerender();
    });
    var cancel = btn(L("取消", "Cancel"), "btn sm", function () { state.editing = null; state.note = ""; rerender(); });
    var tools = el("div", null, "featured-actions"); tools.append(save, cancel);
    wrap.appendChild(tools);
    return wrap;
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
        if (q.every(function (w) { return label.toLowerCase().includes(w); })) sel.add(new Option(label, String(c.listing_id)));
      });
      if (sel.options.length) sel.selectedIndex = 0;
    }
    search.addEventListener("input", function () { fill(); showForm(); });
    fill();
    var formHost = el("div");
    var form = null, formFor = null;
    function chosenNow() { return state.choices.find(function (c) { return String(c.listing_id) === sel.value; }); }
    function showForm() {
      var ch = chosenNow();
      formHost.replaceChildren();
      if (!ch) { form = null; formFor = null; formHost.appendChild(el("p", L("请先选一个 listing。", "Please choose a listing."), "muted")); return; }
      formFor = String(ch.listing_id);
      form = detailsForm(prefill(ch, null, ""));
      formHost.appendChild(el("p", L("编号 ", "Code ") + codes(ch).join(" / "), "muted"));
      formHost.appendChild(form.node);
    }
    sel.addEventListener("change", showForm);
    showForm();
    var unlP = !!(state.credit && state.credit.unlimited === true);
    var confirm = btn(unlP ? L("确认打出", "Confirm") : L("确认打出（用掉本月 credit）", "Confirm (uses this month's credit)"), "btn", async function () {
      var id = sel.value;
      if (!id || !form || formFor !== id) { localNote(wrap, L("请先选一个 listing。", "Please choose a listing.")); return; }
      var text = form.reason();
      if (!text || Array.from(text).length > 60) { localNote(wrap, L("请写 1–60 字的推荐理由。", "Please write a reason of 1–60 characters.")); return; }
      var chosen = chosenNow();
      var details = form.details(), file = form.file();
      if (!window.confirm(unlP ? L("确定把 " + codes(chosen).join(" / ") + " 打成本月 Featured？", "Feature " + codes(chosen).join(" / ") + " this month?")
        : L("确定把 " + codes(chosen).join(" / ") + " 打成本月 Featured？每月只有 1 个 credit，打出后不能更换，下架也不退。",
        "Feature " + codes(chosen).join(" / ") + " this month? You have only 1 credit per month; it can't be changed and isn't refunded."))) return;
      confirm.disabled = true;
      var r = await sb.rpc("featured_use_details", { p_listing_id: Number(id), p_reason: text, p_details: details });
      if (r.error) {
        confirm.disabled = false;
        state.note = errText(r.error.message);
        var mc = await sb.rpc("featured_my_credit"); if (!mc.error) state.credit = mc.data;
        rerender(); return;
      }
      state.credit = r.data;
      var ok = true;
      if (file && r.data && r.data.new_featured_id) ok = await uploadPhoto(r.data.new_featured_id, file);
      confirm.disabled = false;
      state.picking = false;
      state.note = L("已打出，现在展示在 Solid Good Deal。", "Featured. It is now showing in Solid Good Deal.")
        + (ok ? "" : L(" 照片上传失败，可以按「修改资料 / 照片」再上传。", " The photo upload failed; use Edit details / photo to upload it again."));
      await refreshList();
      rerender();
    });
    var cancel = btn(L("取消", "Cancel"), "btn sm", function () { state.picking = false; state.note = ""; rerender(); });
    wrap.append(search, sel, formHost);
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
      state.rerender = rerender;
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
