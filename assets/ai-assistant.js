/* TPG AI assistant. Floating TPG-logo button at bottom-left opens a chat panel.
   Calls the Cloudflare Worker tpg-portal-ai with the logged-in agent's Supabase session token. Login is always required. */
(function () {
  "use strict";
  var API = "/api/ask"; // same-origin proxy on the test Worker -> tpg-portal-ai
  var app = document.getElementById("app");
  if (!app || document.getElementById("tpg-ai-fab")) return;

  function lang() {
    var l = (document.documentElement.lang || "").toLowerCase();
    if (l.indexOf("zh") === 0) return "zh";
    if (l.indexOf("ms") === 0) return "ms";
    return "en";
  }
  var S = {
    zh: { title: "AI 助手", sub: "只根据门户知识库、计算器规则和工厂网站资料回答", ph: "输入问题，例如：租约印花税怎么算？", send: "发送", open: "打开 AI 助手", close: "关闭", clear: "清除",
      hello: "你好！我可以回答印花税、律师费、柔佛外资费用、DSR、RPGT、工厂网站常见问题和门户用法。资料以外的问题，我会说「我不确定，请问 CT / 律师」。佣金问题：「关于这一块，你可以直接询问中介。」",
      thinking: "正在回答…", login: "请先登录门户。", err: "AI 助手暂时无法使用，请稍后再试。", src: "参考：", left: "今天还可问 ", chips: ["月租 RM5,000 租 2 年，印花税多少？", "怎么保存 Demand？", "轻工业和中型工业有什么分别？"] },
    en: { title: "AI Assistant", sub: "Answers only from the portal knowledge base, calculator rules and factory website", ph: "Ask a question, e.g. How is tenancy stamp duty calculated?", send: "Send", open: "Open AI assistant", close: "Close", clear: "Clear",
      hello: "Hi! I can answer about stamp duty, legal fees, Johor foreign-buyer fees, DSR, RPGT, factory website FAQs and how to use the portal. If something is not covered, I will say so.",
      thinking: "Answering…", login: "Please log in to the portal.", err: "The AI assistant is temporarily unavailable. Please try again later.", src: "Source: ", left: "Questions left today: ", chips: ["Stamp duty for RM5,000 rent, 2 years?", "How do I save a demand?", "Difference between light and medium industry?"] },
    ms: { title: "Pembantu AI", sub: "Menjawab hanya daripada pangkalan pengetahuan portal, peraturan kalkulator dan laman web kilang", ph: "Taip soalan…", send: "Hantar", open: "Buka pembantu AI", close: "Tutup", clear: "Padam",
      hello: "Hai! Saya boleh menjawab tentang duti setem, yuran guaman, yuran pembeli asing Johor, DSR, RPGT, FAQ laman web kilang dan cara guna portal.",
      thinking: "Sedang menjawab…", login: "Sila log masuk ke portal.", err: "Pembantu AI tidak dapat digunakan buat sementara. Sila cuba lagi.", src: "Sumber: ", left: "Baki soalan hari ini: ", chips: ["Duti setem sewa RM5,000, 2 tahun?", "Bagaimana simpan Demand?", "Beza industri ringan dan sederhana?"] }
  };
  function t(k) { return (S[lang()] || S.zh)[k]; }

  var fab = document.createElement("button");
  fab.type = "button";
  fab.id = "tpg-ai-fab";
  fab.setAttribute("aria-label", t("open"));
  fab.setAttribute("aria-controls", "tpg-ai-panel");
  fab.setAttribute("aria-expanded", "false");
  fab.innerHTML = '<img src="/assets/logo-icon-gold.jpg" alt="" width="52" height="52"><span class="tpg-ai-fab-tag" aria-hidden="true">AI</span>';

  var panel = document.createElement("section");
  panel.id = "tpg-ai-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", t("title"));

  var history = [];
  var busy = false;

  function build() {
    panel.innerHTML = '<header class="tpg-ai-head"><img src="/assets/logo-icon-gold.jpg" alt="" width="30" height="30"><div><strong></strong><small></small></div>'
      + '<button type="button" class="tpg-ai-clear"></button><button type="button" class="tpg-ai-close" aria-label="">×</button></header>'
      + '<div class="tpg-ai-log" aria-live="polite"></div>'
      + '<div class="tpg-ai-chips"></div>'
      + '<form class="tpg-ai-form"><textarea rows="1" maxlength="300"></textarea><button type="submit"></button></form>';
    panel.querySelector("strong").textContent = t("title");
    panel.querySelector("small").textContent = t("sub");
    panel.querySelector(".tpg-ai-clear").textContent = t("clear");
    panel.querySelector(".tpg-ai-close").setAttribute("aria-label", t("close"));
    var ta = panel.querySelector("textarea");
    ta.placeholder = t("ph");
    panel.querySelector(".tpg-ai-form button").textContent = t("send");
    var chips = panel.querySelector(".tpg-ai-chips");
    t("chips").forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = c;
      b.addEventListener("click", function () { ask(c); });
      chips.appendChild(b);
    });
    addMsg("bot", t("hello"));
  }

  function addMsg(kind, text, meta) {
    var log = panel.querySelector(".tpg-ai-log");
    var d = document.createElement("div");
    d.className = "tpg-ai-msg tpg-ai-" + kind;
    d.textContent = text;
    if (meta) {
      var m = document.createElement("div");
      m.className = "tpg-ai-meta";
      m.textContent = meta;
      d.appendChild(m);
    }
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }

  function sourceLine(topics) {
    if (!topics || !topics.length) return "";
    var seen = {}, out = [];
    topics.forEach(function (x) {
      var s = typeof x === "string" ? x : (x.source || "");
      s = s.replace(/^工厂网站 /, "");
      if (s && !seen[s]) { seen[s] = 1; out.push(s); }
    });
    return out.length ? t("src") + out.slice(0, 3).join(" · ") : "";
  }

  function token() {
    try {
      var sb = window.TPG && window.TPG.sb;
      if (sb && sb.auth && sb.auth.getSession) return sb.auth.getSession().then(function (r) { return r && r.data && r.data.session && r.data.session.access_token; });
    } catch (e) {}
    return Promise.resolve(null);
  }

  function ask(q) {
    q = String(q || "").trim();
    if (!q || busy) return;
    busy = true;
    addMsg("user", q);
    var pending = addMsg("bot pending", t("thinking"));
    Promise.resolve().then(function () {
      return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, history: history.slice(-4), lang: lang(), demo: true }) });
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (res) {
      pending.remove();
      var d = res.d || {};
      if (!res.ok || !d.answer) { addMsg("bot error", d.message || t("err")); return; }
      // No source references on "not sure" answers or refusals.
      var noSrc = /^(refused|no_match|empty|commission_refused)$/.test(d.mode || "") || /^\s*(我不确定|I'm not sure|Saya tidak pasti|关于这一块，你可以直接询问中介|For this, you can ask the agent directly|Untuk perkara ini, anda boleh terus bertanya kepada ejen|佣金相关|I can't answer questions about commission|Saya tidak boleh menjawab soalan tentang komisen)/.test(String(d.answer));
      var meta = noSrc ? "" : sourceLine(d.topics);
      if (typeof d.remaining === "number") meta += (meta ? " · " : "") + t("left") + d.remaining;
      addMsg("bot", String(d.answer).replace(/\*\*/g, ""), meta);
      history.push({ role: "user", content: q });
      history.push({ role: "assistant", content: String(d.answer).slice(0, 600) });
    }).catch(function (e) {
      pending.remove();
      addMsg("bot error", e && e.login ? t("login") : t("err"));
    }).then(function () { busy = false; });
  }

  // Draggable button. No saved position means the original bottom-left CSS position.
  var POS_KEY = "tpg-ai-fab-position";
  var savedPos = null, curPos = null, drag = null, suppressClick = false;
  try {
    var stored = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if (stored && (stored.side === "left" || stored.side === "right") && typeof stored.y === "number" && isFinite(stored.y)) {
      savedPos = { side: stored.side, y: stored.y };
    }
  } catch (e) {}

  var safeProbe = document.createElement("div");
  safeProbe.id = "tpg-ai-safe";
  safeProbe.setAttribute("aria-hidden", "true");

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(v, Math.max(lo, hi))); }
  function geometry() {
    var cs = safeProbe.isConnected ? getComputedStyle(safeProbe) : null;
    function inset(k) { return cs ? (parseFloat(cs["padding" + k]) || 0) : 0; }
    var W = document.documentElement.clientWidth || window.innerWidth;
    var H = document.documentElement.clientHeight || window.innerHeight;
    var bannerEl = document.getElementById("tpg-test-banner");
    var bannerExtra = 0;
    if (bannerEl && !bannerEl.hidden) {
      var br = bannerEl.getBoundingClientRect();
      if (br.height) bannerExtra = Math.max(0, window.innerHeight - br.top) + 8;
    }
    var mobile = window.innerWidth <= 600;
    var safe = { top: inset("Top"), right: inset("Right"), bottom: inset("Bottom"), left: inset("Left") };
    var size = mobile ? 48 : 52;
    var side = mobile ? 10 : 12;
    return {
      W: W, H: H, mobile: mobile, safe: safe, size: size,
      minX: side + safe.left, maxX: W - size - side - safe.right,
      minY: 12 + safe.top, maxY: H - size - 14 - safe.bottom - bannerExtra, bannerExtra: bannerExtra
    };
  }
  function setBox(el, x, y) {
    el.style.left = Math.round(x) + "px";
    el.style.top = Math.round(y) + "px";
    el.style.right = "auto";
    el.style.bottom = "auto";
  }
  function savePos() {
    try { localStorage.setItem(POS_KEY, JSON.stringify(savedPos)); } catch (e) {}
  }
  function placePanel() {
    if (panel.hidden || !savedPos || !curPos) return;
    var g = geometry(), m = g.mobile ? 8 : 12, gap = 10;
    var left = m + g.safe.left, right = g.W - m - g.safe.right;
    var top = m + g.safe.top, bottom = g.H - m - g.safe.bottom - g.bannerExtra;
    var w = Math.min(g.mobile ? Infinity : 380, right - left);
    var desired = Math.min(g.mobile ? Math.min(g.H * 0.72, g.H - 150) : 600, bottom - top);
    desired = Math.max(0, desired);
    var above = curPos.y - gap - top;
    var below = bottom - (curPos.y + g.size + gap);
    var h = desired, y;
    if (above >= desired || (above >= below && above >= Math.min(desired, 320))) {
      h = Math.min(desired, above);
      y = curPos.y - gap - h;
    } else if (below >= desired || below >= Math.min(desired, 320)) {
      h = Math.min(desired, below);
      y = curPos.y + g.size + gap;
    } else {
      // Middle of a short screen: keep a usable panel fully inside the viewport.
      y = clamp(curPos.y + g.size - h, top, bottom - h);
    }
    var x = savedPos.side === "right" ? right - w : left;
    setBox(panel, x, clamp(y, top, bottom - h));
    panel.style.width = Math.round(w) + "px";
    panel.style.height = Math.round(h) + "px";
    panel.setAttribute("data-side", savedPos.side);
  }
  function renderPosition() {
    if (!savedPos || !safeProbe.isConnected) return;
    var g = geometry();
    var y = clamp(drag && drag.moved ? curPos.y : savedPos.y, g.minY, g.maxY);
    var x = drag && drag.moved ? clamp(curPos.x, g.minX, g.maxX) :
      (savedPos.side === "right" ? Math.max(g.minX, g.maxX) : g.minX);
    curPos = { x: x, y: y };
    setBox(fab, x, y);
    fab.setAttribute("data-side", savedPos.side);
    placePanel();
  }
  function moveDrag(e) {
    var dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    suppressClick = true;
    fab.classList.add("dragging");
    var g = geometry();
    curPos = {
      x: clamp(drag.x + dx, g.minX, Math.max(g.minX, g.maxX)),
      y: clamp(drag.y + dy, g.minY, Math.max(g.minY, g.maxY))
    };
    if (!savedPos) savedPos = { side: "left", y: curPos.y };
    savedPos.y = curPos.y;
    setBox(fab, curPos.x, curPos.y);
    placePanel();
  }
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.type === "pointerup") moveDrag(e);
    var moved = drag.moved;
    drag = null;
    fab.classList.remove("dragging");
    try { if (fab.hasPointerCapture(e.pointerId)) fab.releasePointerCapture(e.pointerId); } catch (err) {}
    if (moved && curPos) {
      var g = geometry();
      savedPos = {
        side: curPos.x + g.size / 2 < g.W / 2 ? "left" : "right",
        y: Math.round(clamp(curPos.y, g.minY, g.maxY))
      };
      savePos();
      renderPosition();
    }
  }
  fab.setAttribute("draggable", "false");
  fab.querySelector("img").setAttribute("draggable", "false");
  fab.addEventListener("dragstart", function (e) { e.preventDefault(); });
  fab.addEventListener("pointerdown", function (e) {
    if (!e.isPrimary) return;
    suppressClick = false;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var r = fab.getBoundingClientRect();
    drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: r.left, y: r.top, moved: false };
    try { fab.setPointerCapture(e.pointerId); } catch (err) {}
  });
  fab.addEventListener("pointermove", function (e) {
    if (drag && e.pointerId === drag.id) moveDrag(e);
  });
  fab.addEventListener("pointerup", endDrag);
  fab.addEventListener("pointercancel", endDrag);
  fab.addEventListener("lostpointercapture", endDrag);
  fab.addEventListener("contextmenu", function (e) { if (drag) e.preventDefault(); });

  function placeFab() {
    document.documentElement.style.setProperty("--tpg-ai-extra", geometry().bannerExtra + "px");
    fab.hidden = app.hidden;
    if (app.hidden && !panel.hidden) closePanel();
    renderPosition();
  }

  function openPanel() {
    if (!panel.childNodes.length) build();
    panel.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    fab.classList.add("open");
    renderPosition();
    var ta = panel.querySelector("textarea");
    if (window.innerWidth > 600) setTimeout(function () { ta.focus(); }, 50);
  }
  function closePanel() {
    panel.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    fab.classList.remove("open");
  }

  fab.addEventListener("click", function (e) {
    // A drag must not toggle the chat. Keyboard and assistive clicks have detail 0.
    if (suppressClick && e.detail !== 0) {
      suppressClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    suppressClick = false;
    if (panel.hidden) openPanel(); else closePanel();
  });
  panel.addEventListener("click", function (e) {
    if (e.target.closest(".tpg-ai-close")) closePanel();
    if (e.target.closest(".tpg-ai-clear")) { history = []; panel.querySelector(".tpg-ai-log").innerHTML = ""; addMsg("bot", t("hello")); }
  });
  panel.addEventListener("submit", function (e) {
    e.preventDefault();
    var ta = panel.querySelector("textarea");
    var q = ta.value; ta.value = ""; ta.style.height = "";
    ask(q);
  });
  panel.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && e.target.tagName === "TEXTAREA") { e.preventDefault(); panel.querySelector(".tpg-ai-form").requestSubmit(); }
    if (e.key === "Escape") closePanel();
  });
  panel.addEventListener("input", function (e) {
    if (e.target.tagName !== "TEXTAREA") return;
    e.target.style.height = "auto";
    e.target.style.height = Math.min(96, e.target.scrollHeight) + "px";
  });

  document.body.appendChild(safeProbe);
  document.body.appendChild(fab);
  document.body.appendChild(panel);
  new MutationObserver(placeFab).observe(app, { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(function () { placeFab(); }).observe(document.body, { childList: true });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#tpg-test-banner")) setTimeout(placeFab, 0); }, true);
  window.addEventListener("resize", placeFab);
  window.addEventListener("orientationchange", function () { placeFab(); setTimeout(placeFab, 250); });
  window.addEventListener("storage", function (e) {
    if (e.key !== POS_KEY || !e.newValue || drag) return;
    try {
      var v = JSON.parse(e.newValue);
      if (v && (v.side === "left" || v.side === "right") && typeof v.y === "number" && isFinite(v.y)) {
        savedPos = { side: v.side, y: v.y };
        renderPosition();
      }
    } catch (err) {}
  });
  document.addEventListener("tpg-langchange", function () {
    fab.setAttribute("aria-label", t("open"));
    if (panel.childNodes.length && !history.length) { panel.innerHTML = ""; build(); }
  });
  placeFab();
})();
