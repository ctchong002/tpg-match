// My Matches tab: WTB/WTR requirement form (strict matching), my requirements, my matches.
(function () {
  var TPG = window.TPG, sb = TPG.sb, $ = function (i) { return document.getElementById(i); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function t(key, vars) { return window.TPG_I18N ? TPG_I18N.tx(key, vars) : key; }
  function msg(text, ok) { var e = $("req-msg"); e.textContent = text || ""; e.className = "msg" + (ok ? " ok" : ""); }
  function errText(e) { return (e && (e.message || e.msg)) || String(e); }
  var AC = 43560;
  function fmt(v) { return Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  function money(v) { if (v == null) return ""; v = +v; return v >= 1e6 ? "RM" + fmt(Math.round(v / 1e4) / 100) + "mil" : v >= 1e4 ? "RM" + fmt(Math.round(v / 100) / 10) + "k" : "RM" + fmt(v); }
  function landTxt(v) { return v >= AC ? fmt(Math.round(v / AC * 100) / 100) + " acre" : fmt(v) + " sf"; }
  function rng(a, b, f) { return a == null && b == null ? "" : a == null ? "≤ " + f(b) : b == null ? "≥ " + f(a) : f(a) + " – " + f(b); }
  function ZON(v) { return t({ L: "lightShort", M: "mediumShort", H: "heavyShort" }[v] || "") || v; }
  function FUR(v) { return t({ F: "fullyFur", P: "partlyFur", B: "bare" }[v] || "") || v; }
  function LOT(v) { return t({ N: "nonBumi", B: "bumi", M: "bumi" }[v] || "") || v; }
  function TEN(v) { return t({ freehold: "freehold", leasehold: "leasehold" }[v] || "") || v; }
  function TYP(v) { return t({ Highrise: "typHighrise", Landed: "typLanded", Industry: "typIndustry", Commercial: "typCommercial", Land: "typLand", "Business Takeover": "bizTakeover" }[v] || "") || v; }
  function uiPrice(pr) {
    if (!pr) return pr;
    return String(pr)
      .replace(/Sale price: see original|售价：见原文/g, t("saleSeeOrig"))
      .replace(/Rent price: see original|租金：见原文/g, t("rentSeeOrig"))
      .replace(/Takeover Fee|顶手费/g, t("takeoverFee"))
      .replace(/Shop Rent|店租/g, t("shopRent"))
      .replace(/Rent & Sale|租售/g, t("rentSale"))
      .replace(/\bSale\b|\b卖\b/g, t("saleLbl"))
      .replace(/\bRent\b|\b租\b/g, t("rentLbl"));
  }
  function dealLab(d) { return d === "rent" ? t("rent") : d === "sale" ? t("sale") : d === "both" ? t("rentSale") : ""; }

  var st = { kind: "WTR", cat: "industry", types: [], areas: [], zon: [], fur: [], lot: [], editing: null };
  var opts = {};   // category -> {types, areas}
  function getOpts(cat) {
    if (opts[cat]) return Promise.resolve(opts[cat]);
    return sb.rpc("match_options", { p_category: cat }).then(function (r) {
      if (r.error) throw r.error;
      var d = r.data || { types: [], areas: [] };
      (d.types || []).forEach(function (x) { x.label = TYP(x.v); });
      return (opts[cat] = d);
    });
  }

  // ---------- form rendering ----------
  function seg(id, val) { [].forEach.call($(id).children, function (b) { b.classList.toggle("on", b.dataset.v === val); }); }
  function chipsHtml(list, sel, label) {
    return list.map(function (o) {
      var v = o.v || o, lab = o.label || (label ? (typeof label === "function" ? label(v) : (label[v] || v)) : v);
      return "<button type='button' class='chip" + (sel.indexOf(v) >= 0 ? " on" : "") + "' data-v='" + esc(v) + "'>" + esc(lab) + (o.n ? "<small>" + o.n + "</small>" : "") + "</button>";
    }).join("");
  }
  function renderForm() {
    seg("r-kind", st.kind); seg("r-cat", st.cat);
    var ind = st.cat === "industry";
    $("fs-ind").hidden = !ind; $("fs-res").hidden = ind;
    $("l-price").firstElementChild.textContent = st.kind === "WTR" ? t("monthlyRent") : t("salePrice");
    // Sale (WTB) does not use furnishing; rent (WTR) keeps it.
    if (st.kind !== "WTR") st.fur = [];
    $("r-fur-wrap").hidden = st.kind !== "WTR";
    $("r-zon").innerHTML = chipsHtml(["L", "M", "H"], st.zon, ZON);
    $("r-fur").innerHTML = chipsHtml(["F", "P", "B"], st.fur, FUR);
    $("r-lot").innerHTML = chipsHtml(["N", "B"], st.lot, LOT);
    $("r-areas-sel").innerHTML = st.areas.map(function (a) { return "<button type='button' class='chip on x' data-v='" + esc(a) + "'>" + esc(a) + "</button>"; }).join("") || "<span class='muted' style='font-size:13px'>" + esc(t("noneSelected")) + "</span>";
    $("r-types").innerHTML = "<span class='muted'>" + esc(t("loading")) + "</span>";
    getOpts(st.cat).then(function (o) {
      $("r-types").innerHTML = chipsHtml(o.types, st.types);
      renderSug();
    }).catch(function (e) { $("r-types").innerHTML = "<span class='msg'>" + esc(errText(e)) + "</span>"; });
  }
  function renderSug() {
    var o = opts[st.cat]; if (!o) return;
    var q = $("r-area-q").value.trim().toLowerCase();
    var list = o.areas.filter(function (a) { return st.areas.indexOf(a.v) < 0 && (!q || a.v.toLowerCase().indexOf(q) >= 0); });
    if (!q) list = list.slice().sort(function (a, b) { return b.n - a.n; });
    $("r-area-sug").innerHTML = list.slice(0, 40).map(function (a) { return "<button type='button' data-v='" + esc(a.v) + "'><span>" + esc(a.v) + "</span></button>"; }).join("") || "<div class='muted' style='padding:8px 10px;font-size:13px'>" + esc(t("noSuchArea")) + "</div>";
  }
  function toggle(arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }

  $("r-kind").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { st.kind = b.dataset.v; renderForm(); } });
  $("r-cat").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b && b.dataset.v !== st.cat) { st.cat = b.dataset.v; st.types = []; st.areas = []; renderForm(); } });
  $("r-types").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { toggle(st.types, b.dataset.v); b.classList.toggle("on"); } });
  [["r-zon", "zon"], ["r-fur", "fur"], ["r-lot", "lot"]].forEach(function (p) {
    $(p[0]).addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { toggle(st[p[1]], b.dataset.v); b.classList.toggle("on"); } });
  });
  $("r-area-q").addEventListener("input", renderSug);
  $("r-area-q").addEventListener("focus", function () { $("r-area-sug").hidden = false; renderSug(); });
  $("r-area-sug").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; st.areas.push(b.dataset.v); $("r-area-q").value = ""; renderForm(); });
  $("r-areas-sel").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; toggle(st.areas, b.dataset.v); renderForm(); });

  function num(id) { var v = $(id).value.trim(); return v === "" ? null : +v; }
  function landVal(id) { var v = num(id); return v == null ? null : $("r-lunit").value === "acre" ? Math.round(v * AC) : v; }
  function resetForm() {
    $("f-req").reset(); st.types = []; st.areas = []; st.zon = []; st.fur = []; st.lot = []; st.editing = null;
    $("req-save").textContent = t("save"); $("req-cancel").hidden = true; $("new-req-title").textContent = t("newReq"); renderForm();
  }
  $("req-cancel").addEventListener("click", function () { resetForm(); msg(""); });
  $("f-req").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!st.types.length) return msg(t("chooseType"));
    if (!st.areas.length) return msg(t("chooseArea"));
    var ind = st.cat === "industry";
    var row = { kind: st.kind, category: st.cat, title: $("r-title").value.trim() || null, property_types: st.types.slice(), areas: st.areas.slice(),
      price_min: num("r-pmin"), price_max: num("r-pmax"), built_up_min: num("r-bmin"), built_up_max: num("r-bmax"),
      land_min: landVal("r-lmin"), land_max: landVal("r-lmax"), client_note: $("r-note").value.trim() || null,
      power_min: ind ? num("r-amp") : null, ceiling_min_m: ind ? num("r-ceil") : null, ceiling_min_ft: null, floor_load_min: ind ? num("r-fl") : null,
      zonings: ind ? st.zon.slice() : [], tenure: (ind ? $("r-ten-i").value : $("r-ten-r").value) || null,
      bedrooms_min: !ind && $("r-bed").value !== "" ? +$("r-bed").value : null, furnishings: (!ind && st.kind === "WTR") ? st.fur.slice() : [], lot_types: ind ? [] : st.lot.slice() };
    if (!$("req-share-wrap").hidden) row.shared_with_tpg = $("r-share-tpg").checked;
    if ([row.price_min, row.price_max, row.built_up_min, row.built_up_max, row.land_min, row.land_max].some(function (v) { return v != null && (isNaN(v) || v < 0); })) return msg(t("invalidNumber"));
    if ((row.price_min != null && row.price_max != null && row.price_min > row.price_max) || (row.built_up_min != null && row.built_up_max != null && row.built_up_min > row.built_up_max) || (row.land_min != null && row.land_max != null && row.land_min > row.land_max)) return msg(t("minGtMax"));
    msg(t("saving"), true);
    var q = st.editing ? sb.from("requirements").update(row).eq("id", st.editing) : sb.from("requirements").insert(row);
    q.then(function (r) {
      if (r.error) return msg(errText(r.error));
      msg(st.editing ? t("updatedOk") : t("savedMatchHint"), true); resetForm(); loadReqs();
    });
  });

  // ---------- my requirements ----------
  var reqs = [], matchCount = {};
  function crit(q) {
    var rent = q.kind === "WTR", p = [q.property_types.map(function (x) { return TYP(x); }).join(" / "), q.areas.join(", ")];
    var pr = rng(q.price_min, q.price_max, money); if (pr) p.push((rent ? t("rentLbl") + " " : t("priceLbl") + " ") + pr);
    var bu = rng(q.built_up_min, q.built_up_max, fmt); if (bu) p.push(t("buLbl") + " " + bu + " sf");
    var ld = rng(q.land_min, q.land_max, landTxt); if (ld) p.push(t("landAreaLbl") + " " + ld);
    if (q.power_min != null) p.push("≥ " + fmt(q.power_min) + "A");
    if (q.ceiling_min_m != null) p.push(t("ceiling") + " ≥ " + fmt(q.ceiling_min_m) + "m");
    if (q.floor_load_min != null) p.push(t("floorLoad") + " ≥ " + fmt(q.floor_load_min) + "kN/m²");
    if (q.zonings && q.zonings.length) p.push(q.zonings.map(function (z) { return ZON(z); }).join("/"));
    if (q.tenure) p.push(TEN(q.tenure));
    if (q.bedrooms_min != null) p.push(q.bedrooms_min === 0 ? t("studioPlus") : "≥ " + t("bedN", { n: q.bedrooms_min }));
    if (q.kind === "WTR" && q.furnishings && q.furnishings.length) p.push(q.furnishings.map(function (z) { return FUR(z); }).join("/"));
    if (q.lot_types && q.lot_types.length) p.push(q.lot_types.map(function (z) { return LOT(z); }).join("/"));
    return p.filter(Boolean).join(" · ");
  }
  function loadReqs() {
    return sb.auth.getSession().then(function (s) {
      var uid = s.data.session && s.data.session.user.id;
      return sb.from("requirements").select("*").eq("owner_id", uid).order("created_at", { ascending: false });
    }).then(function (r) {
      if (r.error) { $("reqs").innerHTML = "<p class='msg'>" + esc(errText(r.error)) + "</p>"; return; }
      reqs = r.data;
      if (!reqs.length) { $("reqs").innerHTML = "<p class='empty-note'>" + esc(t("noReqsYet")) + "</p>"; return; }
      $("reqs").innerHTML = reqs.map(function (q) {
        var dl = Math.ceil((new Date(q.expires_at) - Date.now()) / 864e5), off = q.status !== "active" || dl <= 0;
        var badge = q.status === "active" && dl > 0 ? t("daysLeft", { n: dl }) : q.status === "paused" ? t("paused") : t("expired");
        return "<div class='item req'><div class='t'><span class='tag'>" + esc(q.kind) + "</span><span class='tag'>" + esc(q.category === "industry" ? t("tabIndustry") : t("tabResidential")) + "</span>" + esc(q.title || t("untitled")) +
          " <span class='tag " + (off ? "off" : dl <= 5 ? "warn" : "") + "'>" + esc(badge) + "</span>" + (matchCount[q.id] ? " <span class='tag'>✨ " + esc(t("nMatches", { n: matchCount[q.id] })) + "</span>" : "") + "</div>" +
          "<div class='crit'>" + esc(crit(q)) + "</div>" + (q.client_note ? "<div><small>📝 " + esc(q.client_note) + "</small></div>" : "") +
          "<div class='acts'><button class='btn sm' data-renew='" + q.id + "'>" + esc(t("renew30")) + "</button><button class='btn sm grey' data-edit='" + q.id + "'>" + esc(t("edit")) + "</button><button class='btn sm red' data-del='" + q.id + "'>" + esc(t("delete")) + "</button></div></div>";
      }).join("");
    });
  }
  $("reqs").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.del && confirm(t("confirmDelReq"))) sb.from("requirements").delete().eq("id", b.dataset.del).then(loadReqs);
    if (b.dataset.renew) sb.from("requirements").update({ status: "active", expires_at: new Date(Date.now() + 30 * 864e5).toISOString() }).eq("id", b.dataset.renew).then(function (r) { if (r.error) alert(errText(r.error)); loadReqs(); });
    if (b.dataset.edit) {
      var q = reqs.filter(function (x) { return x.id === b.dataset.edit; })[0]; if (!q) return;
      st.kind = q.kind; st.cat = q.category; st.types = q.property_types.slice(); st.areas = q.areas.slice();
      st.zon = (q.zonings || []).slice(); st.fur = (q.furnishings || []).slice(); st.lot = (q.lot_types || []).slice(); st.editing = q.id;
      var set = function (id, v) { $(id).value = v == null ? "" : v; };
      set("r-title", q.title); set("r-pmin", q.price_min); set("r-pmax", q.price_max); set("r-bmin", q.built_up_min); set("r-bmax", q.built_up_max);
      $("r-lunit").value = "sf"; set("r-lmin", q.land_min); set("r-lmax", q.land_max); set("r-amp", q.power_min); set("r-ceil", q.ceiling_min_m != null ? q.ceiling_min_m : (q.ceiling_min_ft != null ? Math.round(q.ceiling_min_ft * 0.3048 * 10) / 10 : null)); set("r-fl", q.floor_load_min);
      $("r-share-tpg").checked = q.shared_with_tpg === true;
      set("r-ten-i", q.tenure); set("r-ten-r", q.tenure); set("r-bed", q.bedrooms_min); set("r-note", q.client_note);
      $("req-save").textContent = t("update"); $("req-cancel").hidden = false; $("new-req-title").textContent = t("editReq");
      $("new-req-box").open = true; renderForm(); $("new-req-box").scrollIntoView({ behavior: "smooth" });
    }
  });

  // ---------- matches + inbox ----------
  function specs(l) {
    var s = [];
    if (l.built_up) s.push(t("buLbl") + " " + fmt(l.built_up) + " sf"); if (l.land) s.push(t("landAreaLbl") + " " + landTxt(l.land));
    if (l.amp) s.push(fmt(l.amp) + "A"); var cm = l.ceiling_m != null ? l.ceiling_m : (l.ceiling_ft != null ? Math.round(l.ceiling_ft * 0.3048 * 10) / 10 : null); if (cm) s.push(t("ceiling") + " " + fmt(cm) + "m"); if (l.floor_load) s.push(fmt(l.floor_load) + "kN/m²");
    if (l.zoning) s.push(ZON(l.zoning)); if (l.bedrooms != null) s.push(l.bedrooms === 0 ? t("studio") : t("bedN", { n: l.bedrooms }));
    if (l.furnishing) s.push(FUR(l.furnishing)); if (l.tenure) s.push(TEN(l.tenure)); if (l.lot_type) s.push(LOT(l.lot_type));
    return s.join(" · ");
  }
  function wa(p) { var d = String(p || "").replace(/\D/g, ""); return d ? (d.indexOf("60") === 0 ? d : d.charAt(0) === "0" ? "6" + d : "60" + d) : ""; }
  function whatsAppDraft(listing, kind) {
    var greeting = listing.agent_name ? "Hi " + listing.agent_name + "," : "Hi there,";
    var place = listing.location || listing.area || listing.district || "";
    var sale = kind !== "WTR" && listing.price_sale ? money(listing.price_sale) : "";
    var rent = kind !== "WTB" && listing.price_rent ? "RM" + fmt(listing.price_rent) + "/mo" : "";
    var name = String(TPG.access && TPG.access.full_name || "").trim();
    var intro = name ? "I'm " + name + " from The Pillars Group – The Roof Realty." : "I'm with The Pillars Group – The Roof Realty.";
    var signoff = "\n\n" + intro + " Nice to meet you! I'd love to co-broke with you on this listing.";
    if (listing.category === "residential") {
      return [greeting + " is this unit still available?", place, sale, rent].filter(Boolean).join(" ") + signoff;
    }
    var area = listing.area || listing.district || "";
    if (area && place && area.toLowerCase() !== place.toLowerCase()) place = area + " · " + place;
    var summary = [place, listing.type, listing.built_up && "BU " + fmt(listing.built_up) + "sf",
      listing.amp && fmt(listing.amp) + "A", rent && "Rent " + rent, sale && "Sale " + sale].filter(Boolean).join(" ");
    return greeting + " is this listing still available?" + (summary ? "\n" + summary : "") + signoff;
  }
  function dayTxt(d) {
    if (!d) return "";
    var t = new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00+08:00" : d);
    var loc = (window.TPGSettings && TPGSettings.lang && TPGSettings.lang() === "zh") ? "zh-CN" : "en-GB"; return isNaN(t) ? String(d) : t.toLocaleDateString(loc, { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" });
  }
  function tc(s){return String(s==null?"":s).replace(/(^|[\s\-\/(\[,&+])([a-z])/g,function(m,a,b){return a+b.toUpperCase()})}
  function cardHtml(m, open) {
    var l = m.listing || {}, ph = wa(l.agent_phone), pr = m.req_kind === "WTR" ? (l.price_rent ? "Rent " + money(l.price_rent) + "/mo" : "") : (l.price_sale ? "Sale " + money(l.price_sale) : "");
    if (!pr && (l.deal === "both" || (m.req_kind === "WTR" ? l.price_sale : l.price_rent))) pr = m.req_kind === "WTR" ? "Rent price: see original" : "Sale price: see original";   // CT 8/12: never show the other side's price
    var whatsapp = ph ? "https://wa.me/" + ph + "?text=" + encodeURIComponent(whatsAppDraft(l, m.req_kind)) : "";
    var deal = dealLab(l.deal);
    return "<div class='item mcard'><div class='card-top'><div class='badges'>" +
      (deal ? "<span class='tag'>" + esc(deal) + "</span>" : "") +
      (l.deleted ? " <span class='tag off'>" + esc(t("removed")) + "</span>" : "") + "</div>" +
      (window.TPGFav && l.src_id ? TPGFav.btnHtml(l.category, l.src_id) : "") + "</div>" +
      "<div class='t'>" + esc(tc(l.area || "")) + "</div>" +
      "<div class='sp'>" + esc(tc(l.type || "")) + "</div>" +
      "<div class='p'>" + esc(uiPrice(pr)) + "</div><div class='sp'>" + esc(specs(l)) + "</div>" +
      "<div class='sp'>👤 " + esc(l.agent_name || "-") + (whatsapp ? " · <a class='wa' target='_blank' rel='noopener' href='" + esc(whatsapp) + "'>" + esc(l.agent_phone) + " · WhatsApp</a>" : "") + "</div>" +
      (l.last_post_date ? "<div class='sp'>" + esc(t("lastPosted")) + " " + esc(dayTxt(l.last_post_date)) + "</div>" : "") +
      "<div class='sp muted'>🎯 " + esc(m.req_title || m.req_kind) + " · " + esc(dayTxt(m.created_at)) + " · " + esc(l.src_id) + "</div>" +
      (l.text ? "<details" + (open ? " open" : "") + "><summary>" + esc(t("originalPost")) + "</summary><pre>" + esc(l.text) + "</pre></details>" : "") + "</div>";
  }
  function loadMatchList() {
    return sb.rpc("my_matches", { p_limit: 100 }).then(function (r) {
      if (r.error) { $("match-list").innerHTML = "<p class='msg'>" + esc(errText(r.error)) + "</p>"; return; }
      matchCount = {}; (r.data || []).forEach(function (m) { matchCount[m.requirement_id] = (matchCount[m.requirement_id] || 0) + 1; });
      if (!r.data.length) { $("match-list").innerHTML = "<p class='empty-note'>" + esc(t("noMatchesYet")) + "</p>"; return; }
      $("match-list").innerHTML = r.data.map(function (m) { return cardHtml(m); }).join("");
    });
  }
  // Inbox match alert / email link -> just the listings that alert announced (#matches?n=9 or n=8,10),
  // grouped by requirement (需求 A/B/C); #matches?n=9&r=<requirement id> shows only that requirement.
  // Letter = rank of the requirement (created_at, id) among the requirements in the alert, same as the Inbox blocks and the email.
  var focusIds = null, focusReq = null, focusSub = null;
  function letterOf(i) { return i >= 0 && i < 26 ? String.fromCharCode(65 + i) : String(i + 1); }
  function focusUrl() { return "#matches" + (focusIds ? "?n=" + focusIds.join(",") + (focusReq ? "&r=" + focusReq + (focusSub ? "&g=" + encodeURIComponent(focusSub) : "") : "") : ""); }
  function renderFocus() {
    var box = $("match-focus");
    if (!box) return;
    if (!focusIds) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = "<p class='empty-note'>" + esc(t("loading")) + "</p>";
    var ids = focusIds, rq = focusReq, sg = focusSub;
    sb.rpc("my_notification_matches", { p_ids: ids }).then(function (r) {
      if (ids !== focusIds || rq !== focusReq || sg !== focusSub) return;
      var head = "<div class='focus-head'><b>" + esc(t("matchAlert")) + "</b><button type='button' class='link' id='focus-close'>" + esc(t("showAllMatches")) + "</button></div>";
      if (r.error) { box.innerHTML = head + "<p class='msg'>" + esc(errText(r.error)) + "</p>"; return; }
      var d = r.data || [], order = [], byReq = {};
      d.forEach(function (m) { var k = m.requirement_id; if (!byReq[k]) { byReq[k] = { id: k, title: m.req_title, kind: m.req_kind, at: m.req_created_at || "", rows: [] }; order.push(byReq[k]); } byReq[k].rows.push(m); });
      order.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1; });
      order.forEach(function (g, i) { g.letter = letterOf(i); });
      if (!d.length) { box.innerHTML = head + "<p class='empty-note'>This alert has no listings you can view.</p>"; $("focus-close").addEventListener("click", closeFocus); return; }
      var groups = rq ? order.filter(function (g) { return g.id === rq; }) : order, tail = "";
      if (rq && !groups.length) { groups = order; rq = null; tail = "<p class='sp muted'>That requirement is not in this alert, so the whole alert is shown.</p>"; }
      var subKey = function (m) { var l = m.listing || {}; return (l.type || "") + "|" + (l.area || ""); };
      if (rq && sg) {
        var hit = groups.map(function (g) { return { id: g.id, title: g.title, kind: g.kind, letter: g.letter, all: g.rows.length, rows: g.rows.filter(function (m) { return subKey(m) === sg; }) }; }).filter(function (g) { return g.rows.length; });
        if (hit.length) groups = hit; else { sg = null; tail += "<p class='sp muted'>That group is not in this alert any more, so the whole requirement is shown.</p>"; }
      } else sg = null;
      var sgName = sg ? sg.split("|").map(tc).filter(Boolean).join(" · ") : "";
      var shown = groups.reduce(function (s, g) { return s + g.rows.length; }, 0);
      var intro = "<p class='sp muted'>" + shown + " listing" + (shown > 1 ? "s" : "") + (sg ? " · " + sgName : rq ? " from this requirement" : " from this alert") + ". Tap WhatsApp to contact the agent.</p>";
      var allLink = sg ? "<button type='button' class='link focus-all' id='focus-req'>" + esc(t("allForReqSimple", { n: groups[0].all })) + " ›</button>" : rq ? "<button type='button' class='link focus-all' id='focus-all'>" + esc(t("showAllInAlert", { n: d.length })) + " ›</button>" : "";
      box.innerHTML = head + intro + allLink + tail + "<div class='list'>" + groups.map(function (g) {
        return "<div class='req-section' data-req-section='" + esc(g.id) + "'><div class='req-section-head'><span class='req-lab'>" + esc(order.length > 1 ? t("reqLetter", { L: g.letter }) : t("yourReq")) + "</span>" +
          "<span class='req-count'>" + esc(t("nNewListings", { n: g.rows.length })) + "</span></div>" +
          "<div class='req-section-name'>" + esc(g.title || g.kind || "") + "</div>" + (sg ? "<div class='req-sub-name'>" + esc(sgName) + "</div>" : "") +
          g.rows.map(function (m) { return cardHtml(m); }).join("") + "</div>";
      }).join("") + "</div>";
      $("focus-close").addEventListener("click", closeFocus);
      if ($("focus-all")) $("focus-all").addEventListener("click", function () { focusReq = null; focusSub = null; history.replaceState(null, "", focusUrl()); renderFocus(); });
      if ($("focus-req")) $("focus-req").addEventListener("click", function () { focusSub = null; history.replaceState(null, "", focusUrl()); renderFocus(); });
    });
    var pane = $("pane-matches"); if (pane) pane.scrollTop = 0;
  }
  function closeFocus() { TPG.focusMatches(null); history.replaceState(null, "", "#matches"); }
  TPG.focusMatches = function (ids, reqId, sub) {
    ids = (ids || []).map(Number).filter(function (x) { return x > 0 && isFinite(x); }).slice(0, 20);
    focusIds = ids.length ? ids : null;
    focusReq = focusIds && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reqId || "") ? String(reqId).toLowerCase() : null;
    focusSub = focusReq && typeof sub === "string" && sub.indexOf("|") >= 0 && sub.length <= 200 ? sub : null;
    renderFocus();
  };
  var formReady = false;
  TPG.loadMatches = function () {
    if (!formReady) { formReady = true; renderForm(); }
    loadMatchList().then(loadReqs, loadReqs);
  };
  document.addEventListener("tpg-langchange", function () {
    if (!formReady) return;
    renderForm();
    loadReqs();
    if (!focusIds) loadMatchList();
    else renderFocus();
    if ($("req-save") && !st.editing) $("req-save").textContent = t("save");
    else if ($("req-save") && st.editing) $("req-save").textContent = t("update");
    if ($("new-req-title") && !st.editing) $("new-req-title").textContent = t("newReq");
    else if ($("new-req-title") && st.editing) $("new-req-title").textContent = t("editReq");
  });
})();
