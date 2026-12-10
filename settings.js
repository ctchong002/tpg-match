/* TPG Settings (variant B, Champagne Glass) — 2026-12-06.
   Saved on the agent's own profiles row (columns from sql/022_settings.sql):
     locale (null = follow the browser; zh | en), alerts_on, alerts_freq (daily | weekly = Monday),
     whatsapp_app (via wa-app.js #wa-pref), wa_signature, sort (new | pa | pd), font (std | lg | xl), appearance (dark | light).
   Language changes fixed UI text only: listing wording, area names, agent names and original posts are never translated.
   A copy is kept in localStorage so the page opens in the right language/size before the profile loads. */
(function () {
  var I = window.TPG_I18N;
  if (!I) return;
  var LS = "tpg-settings:";
  var P = { locale: null, alerts_on: true, alerts_freq: "daily", wa_signature: "", wa_draft_mode: "suggested", wa_draft_template: "", sort: "new", font: "std", appearance: "dark" };
  var sb = null, email = "", appearanceRevision = 0, appearanceWrite = Promise.resolve();
  var draftDirty = false, draftRevision = 0;
  function $(id) { return document.getElementById(id); }
  function browserLang() { return (navigator.language || "").toLowerCase().indexOf("zh") === 0 ? "zh" : "en"; }
  function lang() { return P.locale === "zh" || P.locale === "en" ? P.locale : browserLang(); }
  function t(key) { return I.t(lang(), key); }
  function cacheKey() { return LS + (email || "local"); }
  function readCache(key) { try { var v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } }
  function writeCache() { try { localStorage.setItem(cacheKey(), JSON.stringify(P)); localStorage.setItem(LS + "last", JSON.stringify({ locale: P.locale, font: P.font, appearance: P.appearance })); } catch (e) {} }
  function clean(v) {
    var o = {};
    o.locale = v.locale === "zh" || v.locale === "en" ? v.locale : null;
    o.alerts_on = v.alerts_on !== false;
    o.alerts_freq = v.alerts_freq === "weekly" ? "weekly" : "daily";
    o.wa_signature = typeof v.wa_signature === "string" ? v.wa_signature.slice(0, 300) : "";
    o.wa_draft_mode = v.wa_draft_mode === "custom" || v.wa_draft_mode === "original" ? v.wa_draft_mode : "suggested";
    o.wa_draft_template = typeof v.wa_draft_template === "string" ? v.wa_draft_template.slice(0, 600) : "";
    o.sort = v.sort === "pa" || v.sort === "pd" ? v.sort : "new";
    o.font = v.font === "lg" || v.font === "xl" ? v.font : "std";
    o.appearance = v.appearance === "light" ? "light" : "dark";
    return o;
  }

  // ---------- apply ----------
  function applyAppearance(doc) {
    var light = P.appearance === "light";
    if (light && !doc.getElementById("tpg-appearance-css")) {
      var link = doc.createElement("link");
      link.id = "tpg-appearance-css";
      link.rel = "stylesheet";
      link.href = new URL("appearance.css?v=20261207", window.location.href).href;
      doc.head.appendChild(link);
    }
    doc.documentElement.classList.toggle("theme-light", light);
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = light ? "#ffffff" : "#0C0A08";
  }
  function postFrames() {
    var msg = { type: "tpg-settings", lang: lang(), font: P.font, sort: P.sort };
    ["fr-industry", "fr-residential"].forEach(function (id) {
      var fr = $(id);
      try {
        if (!fr || !fr.contentDocument || !fr.getAttribute("src")) return;
        applyAppearance(fr.contentDocument);
        fr.contentWindow.postMessage(msg, location.origin);
      } catch (e) {}
    });
  }
  function applyFont() {
    var c = document.documentElement.classList;
    c.toggle("font-lg", P.font === "lg"); c.toggle("font-xl", P.font === "xl");
  }
  function applyLang() {
    var L = lang(), c = document.documentElement.classList;
    document.documentElement.lang = L === "zh" ? "zh-CN" : "en";
    c.toggle("lang-zh", L === "zh"); c.toggle("lang-en", L === "en");
    I.applyAttrs(document, L);
    var appearance = $("sec-appearance");
    if (appearance) {
      var labels = L === "zh" ? ["外观", "深色模式", "浅色模式"] : ["Appearance", "Dark mode", "Light mode"];
      $("appearance-title").textContent = labels[0];
      $("appearance-dark").textContent = labels[1];
      $("appearance-light").textContent = labels[2];
    }
    updateAlertHint(); updatePreview();
    fillLoginCodeLead();
    try { document.dispatchEvent(new CustomEvent("tpg-langchange", { detail: { lang: L } })); } catch (e) {}
  }
  function fillLoginCodeLead() {
    var p = $("login-code-lead"); if (!p) return;
    var email = ($("sent-to") && $("sent-to").textContent) || "";
    var parts = String(t(window.TPG_STANDALONE ? "loginCodeSentApp" : "loginCodeSent")).split("{email}");
    p.textContent = "";
    p.appendChild(document.createTextNode(parts[0] || ""));
    var b = document.createElement("b"); b.id = "sent-to"; b.textContent = email;
    p.appendChild(b);
    if (parts.length > 1) p.appendChild(document.createTextNode(parts.slice(1).join("{email}")));
  }
  function applyAll() { applyAppearance(document); applyFont(); applyLang(); postFrames(); if (window.TPGWa) TPGWa.signature = P.wa_signature || ""; }

  // ---------- sheet ----------
  function tagChrome() {
    function tab(sel, key, keepSmall) {
      var b = document.querySelector(sel);
      if (!b || b.querySelector("[data-i18n]")) return;
      var full = b.querySelector(".lab-full"), short = b.querySelector(".lab-short");
      if (full && short) { full.setAttribute("data-i18n", key); short.setAttribute("data-i18n", key + "Short"); return; }
      var small = keepSmall && b.querySelector("small");
      b.innerHTML = '<span data-i18n="' + key + '"></span>' + (small ? " " + small.outerHTML : "");
    }
    tab('[data-tab="industry"]', "tabIndustry", true); tab('[data-tab="commercial"]', "tabCommercial", true);
    tab('[data-tab="land"]', "tabLand", true); tab('[data-tab="residential"]', "tabResidential", true);
    tab('[data-tab="projects"]', "tabProjects"); tab('[data-tab="matches"]', "tabMatches");
    tab('[data-tab="meeting"]', "tabMeeting"); tab('[data-tab="announcements"]', "tabAnnounce"); tab('[data-tab="agents"]', "tabAgents");
    [["wa-settings-btn", "settings"], ["out", "logout"], ["out2", "logout"]].forEach(function (x) { var el = $(x[0]); if (el) el.setAttribute("data-i18n", x[1]); });
    if ($("inbox-btn")) $("inbox-btn").setAttribute("data-i18n-aria", "inbox");
  }
  function sheet() {
    var card = document.querySelector("#wa-settings .wa-settings-card");
    if (!card || $("set-lang")) return;
    // keep the existing close button and #wa-pref (app.js and wa-app.js are bound to them)
    var close = $("wa-settings-close"), pref = $("wa-pref");
    card.innerHTML =
      '<h2 id="wa-settings-title" data-i18n="settings">Settings</h2>' +
      '<p class="set-lead" data-i18n="settingsLead"></p><div class="lux-rule" aria-hidden="true"></div>' +
      '<section class="set-sec" id="sec-lang"><h3 data-i18n="secLang">Language</h3>' +
        '<div class="seg" id="set-lang" role="group"><button type="button" data-v="zh">中文</button><button type="button" data-v="en">English</button></div>' +
        '<p class="hint" data-i18n="langHint"></p></section>' +
      '<section class="set-sec" id="sec-appearance"><h3 id="appearance-title">Appearance</h3>' +
        '<div class="seg" id="set-appearance" role="group" aria-labelledby="appearance-title">' +
        '<button type="button" id="appearance-dark" data-v="dark">Dark mode</button>' +
        '<button type="button" id="appearance-light" data-v="light">Light mode</button></div></section>' +
      '<section class="set-sec" id="sec-alerts"><h3 data-i18n="secAlerts">Match alerts</h3>' +
        '<div class="set-row"><span class="lbl" data-i18n="alertsOn">Receive email alerts</span>' +
          '<button type="button" class="lux-switch" id="set-alerts-switch" role="switch" aria-checked="true" data-i18n-aria="alertsOn"><span class="knob"></span></button></div>' +
        '<div class="set-row" id="set-freq-row"><span class="lbl" data-i18n="alertsFreq">How often</span>' +
          '<div class="seg" id="set-alerts-freq" role="group"><button type="button" data-v="daily" data-i18n="alertsDaily">Daily</button><button type="button" data-v="weekly" data-i18n="alertsWeekly">Weekly</button></div></div>' +
        '<p class="hint" id="set-alerts-hint"></p></section>' +
      '<section class="set-sec" id="sec-wa-app"><h3 data-i18n="secWaApp">WhatsApp app</h3>' +
        '<div class="seg" id="set-wa-app" role="group"><button type="button" data-v="auto" data-i18n="waAuto">Auto</button><button type="button" data-v="whatsapp" data-i18n="waApp">WhatsApp</button><button type="button" data-v="whatsapp_business" data-i18n="waBiz">WhatsApp Business</button></div>' +
        '<span id="wa-pref-slot"></span><p class="hint" data-i18n="waAppHint"></p></section>' +
      '<section class="set-sec" id="sec-wa-draft"><h3 data-i18n="waDraftTitle">WhatsApp message</h3>' +
        '<div class="set-fld"><label for="set-wa-draft-mode" data-i18n="waDraftMode">Listing message</label>' +
        '<select id="set-wa-draft-mode"><option value="suggested" data-i18n="waDraftSuggested">TPG suggested message</option>' +
        '<option value="custom" data-i18n="waDraftCustom">My preset message</option>' +
        '<option value="original" data-i18n="waDraftOriginal">Include original listing post</option></select></div>' +
        '<div class="set-fld" id="set-wa-draft-custom" hidden><label for="set-wa-draft-template" data-i18n="waDraftTemplate">My message</label>' +
        '<textarea id="set-wa-draft-template" rows="4" maxlength="600" spellcheck="true" aria-describedby="set-wa-draft-tags"></textarea>' +
        '<p class="hint" id="set-wa-draft-tags" data-i18n="waDraftTags"></p></div>' +
        '<p class="hint" data-i18n="waDraftHint"></p></section>' +
      '<section class="set-sec" id="sec-sign"><h3 data-i18n="secSign">WhatsApp signature</h3>' +
        '<div class="set-fld"><label for="set-sign-name" data-i18n="signName">Your name</label><input id="set-sign-name" type="text" maxlength="80" autocomplete="name"></div>' +
        '<div class="set-fld"><label for="set-sign-ren" data-i18n="signRen">REN number</label><input id="set-sign-ren" type="text" maxlength="40" placeholder="REN 12345"></div>' +
        '<div class="set-fld"><label for="set-sign-extra" data-i18n="signExtra">Optional line</label><input id="set-sign-extra" type="text" maxlength="120" data-i18n-placeholder="signExtraPh"></div>' +
        '<p class="hint" data-i18n="signHint"></p>' +
        '<div class="set-preview"><span class="pv-lab" data-i18n="signPreview">Message preview</span><div id="set-preview-body"></div></div></section>' +
      '<section class="set-sec" id="sec-sort"><h3 data-i18n="secSort">Default sort</h3>' +
        '<div class="seg" id="set-sort" role="group"><button type="button" data-v="new" data-i18n="sortNew">Latest repost date</button><button type="button" data-v="pa" data-i18n="sortPa">Price: low to high</button><button type="button" data-v="pd" data-i18n="sortPd">Price: high to low</button></div>' +
        '<p class="hint" data-i18n="sortHint"></p></section>' +
      '<section class="set-sec" id="sec-font"><h3 data-i18n="secFont">Font size</h3>' +
        '<div class="seg" id="set-font" role="group"><button type="button" data-v="std" data-i18n="fontStd">Standard</button><button type="button" data-v="lg" data-i18n="fontLg">Large</button><button type="button" data-v="xl" data-i18n="fontXl">Extra large</button></div>' +
        '<p class="hint" data-i18n="fontHint"></p></section>' +
      '<section class="set-sec" id="sec-a2hs"><h3 data-i18n="secA2hs">Add to Home Screen</h3>' +
        '<p class="a2hs-installed" id="a2hs-installed" hidden data-i18n="a2hsInstalled"></p>' +
        '<div id="a2hs-steps"><p class="a2hs-lead" data-i18n="a2hsLead"></p>' +
        '<details id="a2hs-ios"><summary data-i18n="a2hsIosTitle">iPhone (Safari)</summary><ol><li data-i18n="a2hsIos1"></li><li data-i18n="a2hsIos2"></li><li data-i18n="a2hsIos3"></li></ol></details>' +
        '<details id="a2hs-and"><summary data-i18n="a2hsAndTitle">Android (Chrome)</summary><ol><li data-i18n="a2hsAnd1"></li><li data-i18n="a2hsAnd2"></li><li data-i18n="a2hsAnd3"></li></ol></details>' +
        '<p class="a2hs-note" data-i18n="a2hsLoginNote"></p></div></section>' +
      '<section class="set-sec" id="set-demand-admin" hidden><div class="set-row"><label id="set-demand-label">Match to Demand</label>' +
        '<button type="button" class="lux-switch" role="switch" aria-checked="false" aria-labelledby="set-demand-label" id="set-demand-enabled"><span class="knob"></span></button></div></section>' +
      '<button type="button" class="set-save" id="set-save" data-i18n="save">Save</button>';
    (function () {   // home-screen tip: open the steps that match this phone; when already running as the app, just say so
      var ua = navigator.userAgent || "", ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), and = /Android/i.test(ua);
      if ($("a2hs-ios")) $("a2hs-ios").open = ios; if ($("a2hs-and")) $("a2hs-and").open = and;
      var on = !!window.TPG_STANDALONE; if ($("a2hs-installed")) $("a2hs-installed").hidden = !on; if ($("a2hs-steps")) $("a2hs-steps").hidden = on;
    })();
    if (close) { close.setAttribute("data-i18n-aria", "close"); card.insertBefore(close, card.firstChild); }
    if (pref) { pref.hidden = true; $("wa-pref-slot").appendChild(pref); [].forEach.call(pref.options, function (o) { o.setAttribute("data-i18n", { "": "waUnset", auto: "waAuto", whatsapp: "waApp", whatsapp_business: "waBiz" }[o.value] || ""); }); }
    if (!$("set-toast")) { var tst = document.createElement("div"); tst.id = "set-toast"; tst.hidden = true; tst.setAttribute("role", "status"); document.body.appendChild(tst); }
    bind();
  }
  function setSeg(id, v) { var r = $(id); if (r) [].forEach.call(r.querySelectorAll("button"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === String(v)); }); }
  function signParts() { var a = String(P.wa_signature || "").split("\n"); return { name: a[0] || "", ren: a[1] || "", extra: a.slice(2).join(" ") }; }
  function signFromInputs() { return [$("set-sign-name").value, $("set-sign-ren").value, $("set-sign-extra").value].map(function (s) { return s.replace(/\s+/g, " ").trim(); }).filter(Boolean).join("\n").slice(0, 300); }
  function updateAlertHint() {
    var el = $("set-alerts-hint"); if (!el) return;
    el.textContent = !P.alerts_on ? t("alertsHintOff") : P.alerts_freq === "weekly" ? t("alertsHintWeekly") : t("alertsHintOn");
    if ($("set-freq-row")) $("set-freq-row").hidden = !P.alerts_on;
    var sw = $("set-alerts-switch"); if (sw) { sw.classList.toggle("on", P.alerts_on); sw.setAttribute("aria-checked", P.alerts_on ? "true" : "false"); }
  }
  function updatePreview() {
    var pre = $("set-preview-body"); if (!pre) return;
    var me = String(window.TPG && TPG.access && TPG.access.full_name || "").trim();
    var sig = $("set-sign-name") ? signFromInputs() : P.wa_signature;
    pre.textContent = "Hi William Tay, is this listing still available?\nEco Business Park 1 (Kempas) Cluster factory BU 7,200sf Sale RM2,700,000\n\n" +
      (me ? "I'm " + me + " from The Pillars Group – The Roof Realty." : "I'm with The Pillars Group – The Roof Realty.") +
      " Nice to meet you! I'd love to co-broke with you on this listing." + (sig ? "\n\n" + sig : "");
  }
  function fill() {
    setSeg("set-lang", lang()); setSeg("set-alerts-freq", P.alerts_freq); setSeg("set-sort", P.sort); setSeg("set-font", P.font);
    setSeg("set-appearance", P.appearance);
    if ($("set-appearance")) $("set-appearance").querySelectorAll("button").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.v === P.appearance));
    });
    var s = signParts(); if ($("set-sign-name")) { $("set-sign-name").value = s.name; $("set-sign-ren").value = s.ren; $("set-sign-extra").value = s.extra; }
    var pref = $("wa-pref"); setSeg("set-wa-app", pref ? pref.value : "");
    if ($("set-wa-draft-mode") && !draftDirty) {
      $("set-wa-draft-mode").value = P.wa_draft_mode;
      $("set-wa-draft-template").value = P.wa_draft_template;
      showDraftTemplate();
    }
    updateAlertHint(); updatePreview();
  }
  function showDraftTemplate() {
    $("set-wa-draft-custom").hidden = $("set-wa-draft-mode").value !== "custom";
    $("set-wa-draft-template").setCustomValidity("");
  }
  var toastT = 0;
  function toast(key) {
    var el = $("set-toast"); if (!el) return;
    el.textContent = t(key || "saved"); el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 1600);
  }
  function save(patch) {
    for (var k in patch) P[k] = patch[k];
    P = clean(P); writeCache(); applyAll(); fill();
    if (!sb || !email) { toast(); return Promise.resolve(); }
    var body = {}; for (var k2 in patch) body[k2] = P[k2];
    var client = sb, profileEmail = email;
    function persist() {
      window.__tpgLastSave = body;
      return client.from("profiles").update(body).eq("email", profileEmail).then(function (r) {
        if (r && r.error) toast("saveFailed"); else toast();
      }, function () { toast("saveFailed"); });
    }
    try {
      if (patch.appearance) {
        appearanceWrite = appearanceWrite.then(persist).catch(function () { toast("saveFailed"); });
        return appearanceWrite;
      }
      return persist();
    } catch (e) { toast("saveFailed"); return Promise.resolve(); }
  }
  function bind() {
    function onSeg(id, fn) { var r = $(id); if (r) r.addEventListener("click", function (e) { var b = e.target.closest("button[data-v]"); if (b && r.contains(b)) fn(b.getAttribute("data-v")); }); }
    onSeg("set-lang", function (v) { save({ locale: v }); });
    onSeg("set-alerts-freq", function (v) { save({ alerts_freq: v }); });
    onSeg("set-sort", function (v) { save({ sort: v }); });
    onSeg("set-appearance", function (v) {
      if (v !== P.appearance) { appearanceRevision++; save({ appearance: v }); }
    });
    onSeg("set-font", function (v) { save({ font: v }); });
    onSeg("set-wa-app", function (v) { if (window.TPGWa) TPGWa.setPref(v); else if ($("wa-pref")) $("wa-pref").value = v; setSeg("set-wa-app", v); toast(); });
    $("set-wa-draft-mode").addEventListener("change", function () { draftDirty = true; showDraftTemplate(); });
    $("set-wa-draft-template").addEventListener("input", function () { draftDirty = true; this.setCustomValidity(""); });
    $("set-alerts-switch").addEventListener("click", function () { save({ alerts_on: !P.alerts_on }); });
    var sigT = 0;
    ["set-sign-name", "set-sign-ren", "set-sign-extra"].forEach(function (id) {
      $(id).addEventListener("input", function () { updatePreview(); clearTimeout(sigT); sigT = setTimeout(function () { save({ wa_signature: signFromInputs() }); }, 900); });
    });
    $("set-save").addEventListener("click", function () {
      var mode = $("set-wa-draft-mode").value, template = $("set-wa-draft-template"), preset = template.value.trim();
      if (mode === "custom" && !preset) {
        template.setCustomValidity(t("waDraftTemplateRequired")); template.reportValidity(); return;
      }
      clearTimeout(sigT);
      var patch = { wa_signature: signFromInputs() };
      if (draftDirty) {
        patch.wa_draft_mode = mode; patch.wa_draft_template = preset;
        draftDirty = false; draftRevision++;
      }
      save(patch).then(function () { if (window.TPG && TPG.setSettingsOpen) TPG.setSettingsOpen(false); else { $("wa-settings").hidden = true; $("wa-settings-backdrop").hidden = true; } });
    });
    var pref = $("wa-pref"); if (pref) pref.addEventListener("change", function () { setSeg("set-wa-app", pref.value); });
  }

  // ---------- profile ----------
  // Called by app.js after login (my_access): load this agent's row, cache it, apply.
  function bindProfile(client, userEmail) {
    sb = client; email = String(userEmail || "").toLowerCase();
    draftDirty = false;
    var cached = readCache(cacheKey()); P = clean(cached || {}); applyAll(); fill();
    if (!sb || !email) return;
    var profileEmail = email, initialAppearanceRevision = appearanceRevision, initialDraftRevision = draftRevision;
    try {
      sb.from("profiles").select("locale,alerts_on,alerts_freq,wa_signature,wa_draft_mode,wa_draft_template,sort,font,appearance").eq("email", email).maybeSingle().then(function (r) {
        if (r && r.data && email === profileEmail) {
          if (appearanceRevision !== initialAppearanceRevision) r.data.appearance = P.appearance;
          if (draftRevision !== initialDraftRevision) {
            r.data.wa_draft_mode = P.wa_draft_mode; r.data.wa_draft_template = P.wa_draft_template;
          }
          P = clean(r.data); writeCache(); applyAll(); fill();
        }
      }, function () {});
    } catch (e) {}
  }
  window.TPGSettings = { bindProfile: bindProfile, get: function () { return P; }, lang: lang, postFrames: postFrames, listingIdEnabled: function () { return true; } };

  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== "tpg-settings-hello") return;
    postFrames();
  });
  function start() {
    var last = !email && readCache(LS + "last"); if (last) { P.locale = clean(last).locale; P.font = clean(last).font; P.appearance = clean(last).appearance; }
    tagChrome(); sheet(); applyAll(); fill();
    if (window.TPGDemand) TPGDemand.bindAdminSwitch();
    ["fr-industry", "fr-residential"].forEach(function (id) { var fr = $(id); if (fr) fr.addEventListener("load", function () { postFrames(); }); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
