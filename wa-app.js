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

  function act(phone, text, pref) {
    pref = pref || getPref();
    if (pref === "whatsapp_business" && !isAndroid) {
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
      if (job) act(job.phone, job.text, choice);
    });
    return wrap;
  }

  function showChooser(phone, text) {
    pending = { phone: phone, text: text };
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
  function signature() {
    var s = "";
    try { s = (window.TPGWa && TPGWa.signature) || (window.parent !== window && window.parent.TPGWa && window.parent.TPGWa.signature) || ""; } catch (e) {}
    return String(s || "").trim();
  }
  function withSignature(text) {
    var sig = signature();
    if (!text || !sig || text.indexOf(sig) >= 0) return text;
    return text.replace(/\s+$/, "") + "\n\n" + sig;
  }
  function onWaClick(phone, text) {
    text = withSignature(text);
    var pref = getPref();
    if (!pref) showChooser(phone, text);
    else act(phone, text, pref);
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
    onWaClick(parsed.phone, parsed.text);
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
    lastLaunch: "",
    launchFn: null,
    KEY_PREFIX: KEY_PREFIX
  };
})();
