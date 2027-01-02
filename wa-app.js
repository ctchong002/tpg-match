/* TPG WhatsApp app choice: ask once, remember on the device and in the profile. */
(function () {
  var KEY_PREFIX = "tpg-whatsapp-app:";
  var VALUES = { auto: 1, whatsapp: 1, whatsapp_business: 1 };
  var pending = null;
  var toastTimer = 0;
  var boundEmail = "";
  var persistFn = null;
  var observer = null;

  var ua = navigator.userAgent || "";
  var isAndroid = /Android/i.test(ua);
  var isIOS = /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function t(key, vars) {
    var I = (typeof window !== "undefined" && window.TPG_I18N) || (window.parent && window.parent !== window && window.parent.TPG_I18N);
    return I ? I.tx(key, vars) : key;
  }

  function email() {
    var a = (window.TPG && TPG.access && TPG.access.email) ||
      (window.parent !== window && window.parent.TPG && window.parent.TPG.access && window.parent.TPG.access.email) ||
      boundEmail || "";
    return String(a).toLowerCase();
  }
  function storageKey() { return KEY_PREFIX + (email() || "local"); }

  function getPref() {
    try {
      var v = localStorage.getItem(storageKey()) || "";
      return VALUES[v] ? v : "";
    } catch (e) { return ""; }
  }
  function putLocal(v) {
    try { localStorage.setItem(storageKey(), v); } catch (e) {}
  }

  function setPref(v, opts) {
    if (!VALUES[v]) return;
    putLocal(v);
    var sel = document.getElementById("wa-pref");
    if (sel && sel.value !== v) sel.value = v;
    if (persistFn) persistFn(v);
    try {
      if (window.parent !== window) {
        window.parent.postMessage({ type: "tpg-wa-pref", value: v, email: email() }, location.origin);
      }
    } catch (e) {}
    opts = opts || {};
    if (opts.after) opts.after();
  }

  function plusPhone(digits) {
    digits = String(digits || "").replace(/\D/g, "");
    return digits ? "+" + digits : "";
  }

  function parseHref(href) {
    href = String(href || "");
    var phone = "", text = "", m;
    m = href.match(/^intent:\/\/send\?([^#]*)/i);
    if (m) {
      var intentQ = new URLSearchParams(m[1]);
      phone = (intentQ.get("phone") || "").replace(/\D/g, "");
      text = intentQ.get("text") || "";
      return { phone: phone, text: text };
    }
    try {
      var u = new URL(href, location.href);
      var host = (u.hostname || "").toLowerCase();
      if (host === "wa.me" || host === "www.wa.me") {
        phone = (u.pathname || "").replace(/^\//, "").split("/")[0].replace(/\D/g, "");
        text = u.searchParams.get("text") || "";
        return { phone: phone, text: text };
      }
      if (host === "api.whatsapp.com" || host === "web.whatsapp.com") {
        phone = (u.searchParams.get("phone") || "").replace(/\D/g, "");
        text = u.searchParams.get("text") || "";
        return { phone: phone, text: text };
      }
    } catch (e) {}
    return null;
  }

  function isWaHref(href) {
    href = String(href || "");
    return /^(https?:\/\/)?(wa\.me|www\.wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\b/i.test(href) ||
      /^intent:\/\/send\?/i.test(href);
  }

  function waMeUrl(phone, text) {
    var u = "https://wa.me/" + phone;
    if (text) u += "?text=" + encodeURIComponent(text);
    return u;
  }

  function intentUrl(phone, text, pkg) {
    var enc = encodeURIComponent(text || "");
    var fallback = encodeURIComponent(waMeUrl(phone, text || ""));
    return "intent://send?phone=" + phone + "&text=" + enc +
      "#Intent;scheme=whatsapp;package=" + pkg + ";S.browser_fallback_url=" + fallback + ";end;";
  }

  function hrefFor(phone, text, pref) {
    phone = String(phone || "").replace(/\D/g, "");
    pref = pref || getPref() || "auto";
    if (!phone) return "";
    if (pref === "whatsapp" && isAndroid) return intentUrl(phone, text, "com.whatsapp");
    if (pref === "whatsapp_business" && isAndroid) return intentUrl(phone, text, "com.whatsapp.w4b");
    return waMeUrl(phone, text);
  }

  function launch(url) {
    TPGWa.lastLaunch = url || "";
    if (typeof TPGWa.launchFn === "function") return TPGWa.launchFn(url);
    if (!url) return;
    if (/^intent:/i.test(url)) location.href = url;
    else window.open(url, "_blank", "noopener");
  }

  function ensureToast() {
    var el = document.getElementById("wa-toast");
    if (el) return el;
    el = document.createElement("div");
    el.id = "wa-toast";
    el.setAttribute("role", "status");
    el.hidden = true;
    document.body.appendChild(el);
    return el;
  }

  function showToast(msg) {
    showToastHtml(String(msg).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\n/g,"<br>"));
  }
  function showToastHtml(html) {
    var el = ensureToast();
    el.innerHTML = html;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 4000);
  }

  function copyText(text) {
    function exec() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;width:2em;height:2em;opacity:0;border:0;";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return exec(); });
    }
    return Promise.resolve(exec());
  }

  function copyNumber(phone) {
    var plus = plusPhone(phone);
    if (!plus) return;
    copyText(plus).then(function (ok) {
      if (ok) showToast(t("numberCopied"));
      else showToast(t("copyFailedWa"));
    });
  }

  function act(phone, text, pref, listingDraft) {
    pref = pref || getPref();
    if (pref === "whatsapp_business" && !isAndroid && !listingDraft) {
      copyNumber(phone);
      TPGWa.lastLaunch = "copy:" + plusPhone(phone);
      return;
    }
    launch(hrefFor(phone, text, pref || "auto"));
  }

  function applyChooserLang(wrap) {
    wrap = wrap || document.getElementById("wa-chooser");
    if (!wrap) return;
    var title = wrap.querySelector("#wa-chooser-title");
    if (title) title.textContent = t("waChooserTitle");
    var note = wrap.querySelector(".wa-chooser-note");
    if (note) note.textContent = t("waChooserNote");
    document.querySelectorAll(".wa-copy-num").forEach(function (btn) {
      btn.textContent = t("copyNumber");
      btn.setAttribute("aria-label", t("copyNumber"));
    });
  }
  function ensureChooser() {
    var wrap = document.getElementById("wa-chooser");
    if (wrap) return wrap;
    wrap = document.createElement("div");
    wrap.id = "wa-chooser";
    wrap.hidden = true;
    wrap.innerHTML =
      '<div id="wa-chooser-backdrop" class="wa-chooser-backdrop"></div>' +
      '<div class="wa-chooser-card" role="dialog" aria-modal="true" aria-labelledby="wa-chooser-title">' +
      '<h2 id="wa-chooser-title"></h2>' +
      '<p class="wa-chooser-note"></p>' +
      '<button type="button" class="wa-chooser-btn" data-wa-pref="whatsapp">WhatsApp</button>' +
      '<button type="button" class="wa-chooser-btn alt" data-wa-pref="whatsapp_business">WhatsApp Business</button>' +
      '</div>';
    document.body.appendChild(wrap);
    applyChooserLang(wrap);
    wrap.querySelector("#wa-chooser-backdrop").addEventListener("click", hideChooser);
    wrap.addEventListener("click", function (e) {
      var b = e.target.closest("[data-wa-pref]");
      if (!b) return;
      var choice = b.getAttribute("data-wa-pref");
      var job = pending;
      pending = null;
      hideChooser();
      setPref(choice);
      if (job) act(job.phone, job.text, choice, job.listingDraft);
    });
    return wrap;
  }

  function showChooser(phone, text, listingDraft) {
    pending = { phone: phone, text: text, listingDraft: listingDraft };
    var w = ensureChooser();
    applyChooserLang(w);
    w.hidden = false;
  }
  function hideChooser() {
    var wrap = document.getElementById("wa-chooser");
    if (wrap) wrap.hidden = true;
    pending = null;
  }

  // Settings > WhatsApp signature (settings.js sets TPGWa.signature in the shell; iframes read the parent's).
  function signature(draft) {
    var s = "";
    try { s = (window.TPGWa && TPGWa.signature) || (window.parent !== window && window.parent.TPGWa && window.parent.TPGWa.signature) || ""; } catch (e) {}
    if (typeof draft === "string") s = draft;
    var access, shell;
    try { shell = window.parent === window ? window : window.parent; access = shell.TPG && shell.TPG.access; } catch(e) {}
    if (!access) return String(s || "").trim();
    // Preserve custom signature text, but only use the administrator-verified REN.
    var parts = String(s || "").split("\n").map(function (line) { return line.replace(/\b(?:REN|PEA|PE|E)\s*[:#.-]?\s*\d{3,}\b/gi, "").trim(); }).filter(Boolean);
    if (!parts.length && !access.ren) return "";
    var phone = String(access.phone || "").trim();
    if (!phone) {
      try {
        var tools = shell.TPGMoreTools;
        if (tools && tools.agent) phone = String(tools.agent().phone || "").trim();
      } catch(e) {}
    }
    function samePhone(line) {
      return !!phone && /^\+?[\d ()-]+$/.test(line) && phoneKey(line) === phoneKey(phone);
    }
    var name = parts.length ? parts.shift() : "";
    if (samePhone(name)) name = String(access.full_name || "").trim();
    if (!name && access.full_name) name = String(access.full_name).trim();
    var extra = parts.filter(function (line) { return !samePhone(line); });
    var ren = String(access.ren || "").trim();
    return [name, phone, ren].concat(extra).filter(Boolean).join("\n");
  }
  function withSignature(text) {
    var sig = signature();
    if (!text || !sig || text.indexOf(sig) >= 0) return text;
    return text.replace(/\s+$/, "") + "\n\n" + sig;
  }
  function onWaClick(phone, text, listingDraft) {
    text = withSignature(text);
    var pref = getPref();
    if (!pref) showChooser(phone, text, listingDraft);
    else act(phone, text, pref, listingDraft);
  }

  function listingSettings() {
    var shell = window.parent === window ? window : window.parent;
    return { app: shell.TPG, prefs: shell.TPGSettings ? shell.TPGSettings.get() : {} };
  }
  function phoneKey(phone) {
    var digits = String(phone || "").replace(/\D/g, "");
    return digits.charAt(0) === "0" ? "6" + digits : digits;
  }
  function originalFor(agents, phone, name) {
    var exact = agents.filter(function (a) { return phoneKey(a.phone) === phoneKey(phone); });
    if (!exact.length && name) {
      exact = agents.filter(function (a) { return !phoneKey(a.phone) && String(a.name || "").trim().toLowerCase() === name.toLowerCase(); });
      if (exact.length !== 1) return "";
    }
    return exact.flatMap(function (a) { return a.texts || []; })
      .filter(function (post) { return typeof post.text === "string" && post.text.trim(); })
      .sort(function (a, b) { return String(b.last || b.first || "").localeCompare(String(a.last || a.first || "")) || a.text.length - b.text.length; })
      .map(function (post) { return post.text.trim(); })[0] || "";
  }
  var originalRequest = 0;
  function showOriginalDraft(app, listing, parsed) {
    var dialog = document.getElementById("wa-original-draft");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "wa-original-draft";
      dialog.className = "wa-chooser-card";
      dialog.setAttribute("aria-labelledby", "wa-original-title");
      dialog.innerHTML = '<h2 id="wa-original-title"></h2><p class="wa-chooser-note" role="status"></p>' +
        '<textarea rows="6" readonly hidden></textarea>' +
        '<button type="button" class="wa-chooser-btn" data-action="open" disabled></button>' +
        '<button type="button" class="wa-chooser-btn alt" data-action="copy" hidden></button>' +
        '<form method="dialog"><button type="submit" class="wa-chooser-btn alt" data-action="close"></button></form>';
      document.body.appendChild(dialog);
    }
    var request = ++originalRequest;
    var note = dialog.querySelector("[role=status]"), preview = dialog.querySelector("textarea");
    var open = dialog.querySelector("[data-action=open]"), copy = dialog.querySelector("[data-action=copy]");
    dialog.querySelector("h2").textContent = t("waDraftOriginal");
    preview.setAttribute("aria-label", t("signPreview"));
    dialog.querySelector("[data-action=close]").textContent = t("close");
    open.textContent = t("waDraftOpen"); open.disabled = true;
    copy.textContent = t("waDraftCopy"); copy.hidden = true;
    preview.hidden = true;
    note.textContent = t("loading");
    if (!dialog.open) dialog.showModal();

    function ready(original) {
      if (!dialog.open || request !== originalRequest) return;
      var greeting = listing.agent ? "Hi " + listing.agent + "," : "Hi there,";
      var message = original ? greeting + " is this listing still available?\n\n" + original : parsed.text;
      var tooLong = encodeURIComponent(withSignature(message)).length > 3000;
      preview.value = withSignature(message);
      preview.hidden = false;
      note.textContent = t(tooLong ? "waDraftLong" : original ? "waDraftReview" : "waDraftNoOriginal");
      open.textContent = t(tooLong ? "waDraftOpenShort" : "waDraftOpen");
      open.disabled = false;
      open.onclick = function () {
        dialog.close();
        onWaClick(parsed.phone, tooLong ? parsed.text : message, true);
      };
      copy.hidden = !tooLong;
      copy.onclick = function () {
        copyText(preview.value).then(function (ok) { note.textContent = t(ok ? "waDraftCopied" : "copyFailedWa"); });
      };
    }
    if (!app || !app.getAgentTexts || !listing.id) { ready(""); return; }
    app.getAgentTexts(listing.id).then(function (agents) {
      ready(originalFor(agents, parsed.phone, listing.agent));
    }).catch(function () { ready(""); });
  }
  function listingDraft(a, parsed) {
    if (!a.hasAttribute("data-wa-listing-id")) { onWaClick(parsed.phone, parsed.text); return; }
    var ctx = listingSettings();
    var info = { id: a.dataset.waListingId, agent: a.dataset.waAgent || "", summary: a.dataset.waSummary || "" };
    if (ctx.prefs.wa_draft_mode === "original") { showOriginalDraft(ctx.app, info, parsed); return; }
    var template = ctx.prefs.wa_draft_template;
    if (ctx.prefs.wa_draft_mode === "custom" && template && template.trim()) {
      var values = { my_name: ctx.app && ctx.app.access && ctx.app.access.full_name || "", agent: info.agent || "there", listing: info.summary };
      var custom = template.replace(/\{(my_name|agent|listing)\}/g, function (_, key) { return values[key]; }).trim();
      if (custom) parsed.text = custom;
    }
    onWaClick(parsed.phone, parsed.text, true);
  }

  function decorate(root) {
    if (!isIOS) return;
    root = root || document;
    if (!root.querySelectorAll) return;
    var links = root.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      if (!isWaHref(a.getAttribute("href"))) continue;
      if (a.nextElementSibling && a.nextElementSibling.classList.contains("wa-copy-num")) continue;
      if (a.parentNode && a.parentNode.querySelector && a.parentNode.querySelector(":scope > .wa-copy-num") && a.nextElementSibling && a.nextElementSibling.classList.contains("wa-copy-num")) continue;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wa-copy-num";
      btn.setAttribute("aria-label", t("copyNumber"));
      btn.textContent = t("copyNumber");
      a.insertAdjacentElement("afterend", btn);
    }
  }

  function startObserver() {
    if (!isIOS || observer || !document.body) return;
    decorate(document);
    observer = new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (r.addedNodes && r.addedNodes.length) decorate(r.target || document);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener("click", function (e) {
    var copyBtn = e.target.closest && e.target.closest(".wa-copy-num");
    if (copyBtn) {
      e.preventDefault();
      e.stopPropagation();
      var a = copyBtn.previousElementSibling;
      if (!(a && a.tagName === "A")) a = copyBtn.parentNode && copyBtn.parentNode.querySelector("a[href]");
      var parsed = a ? parseHref(a.getAttribute("href")) : null;
      if (parsed && parsed.phone) copyNumber(parsed.phone);
      return;
    }
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || !isWaHref(a.getAttribute("href"))) return;
    var parsed = parseHref(a.getAttribute("href"));
    if (!parsed || !parsed.phone) return;
    e.preventDefault();
    e.stopPropagation();
    listingDraft(a, parsed);
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") hideChooser();
  });

  function fillSettings() {
    var sel = document.getElementById("wa-pref");
    if (!sel) return;
    var v = getPref();
    if (v) sel.value = v;
    else sel.value = "";
  }

  function bindProfile(sb, userEmail) {
    boundEmail = String(userEmail || "").toLowerCase();
    if (!sb || !boundEmail) { fillSettings(); return; }
    persistFn = function (v) {
      sb.from("profiles").update({ whatsapp_app: v }).eq("email", boundEmail).then(function () {});
    };
    sb.from("profiles").select("whatsapp_app").eq("email", boundEmail).maybeSingle().then(function (r) {
      var server = r && r.data && r.data.whatsapp_app;
      var local = getPref();
      if (server && VALUES[server]) {
        if (server !== local) putLocal(server);
      } else if (local) {
        persistFn(local);
      }
      fillSettings();
    }).catch(function () { fillSettings(); });
    fillSettings();
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin) return;
    var d = e.data;
    if (!d || d.type !== "tpg-wa-pref") return;
    if (d.value && VALUES[d.value]) {
      if (d.email) boundEmail = String(d.email).toLowerCase();
      putLocal(d.value);
      fillSettings();
      if (persistFn) persistFn(d.value);
    }
  });

  window.addEventListener("storage", function (e) {
    if (!e.key || e.key.indexOf(KEY_PREFIX) !== 0) return;
    fillSettings();
    if (isIOS) decorate(document);
  });

  function boot() {
    ensureChooser();
    ensureToast();
    fillSettings();
    startObserver();
    var sel = document.getElementById("wa-pref");
    if (sel && !sel._tpgWaBound) {
      sel._tpgWaBound = true;
      sel.addEventListener("change", function () {
        if (VALUES[sel.value]) setPref(sel.value);
      });
    }
  }
  document.addEventListener("tpg-langchange", function () { applyChooserLang(); });
  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin) return;
    if (e.data && e.data.type === "tpg-settings") applyChooserLang();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  var TPGWa = window.TPGWa = {
    isAndroid: isAndroid,
    isIOS: isIOS,
    getPref: getPref,
    setPref: setPref,
    hrefFor: hrefFor,
    parseHref: parseHref,
    bindProfile: bindProfile,
    decorate: decorate,
    showChooser: showChooser,
    copyNumber: copyNumber,
    formatSignature: signature,
    lastLaunch: "",
    launchFn: null,
    KEY_PREFIX: KEY_PREFIX
  };
})();
