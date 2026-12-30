/* TPG AI assistant (prototype, test site only). Floating TPG-logo button at bottom-left opens a chat panel.
   Talks to the separate Worker tpg-portal-ai. Sends the Supabase session token; the demo site sends demo:true instead. */
(function () {
  "use strict";
  var API = "https://tpg-portal-ai.ctchong-industrial.workers.dev/api/ask";
  var app = document.getElementById("app");
  if (!app || document.getElementById("tpg-ai-fab")) return;

  function lang() {
    var l = (document.documentElement.lang || "").toLowerCase();
    if (l.indexOf("zh") === 0) return "zh";
    if (l.indexOf("ms") === 0) return "ms";
    return "en";
  }
  var S = {
    zh: { title: "AI 助手", sub: "测试版 · 只根据门户知识库、计算器规则和工厂网站资料回答", ph: "输入问题，例如：租约印花税怎么算？", send: "发送", open: "打开 AI 助手", close: "关闭", clear: "清除",
      hello: "你好！我可以回答印花税、律师费、柔佛外资费用、DSR、RPGT、工厂网站常见问题和门户用法。资料以外的问题，我会说「我不确定，请问 CT / 律师」。",
      thinking: "正在回答…", err: "AI 助手暂时无法使用，请稍后再试。", src: "参考：", left: "今天还可问 ", chips: ["月租 RM5,000 租 2 年，印花税多少？", "怎么保存 Demand？", "轻工业和中型工业有什么分别？"] },
    en: { title: "AI Assistant", sub: "Test version · answers only from the portal knowledge base, calculator rules and factory website", ph: "Ask a question, e.g. How is tenancy stamp duty calculated?", send: "Send", open: "Open AI assistant", close: "Close", clear: "Clear",
      hello: "Hi! I can answer about stamp duty, legal fees, Johor foreign-buyer fees, DSR, RPGT, factory website FAQs and how to use the portal. If something is not covered, I will say so.",
      thinking: "Answering…", err: "The AI assistant is temporarily unavailable. Please try again later.", src: "Source: ", left: "Questions left today: ", chips: ["Stamp duty for RM5,000 rent, 2 years?", "How do I save a demand?", "Difference between light and medium industry?"] },
    ms: { title: "Pembantu AI", sub: "Versi ujian · menjawab hanya daripada pangkalan pengetahuan portal, peraturan kalkulator dan laman web kilang", ph: "Taip soalan…", send: "Hantar", open: "Buka pembantu AI", close: "Tutup", clear: "Padam",
      hello: "Hai! Saya boleh menjawab tentang duti setem, yuran guaman, yuran pembeli asing Johor, DSR, RPGT, FAQ laman web kilang dan cara guna portal.",
      thinking: "Sedang menjawab…", err: "Pembantu AI tidak dapat digunakan buat sementara. Sila cuba lagi.", src: "Sumber: ", left: "Baki soalan hari ini: ", chips: ["Duti setem sewa RM5,000, 2 tahun?", "Bagaimana simpan Demand?", "Beza industri ringan dan sederhana?"] }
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
      s = s.replace(/^工厂网站 /, "").replace(/^门户/, "门户");
      if (s && !seen[s]) { seen[s] = 1; out.push(s); }
    });
    return out.length ? t("src") + out.slice(0, 3).join(" · ") : "";
  }

  function isDemo() {
    return !!(window.TPG_TEST || (window.TPG_CONFIG && window.TPG_CONFIG.url === "https://demo.invalid"));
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
    var demo = isDemo();
    (demo ? Promise.resolve(null) : token()).then(function (tok) {
      var headers = { "Content-Type": "application/json" };
      if (tok && !demo) headers.Authorization = "Bearer " + tok;
      return new Promise(function (resolve, reject) {
        var x = new XMLHttpRequest();
        x.open("POST", API, true);
        x.timeout = 45000;
        Object.keys(headers).forEach(function (k) { x.setRequestHeader(k, headers[k]); });
        x.onload = function () {
          var d;
          try { d = JSON.parse(x.responseText); } catch (e) { d = {}; }
          resolve({ ok: x.status >= 200 && x.status < 300, json: function () { return Promise.resolve(d); } });
        };
        x.onerror = function () { reject(new Error("network")); };
        x.ontimeout = function () { reject(new Error("timeout")); };
        x.send(JSON.stringify({ question: q, history: history.slice(-4), lang: lang(), demo: demo }));
      });
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (res) {
      pending.remove();
      var d = res.d || {};
      if (!res.ok || !d.answer) { addMsg("bot error", d.message || t("err")); return; }
      var meta = sourceLine(d.topics);
      if (typeof d.remaining === "number") meta += (meta ? " · " : "") + t("left") + d.remaining;
      addMsg("bot", d.answer, meta);
      history.push({ role: "user", content: q });
      history.push({ role: "assistant", content: String(d.answer).slice(0, 600) });
    }).catch(function (e) {
      pending.remove();
      addMsg("bot error", t("err") + " [" + (e && e.message) + "]");
    }).then(function () { busy = false; });
  }

  function placeFab() {
    // Keep clear of the test-site banner (bottom-left) and the phone safe area.
    var banner = document.getElementById("tpg-test-banner");
    var extra = 0;
    if (banner && !banner.hidden) {
      var r = banner.getBoundingClientRect();
      if (r.height && r.left < 80) extra = Math.max(0, window.innerHeight - r.top) + 8;
    }
    document.documentElement.style.setProperty("--tpg-ai-extra", extra + "px");
    fab.hidden = app.hidden;
    if (app.hidden && !panel.hidden) closePanel();
  }

  function openPanel() {
    if (!panel.childNodes.length) build();
    panel.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    fab.classList.add("open");
    var ta = panel.querySelector("textarea");
    if (window.innerWidth > 600) setTimeout(function () { ta.focus(); }, 50);
  }
  function closePanel() {
    panel.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    fab.classList.remove("open");
  }

  fab.addEventListener("click", function () { if (panel.hidden) openPanel(); else closePanel(); });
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

  document.body.appendChild(fab);
  document.body.appendChild(panel);
  new MutationObserver(placeFab).observe(app, { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(function () { placeFab(); }).observe(document.body, { childList: true, attributes: true, subtree: false });
  window.addEventListener("resize", placeFab);
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#tpg-test-banner")) setTimeout(placeFab, 0); }, true);
  document.addEventListener("tpg-langchange", function () {
    fab.setAttribute("aria-label", t("open"));
    if (panel.childNodes.length && !history.length) { panel.innerHTML = ""; build(); }
  });
  placeFab();
})();
