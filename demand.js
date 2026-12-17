(function () {
  var TPG = window.TPG, sb = TPG.sb;
  var $ = function (id) { return document.getElementById(id); };
  var t = function (key) { return window.TPG_I18N.tx(key); };
  var enabled = false, reverse = false, mailEntry = false, pending = 0, settingRevision = 0;
  var resultRows = [], lastStatus = "";

  function element(tag, value, className) {
    var node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function updatePriceLabel() {
    var key = $("reverse-kind").value === "WTR" ? "monthlyRent" : "salePrice";
    $("reverse-price-label").dataset.i18n = key;
    $("reverse-price-label").textContent = t(key);
  }
  function show(mode) {
    reverse = enabled && mode === "match";
    $("demand-switch").hidden = !enabled;
    $("reverse-demand").hidden = !reverse;
    $("existing-demand").hidden = reverse;
    $("req-share-wrap").hidden = !enabled;
    $("demand-match-mode").classList.toggle("on", reverse);
    $("demand-demand-mode").classList.toggle("on", !reverse);
    $("demand-match-mode").setAttribute("aria-pressed", String(reverse));
    $("demand-demand-mode").setAttribute("aria-pressed", String(!reverse));
    var control = $("set-demand-enabled");
    if (control) {
      control.classList.toggle("on", enabled);
      control.setAttribute("aria-checked", String(enabled));
    }
  }
  function applyEnabled(value) {
    var wasEnabled = enabled;
    enabled = value === true;
    if (!enabled) {
      pending++;
      $("reverse-demand-form").querySelector('button[type="submit"]').disabled = false;
      resultRows = [];
      lastStatus = "";
      render();
    }
    show(!mailEntry && (reverse || !wasEnabled) ? "match" : "demand");
  }
  function readSetting() {
    var revision = ++settingRevision;
    return sb.rpc("match_to_demand_enabled").then(function (reply) {
      if (revision === settingRevision) applyEnabled(!reply.error && reply.data);
    }).catch(function () {
      if (revision === settingRevision) applyEnabled(false);
    });
  }
  function enter(fromMail) {
    if (!$("rv-fine").childElementCount) renderUnit();
    mailEntry = fromMail;
    show(fromMail ? "demand" : "match");
    readSetting();
  }
  function bindAdminSwitch() {
    var button = $("set-demand-enabled");
    function onOpen() {
      var role = TPG.access && TPG.access.role;
      $("set-demand-admin").hidden = role !== "owner" && role !== "admin";
      if (!$("set-demand-admin").hidden && !button.disabled) readSetting();
    }
    $("wa-settings-btn").addEventListener("click", onOpen);
    button.addEventListener("click", function () {
      settingRevision++;
      button.disabled = true;
      sb.rpc("set_match_to_demand_enabled", { p_enabled: !enabled }).then(function (reply) {
        if (reply.error) throw reply.error;
        applyEnabled(reply.data);
      }).catch(function () { window.alert(t("reverseSwitchFailed")); }).finally(function () { button.disabled = false; });
    });
  }

  var money = new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
  var num = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
  function tv(key, vars) { return window.TPG_I18N.tx(key, vars); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // ---- the unit (tpg_027): same options as the My Matches form, but ONE pick per row (it describes one unit) ----
  var TOP_CAT = { ind: "industry", com: "industry", land: "industry", res: "residential" };
  var TOP_RPC = { ind: "industry", com: "commercial", res: "residential", land: "land" };
  var FINE = {
    Landed: [["terrace", "typTerrace"], ["cluster", "typCluster"], ["semi-d", "typSemi"], ["bungalow", "typBungalow"]],
    Highrise: [["apartment", "typApt"], ["townhouse", "typTownhouse"]],
    ind: [["terrace", "typTerrace"], ["cluster", "typCluster"], ["semi-d", "typSemi"], ["detached", "typDetached"]],
    com: [["shoplot", "fineShopLot"], ["takeover", "takeover"], ["office", "typOffice"]]
  };
  var ZONK = { L: "lightShort", M: "mediumShort", H: "heavyShort" };
  var unit = { top: "ind", res: "", fine: "", storey: 0, lmc: false, zon: "" };
  function fineLab(v) { var all = FINE.Landed.concat(FINE.Highrise, FINE.ind, FINE.com); for (var i = 0; i < all.length; i++) if (all[i][0] === v) return t(all[i][1]); return v; }
  function chip(row, v, label, on) { return "<button type='button' class='chip" + (on ? " on" : "") + "' data-row='" + row + "' data-v='" + esc(v) + "' aria-pressed='" + on + "'>" + esc(label) + "</button>"; }
  function frow(title, chips) { return "<div class='fine-row'><div class='fine-lab'>" + esc(title) + "</div><div class='chips'>" + chips + "</div></div>"; }
  function renderUnit() {
    [].forEach.call($("rv-cat").children, function (b) { b.classList.toggle("on", b.dataset.v === unit.top); });
    var h = "";
    var lmc = chip("lmc", "1", t("typLmc"), unit.lmc);
    if (unit.top === "res") {
      h += "<div class='fine-lab'>" + esc(t("resPick")) + "</div><div class='seg' id='rv-resgrp'>" +
        ["Landed", "Highrise"].map(function (g) { return "<button type='button' data-v='" + g + "' class='" + (unit.res === g ? "on" : "") + "'>" + esc(t(g === "Landed" ? "typLanded" : "typHighrise")) + "</button>"; }).join("") + "</div>";
      if (unit.res) {
        h += frow(t("fineType"), FINE[unit.res].map(function (x) { return chip("fine", x[0], t(x[1]), unit.fine === x[0]); }).join("") + (unit.res === "Highrise" ? lmc : ""));
        if (unit.res === "Landed") h += frow(t("fineStorey"), chip("storey", "1", t("fineSingle"), unit.storey === 1) + chip("storey", "2", t("fineDouble"), unit.storey === 2) + lmc);
      }
    } else if (unit.top === "ind") {
      h += frow(t("fineType"), FINE.ind.map(function (x) { return chip("fine", x[0], t(x[1]), unit.fine === x[0]); }).join(""));
      h += frow(t("industryClass"), ["L", "M", "H"].map(function (z) { return chip("zon", z, t(ZONK[z]), unit.zon === z); }).join(""));
    } else if (unit.top === "com") {
      h += frow(t("fineType"), FINE.com.map(function (x) { return chip("fine", x[0], t(x[1]), unit.fine === x[0]); }).join(""));
    } else h += "<div class='fine-note'>" + esc(t("landNoSub")) + "</div>";
    if (unit.top !== "land") h += "<div class='fine-note'>" + esc(t("rvUnitHint")) + "</div>";
    $("rv-fine").innerHTML = h;
    loadAreas();
  }
  var areaCache = {}, areaCat = "";
  function loadAreas() {
    var cat = TOP_CAT[unit.top];
    if (areaCat === cat) return; areaCat = cat;
    var fill = function (list) { if (areaCat !== cat) return; $("rv-area-list").innerHTML = list.map(function (a) { return "<option value='" + esc(a) + "'>"; }).join(""); };
    if (areaCache[cat]) return fill(areaCache[cat]);
    sb.rpc("match_options", { p_category: cat }).then(function (r) {
      areaCache[cat] = ((r.data && r.data.areas) || []).map(function (x) { return x.v; }); fill(areaCache[cat]);
    }).catch(function () {});
  }
  $("rv-cat").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || b.dataset.v === unit.top) return;
    unit = { top: b.dataset.v, res: "", fine: "", storey: 0, lmc: false, zon: "" }; renderUnit();
  });
  $("rv-fine").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.parentNode.id === "rv-resgrp") { if (unit.res !== b.dataset.v) { unit.res = b.dataset.v; unit.fine = ""; unit.storey = 0; unit.lmc = false; } renderUnit(); return; }
    var r = b.dataset.row, v = b.dataset.v;
    if (r === "fine") unit.fine = unit.fine === v ? "" : v;
    else if (r === "storey") unit.storey = unit.storey === +v ? 0 : +v;
    else if (r === "lmc") unit.lmc = !unit.lmc;
    else if (r === "zon") unit.zon = unit.zon === v ? "" : v;
    renderUnit();
  });

  // ---- result cards ----
  function budget(row) {
    if (row.price_min == null && row.price_max == null) return t("reverseNoBudget");
    var low = row.price_min == null ? "" : money.format(row.price_min);
    var high = row.price_max == null ? "" : money.format(row.price_max);
    return t("reverseBudget") + " · " + (low && high ? low + " – " + high : low ? "≥ " + low : "≤ " + high) + (row.kind === "WTR" ? "/mo" : "");
  }
  function span(lo, hi, unitTxt) {
    if (lo == null && hi == null) return "";
    return (lo != null && hi != null ? num.format(lo) + " – " + num.format(hi) : lo != null ? "≥ " + num.format(lo) : "≤ " + num.format(hi)) + " " + unitTxt;
  }
  function wants(row) {   // "Residential · Landed: Terrace / Semi-D · Double Storey · Low Medium Cost"
    var ty = row.property_types || [], top;
    if (row.category === "residential") top = t("topRes") + " · " + ty.map(function (g) { return t(g === "Landed" ? "typLanded" : "typHighrise"); }).join(" / ");
    else if (ty.indexOf("Industry") >= 0) top = t("topInd");
    else if (ty.indexOf("Land") >= 0) top = t("topLand");
    else top = t("topCom");
    var fine = (row.fine_types || []).map(fineLab).join(" / ");
    var bits = [top + (fine ? ": " + fine : "")];
    if ((row.storeys || []).length) bits.push(row.storeys.map(function (n) { return +n === 1 ? t("fineSingle") : t("fineDouble"); }).join(" / "));
    if (row.lmc) bits.push(t("typLmc"));
    if ((row.zonings || []).length) bits.push(row.zonings.map(function (z) { return t(ZONK[z] || z); }).join(" / "));
    return bits.join(" · ");
  }
  var dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  function ago(n) { return n <= 0 ? t("rvToday") : n === 1 ? t("rvOneDay") : tv("rvDaysAgo", { n: n }); }
  function phoneNumber(value) {
    var phone = String(value || "").replace(/[^\d]/g, "");
    if (phone.charAt(0) === "0") phone = "60" + phone.slice(1);
    return /^[1-9]\d{7,14}$/.test(phone) ? phone : "";
  }
  function demandCard(match) {
    var row = match.row;
    var card = element("article", "", "item mcard demand-card");
    var head = element("div", "", "t");
    head.append(element("span", row.kind, "tag"), " ", wants(row));
    card.append(head);
    if (row.source === "meeting" && row.meeting_date) {
      var d = new Date(row.meeting_date + "T00:00:00+08:00");
      card.append(element("div", tv("rvMeetingOn", { d: dayFmt.format(d) }) + " · " + ago(row.days_ago), "dm-badge"));
    } else if (row.refreshed_at) {
      card.append(element("div", tv("rvPosted", { d: dayFmt.format(new Date(row.refreshed_at)) }), "sp"));
    }
    card.append(element("div", (row.areas || []).join(" · "), "sp"), element("div", budget(row), "sp"));
    var extra = [];
    var bu = span(row.built_up_min, row.built_up_max, "sf"); if (bu) extra.push(t("rvBuiltUp") + " " + bu);
    var ld = span(row.land_min, row.land_max, "sf"); if (ld) extra.push(t("rvLand") + " " + ld);
    if (row.power_min != null) extra.push(t("rvPower") + " ≥ " + num.format(row.power_min) + "A");
    if (row.bedrooms_min != null) extra.push(tv("rvBeds", { n: row.bedrooms_min }));
    if (extra.length) card.append(element("div", extra.join(" · "), "sp"));
    if (row.note) card.append(element("div", t("rvNote") + ": " + row.note, "sp dm-note"));
    card.append(element("div", row.picked > 0 ? "✓ " + t("rvExact") : t("rvOpen"), "sp dm-fit"));
    card.append(element("div", tv("rvAgentWaiting", { name: row.agent_name }), "dm-agent"));
    var phone = phoneNumber(row.agent_phone);
    if (phone) {
      var link = element("a", "WhatsApp " + row.agent_name, "wa reverse-contact");
      var text = "Hi " + row.agent_name + ", I saw your " + row.kind + " requirement on TPG AI. I have a listing in " +
        match.area + " at " + money.format(match.price) + (row.kind === "WTR" ? "/mo" : "") + ". Are you still looking?";
      link.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent(text);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      card.append(link);
    } else card.append(element("p", t("reverseMissingPhone"), "sp"));
    return card;
  }
  function render() {
    var n = resultRows.length;
    $("reverse-status").textContent = lastStatus ? t(lastStatus) : n ? (n === 1 ? t("rvCountOne") : tv("rvCount", { n: n })) : "";
    $("reverse-results").replaceChildren();
    resultRows.forEach(function (match) { $("reverse-results").append(demandCard(match)); });
  }
  $("reverse-demand-form").addEventListener("submit", function (event) {
    event.preventDefault();
    if (!enabled) return;
    var area = $("reverse-area").value.trim(), price = Number($("reverse-price").value);
    var kind = $("reverse-kind").value;
    var seq = ++pending, button = event.submitter || this.querySelector('button[type="submit"]');
    resultRows = [];
    lastStatus = unit.top === "res" && !unit.res ? "chooseResGroup" : !area ? "reverseAreaRequired" : !(price > 0) ? "enterPrice" : "loading";
    render();
    if (lastStatus !== "loading") return;
    var aliases = { "大花园": "Pelangi Indah", "taman pelangi indah": "Pelangi Indah" };
    var canonicalArea = Object.prototype.hasOwnProperty.call(aliases, area.toLowerCase()) ? aliases[area.toLowerCase()] : area;
    button.disabled = true;
    sb.rpc("find_team_demand_fine", {
      p_kind: kind, p_top: TOP_RPC[unit.top], p_group: unit.top === "res" ? unit.res : null, p_fine: unit.fine || null,
      p_storey: unit.top === "res" && unit.res === "Landed" && unit.storey ? unit.storey : null, p_lmc: unit.top === "res" && unit.lmc,
      p_zoning: unit.top === "ind" && unit.zon ? unit.zon : null, p_area: canonicalArea, p_price: price
    }).then(function (reply) {
      if (seq !== pending) return;
      if (reply.error) throw reply.error;
      resultRows = (reply.data || []).map(function (row) { return { row: row, area: area, price: price }; });
      lastStatus = resultRows.length ? "" : "reverseNoResults";
      render();
    }).catch(function () {
      if (seq === pending) { lastStatus = "reverseFailed"; render(); }
    }).finally(function () { if (seq === pending) button.disabled = false; });
  });
  $("reverse-kind").addEventListener("change", updatePriceLabel);
  $("demand-match-mode").addEventListener("click", function () { mailEntry = false; show("match"); });
  $("demand-demand-mode").addEventListener("click", function () { show("demand"); });
  document.addEventListener("tpg-langchange", function () { updatePriceLabel(); renderUnit(); render(); });
  window.TPGDemand = { enter: enter, bindAdminSwitch: bindAdminSwitch, showDemand: function(){mailEntry=true;show("demand");} };
})();
