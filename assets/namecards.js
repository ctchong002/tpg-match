/* TPG private name cards (Tools > 我的资料). Each agent sees only their own cards (database RLS).
   OCR runs in the browser with self-hosted Tesseract.js, loaded only when a card photo is read. */
(function () {
  "use strict";
  var TPG = window.TPG, home = document.getElementById("pane-tools");
  if (!TPG || !home) return;
  var V = "namecards-20270101";
  function zh() { return /^zh/i.test(document.documentElement.lang || ""); }
  function T(z, e) { return zh() ? z : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  var CATS = [["buyer","买家","Buyer"],["tenant","租客","Tenant"],["landlord","房东","Landlord"],["developer","发展商","Developer"],["banker","银行","Banker"],["lawyer","律师","Lawyer"],["agent","中介","Agent"],["other","其他","Other"]];
  var FU = [["none","未设定","Not set"],["todo","待跟进","To follow up"],["waiting","等待回复","Waiting for reply"],["done","已完成","Done"]];
  function lab(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return T(list[i][1], list[i][2]); return k || ""; }

  var page = document.createElement("div");
  page.id = "pane-namecards"; page.className = "pane scroll tpg-tools"; page.hidden = true;
  home.after(page);

  var cards = [], loaded = false, loading = null, q = "", fCat = "", fFu = "", editing = null, draft = null, busy = false, msg = "", msgErr = false;
  var photoUrls = {};

  // ---------- Tools page card ----------
  function decorate() {
    var wrap = home.querySelector(".tpg-tools-wrap");
    if (!wrap || wrap.querySelector("[data-nc-section]")) return;
    var h = document.createElement("h3"); h.className = "tpg-section-title"; h.setAttribute("data-nc-section", "");
    h.textContent = T("我的资料", "My Records");
    var g = document.createElement("div"); g.className = "tpg-tool-grid tpg-grid-two"; g.setAttribute("data-nc-grid", "");
    g.innerHTML = '<button type="button" class="tpg-tool-card" data-nc-open><svg class="tpg-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 9h4M14 12h4M14 15h3"/></svg><span><strong>'
      + esc(T("私人名片", "Private Name Cards")) + '</strong>' + (zh() ? '<small class="tpg-tool-accent">Private Name Cards</small>' : '')
      + '<small>' + esc(T("拍名片自动识别，记录分类、备注和跟进。只有你自己看得到。", "Photograph a card to read it, then keep category, remarks and follow-ups. Only you can see them.")) + '</small></span></button>';
    wrap.append(h, g);
  }
  home.addEventListener("click", function (e) { if (e.target.closest("[data-nc-open]")) open(); });
  new MutationObserver(decorate).observe(home, { childList: true, subtree: true });
  document.addEventListener("tpg-langchange", function () { setTimeout(function () { decorate(); if (!page.hidden) render(); }, 0); });
  decorate();

  function open() {
    home.hidden = true; page.hidden = false;
    document.querySelectorAll(".pane").forEach(function (p) { if (p !== page) p.hidden = true; });
    editing = null; render();
    load().then(render);
    page.scrollTop = 0;
  }
  function back() { page.hidden = true; home.hidden = false; }
  // Leaving through the top navigation or the Tools button closes this page.
  document.addEventListener("click", function (e) {
    if (page.hidden) return;
    if (e.target.closest && (e.target.closest("#tabs") || e.target.closest("#tools-btn") || e.target.closest(".inbox-btn"))) page.hidden = true;
  }, true);
  new MutationObserver(function () { if (document.getElementById("app").hidden) page.hidden = true; }).observe(document.getElementById("app"), { attributes: true, attributeFilter: ["hidden"] });

  var pdfBusy = false, pdfPromise = null, pdfUrl = null, pdfName = "", pdfTimer = null;

  // ---------- data ----------
  function sb() { return TPG.sb; }
  function load(force) {
    if (loaded && !force) return Promise.resolve();
    if (loading) return loading;
    loading = sb().from("name_cards").select("*").order("updated_at", { ascending: false }).limit(5000).then(function (r) {
      loading = null;
      if (r.error) { msg = T("读取名片失败，请稍后再试。", "Could not load your cards. Please try again later."); msgErr = true; return; }
      cards = r.data || []; loaded = true;
    }, function () { loading = null; msg = T("读取名片失败，请稍后再试。", "Could not load your cards. Please try again later."); msgErr = true; });
    return loading;
  }
  function uid() {
    return sb().auth.getSession().then(function (r) { return r && r.data && r.data.session && r.data.session.user ? r.data.session.user.id : null; });
  }

  // ---------- phone ----------
  function normPhone(s) {
    s = String(s || "").trim();
    var plus = /^\+/.test(s) || /^00/.test(s);
    var d = s.replace(/\D/g, "");
    if (d.indexOf("00") === 0) d = d.slice(2);
    if (!plus && d.charAt(0) === "0") d = "60" + d.slice(1);
    return d;
  }
  function phoneOk(d) { return /^[1-9][0-9]{7,14}$/.test(d); }
  function splitPhones(s) { return String(s || "").split(/[,，;；\/\n]+/).map(function (x) { return x.trim(); }).filter(Boolean); }

  // ---------- OCR ----------
  var tessPromise = null, workerPromise = null;
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("load " + src)); }; document.head.appendChild(s); }); }
  function simdOk() {
    try { return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])); } catch (e) { return false; }
  }
  function getWorker(onProgress) {
    if (workerPromise) return workerPromise;
    if (!tessPromise) tessPromise = window.Tesseract ? Promise.resolve() : loadScript("/vendor/tesseract/tesseract.min.js?v=" + V);
    workerPromise = tessPromise.then(function () {
      var core = simdOk() ? "tesseract-core-simd-lstm.js" : "tesseract-core-lstm.js";
      return window.Tesseract.createWorker(["chi_sim", "eng", "msa"], 1, {
        workerPath: "/vendor/tesseract/worker.min.js?v=" + V,
        corePath: "/vendor/tesseract/" + core,
        langPath: "/vendor/tesseract/lang",
        workerBlobURL: false,
        logger: onProgress || function () {}
      });
    }).catch(function (e) { workerPromise = null; tessPromise = null; throw e; });
    return workerPromise;
  }
  function prepImage(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth, h = img.naturalHeight;
        function draw(max) {
          var s = Math.min(1, max / Math.max(w, h));
          var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
          var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          return c;
        }
        res({ ocr: draw(1800), store: draw(1000) });
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("image")); };
      img.src = url;
    });
  }
  function compressJpeg(canvas) {
    var c = canvas, qv = 0.82;
    return new Promise(function (res) {
      (function step() {
        c.toBlob(function (b) {
          if (!b) return res(null);
          if (b.size <= 200 * 1024 || (qv <= 0.4 && Math.max(c.width, c.height) <= 500)) return res(b);
          if (qv > 0.4) { qv -= 0.12; return step(); }
          var n = document.createElement("canvas"); n.width = Math.round(c.width * 0.8); n.height = Math.round(c.height * 0.8);
          n.getContext("2d").drawImage(c, 0, 0, n.width, n.height); c = n; qv = 0.7; step();
        }, "image/jpeg", qv);
      })();
    });
  }

  var TITLE_RE = /(director|manager|executive|officer|founder|chairman|ceo|coo|cfo|president|partner|consultant|negotiator|advisor|adviser|engineer|sales|marketing|proprietor|head of|lead|agent|REN\s*\d|董事|经理|經理|总监|總監|主管|创办人|創辦人|顾问|顧問|执行|執行|总裁|總裁|合伙人|合夥|销售|業務|营业|Pengarah|Pengurus|Perunding|Pengerusi|Eksekutif)/i;
  var CO_RE = /(sdn\.?\s*bhd|\bbhd\b|berhad|\bplt\b|\bllp\b|\bltd\b|\blimited\b|\benterprise\b|\btrading\b|\bgroup\b|\brealty\b|\bproperties\b|\bproperty\s+(sdn|bhd|group)|\bholdings\b|\bco\.(\s|$)|\bcompany\b|\bcorporation\b|\binc\b|\bresources\b|\bdevelopment\b|有限公司|企业|企業|集团|集團|公司)/i;
  var ADDR_RE = /(jalan|\bjln\b|lorong|persiaran|taman|\bno\.?\s*\d|\d+\s*,|street|\bst\b|road|avenue|floor|tingkat|tingkat|lot\b|bandar|kuala|johor|selangor|pulau|penang|singapore|malaysia|\b\d{5}\b|路|街|楼|樓|号|號|taman)/i;
  var PHONE_RE = /(\+?\d[\d\s\-().]{6,}\d)/g;
  var EMAIL_RE = /[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i;
  var WEB_RE = /((https?:\/\/)?(www\.)[A-Z0-9\-]+\.[A-Z]{2,}(\.[A-Z]{2,})?(\/[^\s]*)?)|((https?:\/\/)[^\s]+)/i;
  var LABEL_PHONE_RE = /^[\s(]*(tel|t|m|h|hp|mob|mobile|phone|office|fax|f|o|手机|电话|電話|手提|传真|傳真|bimbit|pejabat)\b[\s.:：)\/]*/i;

  function parseCard(text) {
    var lines = String(text || "").split(/\r?\n/).map(function (l) { return l.replace(/[|]/g, " ").replace(/\s+/g, " ").trim(); }).filter(function (l) { return l.replace(/[^A-Za-z0-9\u4e00-\u9fff]/g, "").length >= 2; });
    var out = { full_name: "", company: "", title: "", phones: [], email: "", address: "", website: "" };
    var used = {};
    lines.forEach(function (l, i) {
      var em = l.match(EMAIL_RE);
      if (em && !out.email) { out.email = em[0].toLowerCase(); }
      var wo = l.replace(EMAIL_RE, " ");
      var wb = wo.match(WEB_RE);
      if (wb && !out.website && !/^(e|email|e-mail)$/i.test(wb[0])) { out.website = wb[0].replace(/[.,;]$/, ""); }
      if (em || wb) { if (!/[\u4e00-\u9fff]/.test(l.replace(EMAIL_RE, "").replace(WEB_RE, "")) && !/[A-Za-z]{3,}/.test(l.replace(EMAIL_RE, "").replace(new RegExp(WEB_RE.source, "ig"), "").replace(LABEL_PHONE_RE, ""))) used[i] = true; }
      var isFax = /fax|传真|傳真|\bf\s*[:.]/i.test(l);
      var m, re = new RegExp(PHONE_RE.source, "g");
      var foundPhone = false;
      while ((m = re.exec(l))) {
        var d = m[0].replace(/\D/g, "");
        if (d.length < 8 || d.length > 15) continue;
        if (/^\d{5}$/.test(d)) continue;
        foundPhone = true;
        if (isFax) {
          var fi = l.search(/fax|传真|傳真|\bf\s*[:.]/i);
          if (m.index > fi) continue;
          var before = l.slice(0, fi);
          if (before.indexOf(m[0]) < 0) continue;
        }
        var n = normPhone(m[0]);
        if (phoneOk(n) && out.phones.indexOf(n) < 0 && out.phones.length < 6) out.phones.push(n);
      }
      if (foundPhone && !/[A-Za-z\u4e00-\u9fff]{4,}/.test(l.replace(LABEL_PHONE_RE, "").replace(/[\d\s\-()+.:：\/]/g, " ").replace(/\b(tel|fax|hp|mobile|phone|h\/p|m|h|t|f)\b/ig, ""))) used[i] = true;
      if (foundPhone) used[i] = true;
    });
    var rest = lines.map(function (l, i) { return { l: l, i: i }; }).filter(function (x) { return !used[x.i] && !EMAIL_RE.test(x.l) && !WEB_RE.test(x.l); });
    var addr = [];
    rest = rest.filter(function (x) {
      if (ADDR_RE.test(x.l) && (/\d/.test(x.l) || /jalan|jln|lorong|persiaran|taman|路|街/i.test(x.l))) { addr.push(x.l); return false; }
      return true;
    });
    // continuation lines after an address line (e.g. postcode + city) are kept in address if they look like address parts
    out.address = addr.join(", ");
    var co = rest.filter(function (x) { return CO_RE.test(x.l); });
    if (co.length) { out.company = co[0].l; rest = rest.filter(function (x) { return x !== co[0]; }); }
    var ti = rest.filter(function (x) { return TITLE_RE.test(x.l) && x.l.length <= 60; });
    if (ti.length) { out.title = ti[0].l; rest = rest.filter(function (x) { return x !== ti[0]; }); }
    var nm = rest.filter(function (x) { return x.l.length <= 40 && !/\d/.test(x.l) && x.l.replace(/[^A-Za-z\u4e00-\u9fff]/g, "").length >= 3 && !TITLE_RE.test(x.l); });
    if (nm.length) {
      // prefer a line with Latin capitals or CJK near the top
      out.full_name = nm[0].l;
      if (!out.company) { var c2 = nm.filter(function (x) { return x !== nm[0]; }); if (c2.length && !out.title) out.company = ""; }
    }
    return out;
  }

  // ---------- render ----------
  function fmtDate(d) { return d ? String(d).slice(0, 10) : ""; }
  function matches(c) {
    if (fCat && c.category !== fCat) return false;
    if (fFu && (c.follow_up_status || "none") !== fFu) return false;
    if (!q) return true;
    var hay = [c.full_name, c.company, c.title, (c.phones || []).join(" "), c.email, c.address, c.website, c.remark, (c.tags || []).join(" "), lab(CATS, c.category)].join(" ").toLowerCase();
    var qd = q.replace(/\D/g, "");
    if (qd.length >= 3 && (c.phones || []).join(" ").indexOf(qd) >= 0) return true;
    return q.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function opts(list, cur, all) {
    return (all ? '<option value="">' + esc(all) + '</option>' : '') + list.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? " selected" : "") + '>' + esc(T(x[1], x[2])) + '</option>'; }).join("");
  }
  function render() {
    if (editing) return renderForm();
    var list = cards.filter(matches);
    var h = '<div class="tpg-tools-wrap tpg-nc">'
      + '<div class="tpg-dialog-head"><h2>' + esc(T("私人名片", "Private Name Cards")) + '</h2><button type="button" class="tpg-secondary" data-nc-back>' + esc(T("返回工具", "Back to Tools")) + '</button></div>'
      + '<p class="tpg-tool-sub">' + esc(T("只有你自己看得到这些名片，其他经纪人和管理员都看不到。", "Only you can see these cards. Other agents and admins cannot.")) + '</p>'
      + '<div class="tpg-nc-actions"><button type="button" class="tpg-nc-primary" data-nc-camera>' + esc(T("拍名片", "Take Photo")) + '</button>'
      + '<button type="button" class="tpg-secondary" data-nc-upload>' + esc(T("上传照片", "Upload Photo")) + '</button>'
      + '<button type="button" class="tpg-secondary" data-nc-manual>' + esc(T("手动输入", "Enter Manually")) + '</button></div>'
      + '<input type="file" accept="image/*" capture="environment" data-nc-file-camera hidden>'
      + '<input type="file" accept="image/*" data-nc-file-upload hidden>'
      + '<p class="tpg-nc-status" data-nc-status role="status"' + (msgErr ? ' data-err' : '') + '>' + esc(msg) + '</p>'
      + '<div class="tpg-nc-filters"><input type="search" data-nc-q placeholder="' + esc(T("搜索姓名、公司、电话、备注、标签", "Search name, company, phone, remark, tag")) + '" value="' + esc(q) + '">'
      + '<select data-nc-fcat aria-label="' + esc(T("分类", "Category")) + '">' + opts(CATS, fCat, T("全部分类", "All categories")) + '</select>'
      + '<select data-nc-ffu aria-label="' + esc(T("跟进", "Follow-up")) + '">' + opts(FU, fFu, T("全部跟进", "All follow-ups")) + '</select></div>'
      + '<p class="tpg-tool-note">' + esc(T("共 ", "Total ")) + cards.length + esc(T(" 张", " cards")) + (list.length !== cards.length ? esc(T("，显示 ", ", showing ")) + list.length : "") + '</p>'
      + '<div class="tpg-nc-list">' + (list.length ? list.map(cardHtml).join("") : '<p class="tpg-tool-sub">' + esc(loaded ? T("还没有名片。", "No cards yet.") : T("读取中…", "Loading…")) + '</p>') + '</div>'
      + '<div class="tpg-nc-export"><h3 class="tpg-section-title">' + esc(T("导出", "Export")) + '</h3><div class="tpg-nc-actions">'
      + '<button type="button" class="tpg-secondary" data-nc-csv>' + esc(T("导出 CSV", "Export CSV")) + '</button>'
      + '<button type="button" class="tpg-secondary" data-nc-xlsx>' + esc(T("导出 Excel", "Export Excel")) + '</button>'
      + '<button type="button" class="tpg-secondary" data-nc-pdf' + (pdfBusy ? ' disabled' : '') + '>' + esc(T("导出 PDF", "Export PDF")) + '</button></div>'
      + (pdfUrl ? '<p class="tpg-nc-pdf-save"><a class="tpg-secondary" data-nc-pdf-save href="' + esc(pdfUrl) + '" download="' + esc(pdfName) + '">' + esc(T("再次保存 PDF", "Save PDF again")) + '</a></p>' : '')
      + '<p class="tpg-tool-note">' + esc(T("导出后可上传到你自己的 Google Drive", "After exporting, you can upload the file to your own Google Drive")) + esc(T("，用 Google Sheets 打开即可。", " and open it with Google Sheets.")) + '</p></div>'
      + '</div>';
    page.innerHTML = h;
  }
  function cardHtml(c) {
    var fu = c.follow_up_status && c.follow_up_status !== "none" ? lab(FU, c.follow_up_status) + (c.follow_up_date ? " · " + fmtDate(c.follow_up_date) : "") : (c.follow_up_date ? fmtDate(c.follow_up_date) : "");
    return '<div class="tpg-nc-card" data-nc-id="' + esc(c.id) + '"><div class="tpg-nc-main"><strong>' + esc(c.full_name || c.company || (c.phones || [])[0] || "") + '</strong>'
      + (c.title || c.company ? '<small>' + esc([c.title, c.full_name ? c.company : ""].filter(Boolean).join(" · ")) + '</small>' : '')
      + ((c.phones || []).length ? '<small>' + (c.phones || []).map(function (p) { return '<a href="tel:+' + esc(p) + '">+' + esc(p) + '</a>'; }).join(" · ") + (c.email ? ' · <a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>' : '') + '</small>' : (c.email ? '<small><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></small>' : ''))
      + '<small><span class="tpg-nc-tag">' + esc(lab(CATS, c.category)) + '</span>' + (fu ? ' <span class="tpg-nc-fu">' + esc(fu) + '</span>' : '') + (c.tags || []).map(function (t) { return ' <span class="tpg-nc-tag tpg-nc-tag2">#' + esc(t) + '</span>'; }).join("") + '</small>'
      + (c.remark ? '<small class="tpg-nc-remark">' + esc(c.remark) + '</small>' : '')
      + '</div><div class="tpg-nc-btns"><button type="button" class="tpg-secondary" data-nc-edit="' + esc(c.id) + '">' + esc(T("编辑", "Edit")) + '</button>'
      + '<button type="button" class="tpg-secondary tpg-nc-del" data-nc-del="' + esc(c.id) + '">' + esc(T("删除", "Delete")) + '</button></div></div>';
  }
  function fld(k, label, val, attrs) {
    return '<label class="tpg-nc-f"><span>' + esc(label) + '</span><input data-nc-k="' + k + '" value="' + esc(val) + '" ' + (attrs || "") + '></label>';
  }
  function renderForm() {
    var d = draft;
    var h = '<div class="tpg-tools-wrap tpg-nc">'
      + '<div class="tpg-dialog-head"><h2>' + esc(d.id ? T("编辑名片", "Edit Card") : T("新名片", "New Card")) + '</h2><button type="button" class="tpg-secondary" data-nc-cancel>' + esc(T("取消", "Cancel")) + '</button></div>'
      + (d.preview ? '<img class="tpg-nc-preview" alt="" src="' + esc(d.preview) + '">' : '')
      + (d.ocrNote ? '<p class="tpg-tool-note">' + esc(d.ocrNote) + '</p>' : '')
      + '<p class="tpg-tool-note">' + esc(T("请检查并修改后再保存。", "Please check and edit before saving.")) + '</p>'
      + '<div class="tpg-nc-form">'
      + fld("full_name", T("姓名", "Name"), d.full_name, 'maxlength="200" autocomplete="off"')
      + fld("company", T("公司", "Company"), d.company, 'maxlength="200" autocomplete="off"')
      + fld("title", T("职位", "Title"), d.title, 'maxlength="200" autocomplete="off"')
      + fld("phones", T("电话（国家码+号码，只填数字，多个用逗号分开）", "Phones (country code + number, digits only, separate with commas)"), d.phones, 'inputmode="tel" autocomplete="off"')
      + fld("email", T("电邮", "Email"), d.email, 'inputmode="email" maxlength="200" autocomplete="off"')
      + fld("website", T("网站", "Website"), d.website, 'maxlength="300" autocomplete="off"')
      + '<label class="tpg-nc-f tpg-nc-wide"><span>' + esc(T("地址", "Address")) + '</span><textarea data-nc-k="address" rows="2" maxlength="500">' + esc(d.address) + '</textarea></label>'
      + '<label class="tpg-nc-f"><span>' + esc(T("分类", "Category")) + '</span><select data-nc-k="category">' + opts(CATS, d.category) + '</select></label>'
      + '<label class="tpg-nc-f"><span>' + esc(T("跟进状态", "Follow-up status")) + '</span><select data-nc-k="follow_up_status">' + opts(FU, d.follow_up_status) + '</select></label>'
      + '<label class="tpg-nc-f"><span>' + esc(T("跟进日期", "Follow-up date")) + '</span><input type="date" data-nc-k="follow_up_date" value="' + esc(d.follow_up_date || "") + '"></label>'
      + fld("tags", T("标签（用逗号分开）", "Tags (separate with commas)"), d.tags, 'maxlength="400" autocomplete="off"')
      + '<label class="tpg-nc-f tpg-nc-wide"><span>' + esc(T("备注", "Remark")) + '</span><textarea data-nc-k="remark" rows="3" maxlength="4000">' + esc(d.remark) + '</textarea></label>'
      + '</div>'
      + (d.ocr_text ? '<details class="tpg-nc-ocr"><summary>' + esc(T("识别出的原文", "Recognised text")) + '</summary><pre>' + esc(d.ocr_text) + '</pre></details>' : '')
      + '<div class="tpg-nc-photo">' + photoHtml(d) + '</div>'
      + '<p class="tpg-nc-status" data-nc-status role="status"' + (msgErr ? ' data-err' : '') + '>' + esc(msg) + '</p>'
      + '<div class="tpg-nc-actions"><button type="button" class="tpg-nc-primary" data-nc-save' + (busy ? " disabled" : "") + '>' + esc(T("保存", "Save")) + '</button>'
      + '<button type="button" class="tpg-secondary" data-nc-cancel>' + esc(T("取消", "Cancel")) + '</button></div></div>';
    page.innerHTML = h;
    if (d.photo_path && !d.preview && !d.removePhoto) showStoredPhoto(d);
  }
  function photoHtml(d) {
    if (d.newPhoto) return '<label class="tpg-nc-check"><input type="checkbox" data-nc-keep> ' + esc(T("保存名片照片（只有你看得到）", "Keep the card photo (only you can see it)")) + '</label>';
    if (d.photo_path && !d.removePhoto) return '<img class="tpg-nc-preview" data-nc-stored alt="" hidden><button type="button" class="tpg-secondary" data-nc-rmphoto>' + esc(T("删除已保存的照片", "Delete saved photo")) + '</button>';
    if (d.photo_path && d.removePhoto) return '<p class="tpg-tool-note">' + esc(T("保存后会删除已保存的照片。", "The saved photo will be deleted when you save.")) + '</p>';
    return "";
  }
  function showStoredPhoto(d) {
    var img = page.querySelector("[data-nc-stored]"); if (!img) return;
    var set = function (u) { if (u && editing) { img.src = u; img.hidden = false; } };
    if (photoUrls[d.photo_path]) return set(photoUrls[d.photo_path]);
    if (window.TPG_TEST) return;
    sb().storage.from("name-cards").createSignedUrl(d.photo_path, 300).then(function (r) { if (r && r.data && r.data.signedUrl) { photoUrls[d.photo_path] = r.data.signedUrl; set(r.data.signedUrl); } });
  }

  function startNew(pre) {
    draft = Object.assign({ id: null, full_name: "", company: "", title: "", phones: "", email: "", address: "", website: "", category: "other", remark: "", follow_up_status: "none", follow_up_date: "", tags: "", ocr_text: "", photo_path: null }, pre || {});
    editing = true; msg = ""; msgErr = false; render();
  }
  function editCard(id) {
    var c = cards.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    draft = { id: c.id, full_name: c.full_name || "", company: c.company || "", title: c.title || "", phones: (c.phones || []).join(", "), email: c.email || "", address: c.address || "", website: c.website || "",
      category: c.category || "other", remark: c.remark || "", follow_up_status: c.follow_up_status || "none", follow_up_date: fmtDate(c.follow_up_date), tags: (c.tags || []).join(", "), ocr_text: c.ocr_text || "", photo_path: c.photo_path || null };
    editing = true; msg = ""; msgErr = false; render();
  }
  function readForm() {
    page.querySelectorAll("[data-nc-k]").forEach(function (el) { draft[el.getAttribute("data-nc-k")] = el.value; });
    var keep = page.querySelector("[data-nc-keep]"); if (keep) draft.keepPhoto = keep.checked;
  }

  function onFile(file) {
    if (!file) return;
    msg = T("正在识别名片…第一次使用需要下载识别资料，请稍等。", "Reading the card… The first use downloads the recognition data, please wait."); msgErr = false;
    render();
    var status = function (t) { var s = page.querySelector("[data-nc-status]"); if (s && !editing) s.textContent = t; };
    var prepped;
    prepImage(file).then(function (p) {
      prepped = p;
      return getWorker(function (m) { if (m && m.status === "recognizing text") status(T("正在识别名片… ", "Reading the card… ") + Math.round((m.progress || 0) * 100) + "%"); });
    }).then(function (w) {
      return w.recognize(prepped.ocr);
    }).then(function (res) {
      var text = (res && res.data && res.data.text) || "";
      var p = parseCard(text);
      return compressJpeg(prepped.store).then(function (blob) {
        startNew({ full_name: p.full_name, company: p.company, title: p.title, phones: p.phones.join(", "), email: p.email, address: p.address, website: p.website, ocr_text: text.slice(0, 8000) });
        draft.newPhoto = blob; draft.keepPhoto = false;
        draft.preview = prepped.store.toDataURL("image/jpeg", 0.7);
        draft.ocrNote = text.trim() ? T("已自动识别，请核对。", "Read automatically. Please check the details.") : T("没有识别出文字，请手动输入。", "No text was recognised. Please enter the details manually.");
        render();
      });
    }).catch(function (e) {
      console.error("TPG name card OCR:", e);
      startNew({});
      draft.ocrNote = T("识别失败，请手动输入。", "Recognition failed. Please enter the details manually.");
      render();
    });
  }

  function save() {
    if (busy) return;
    readForm();
    var phones = splitPhones(draft.phones).map(normPhone);
    var bad = phones.filter(function (p) { return !phoneOk(p); });
    if (bad.length) { msg = T("电话只能是数字并带国家码，例如 60123456789。", "Phones must be digits only with the country code, e.g. 60123456789."); msgErr = true; render(); return; }
    var tags = String(draft.tags || "").split(/[,，;；]+/).map(function (t) { return t.trim().slice(0, 40); }).filter(Boolean).slice(0, 20);
    var row = { full_name: draft.full_name.trim().slice(0, 200), company: draft.company.trim().slice(0, 200), title: draft.title.trim().slice(0, 200), phones: phones.slice(0, 6),
      email: draft.email.trim().slice(0, 200), address: draft.address.trim().slice(0, 500), website: draft.website.trim().slice(0, 300), category: draft.category || "other",
      remark: draft.remark.slice(0, 4000), follow_up_status: draft.follow_up_status || "none", follow_up_date: draft.follow_up_date || null, tags: tags, ocr_text: (draft.ocr_text || "").slice(0, 8000) };
    if (!row.full_name && !row.company && !row.phones.length) { msg = T("请至少填写姓名、公司或电话。", "Enter at least a name, company or phone."); msgErr = true; render(); return; }
    busy = true; msg = T("保存中…", "Saving…"); msgErr = false; render();
    var id = draft.id || (window.crypto && crypto.randomUUID ? crypto.randomUUID() : uuid4());
    var oldPhoto = draft.photo_path;
    uid().then(function (u) {
      if (!u) throw new Error("no session");
      var wantPhoto = draft.newPhoto && draft.keepPhoto;
      var path = u + "/" + id + ".jpg";
      var up = wantPhoto ? sb().storage.from("name-cards").upload(path, draft.newPhoto, { contentType: "image/jpeg", upsert: true }).then(function (r) {
        if (r.error) { row.photo_path = oldPhoto || null; draft.photoFailed = true; } else row.photo_path = path;
      }) : Promise.resolve().then(function () {
        if (draft.removePhoto && oldPhoto) return sb().storage.from("name-cards").remove([oldPhoto]).then(function () { row.photo_path = null; });
        row.photo_path = oldPhoto || null;
      });
      return up.then(function () {
        if (draft.id) return sb().from("name_cards").update(row).eq("id", draft.id).select();
        row.id = id;
        return sb().from("name_cards").insert(row).select();
      });
    }).then(function (r) {
      busy = false;
      if (!r || r.error || !r.data || !r.data.length) { msg = T("保存失败，请稍后再试。", "Could not save. Please try again later."); msgErr = true; render(); return; }
      var failed = draft.photoFailed;
      editing = null; draft = null;
      msg = failed ? T("名片已保存，但照片保存失败。", "Card saved, but the photo could not be saved.") : T("已保存。", "Saved.");
      return load(true).then(render);
    }).catch(function () { busy = false; msg = T("保存失败，请稍后再试。", "Could not save. Please try again later."); msgErr = true; render(); });
  }
  function uuid4() { var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; var h = [].map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join(""); return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20); }

  function del(id) {
    var c = cards.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    if (!window.confirm(T("删除这张名片？", "Delete this card?") + "\n" + (c.full_name || c.company || ""))) return;
    var go = c.photo_path ? sb().storage.from("name-cards").remove([c.photo_path]).catch(function () {}) : Promise.resolve();
    go.then(function () { return sb().from("name_cards").delete().eq("id", id).select(); }).then(function (r) {
      if (r.error || !r.data || !r.data.length) { msg = T("删除失败。", "Could not delete."); msgErr = true; }
      else { msg = T("已删除。", "Deleted."); msgErr = false; }
      return load(true).then(render);
    });
  }

  // ---------- export ----------
  var COLS = [
    ["full_name", "姓名", "Name"], ["company", "公司", "Company"], ["title", "职位", "Title"], ["phones", "电话", "Phones"], ["email", "电邮", "Email"],
    ["address", "地址", "Address"], ["website", "网站", "Website"], ["category", "分类", "Category"], ["remark", "备注", "Remark"],
    ["follow_up_status", "跟进状态", "Follow-up Status"], ["follow_up_date", "跟进日期", "Follow-up Date"], ["tags", "标签", "Tags"],
    ["photo_path", "有照片", "Has Photo"], ["created_at", "创建时间", "Created"], ["updated_at", "更新时间", "Updated"]
  ];
  function cell(c, k) {
    if (k === "phones") return (c.phones || []).join(", ");
    if (k === "tags") return (c.tags || []).join(", ");
    if (k === "category") return lab(CATS, c.category);
    if (k === "follow_up_status") return c.follow_up_status && c.follow_up_status !== "none" ? lab(FU, c.follow_up_status) : "";
    if (k === "follow_up_date") return fmtDate(c.follow_up_date);
    if (k === "photo_path") return c.photo_path ? T("是", "Yes") : "";
    if (k === "created_at" || k === "updated_at") { var d = c[k] ? new Date(c[k]) : null; return d ? new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : ""; }
    return c[k] == null ? "" : String(c[k]);
  }
  function table() {
    var rows = [COLS.map(function (c) { return T(c[1], c[2]); })];
    cards.forEach(function (c) { rows.push(COLS.map(function (col) { return cell(c, col[0]); })); });
    return rows;
  }
  function clearPdf() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = null; pdfName = "";
    if (pdfTimer) clearTimeout(pdfTimer);
    pdfTimer = null;
  }
  function exportPdf() {
    if (pdfBusy) return;
    pdfBusy = true; clearPdf();
    msg = T("正在生成 PDF…", "Generating PDF…"); msgErr = false; render();
    function status(t) {
      msg = t;
      var el = page.querySelector("[data-nc-status]");
      if (el && !editing) el.textContent = t;
    }
    if (!pdfPromise) {
      pdfPromise = new Promise(function (resolve, reject) {
        var sc = document.createElement("script");
        sc.src = "/assets/namecards-pdf.js?v=simplify-calc-20270102";
        sc.onload = function () {
          if (window.TPGNameCardsPDF) resolve(window.TPGNameCardsPDF);
          else { sc.remove(); reject(new Error("load")); }
        };
        sc.onerror = function () { sc.remove(); reject(new Error("load")); };
        document.head.appendChild(sc);
      }).catch(function (e) { pdfPromise = null; throw e; });
    }
    var useZh = zh();
    pdfPromise.then(function (lib) {
      return lib.generate({
        sb: sb(), zh: useZh, T: function (z, e) { return useZh ? z : e; },
        cols: COLS, cell: function (c, k) {
          var list = k === "category" ? CATS : k === "follow_up_status" && c.follow_up_status !== "none" ? FU : null;
          if (list && c[k]) {
            for (var i = 0; i < list.length; i++) if (list[i][0] === c[k]) return useZh ? list[i][1] : list[i][2];
          }
          return cell(c, k);
        },
        progress: function (i, n) { status(T("正在生成 PDF… ", "Generating PDF… ") + i + " / " + n); }
      });
    }).then(function (r) {
      pdfBusy = false;
      pdfUrl = URL.createObjectURL(r.blob);
      pdfName = "name-cards-" + r.date + ".pdf";
      var a = document.createElement("a");
      a.href = pdfUrl; a.download = pdfName; a.style.display = "none";
      document.body.appendChild(a); a.click(); a.remove();
      msg = T("已导出 PDF，共 " + r.count + " 张名片。如果没有自动下载，请点下面的「再次保存 PDF」。",
              "PDF exported: " + r.count + " cards. If the download did not start, tap “Save PDF again” below.");
      if (r.missingPhotos) msg += T(" 有 " + r.missingPhotos + " 张照片无法读取，请稍后再导出一次。", " " + r.missingPhotos + " photos could not be loaded. Please export again later.");
      msgErr = !!r.missingPhotos;
      pdfTimer = setTimeout(function () { clearPdf(); if (!page.hidden && !editing) render(); }, 10 * 60 * 1000);
      if (!editing) render();
    }).catch(function () {
      pdfBusy = false; clearPdf();
      msg = T("导出 PDF 失败，请稍后再试。", "Could not export PDF. Please try again later.");
      msgErr = true;
      if (!editing) render();
    });
  }

  function csvSafe(v) { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function download(blob, name) {
    var a = document.createElement("a"), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1500);
  }
  function stamp() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }
  function exportCsv() {
    var csv = "\ufeff" + table().map(function (r) { return r.map(csvSafe).join(","); }).join("\r\n") + "\r\n";
    download(new Blob([csv], { type: "text/csv;charset=utf-8" }), "name-cards-" + stamp() + ".csv");
    msg = T("已导出 CSV。导出后可上传到你自己的 Google Drive。", "CSV exported. You can upload it to your own Google Drive."); msgErr = false; render();
  }
  // Minimal XLSX writer (stored ZIP, inline strings, UTF-8).
  var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xffffffff; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + data.length;
    });
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  function xesc(s) { return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function colName(i) { var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function exportXlsx() {
    var rows = table();
    var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
      + rows.map(function (r, ri) { return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) { return '<c r="' + colName(ci) + (ri + 1) + '" t="inlineStr"><is><t xml:space="preserve">' + xesc(v) + '</t></is></c>'; }).join("") + '</row>'; }).join("")
      + '</sheetData></worksheet>';
    var blob = zip([
      { name: "[Content_Types].xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
      { name: "_rels/.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: "xl/workbook.xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xesc(T("名片", "Name Cards")) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: "xl/_rels/workbook.xml.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: "xl/worksheets/sheet1.xml", data: sheet }
    ]);
    download(blob, "name-cards-" + stamp() + ".xlsx");
    msg = T("已导出 Excel。导出后可上传到你自己的 Google Drive。", "Excel exported. You can upload it to your own Google Drive."); msgErr = false; render();
  }

  // ---------- events ----------
  page.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("[data-nc-back]")) return back();
    if (t.closest("[data-nc-camera]")) return page.querySelector("[data-nc-file-camera]").click();
    if (t.closest("[data-nc-upload]")) return page.querySelector("[data-nc-file-upload]").click();
    if (t.closest("[data-nc-manual]")) return startNew({});
    if (t.closest("[data-nc-cancel]")) { editing = null; draft = null; msg = ""; render(); return; }
    if (t.closest("[data-nc-save]")) return save();
    var ed = t.closest("[data-nc-edit]"); if (ed) return editCard(ed.getAttribute("data-nc-edit"));
    var dl = t.closest("[data-nc-del]"); if (dl) return del(dl.getAttribute("data-nc-del"));
    if (t.closest("[data-nc-rmphoto]")) { readForm(); draft.removePhoto = true; render(); return; }
    if (t.closest("[data-nc-csv]")) return load().then(exportCsv);
    if (t.closest("[data-nc-xlsx]")) return load().then(exportXlsx);
    if (t.closest("[data-nc-pdf]")) return exportPdf();
  });
  page.addEventListener("change", function (e) {
    var t = e.target;
    if (t.matches("[data-nc-file-camera],[data-nc-file-upload]")) { var f = t.files && t.files[0]; t.value = ""; onFile(f); return; }
    if (t.matches("[data-nc-fcat]")) { fCat = t.value; render(); }
    if (t.matches("[data-nc-ffu]")) { fFu = t.value; render(); }
  });
  page.addEventListener("input", function (e) {
    if (e.target.matches("[data-nc-q]")) {
      q = e.target.value; var pos = e.target.selectionStart; render();
      var s = page.querySelector("[data-nc-q]"); if (s) { s.focus(); try { s.setSelectionRange(pos, pos); } catch (x) {} }
    }
  });
  // phones: tidy on leaving the field
  page.addEventListener("focusout", function (e) {
    if (e.target.matches('[data-nc-k="phones"]')) {
      var v = splitPhones(e.target.value).map(normPhone).join(", ");
      e.target.value = v; if (draft) draft.phones = v;
    }
  });
  window.TPGNameCards = { open: open, parse: parseCard, normPhone: normPhone };
})();
