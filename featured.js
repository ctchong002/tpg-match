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
  // Expiry date in Malaysia time, e.g. "18 Jan 2027" (CT 24 Dec: 30 days after upload). "" when missing/invalid.
  function expiryDate(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" }).format(d);
    } catch (_) { return ""; }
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
  // Display only (CT 19 Dec): 1300000 -> 1,300,000. Only plain runs of 4+ digits are grouped;
  // numbers already written with commas, decimals' fraction handled, RM prefix / 月 / month suffix kept.
  function fmtPrice(v) {
    var s = String(v == null ? "" : v);
    return s.replace(/\d[\d,]*(?:\.\d+)?/g, function (m, off, all) {
      var before = off > 0 ? all.charAt(off - 1) : "";
      var after = all.charAt(off + m.length);
      if (/[\d,.]/.test(before) || before === "-" || before === "+" || /[\d,]/.test(after) || (after === "." && /\d/.test(all.charAt(off + m.length + 1)))) return m;
      var parts = m.split("."), ip = parts[0];
      if (ip.indexOf(",") >= 0 || ip.length < 4) return m;
      return ip.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (parts.length > 1 ? "." + parts[1] : "");
    });
  }
  // Display only (CT 19 Dec): add "RM " in front unless the price already contains RM (any case). Stored text unchanged.
  function withRM(v) {
    var s = String(v == null ? "" : v).trim();
    if (!s || /rm/i.test(s)) return s;
    return "RM " + s;
  }
  // Transaction type chosen at upload (CT 19 Dec). English labels in both languages. Missing (older upload) -> no label.
  function fcDealLabel(dl) { return dl === "sale" ? "For Sale" : dl === "rent" ? "For Rent" : ""; }
  function cardPrices(f) {
    var d = det(f);
    if (f.manual) return [[fcDealLabel(d && d.deal), withRM(fmtPrice((d && d.price) || ""))]];
    if (d && d.price) return [[dealLabel(d.deal), fmtPrice(d.price)]];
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
    if (c.fc_category) return CAT_ALIAS[c.fc_category] || c.fc_category;
    if (c.category === "residential") return "residential";
    var p = String(c.ptype || "").toLowerCase();
    if (p === "land") return "land";
    if (SHOP.indexOf(p) >= 0) return "shop";
    return "factory";
  }
  // Display names (CT 19 Dec): stored keys stay shop/factory; shown as Commercial / Industry.
  var CATS = [["all", "全部", "All"], ["shop", "Commercial", "Commercial"], ["land", "土地", "Land"], ["residential", "住宅", "Residential"], ["factory", "Industry", "Industry"]];
  var CAT_ALIAS = { commercial: "shop", industry: "factory" };

  function catLabel(k) {
    var c = CATS.find(function (x) { return x[0] === k; });
    return c ? L(c[1], c[2]) : "";
  }

  function statusBanner(st) {
    var b = el("div", null, "featured-banner featured-banner-" + st);
    b.appendChild(el("span", st === "sold" ? "SOLD" : "ON HOLD"));
    if (zh()) b.appendChild(el("small", st === "sold" ? "已售出" : "暂停"));
    b.setAttribute("role", "img");
    b.setAttribute("aria-label", st === "sold" ? "SOLD" : "ON HOLD");
    return b;
  }

  function card(f) {
    var a = el("article", null, "item featured-card");
    var tagRow = el("div", null, "featured-tags");
    var exp = expiryDate(f.expires_at);
    tagRow.appendChild(el("span", "⭐ Featured · " + monthName(f.month) + (exp ? " · " + L("有效至 ", "Valid until ") + exp : ""), "featured-tag"));
    var inactive = f.status === "sold" || f.status === "onhold";
    if (inactive) a.classList.add("featured-card-" + f.status);
    if (f.manual && f.fc_category) tagRow.appendChild(el("span", catLabel(f.fc_category), "featured-cat-label"));
    a.appendChild(tagRow);
    var photo = f.photo_path ? null : photoFor(f);
    if (f.photo_path || photo) {
      var img = el("img", null, "featured-photo");
      if (f.photo_path) loadPhoto(img, f.photo_path); else img.src = photo;
      img.alt = cardHeading(f); img.loading = "lazy";
      if (inactive) {
        var pw = el("div", null, "featured-photo-wrap");
        pw.append(img, statusBanner(f.status));
        a.appendChild(pw);
      } else a.appendChild(img);
    }
    if (inactive && !(f.photo_path || photo)) { var ib = statusBanner(f.status); ib.classList.add("featured-banner-inline"); a.appendChild(ib); }
    a.appendChild(el("h4", cardHeading(f), "t featured-title"));
    cardPrices(f).forEach(function (p) {
      var row = el("p", null, "featured-price");
      if (p[0]) row.appendChild(el("span", f.manual ? p[0] + " ·" : p[0], f.manual ? "featured-deal" : "muted"));
      row.appendChild(el("strong", p[1]));
      a.appendChild(row);
    });
    if (f.manual) {
      var d0 = det(f);
      if (d0 && d0.spec) a.appendChild(el("p", d0.spec, "featured-spec-text"));
    }
    var sp = f.manual ? [] : cardSpecs(f);
    if (sp.length) {
      var dl = el("dl", null, "featured-specs");
      sp.forEach(function (s) { dl.append(el("dt", s[0]), el("dd", s[1])); });
      a.appendChild(dl);
    }
    if (f.reason) {
      var q = el("blockquote", null, "featured-reason");
      q.appendChild(el("p", "“" + f.reason + "”"));
      q.appendChild(el("footer", f.agent_name + " · " + L("为什么是好货", "Why it's a good deal"), "muted"));
      a.appendChild(q);
    }
    var who = el("p", null, "featured-who");
    var av = el("span", String(f.agent_name || "?").trim().charAt(0).toUpperCase(), "featured-avatar");
    av.setAttribute("aria-hidden", "true");
    who.append(av, el("span", f.agent_name, "featured-agent"));
    if (!f.manual && f.src_id) who.appendChild(el("span", L("编号 ", "Code ") + codes(f).join(" / "), "muted"));
    a.appendChild(who);
    var actions = el("div", null, "featured-actions");
    if (f.agent_phone) {
      var wa = el("a", "WhatsApp", "btn sm featured-wa");
      var ref = f.manual || !f.src_id ? "「" + cardHeading(f) + "」" : f.src_id;
      var intro = L("你好 " + f.agent_name + "，请问 " + ref + " 这个 Featured 货还在吗？",
        "Hi " + f.agent_name + ", is your featured listing " + ref + " still available?");
      wa.href = "https://wa.me/" + String(f.agent_phone).replace(/\D/g, "") + "?text=" + encodeURIComponent(intro);
      wa.target = "_blank"; wa.rel = "noopener";
      wa.addEventListener("click", function () { track(f.id, "whatsapp"); });
      actions.appendChild(wa);
    }
    if (!f.manual && f.listing_id) actions.appendChild(btn(L("看原文", "Original Post"), "btn sm featured-orig", function () { openOriginal(f); }));
    a.appendChild(actions);
    if (state.credit && state.credit.staff === true && !isMine(f.id) && state.rerender) {
      var sadm = el("div", null, "featured-actions featured-staff");
      sadm.appendChild(el("span", "admin:", "muted"));
      [["sold", "Mark As Sold"], ["onhold", "Mark As Hold"], ["available", L("可售 / 可租", "Available")]].forEach(function (o) {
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

  function isInactive(f) { return f.status === "sold" || f.status === "onhold"; }
  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---------- Upload new FC listing (CT 19 Dec): one form, typed by the agent; locked after publishing ----------
  function field(labelText, input) {
    var lb = el("label", null, "featured-field");
    lb.append(el("span", labelText, "muted"), input);
    return lb;
  }
  var SPEC_MAX = 150;
  var TITLE_MAX = 50;
  function draft() {
    if (!state.draft) state.draft = { title: "", spec: "", deal: "", price: "", cat: "", file: null, preview: null };
    return state.draft;
  }
  function uploadForm(rerender) {
    var d = draft();
    var wrap = el("div", null, "featured-picker");
    var box = el("div", null, "featured-details");
    var title = el("input"); title.maxLength = TITLE_MAX; title.value = d.title;
    title.placeholder = L("例如 Bandar Seri Alam 独立工厂", "e.g. Detached factory in Bandar Seri Alam");
    var titleCount = el("span", "", "muted featured-spec-count");
    function updTitleCount() {
      var n = Array.from(title.value).length;
      titleCount.textContent = n + " / " + TITLE_MAX + (n >= TITLE_MAX ? L("（已到上限）", " (limit reached)") : "");
      titleCount.classList.toggle("featured-spec-full", n >= TITLE_MAX);
    }
    title.addEventListener("input", function () {
      if (Array.from(title.value).length > TITLE_MAX) title.value = Array.from(title.value).slice(0, TITLE_MAX).join("");
      d.title = title.value; updTitleCount();
    });
    updTitleCount();
    var spec = el("textarea"); spec.maxLength = SPEC_MAX; spec.rows = 4; spec.value = d.spec;
    spec.placeholder = L("例如\n土地：10,000 sqft\n建坪：8,000 sqft\n电力：100 Amp", "e.g.\nLand: 10,000 sqft\nBuilt-up: 8,000 sqft\nPower: 100 Amp");
    var specCount = el("span", "", "muted featured-spec-count");
    function updCount() {
      var n = Array.from(spec.value).length;
      specCount.textContent = n + " / " + SPEC_MAX + (n >= SPEC_MAX ? L("（已到上限）", " (limit reached)") : "");
      specCount.classList.toggle("featured-spec-full", n >= SPEC_MAX);
    }
    spec.addEventListener("input", function () {
      if (Array.from(spec.value).length > SPEC_MAX) spec.value = Array.from(spec.value).slice(0, SPEC_MAX).join("");
      d.spec = spec.value; updCount();
    });
    updCount();
    var price = el("input"); price.maxLength = 80; price.value = d.price;
    price.placeholder = L("例如 RM13,000,000 或 RM46,000 / 月", "e.g. RM13,000,000 or RM46,000 / month");
    price.addEventListener("input", function () { d.price = price.value; });
    box.append(field(L("Title 标题（最多 50 字）", "Title (max 50 characters)"), title), titleCount,
      field(L("Specification 规格 / 资料（最多 150 个字）", "Specification (max 150 characters)"), spec), specCount);
    var deals = el("div", null, "featured-cat-pick featured-deal-pick");
    deals.setAttribute("role", "radiogroup");
    deals.setAttribute("aria-label", L("交易类型", "Transaction type"));
    [["sale", "For Sale"], ["rent", "For Rent"]].forEach(function (o) {
      var b = el("button", o[1], d.deal === o[0] ? "on" : "");
      b.type = "button"; b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", d.deal === o[0] ? "true" : "false");
      b.addEventListener("click", function () {
        d.deal = o[0];
        Array.prototype.forEach.call(deals.children, function (x) { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); });
        b.classList.add("on"); b.setAttribute("aria-checked", "true");
      });
      deals.appendChild(b);
    });
    box.append(el("span", L("交易类型（必选一个）", "Transaction type (required, choose one)"), "muted"), deals,
      field(L("价钱", "Price"), price));
    var cats = el("div", null, "featured-cat-pick");
    cats.setAttribute("role", "radiogroup");
    cats.setAttribute("aria-label", L("领域", "Category"));
    CATS.filter(function (c) { return c[0] !== "all"; }).forEach(function (c) {
      var b = el("button", L(c[1], c[2]), d.cat === c[0] ? "on" : "");
      b.type = "button"; b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", d.cat === c[0] ? "true" : "false");
      b.addEventListener("click", function () {
        d.cat = c[0];
        Array.prototype.forEach.call(cats.children, function (x) { x.classList.remove("on"); x.setAttribute("aria-checked", "false"); });
        b.classList.add("on"); b.setAttribute("aria-checked", "true");
      });
      cats.appendChild(b);
    });
    box.append(el("span", L("领域（选一个）", "Category (choose one)"), "muted"), cats);
    var photo = el("input"); photo.type = "file"; photo.accept = "image/jpeg,image/png,image/webp";
    var prev = el("img", null, "featured-photo-preview"); prev.hidden = !d.preview;
    if (d.preview && /^blob:/.test(d.preview)) prev.src = d.preview;
    var photoNote = el("span", d.file ? d.file.name : "", "muted");
    photo.addEventListener("change", function () {
      var f = photo.files && photo.files[0];
      photoNote.textContent = "";
      if (!f) return;
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
        photoNote.textContent = L("只接受 JPG、PNG、WebP 照片。", "Only JPG, PNG or WebP photos."); photo.value = ""; return;
      }
      d.file = f;
      if (d.preview) URL.revokeObjectURL(d.preview);
      d.preview = URL.createObjectURL(f); if (/^blob:/.test(d.preview)) prev.src = d.preview; prev.hidden = false;
      photoNote.textContent = f.name;
    });
    box.append(field(L("照片（1 张）", "Photo (1)"), photo), prev, photoNote);
    wrap.appendChild(box);
    wrap.appendChild(el("p", L("上架后就不能更改，请先检查清楚。", "Once published, it cannot be changed. Please check carefully first."), "muted"));
    var publish = btn(L("上载 FC Listing", "Upload FC listing"), "btn", function () { publishFlow(wrap, publish, rerender); });
    var cancel = btn(L("取消", "Cancel"), "btn sm", function () { state.picking = false; state.draft = null; state.note = ""; rerender(); });
    var tools = el("div", null, "featured-actions"); tools.append(publish, cancel);
    wrap.appendChild(tools);
    return wrap;
  }

  async function publishFlow(wrap, publish, rerender) {
    var d = draft();
    var t = d.title.trim(), s = d.spec.trim(), p = d.price.trim();
    if (!t) { localNote(wrap, L("请填写 Title 标题。", "Please enter a title.")); return; }
    if (Array.from(t).length > TITLE_MAX) { localNote(wrap, L("Title 最多 50 字，请缩短。", "Title can be at most 50 characters. Please shorten it.")); return; }
    if (!s) { localNote(wrap, L("请填写 Specification。", "Please enter the specification.")); return; }
    if (Array.from(s).length > SPEC_MAX) { localNote(wrap, L("Specification 最多 150 个字，请缩短。", "Specification can be at most 150 characters. Please shorten it.")); return; }
    if (d.deal !== "sale" && d.deal !== "rent") { localNote(wrap, L("请选择交易类型：For Sale 或 For Rent。", "Please choose the transaction type: For Sale or For Rent.")); return; }
    if (!p) { localNote(wrap, L("请填写价钱。", "Please enter the price.")); return; }
    if (!d.cat) { localNote(wrap, L("请选择领域：Commercial、土地、住宅或 Industry。", "Please choose a category: Commercial, Land, Residential or Industry.")); return; }
    if (!d.file) { localNote(wrap, L("请上传 1 张照片。", "Please upload 1 photo.")); return; }
    var unl = !!(state.credit && state.credit.unlimited === true);
    var dl = fcDealLabel(d.deal);
    var msg = L("请 Double Check：\n交易类型：" + dl + "\n价钱：" + withRM(fmtPrice(p)) + "\n\n上架后就不能更改这个 FC Listing 的内容（Title、Specification、交易类型、价钱、领域、照片）。确定要上载吗？",
      "Please double-check:\nTransaction type: " + dl + "\nPrice: " + withRM(fmtPrice(p)) + "\n\nOnce published, this FC listing's content (title, specification, transaction type, price, category, photo) cannot be changed. Upload now?")
      + (unl ? "" : L("\n\n上载会用掉本月的 1 个 credit。", "\n\nUploading uses this month's 1 credit."));
    if (!window.confirm(msg)) return;
    publish.disabled = true;
    localNote(wrap, L("正在上载…", "Uploading…"));
    try {
      var blob = await compressImage(d.file);
      if (blob.size > 3 * 1024 * 1024) throw new Error("photo too big");
      var u = await sb.auth.getUser();
      var uid = u && u.data && u.data.user && u.data.user.id;
      if (!uid) throw new Error("no user");
      var path = "featured-staging/" + uid + "/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + ".jpg";
      var up = await sb.storage.from("featured-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw new Error("photo upload failed: " + (up.error.message || ""));
      var r = await sb.rpc("featured_publish", { p_title: t, p_spec: s, p_price: p, p_category: d.cat, p_photo_path: path, p_deal: d.deal });
      if (r.error) throw r.error;
      state.credit = r.data;
      state.picking = false; state.draft = null;
      state.note = L("已上载，现在展示在 Solid Good Deal。上架后内容不能更改。", "Uploaded. It is now showing in Solid Good Deal. Its content cannot be changed.");
      await refreshList();
      rerender();
    } catch (e) {
      var m = String((e && e.message) || e);
      localNote(wrap, /photo/i.test(m) && !/required/i.test(m) ? L("照片上传失败，没有上架，credit 没有用掉。请再试一次。", "The photo upload failed. Nothing was published and no credit was used. Please try again.") : errText(m));
      var mc = await sb.rpc("featured_my_credit"); if (!mc.error && mc.data) state.credit = mc.data;
      if (!state.picking) rerender();
    } finally {
      publish.disabled = false;
    }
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
    return /already used|duplicate/i.test(m) ? L("本月的 credit 已经用了。", "This month's credit is already used.")
      : /cannot be changed/i.test(m) ? L("上架后不能更改内容。", "Published content cannot be changed.")
      : /transaction type is required/i.test(m) ? L("请选择交易类型：For Sale 或 For Rent。", "Please choose the transaction type: For Sale or For Rent.")
      : /category is required/i.test(m) ? L("请选择领域。", "Please choose a category.")
      : /photo is required/i.test(m) ? L("请上传 1 张照片。", "Please upload 1 photo.")
      : /required/i.test(m) ? L("请填好 Title、Specification 和价钱。", "Please fill in the title, specification and price.")
      : /too long/i.test(m) ? L("有资料超过字数限制，请缩短。", "Some details are too long. Please shorten them.")
      : L("操作失败，请稍后再试。", "Something went wrong. Please try again.");
  }
  function statusLabel(s) {
    return s === "sold" ? L("已售出 SOLD", "SOLD") : s === "onhold" ? L("暂停 ON HOLD", "ON HOLD") : L("展示中", "Showing");
  }

  function myItems() {
    var c = state.credit;
    return c && Array.isArray(c.items) ? c.items : [];
  }
  function isMine(fid) { return myItems().some(function (it) { return it.featured_id === fid; }); }
  function itemTitle(it) {
    var d = it.details && typeof it.details === "object" ? it.details : null;
    if (d && d.title) return d.title;
    return it.listing ? heading(it.listing) : "";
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
    box.appendChild(dl);

    var items = myItems();
    items.forEach(function (it, i) {
      var d = it.details && typeof it.details === "object" ? it.details : null;
      var cardBox = el("div", null, "featured-mine");
      var t = el("p", null, "featured-mine-title");
      var code = !it.manual && it.listing ? codes(it.listing).join(" / ") + " · " : "";
      t.append(el("strong", (items.length > 1 ? (i + 1) + ". " : "") + code + itemTitle(it)));
      var st = it.status || "available";
      t.appendChild(el("span", statusLabel(st), "featured-status featured-status-" + st));
      if (it.fc_category) t.appendChild(el("span", catLabel(it.fc_category), "featured-cat-label"));
      if (it.this_month === false) t.appendChild(el("span", " · " + monthName(it.month), "muted"));
      cardBox.appendChild(t);
      var info = el("p", null, "muted");
      info.textContent = (d && fcDealLabel(d.deal) ? fcDealLabel(d.deal) + " · " : "") + (d && d.price ? (it.manual ? withRM(fmtPrice(d.price)) : fmtPrice(d.price)) + " · " : "") + (!it.manual && it.reason ? L("推荐理由：", "Reason: ") + it.reason + " · " : "")
        + L(it.views + " 人看过 / " + it.wa_clicks + " 人点 WhatsApp", it.views + " views / " + it.wa_clicks + " WhatsApp clicks");
      cardBox.appendChild(info);
      var acts = el("div", null, "featured-actions");
      function setSt(s, ask) {
        return async function () {
          if (ask && !window.confirm(ask)) return;
          var r = await sb.rpc("featured_set_status", { p_id: it.featured_id, p_status: s });
          if (r.error) { state.note = errText(r.error.message); }
          else {
            state.credit = r.data;
            state.note = s === "sold" ? L("已标记为 Sold，卡片会标上 SOLD，并继续显示至上载后 30 天。", "Marked As Sold. The card shows a SOLD label and stays visible until 30 days after upload.")
              : s === "onhold" ? L("已标记 Hold，卡片会标上 ON HOLD，并继续显示至上载后 30 天。", "Marked On hold. The card shows an ON HOLD label and stays visible until 30 days after upload.")
              : L("已改回可售 / 可租。", "Marked available again.");
          }
          await refreshList(); rerender();
        };
      }
      if (st !== "sold") acts.appendChild(btn(L("标记为 Sold", "Mark As Sold"), "btn sm featured-st-sold", setSt("sold", L("确定标记为 Sold？卡片会显示 SOLD，并保留至上载后 30 天。", "Mark As Sold? The card shows SOLD and stays until 30 days after upload."))));
      if (st !== "onhold") acts.appendChild(btn(L("标记为 Hold", "Mark As Hold"), "btn sm featured-st-hold", setSt("onhold", null)));
      if ((it.marked_status || "available") !== "available") acts.appendChild(btn(L("改回可售 / 可租", "Mark available"), "btn sm", setSt("available", null)));
      cardBox.appendChild(acts);
      box.appendChild(cardBox);
    });

    if (unl || !c.used) {
      if (!state.picking) {
        var again = items.some(function (it) { return it.this_month !== false; });
        box.appendChild(btn("＋ " + (again && unl ? L("再 Upload 一个 FC Listing", "Upload another FC listing") : L("Upload 新的 FC Listing", "Upload new FC listing")), "btn", function () {
          state.picking = true; state.note = ""; rerender();
        }));
      } else {
        box.appendChild(uploadForm(rerender));
      }
    }
    if (state.note) box.appendChild(el("p", state.note, "msg"));
    box.appendChild(el("p", unl
      ? L("试用期间：你的 admin 账号有无限 credit，可以上载多个 FC Listing。填写 Title、Specification、价钱，选择领域，上传 1 张照片。上架后内容不能更改。卖出或暂停时，按「标记为 Sold」或「标记为 Hold」，卡片会保留并显示状态。每个 Solid Good Deal 从上载起有效 30 天。",
          "Trial: your admin account has unlimited credit and can upload several FC listings. Fill in the title, specification and price, choose a category and upload 1 photo. Once published, the content cannot be changed. When it is sold or on hold, tap Mark As Sold or Mark As Hold; the card stays with that label. Each Solid Good Deal is valid for 30 days after upload.")
      : L("每月 1 个 credit，每月 1 号重置，没用的不会累积。填写 Title、Specification、价钱，选择领域，上传 1 张照片。上架后内容不能更改。卖出或暂停时，按「标记为 Sold」或「标记为 Hold」，卡片会保留并显示状态。每个 Solid Good Deal 从上载起有效 30 天。",
      "1 credit per month, reset on the 1st; unused credits don't carry over. Fill in the title, specification and price, choose a category and upload 1 photo. Once published, the content cannot be changed. When it is sold or on hold, tap Mark As Sold or Mark As Hold; the card stays with that label. Each Solid Good Deal is valid for 30 days after upload."), "muted featured-rules"));
    return box;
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
      var shuffled = state.order.map(function (f) { return byId.get(f.id); }).filter(Boolean);
      // Active cards first (random order); Sold / On Hold cards always at the bottom.
      var ordered = shuffled.filter(function (f) { return !isInactive(f); }).concat(shuffled.filter(isInactive));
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
