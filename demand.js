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
  function budget(row) {
    if (row.price_min == null && row.price_max == null) return t("reverseNoBudget");
    var low = row.price_min == null ? "" : money.format(row.price_min);
    var high = row.price_max == null ? "" : money.format(row.price_max);
    return t("reverseBudget") + " · " + (low && high ? low + " – " + high : low ? "≥ " + low : "≤ " + high) + (row.kind === "WTR" ? "/mo" : "");
  }
  function phoneNumber(value) {
    var phone = String(value || "").replace(/[^\d]/g, "");
    if (phone.charAt(0) === "0") phone = "60" + phone.slice(1);
    return /^[1-9]\d{7,14}$/.test(phone) ? phone : "";
  }
  function demandCard(match) {
    var row = match.row;
    var card = element("article", "", "item mcard");
    var tag = element("span", row.kind, "tag");
    var category = t(row.category === "residential" ? "tabResidential" : "tabIndustry");
    var head = element("div", "", "t");
    head.append(tag, " ", (row.property_types || []).join(" / ") || category);
    card.append(head, element("div", (row.areas || []).join(" · "), "sp"),
      element("div", budget(row), "sp"), element("div", row.agent_name + " · " + category, "sp"));
    var phone = phoneNumber(row.agent_phone);
    if (phone) {
      var link = element("a", "WhatsApp", "wa reverse-contact");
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
    $("reverse-status").textContent = lastStatus ? t(lastStatus) : "";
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
    lastStatus = area ? "loading" : "reverseAreaRequired";
    render();
    if (!area) return;
    var aliases = { "大花园": "Pelangi Indah", "taman pelangi indah": "Pelangi Indah" };
    var canonicalArea = Object.prototype.hasOwnProperty.call(aliases, area.toLowerCase()) ? aliases[area.toLowerCase()] : area;
    button.disabled = true;
    sb.rpc("find_team_demand", { p_kind: kind, p_area: canonicalArea, p_price: price }).then(function (reply) {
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
  document.addEventListener("tpg-langchange", function () { updatePriceLabel(); render(); });
  window.TPGDemand = { enter: enter, bindAdminSwitch: bindAdminSwitch };
})();
