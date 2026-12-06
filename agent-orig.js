// Per-agent "看原文 View original" on industry/residential cards (TA-11).
// Texts are fetched on demand via parent.TPG.getAgentTexts; panels start collapsed and can be hidden again.
(function (root) {
  function tr(key, vars) {
    var I;
    try { I = root.TPG_I18N || (root.parent && root.parent !== root && root.parent.TPG_I18N); } catch (e) {}
    return I ? I.tx(key, vars) : key;
  }
  function viewOrigLabel(open) {
    var arrow = open ? "▴" : "▾";
    return (open ? tr("hideOriginal") : tr("viewOriginal")) + ' <span class="arrow">' + arrow + "</span>";
  }
  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(iso) {
    if (!iso) return "";
    var p = String(iso).slice(0, 10).split("-");
    if (p.length < 3) return String(iso);
    return parseInt(p[2], 10) + "/" + parseInt(p[1], 10) + "/" + p[0];
  }
  function dateLine(t) {
    var a = fmtDate(t.first), b = fmtDate(t.last);
    var d = a === b ? a : a + "–" + b;
    var n = t.n > 1 ? tr("timesN", { n: t.n }) : "";
    return esc((t.groups || []).join(", ")) + " · " + esc(d) + n;
  }
  function phoneKey(p) {
    var d = String(p || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.indexOf("60") === 0) return d;
    if (d.charAt(0) === "0") return "6" + d;
    return "60" + d;
  }
  function findAgent(agents, phone, name) {
    if (!agents || !agents.length) return null;
    var pk = phoneKey(phone), i, a;
    if (pk) {
      for (i = 0; i < agents.length; i++) {
        if (phoneKey(agents[i].phone) === pk) return agents[i];
      }
    }
    if (name) {
      var n = String(name).toLowerCase();
      for (i = 0; i < agents.length; i++) {
        if (String(agents[i].name || "").toLowerCase() === n) return agents[i];
      }
    }
    return null;
  }
  function panelHtml(a) {
    if (!a || !a.texts || !a.texts.length) {
      return '<div class="orig-meta">' + esc(tr("noOrigStored")) + "</div>";
    }
    var h = "";
    a.texts.forEach(function (t, i) {
      h += '<div class="orig-meta">' + (a.texts.length > 1 ? (esc(tr("origNofM", { i: i + 1, n: a.texts.length })) + " · ") : "") + dateLine(t) + "</div>";
      h += "<pre>" + esc(t.text) + "</pre>";
      h += '<button type="button" class="copy-orig copy-agent-orig">' + esc(tr("copyFull")) + "</button>";
    });
    return h;
  }
  function button(pid, phone, name) {
    if (!pid) return "";
    var id = "orig-" + pid + "-" + (phoneKey(phone) || ("n-" + String(name || "x").replace(/\W+/g, "").slice(0, 16)));
    return '<button type="button" class="view-orig" aria-expanded="false" aria-controls="' + esc(id) +
      '" data-pid="' + esc(String(pid)) + '" data-phone="' + esc(phone || "") +
      '" data-name="' + esc(name || "") + '" data-open="' + esc(id) +
      '">' + viewOrigLabel(false) + "</button>" +
      '<div class="orig-panel" id="' + esc(id) + '" hidden></div>';
  }
  function hideBtn() {
    return '<button type="button" class="hide-all-orig" hidden>' + esc(tr("hideAll")) + "</button>";
  }
  function hideAll(card) {
    if (!card) return;
    card.querySelectorAll(".view-orig[aria-expanded='true']").forEach(function (b) {
      b.setAttribute("aria-expanded", "false");
      b.innerHTML = viewOrigLabel(false);
      var pan = document.getElementById(b.getAttribute("data-open"));
      if (pan) pan.hidden = true;
    });
    syncToggle(card);
  }
  function syncToggle(card) {
    if (!card) return;
    var t = card.querySelector(".hide-all-orig");
    if (t) t.hidden = !card.querySelector(".view-orig[aria-expanded='true']");
  }
  function tpg() {
    try { if (window.parent !== window && window.parent.TPG) return window.parent.TPG; } catch (e) {}
    return window.TPG || null;
  }
  function bind(rootEl) {
    if (!rootEl || rootEl._tpgOrigBound) return;
    rootEl._tpgOrigBound = true;
    rootEl.addEventListener("click", function (e) {
      var hide = e.target.closest(".hide-all-orig");
      if (hide) {
        e.preventDefault();
        e.stopPropagation();
        hideAll(hide.closest(".card"));
        return;
      }
      var c = e.target.closest(".copy-agent-orig");
      if (c) {
        e.preventDefault();
        e.stopPropagation();
        var pre = c.previousElementSibling;
        while (pre && pre.tagName !== "PRE") pre = pre.previousElementSibling;
        var text = pre ? pre.textContent : "";
        function done() {
          c.textContent = tr("copied");
          c.classList.add("ok");
          clearTimeout(c._ct);
          c._ct = setTimeout(function () { c.textContent = tr("copyFull"); c.classList.remove("ok"); }, 2000);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(done);
        } else done();
        return;
      }
      var b = e.target.closest(".view-orig");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      var pan = document.getElementById(b.getAttribute("data-open"));
      var open = b.getAttribute("aria-expanded") === "true";
      if (open) {
        b.setAttribute("aria-expanded", "false");
        if (pan) pan.hidden = true;
        b.innerHTML = viewOrigLabel(false);
        syncToggle(b.closest(".card"));
        return;
      }
      function show(html) {
        if (pan) { if (html != null) pan.innerHTML = html; pan.hidden = false; }
        b.setAttribute("aria-expanded", "true");
        b.innerHTML = viewOrigLabel(true);
        syncToggle(b.closest(".card"));
      }
      if (pan && pan.getAttribute("data-loaded") === "1") { show(null); return; }
      b.innerHTML = tr("loading");
      var P = tpg();
      var pid = b.getAttribute("data-pid");
      if (!P || !P.getAgentTexts || !pid) {
        if (pan) pan.setAttribute("data-loaded", "1");
        show('<div class="orig-meta">' + esc(tr("noOrigStored")) + "</div>");
        return;
      }
      P.getAgentTexts(pid).then(function (agents) {
        var a = findAgent(agents, b.getAttribute("data-phone"), b.getAttribute("data-name"));
        if (pan) pan.setAttribute("data-loaded", "1");
        show(panelHtml(a));
      }).catch(function (err) {
        show('<div class="orig-meta">' + esc(err && err.message ? tr("loadOrigFailMsg", { m: err.message }) : tr("loadOrigFail")) + "</div>");
      });
    });
  }
  root.TPGAgentOrig = { button: button, hideBtn: hideBtn, bind: bind, hideAll: hideAll };
})(window);
