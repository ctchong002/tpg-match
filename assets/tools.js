/* TPG Tools: frontend-only cost estimates. No network requests or stored listing data. */
(function () {
  "use strict";
  var frame = document.querySelector("script[data-cat]");
  var parentTools = null;
  if (frame) {
    if (["industry", "residential"].indexOf(frame.getAttribute("data-cat")) < 0) return;
    try { parentTools = window.parent !== window ? window.parent.TPGTools : null; } catch (e) {}
  }
  function zh(doc) {
    try { if (doc !== document && window.parent !== window) return /^zh/i.test(window.parent.document.documentElement.lang); } catch (e) {}
    return /^zh/i.test(doc.documentElement.lang || "");
  }
  function positive(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function units(amount, size) { return Math.ceil(Math.round(positive(amount) * 100) / (size * 100)); }

  // Finance Act 2024 (Act 862), s.23 and s.27; Stamp Act 1949 item 49(a), s.36CB.
  function rentStamp(monthly, years) {
    if (!positive(monthly) || !positive(years)) return 0;
    var rate = years <= 1 ? 1 : years <= 3 ? 3 : years <= 5 ? 5 : 7;
    return Math.max(10, units(monthly * 12, 250) * rate);
  }
  function legalFee(p) {
    return p > 0 ? Math.max(500, Math.min(p, 500000) * 0.0125 + Math.max(0, p - 500000) * 0.01) : 0;
  }
  function transferStamp(p, buyer) {
    if (!(p > 0)) return 0;
    if (buyer === "foreign" || buyer === "foreignRes") {
      return Math.max(10, units(p, 100) * (buyer === "foreignRes" ? 8 : 4));
    }
    var duty = 0, prev = 0;
    [[100000, 1], [500000, 2], [1000000, 3], [Infinity, 4]].forEach(function (band) {
      if (p > prev) duty += units(Math.min(p, band[0]) - prev, 100) * band[1];
      prev = band[0];
    });
    return Math.max(10, duty);
  }
  var calc = { rentStamp: rentStamp, transferStamp: transferStamp, legalFee: legalFee };

  if (frame) {
    var translateFrame = function () {
      var Z = zh(document);
      [].forEach.call(document.querySelectorAll(".tpg-cost-btn"), function (b) {
        b.textContent = Z ? "计算费用" : "Calculate Costs";
      });
    };
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".tpg-cost-btn");
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (!parentTools) return;
      parentTools.open(b.getAttribute("data-mode") || "rent", {
        area: b.getAttribute("data-area") || "",
        rent: positive(b.getAttribute("data-rent")),
        sale: positive(b.getAttribute("data-sale")),
        floor: b.getAttribute("data-floor") === "1",
        varies: b.getAttribute("data-varies") === "1",
        property: b.getAttribute("data-property") || ""
      });
    }, true);
    window.addEventListener("message", function (e) {
      if (e.origin === location.origin && e.source === window.parent && e.data && e.data.type === "tpg-settings") setTimeout(translateFrame, 0);
    });
    new MutationObserver(function () {
      var Z = zh(document), label = Z ? "计算费用" : "Calculate Costs";
      [].forEach.call(document.querySelectorAll(".tpg-cost-btn"), function (b) {
        if (b.textContent !== label) translateFrame();
      });
    }).observe(document.body, { childList: true });
    var list = document.getElementById("list");
    if (list) new MutationObserver(translateFrame).observe(list, { childList: true });
    return;
  }

  function T(z, e) { return zh(document) ? z : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function money(n) { return "RM " + (Math.round(n * 100) / 100).toLocaleString("en-MY", { minimumFractionDigits: Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2, maximumFractionDigits: 2 }); }
  function range(a, b) { return Math.abs(a - b) < 0.005 ? money(a) : money(a) + " – " + money(b); }
  var page = document.getElementById("pane-tools");
  var btn = document.getElementById("tools-btn");
  if (!page || !btn) return;
  var dialog = document.createElement("dialog");
  dialog.id = "tpg-cost-dialog";
  dialog.className = "tpg-tools";
  dialog.setAttribute("aria-labelledby", "tpg-cost-title");
  document.getElementById("app").appendChild(dialog);
  var state = null, returnFocus = null;

  var icons = {
    rent: '<path d="M5 3h14v18H5zM8 7h8M8 11h2m4 0h2M8 15h2m4 0h2"/>',
    buy: '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>',
    tenancy: '<path d="M6 2h9l4 4v16H6zM9 10h7M9 14h7M9 18h4"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'
  };
  function icon(k) { return '<svg class="tpg-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[k] + '</svg>'; }

  function renderPage() {
    btn.setAttribute("aria-label", T("工具", "Tools"));
    btn.setAttribute("title", T("工具", "Tools"));
    var toolLabel = btn.querySelector(".tpg-tools-label");
    if (toolLabel) toolLabel.textContent = T("工具", "Tools");
    page.innerHTML = '<div class="tpg-tools-wrap"><h2>' + T("工具", "Tools") + '</h2>'
      + '<p class="tpg-tool-sub">' + T("帮客户快速估算出租和买卖产业的费用。", "Quickly estimate property rental and purchase costs for your clients.") + '</p>'
      + '<div class="tpg-tool-grid">'
      + '<button type="button" class="tpg-tool-card" data-tool="rent">' + icon("rent") + '<span><strong>' + T("出租产业计算", "Property Rental Calculator") + '</strong><small>' + T("预付租金、押金、印花税和佣金", "Advance rent, deposits, stamp duty and commission") + '</small><small class="tpg-tool-accent">' + T("印花税按 2025 年新规则", "Stamp duty under the new 2025 rules") + '</small></span></button>'
      + '<button type="button" class="tpg-tool-card" data-tool="buy">' + icon("buy") + '<span><strong>' + T("产业买卖计算", "Property Purchase Calculator") + '</strong><small>' + T("首付、产权过户印花税、律师费和贷款", "Down payment, transfer stamp duty, legal fees and loan") + '</small></span></button>'
      + '<button type="button" class="tpg-tool-card" data-tool="tenancy">' + icon("tenancy") + '<span><strong>' + T("租约印花税计算", "Tenancy Stamp Duty Calculator") + '</strong><small>' + T("租约印花税、手续费和额外副本费用", "Tenancy stamp duty, processing fee and additional copies") + '</small><small class="tpg-tool-accent">' + T("印花税按 2025 年规则", "Stamp duty under the 2025 rules") + '</small></span></button>'
      + '</div><p class="tpg-tool-sub">' + T("盘源卡片上的「计算费用」会自动带入该盘源的价格。", "Use Calculate Costs on a listing card to fill in that listing’s price.") + '</p></div>';
  }

  function field(key, label, value, attrs) {
    return '<label>' + label + '<input type="number" inputmode="decimal" data-f="' + key + '" min="0" step="any" value="' + esc(value) + '" ' + (attrs || "") + '></label>';
  }
  // PTG Johor office fees effective 1 April 2026, for one title.
  function transferRegistration(p, buyer) {
    if (!(p > 0)) return 0;
    var bands = [[25000,50],[50000,80],[100000,150],[200000,300],[300000,600],[400000,1500],[500000,2000],[600000,2500],[700000,3000],[800000,3500],[900000,4000],[1000000,4500]];
    for (var i = 0; i < bands.length; i++) if (p <= bands[i][0]) return bands[i][1];
    return 4500 + units(p - 1000000, 50000) * (buyer === "local" ? 250 : 400);
  }
  var SPA_DISB_FIXED = 2500, LOAN_DISB_FIXED = 2000;
  function defaultSpaDisb(p, buyer) { return transferRegistration(p, buyer) + SPA_DISB_FIXED; }
  // Federal Gazette P.U.(A) 453, 454, 460 and 461/2026. Eligibility depends on the SPA date.
  function firstHomeToday() {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    var d = {};
    parts.forEach(function (x) { d[x.type] = x.value; });
    return d.year + "-" + d.month + "-" + d.day;
  }
  function firstHomeStatus(v) {
    if (v.buyer !== "local") return "buyer";
    if (v.property !== "residential") return "property";
    var p = positive(v.price), today = firstHomeToday();
    if (p > 750000) return "price";
    if (p > 0 && (today > "2030-12-31" || today < (p > 500000 ? "2027-01-01" : "2021-01-01"))) return "date";
    return "ok";
  }
  function isForeignInterest(buyer) { return buyer === "pr" || buyer === "foreign"; }
  function buyerName(buyer) {
    return buyer === "pr" ? T("永久居民 PR", "Permanent resident (PR)") : buyer === "foreign" ? T("外国人（个人或公司）", "Foreigner (individual or company)") : T("马来西亚公民", "Malaysian citizen");
  }
  function buyerNameZh(buyer) {
    return buyer === "pr" ? "永久居民 PR" : buyer === "foreign" ? "外国人（个人或公司）" : "马来西亚公民";
  }
  var PROPERTY = { industrial: ["工业", "Industrial"], commercial: ["商业", "Commercial"], residential: ["住宅", "Residential"] };

  function defaults(mode, x) {
    if (mode === "rent") return { rent: x && x.rent ? x.rent : "", years: 2, adv: 1, sec: 2, util: 0.5, copies: 0, secManual: false, manualLegal: "", legalSst: "1", reinstatement: 0, tenantComm: "0", tenantCommMonths: "0.5" };
    var price = x && x.sale ? x.sale : "";
    return { price: price, buyer: "local", property: x && ["industrial", "commercial", "residential"].indexOf(x.property) >= 0 ? x.property : "industrial", loan: "1", ltv: 90, rate: 4.2, tenure: x && x.property === "residential" ? 35 : 25, tenureManual: false, spaDisb: defaultSpaDisb(Number(price), "local"), spaDisbManual: false, loanDisb: LOAN_DISB_FIXED, firstHome: "0", buyerComm: "0" };
  }
  function readValues() {
    [].forEach.call(dialog.querySelectorAll("[data-f]"), function (el) {
      state.v[state.mode][el.getAttribute("data-f")] = el.type === "checkbox" ? (el.checked ? "1" : "0") : el.value;
    });
  }
  function check(key, label, value) {
    return '<label class="tpg-check"><input type="checkbox" data-f="' + key + '"' + (value === "1" ? " checked" : "") + '><span>' + label + '</span></label>';
  }
  function option(value, label, current) {
    return '<option value="' + value + '"' + (value === current ? " selected" : "") + '>' + label + '</option>';
  }
  function cents(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function defaultSecurity(years) { return Number(years) >= 3 ? 3 : 2; }

  var currentRent = null, currentReport = null, pdfLoading = null;
  function costAgent() {
    var a = {};
    if (window.TPGMoreTools && window.TPGMoreTools.agent) a = window.TPGMoreTools.agent();
    else {
      var me = (window.TPG && window.TPG.access) || {}, sig = [];
      try { sig = String((window.TPGSettings && TPGSettings.get().wa_signature) || "").split("\n"); } catch (e) {}
      a = { name: String(me.full_name || sig[0] || ""), phone: String(me.phone || ""), ren: String(me.ren || "") };
    }
    var card = (state && state.card) || {};
    return {
      name: card.name != null ? card.name : String(a.name || ""),
      phone: card.phone != null ? card.phone : String(a.phone || ""),
      ren: String(a.ren || "")
    };
  }

  function shareText() {
    if (state && state.mode === "tenancy") return tenancyText();
    if (!state || state.mode !== "rent" || !currentRent) return "";
    var d = currentRent, v = state.v.rent;
    var english = (state.shareLang || (zh(document) ? "zh" : "en")) === "en";
    function L(z, e) { return english ? e : z; }
    var lines = ["*" + L("出租产业费用明细", "Property Rental Cost Breakdown") + "*"];
    lines.push(L("月租：", "Monthly rent: ") + money(Number(v.rent)));
    lines.push(L("租期：", "Lease term: ") + Number(v.years) + L(" 年", Number(v.years) === 1 ? " year" : " years"));
    lines.push("");
    d.items.forEach(function (it) {
      lines.push("• " + L(it.z, it.e) + L("：", ": ") + range(it.a, it.b));
    });
    lines.push("");
    lines.push("*" + (v.tenantComm === "1" ? L("租客初期费用总计：", "Tenant total upfront cost: ") : L("总计：", "Total: ")) + range(d.total, d.total2) + "*");
    lines.push("");
    lines.push(L("印花税按 2025 年新规则。其他费用为估算，仅供参考，实际金额以律师楼、LHDN 及双方确认为准。",
                 "Stamp duty under the new 2025 rules. Other amounts are estimates for reference only; actual amounts are subject to confirmation by the solicitor, LHDN and both parties."));
    var a = costAgent(), contact = [a.name, a.phone, a.ren].filter(Boolean).join(" · ");
    if (contact) lines.push("", contact);
    return lines.join("\n");
  }
  function renderShare() {
    var box = dialog.querySelector(".tpg-share");
    if (!box) return;
    if (!state || !((state.mode === "rent" && currentRent) || (state.mode === "tenancy" && currentTenancy))) { box.innerHTML = ""; return; }
    var lang = state.shareLang || (zh(document) ? "zh" : "en");
    box.innerHTML = '<div class="tpg-share-actions"><label>' + T("分享语言", "Message language")
      + '<select data-share-lang>' + option("zh", "中文", lang) + option("en", "English", lang) + '</select></label>'
      + '<button type="button" class="tpg-share-wa" data-whatsapp>' + T("生成 WhatsApp", "Generate WhatsApp") + '</button>'
      + '<button type="button" class="tpg-secondary" data-copy-cost>' + (state.mode === "tenancy" ? T("复制", "Copy") : T("复制明细", "Copy Breakdown")) + '</button></div>'
      + '<p class="tpg-tool-note" data-copy-status role="status" hidden></p>';
  }
  function copyShare() {
    var text = shareText();
    if (!text) return;
    var status = dialog.querySelector("[data-copy-status]");
    function done(ok) {
      if (!status || !status.isConnected) return;
      status.hidden = false;
      status.textContent = ok ? T("已复制费用明细。", "Breakdown copied.") : T("无法自动复制，请手动复制下面的文字。", "Could not copy automatically. Copy the text below.");
      if (!ok) {
        var existing = dialog.querySelector("[data-copy-fallback]");
        if (!existing) {
          existing = document.createElement("textarea");
          existing.setAttribute("data-copy-fallback", "");
          existing.readOnly = true; existing.rows = 12;
          dialog.querySelector(".tpg-share").appendChild(existing);
        }
        existing.value = text; existing.focus(); existing.select();
      }
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
      dialog.appendChild(ta);
      var ok = false;
      try { ta.select(); ok = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  }

  var TENANCY_TERMS = {
    "1": ["1 年或以下", "1 Year and below"],
    "3": ["2 至 3 年", "2 to 3 Years"],
    "5": ["4 至 5 年", "4 to 5 Years"],
    "7": ["5 年以上", "Above 5 Years"]
  };
  function tenancyTerm(v) {
    var t = v.term;
    return t === "1" ? 1 : t === "3" ? 3 : t === "5" ? 5 : 6;
  }
  function tenancyNumber(v) {
    var s = String(v == null ? "" : v).trim();
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, "");
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }
  var currentTenancy = null;
  function tenancyText() {
    if (!currentTenancy) return "";
    var d = currentTenancy;
    var english = (state.shareLang || (zh(document) ? "zh" : "en")) === "en";
    function L(z, e) { return english ? e : z; }
    var v = state.v.tenancy, term = TENANCY_TERMS[v.term];
    var out = ["*" + L("租约印花税计算", "Tenancy Stamp Duty Calculator") + "*",
      L("月租：", "Monthly rental: ") + money(d.rent),
      L("租期：", "Tenancy period: ") + L(term[0], term[1]),
      L("年租金：", "Yearly rental: ") + money(d.yearly), ""];
    d.items.forEach(function (it) { out.push("• " + L(it[0], it[1]) + L("：", ": ") + money(it[2])); });
    out.push("", "*" + L("总计：", "Grand total: ") + money(d.total) + "*", "",
      L("本计算仅供参考，准确金额须由律师准备。", "This calculation is for reference only. The accurate figures must be prepared by a lawyer."));
    var a = costAgent(), contact = [a.name, a.phone, a.ren].filter(Boolean).join(" · ");
    if (contact) out.push("", contact);
    return out.join("\n");
  }
  function renderTenancy() {
    var v = state.v.tenancy, a = costAgent();
    function output(key, z, e, extra) {
      return '<div class="tpg-tenancy-row ' + (extra || "") + '"><span id="tpg-tenancy-' + key + '-label">' + esc(T(z + " " + e, e)) + '</span><output data-tenancy="' + key + '" aria-labelledby="tpg-tenancy-' + key + '-label"></output></div>';
    }
    dialog.innerHTML = '<div class="tpg-dialog-head"><h2 id="tpg-cost-title">' + T("租约印花税计算", "Tenancy Stamp Duty Calculator") + '</h2>'
      + '<button type="button" class="tpg-secondary" data-close>' + T("关闭", "Close") + '</button></div>'
      + '<p class="tpg-tool-accent tpg-rule">' + T("租约印花税 · 2025 年规则", "Tenancy stamp duty · 2025 rules") + '</p>'
      + '<div class="tpg-result tpg-tenancy">'
      + '<div class="tpg-tenancy-row"><label for="tpg-tenancy-rent">' + T("月租 Monthly Rental (RM)", "Monthly Rental (RM)") + '</label>'
      + '<input id="tpg-tenancy-rent" type="text" inputmode="decimal" autocomplete="off" data-f="rent" value="' + esc(v.rent) + '"></div>'
      + '<div class="tpg-tenancy-row"><label for="tpg-tenancy-term">' + T("租期 Tenancy Period", "Tenancy Period") + '</label>'
      + '<select id="tpg-tenancy-term" data-f="term">' + Object.keys(TENANCY_TERMS).map(function (k) {
          return option(k, T(TENANCY_TERMS[k][0], TENANCY_TERMS[k][1]), v.term);
        }).join("") + '</select></div>'
      + output("yearly", "年租金", "Yearly Rental")
      + output("stamp", "应付印花税", "Stamp Duty Payable")
      + output("processing", "手续费", "Processing Fee")
      + '<div class="tpg-tenancy-row"><label for="tpg-tenancy-copies">' + T("额外副本 Additional Copy（份）", "Additional Copy") + '</label>'
      + '<input id="tpg-tenancy-copies" type="number" inputmode="numeric" min="0" step="1" data-f="copies" value="' + esc(v.copies) + '"></div>'
      + output("copyCost", "副本印花税", "Additional Copy Duty")
      + output("total", "总计", "Grand Total", "tpg-tenancy-total")
      + '<p class="tpg-error" data-tenancy-error role="alert" hidden></p></div>'
      + '<p class="tpg-tool-note">' + T("总计 = 印花税 + RM20 手续费 + 额外副本 × RM10。不包括律师费、押金、预付租金和经纪佣金；完整出租产业费用请用「出租产业计算」。", "Grand total = stamp duty + RM20 processing fee + additional copies × RM10. Excludes legal fees, deposits, advance rent and agent commission; use Property Rental Calculator for full rental costs.") + '</p>'
      + '<div class="tpg-share"></div>'
      + '<div class="tpg-cost-pdf"><button type="button" class="tpg-share-wa" data-cost-pdf disabled>' + T("生成 PDF", "Generate PDF") + '</button>'
      + '<details><summary>' + T("PDF 上的本人名片", "Your contact card on the PDF") + '</summary><div class="tpg-fields tpg-three">'
      + '<label>' + T("姓名", "Name") + '<input data-cost-agent="name" maxlength="80" value="' + esc(a.name) + '"></label>'
      + '<label>' + T("电话", "Phone") + '<input data-cost-agent="phone" maxlength="30" value="' + esc(a.phone) + '"></label>'
      + '<label>REN<input data-cost-agent="ren" readonly maxlength="40" value="' + esc(a.ren) + '"></label></div></details>'
      + '<p class="tpg-tool-note" data-cost-pdf-status role="status">' + T("生成一页中文 PDF。", "Creates a one-page English PDF.") + '</p></div>'
      + '<details class="tpg-tool-note"><summary>' + T("印花税计算规则", "Stamp duty rules") + '</summary>'
      + T("全年租金每 RM250 或不足 RM250：租期 1 年或以下 RM1；超过 1 年至 3 年 RM3；超过 3 年至 5 年 RM5；超过 5 年 RM7。正本最低 RM10。", "For every RM250 or part of yearly rental: up to 1 year RM1; over 1 to 3 years RM3; over 3 to 5 years RM5; over 5 years RM7. Minimum duty on the original is RM10.")
      + ' <a href="https://www.hasil.gov.my/wp-content/uploads/Stamp-Act-Act-378-online-version-as-at-1-January-2026.pdf" target="_blank" rel="noopener noreferrer">LHDN</a></details>'
      + '<p class="tpg-tool-note">' + T("本计算仅供参考，准确金额须由律师准备。", "This calculation is for reference only. The accurate figures must be prepared by a lawyer.") + '</p>';
    update();
  }
  function updateTenancy() {
    var v = state.v.tenancy;
    var rent = tenancyNumber(v.rent), copies = tenancyNumber(v.copies);
    var valid = isFinite(rent) && rent > 0 && rent <= 100000000 && !!TENANCY_TERMS[v.term]
      && isFinite(copies) && copies >= 0 && copies <= 100000 && Math.floor(copies) === copies;
    var err = dialog.querySelector("[data-tenancy-error]");
    var pdfButton = dialog.querySelector("[data-cost-pdf]");
    function put(k, val) { dialog.querySelector('[data-tenancy="' + k + '"]').textContent = val; }
    var shareBox = dialog.querySelector(".tpg-share");
    if (!valid) {
      ["yearly","stamp","processing","copyCost","total"].forEach(function (k) { put(k, "–"); });
      err.hidden = false;
      err.textContent = T("请输入大于 0 的月租，以及 0 或以上的整数副本数量。", "Enter a monthly rental above 0 and a whole number of additional copies (0 or more).");
      pdfButton.disabled = true;
      shareBox.innerHTML = "";
      return;
    }
    err.hidden = true;
    var years = tenancyTerm(v), stamp = rentStamp(rent, years), rate = Number(v.term);
    var copyCost = copies * 10, processing = 20, total = stamp + processing + copyCost;
    currentTenancy = {
      rent: rent, yearly: cents(rent * 12), stamp: stamp, total: total,
      items: [
        ["应付印花税（2025 年规则）", "Stamp Duty Payable (2025 rules)", stamp],
        ["手续费", "Processing Fee", processing],
        ["副本印花税（" + copies + " 份 × RM10）", "Additional Copy Duty (" + copies + " × RM10)", copyCost]
      ]
    };
    put("yearly", money(rent * 12)); put("stamp", money(stamp)); put("processing", money(processing));
    put("copyCost", money(copyCost)); put("total", money(total));
    var minimum = stamp !== units(rent * 12, 250) * rate;
    currentReport = {
      mode: "tenancy",
      rows: currentTenancy.items.map(function (it) { return [T(it[0], it[1]), money(it[2])]; }),
      total: money(total),
      info: [
        T("月租：", "Monthly rent: ") + money(rent) + "    " + T("租期：", "Lease term: ") + T(TENANCY_TERMS[v.term][0], TENANCY_TERMS[v.term][1]),
        T("年租金 ", "Annual rent ") + money(rent * 12) + " → " + units(rent * 12, 250).toLocaleString("en-MY") + " × RM " + rate + (minimum ? T("，按最低 RM10 计算", ", minimum RM10 applied") : "")
      ],
      notes: [T("不包括律师费、押金、预付租金和经纪佣金。", "Excludes legal fees, deposits, advance rent and agent commission.")]
    };
    pdfButton.disabled = !!state.pdfBusy;
    // Keep existing share controls in place so a blur/change event cannot remove a button mid-click.
    if (!shareBox.firstChild) renderShare();
  }

  function renderDialog() {
    if (!state) return;
    if (state.mode === "tenancy") { renderTenancy(); return; }
    var x = state.x, m = state.mode, v = state.v[m];
    var h = '<div class="tpg-dialog-head"><h2 id="tpg-cost-title">' + (m === "rent" ? T("出租产业计算", "Property Rental Calculator") : T("产业买卖计算", "Property Purchase Calculator")) + '</h2>'
      + '<button type="button" class="tpg-secondary" data-close>' + T("关闭", "Close") + '</button></div>';
    if (x) {
      h += '<p class="tpg-tool-sub">' + esc(x.area) + '</p>';
      var both = (x.rent > 0 && x.sale > 0) || (!x.rent && !x.sale);
      if (both) h += '<div class="tpg-mode"><button type="button" data-mode="rent" aria-pressed="' + (m === "rent") + '">' + T("租", "Rent") + '</button><button type="button" data-mode="buy" aria-pressed="' + (m === "buy") + '">' + T("买", "Buy") + '</button></div>';
      if (!(m === "rent" ? x.rent : x.sale)) h += '<p class="tpg-tool-note">' + T("盘源没有写明价格，请手动输入。", "This listing has no stated price. Enter a price manually.") + '</p>';
      if (m === "rent" && x.floor) h += '<p class="tpg-tool-note">' + T("原盘源注明租金仅限底层或按层计算，请确认要计算的月租。", "The listing describes ground-floor or per-floor rent. Confirm the monthly rent to use.") + '</p>';
      if (x.varies) h += '<p class="tpg-tool-note">' + T("不同经纪人报的价格不同，可按实际价格修改。", "Agents quoted different prices. Edit the price if needed.") + '</p>';
    }
    if (m === "rent") {
      h += '<p class="tpg-tool-accent tpg-rule">' + T("印花税按 2025 年新规则", "Stamp duty under the new 2025 rules") + '</p>'
        + '<div class="tpg-fields">'
        + field("rent", T("月租（RM）", "Monthly rent (RM)"), v.rent)
        + field("years", T("租期（年）", "Lease term (years)"), v.years, 'max="100"')
        + field("adv", T("预付租金（月数）", "Advance rent (months)"), v.adv)
        + field("sec", T("租赁押金（月数）", "Security deposit (months)"), v.sec)
        + field("util", T("水电押金（月数）", "Utility deposit (months)"), v.util)
        + field("copies", T("额外盖章副本（份）", "Additional stamped copies"), v.copies, 'max="100" step="1"')
        + '</div>'
        + '<div class="tpg-manual-legal">'
        + field("manualLegal", T("租约律师费 / 合同费（RM，选填）", "Tenancy agreement legal fee (RM, optional)"), v.manualLegal, 'placeholder="' + esc(T("由经纪人填写", "Enter amount")) + '"')
        + '<div data-legal-sst' + (String(v.manualLegal).trim() === "" ? " hidden" : "") + '>' + check("legalSst", T("律师费另加 8% SST", "Add 8% SST to legal fee"), v.legalSst) + '</div>'
        + '<div class="tpg-reinstatement">' + field("reinstatement", T("Reinstatement deposit 复原押金（选填）", "Reinstatement deposit (RM, optional)"), v.reinstatement, 'placeholder="输入金额 / Enter amount"') + '</div>'
        + '<p class="tpg-tool-note">' + T("律师费留空则不计入总计。复原押金大于 0 时才计入总计，不加 SST。", "Leave the legal fee blank to exclude it from the total. The reinstatement deposit is included only when above 0, with no SST.")
        + ' <button type="button" class="tpg-reset-disb" data-open-legal-article>' + T("查看知识库：租约律师费说明", "Knowledge Base: tenancy legal fees") + '</button></p></div>'
        + '<div class="tpg-tenant-comm">'
        + check("tenantComm", esc(T("Tenant Comm 租客佣金（另加 8% SST）", "Tenant Comm (plus 8% SST)")), v.tenantComm)
        + '<div data-tenant-comm ' + (v.tenantComm === "1" ? "" : "hidden") + '><label>' + T("Tenant Comm 计算方式", "Tenant Comm based on")
        + '<select data-f="tenantCommMonths">' + option("0.5", T("半个月租金", "Half month's rent"), v.tenantCommMonths)
        + option("1", T("1 个月租金", "1 month's rent"), v.tenantCommMonths) + '</select></label></div>'
        + '<p class="tpg-tool-note">' + T("勾选后，Tenant Comm 和 8% SST 会另外加入租客初期费用总计，不影响原有的经纪人佣金。", "When selected, Tenant Comm and 8% SST are added separately to the total upfront cost. The existing agent commission remains unchanged.") + '</p></div>'
        + '<p class="tpg-tool-note">' + T("默认租赁押金：1 至 2 年 2 个月，3 年或以上 3 个月。所有项目均可按实际调整。", "Default security deposit: 2 months for 1–2 years, 3 months for 3 years or longer. All fields can be adjusted.") + '</p>';
    } else {
      h += '<div class="tpg-fields">' + field("price", T("售价（RM）", "Sale price (RM)"), v.price)
        + '<label>' + T("买家身份", "Buyer") + '<select data-f="buyer">'
        + option("local", T("马来西亚公民", "Malaysian citizen"), v.buyer)
        + option("pr", T("永久居民 PR", "Permanent resident (PR)"), v.buyer)
        + option("foreign", T("外国人（个人或公司）", "Foreigner (individual or company)"), v.buyer)
        + '</select></label></div><div class="tpg-fields">'
        + '<label data-buyer-property>' + '<span data-property-label>' + (isForeignInterest(v.buyer) ? T("柔佛产业类别", "Johor property category") : T("产业类别", "Property category")) + '</span><select data-f="property">'
        + option("industrial", T("工业产业", "Industrial property"), v.property)
        + option("commercial", T("商业", "Commercial"), v.property)
        + option("residential", T("住宅", "Residential"), v.property)
        + '</select></label></div>'
        + '<div data-buyer-note class="tpg-tool-note" ' + (isForeignInterest(v.buyer) ? "" : "hidden") + '>' + T("按柔佛一张地契计算。PR 和外国人都要付柔佛州费用，由州政府批准。", "Calculated for one Johor title. Both PRs and foreigners pay Johor state charges and need state approval.") + '</div>'
        + check("loan", T("计入贷款（可选）", "Include loan (optional)"), v.loan)
        + '<div class="tpg-fields tpg-three" data-loan ' + (v.loan === "1" ? "" : "hidden") + '>'
        + field("ltv", T("贷款比例（%）", "Loan percentage (%)"), v.ltv, 'max="100"')
        + field("rate", T("年利率（%）", "Annual interest rate (%)"), v.rate, 'max="100"')
        + field("tenure", T("贷款年限（年）", "Loan term (years)"), v.tenure, 'max="100"')
        + '</div>';
      h += '<div class="tpg-purchase-options">'
        + '<label class="tpg-check"><input type="checkbox" data-f="firstHome" aria-describedby="tpg-first-home-note"' + (v.firstHome === "1" && v.buyer === "local" && v.property === "residential" ? " checked" : "") + (v.buyer !== "local" || v.property !== "residential" ? " disabled" : "") + '><span>' + T("首购族 First-time buyer", "First-time buyer 首购族") + '</span></label>'
        + '<p class="tpg-tool-note" id="tpg-first-home-note" data-first-home-note role="status" hidden></p>'
        + check("buyerComm", "Buyer Comm", v.buyerComm)
        + '</div>';
      h += '<div class="tpg-fields tpg-disb">'
        + field("spaDisb", T("买卖律师杂费（估算 RM）", "SPA disbursements (estimated RM)"), v.spaDisb)
        + '<div data-loan ' + (v.loan === "1" ? "" : "hidden") + '>' + field("loanDisb", T("贷款律师杂费（估算 RM）", "Loan disbursements (estimated RM)"), v.loanDisb) + '</div>'
        + '</div><p class="tpg-tool-note">' + T("杂费为一般估算，以律师实际报价为准。可手动修改。", "Disbursements are general estimates and can be edited. Actual amounts follow your lawyer’s quote.") + '</p>'
        + '<button type="button" class="tpg-reset-disb" data-reset-disb>' + T("恢复默认律师杂费", "Reset disbursements to defaults") + '</button>';
    }
    h += '<div class="tpg-result" aria-live="polite"></div>';
    h += '<div class="tpg-cost-pdf"><button type="button" class="tpg-share-wa" data-cost-pdf disabled>' + T("生成 PDF", "Generate PDF") + '</button>'
      + '<details><summary>' + T("PDF 上的本人名片", "Your contact card on the PDF") + '</summary><div class="tpg-fields tpg-three">'
      + '<label>' + T("姓名", "Name") + '<input data-cost-agent="name" maxlength="80" value="' + esc(costAgent().name) + '"></label>'
      + '<label>' + T("电话", "Phone") + '<input data-cost-agent="phone" maxlength="30" value="' + esc(costAgent().phone) + '"></label>'
      + '<label>REN<input data-cost-agent="ren" readonly maxlength="40" value="' + esc(costAgent().ren) + '"></label></div></details>'
      + '<p class="tpg-tool-note" data-cost-pdf-status role="status">' + T("生成一页中文 PDF。", "Creates a one-page English PDF.") + '</p></div>';
    if (m === "rent") {
      h += '<div class="tpg-share"></div>'
        + '<p class="tpg-tool-note">' + T("全年租金每 RM250 或不足 RM250：租期 1 年或以下 RM1；超过 1 年至 3 年 RM3；超过 3 年至 5 年 RM5；超过 5 年 RM7。不再有 RM2,400 豁免，正本最低 RM10。每份额外副本 RM10。默认只算正本。", "For every RM250 or part of annual rent: up to 1 year RM1; over 1 to 3 years RM3; over 3 to 5 years RM5; over 5 years RM7. The RM2,400 exemption no longer applies. Minimum duty on the original is RM10. Each additional copy is RM10. Only the original is included by default.")
        + ' <a href="https://www.hasil.gov.my/wp-content/uploads/Stamp-Act-Act-378-online-version-as-at-1-January-2026.pdf" target="_blank" rel="noopener noreferrer">LHDN</a></p>'
        + '<p class="tpg-tool-note">' + T("租约律师费由经纪人按律师报价填写。押金由双方协商。假设月租不变。", "The agent enters the tenancy legal fee quoted by the solicitor. Deposits are negotiable. Monthly rent is assumed to stay the same.") + '</p>';
    } else {
      h += '<div class="tpg-tool-note tpg-sources">'
        + '<p>' + T("过户印花税：马来西亚公民和永久居民按 1% 至 4% 分级计算；外国人个人和外国公司购买非住宅为 4%，2026 年 1 月 1 日起购买住宅为 8%。贷款印花税一般为 0.5%。", "Transfer stamp duty: Malaysian citizens and permanent residents pay tiered rates of 1% to 4%. Foreign individuals and foreign companies pay 4% for non-residential property and 8% for residential property from 1 January 2026. Loan stamp duty is generally 0.5%.") + '</p>'
        + '<p>' + T("首购族：只限马来西亚公民购买仅作自住用途的一个住宅单位，且从未拥有任何住宅（包括继承或受赠、个人或联名持有），须提交法定声明；贷款须来自规定的贷款机构。这里按售价和今天的日期估算，实际按市场价值和买卖合约签署日期计算。买卖合约须最迟于 2030 年 12 月 31 日签署；超过 RM500,000 至 RM750,000 的住宅，买卖合约须于 2027 年 1 月 1 日起签署。", "First-time buyers: Malaysian citizens buying one residential unit solely to live in, who have never owned any residential property (including inherited, gifted, individual or joint ownership), must provide a statutory declaration. The loan must be from a qualifying lender. This estimate uses the sale price and today’s date; actual relief depends on market value and the SPA signing date. The SPA must be signed by 31 December 2030; for homes above RM500,000 up to RM750,000, it must be signed from 1 January 2027.") + '</p>'
        + '<p>' + T("柔佛州（2026 年 4 月 1 日起的收费表）：PR 和外国人购买工业产业的州政府批准费为 4%，无最低金额；商业和住宅为 3%，最低 RM30,000；另加每张地契 RM2,000 申请费。最低购买价一般为 RM1,000,000，工业产业及部分商业店面另有条件（需律师确认）。经州政府批准，发展商可以把部分商业服务式公寓或 SOHO 以低于 RM1,000,000 的价格出售给外国买家或 PR；这类单位的州批准费为 3%，最低 RM50,000，计算器可能低估这类费用，请以律师确认为准。", "Johor (fee schedule from 1 April 2026): PRs and foreigners pay a 4% state approval levy for industrial property, with no minimum; 3% for commercial and residential property, minimum RM30,000; plus RM2,000 application fee per title. The minimum purchase price is generally RM1,000,000. Additional conditions apply to industrial property and some commercial shophouses (confirm with a lawyer). With State Authority approval, developers may sell certain commercial serviced apartments or SOHO units to foreign buyers or PRs below RM1,000,000; the state levy is 3%, minimum RM50,000. The calculator may underestimate this fee (confirm with a lawyer).") + '</p>'
        + '<p>' + T("本地公司、联合购买、外资控股的马来西亚公司、特殊减免、其他州属，以及售价超过 RM100 万时注册费不足 RM50,000 的部分（暂按一份计算）：需律师确认。同意书律师费为估算。律师费按未折扣的《2023 年律师酬金令》估算，另加 8% 服务税。不含估价费、保险费、地契限制条款的额外同意费及其他银行费用。", "Local companies, joint purchases, foreign-controlled Malaysian companies, special exemptions, other states, and registration fees for partial RM50,000 increments above RM1,000,000 (estimated by rounding up): confirm with a lawyer. Consent legal fees are estimates. Legal fees use undiscounted SRO 2023 rates, plus 8% service tax. Excludes valuation, insurance, additional consent fees for restricted titles and other bank charges.") + '</p>'
        + '<p>' + T("来源：", "Sources: ")
        + '<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Circular%20No%20027-2024.pdf" target="_blank" rel="noopener noreferrer">Finance (No. 2) Act 2023</a> · '
        + '<a href="https://lawplayer.com/my/act/act-874/section/chapter-4" target="_blank" rel="noopener noreferrer">Finance Act 2025</a> · '
        + '<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901607/PUA%20461_2026.pdf" target="_blank" rel="noopener noreferrer">' + T("首购印花税宪报", "First-home stamp duty gazette") + '</a> · '
        + '<a href="https://ptj.johor.gov.my/pendaftaran/maklumat-bayaran/" target="_blank" rel="noopener noreferrer">PTG Johor ' + T("收费表", "fees") + '</a> · '
        + '<a href="https://ptj.johor.gov.my/pendaftaran/perolehan-hartanah-oleh-kepentingan-asing/" target="_blank" rel="noopener noreferrer">PTG Johor ' + T("外资购产规定", "foreign acquisition rules") + '</a></p></div>';
    }
    h += '<p class="tpg-tool-note">' + T("估算，仅供参考。实际金额以律师楼、LHDN 和银行为准。", "Estimate for reference only. Actual amounts are confirmed by the solicitor, LHDN and the bank.") + '</p>';
    dialog.innerHTML = h;
    update();
  }

  function firstHomeMessage(status) {
    if (status === "buyer") return T("首购豁免仅适用于马来西亚公民。", "First-home relief is only for Malaysian citizens.");
    if (status === "property") return T("首购豁免仅适用于住宅。如购买住宅，请将产业类别选为「住宅」。", "First-home relief is only for residential property. If this is a home, select Residential as the property category.");
    if (status === "price") return T("售价超过 RM750,000，首购豁免不适用", "Sale price exceeds RM750,000; first-home relief does not apply.");
    if (status === "date") return T("今天不在首购豁免期限内，首购豁免不适用。", "Today is outside the first-home relief period; relief does not apply.");
    return "";
  }
  function syncFirstHome() {
    if (!state || state.mode !== "buy") return;
    var v = state.v.buy, el = dialog.querySelector('[data-f="firstHome"]');
    if (!el) return;
    var status = firstHomeStatus(v);
    var disabled = v.buyer !== "local" || v.property !== "residential";
    if (disabled) { el.checked = false; v.firstHome = "0"; }
    el.disabled = disabled;
    var note = dialog.querySelector("[data-first-home-note]");
    var text = status === "buyer" || status === "property" || v.firstHome === "1" ? firstHomeMessage(status) : "";
    if (v.firstHome === "1" && status === "ok" && positive(v.price) > 0) {
      text = positive(v.price) <= 500000
        ? T("MOT 和贷款印花税全免。", "MOT and loan stamp duty are fully exempt.")
        : T("MOT 和贷款印花税：各自首 RM500,000 全免，其余部分减半。", "MOT and loan stamp duty: first RM500,000 of each is exempt; the remainder is charged at 50%.");
    }
    if (note.textContent !== text) note.textContent = text;
    note.hidden = !text;
    var label = dialog.querySelector("[data-property-label]");
    if (label) label.textContent = isForeignInterest(v.buyer) ? T("柔佛产业类别", "Johor property category") : T("产业类别", "Property category");
  }

  function update() {
    if (!state) return;
    readValues();
    syncFirstHome();
    currentRent = null;
    currentReport = null;
    currentTenancy = null;
    if (state.mode === "tenancy") { updateTenancy(); return; }
    var pdfButton = dialog.querySelector("[data-cost-pdf]");
    if (pdfButton) pdfButton.disabled = true;
    var legalBox = dialog.querySelector("[data-legal-sst]");
    if (legalBox && state.mode === "rent") legalBox.hidden = String(state.v.rent.manualLegal).trim() === "";
    if (state.mode === "buy" && !state.v.buy.spaDisbManual) {
      var bv = state.v.buy;
      bv.spaDisb = defaultSpaDisb(positive(bv.price), bv.buyer);
      var spaInput = dialog.querySelector('[data-f="spaDisb"]');
      if (spaInput) spaInput.value = bv.spaDisb;
    }
    var shareBox = dialog.querySelector(".tpg-share");
    if (shareBox) shareBox.innerHTML = "";
    var m = state.mode, v = state.v[m], out = dialog.querySelector(".tpg-result");
    var rows = [], total = 0, total2 = 0, reportRows = [];
    function add(label, a, b) {
      if (b == null) b = a;
      rows.push([label, range(a, b)]);
      reportRows.push([label, range(a, b)]);
      total += a; total2 += b;
    }
    function show(extra) {
      out.innerHTML = '<table><tbody>' + rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join("")
        + '<tr class="tpg-total"><th scope="row">' + (m === "rent" ? (state.v.rent.tenantComm === "1" ? T("租客初期费用总计", "Tenant total upfront cost") : T("总计", "Total")) : T("预计初期总现金", "Estimated initial cash")) + '</th><td>' + range(total, total2) + '</td></tr></tbody></table>' + (extra || "");
    }
    var primary = m === "rent" ? v.rent : v.price;
    if (primary === "" || Number(primary) === 0) {
      out.innerHTML = '<p class="tpg-tool-sub">' + T("输入价格后显示估算结果。", "Enter a price to see the estimate.") + '</p>';
      return;
    }
    var keys = m === "rent" ? ["rent","years","adv","sec","util","copies"] : ["price","spaDisb"];
    if (m === "buy" && v.loan === "1") keys = keys.concat(["ltv","rate","tenure","loanDisb"]);
    var invalid = keys.some(function (k) {
      var n = Number(v[k]);
      return v[k] === "" || !isFinite(n) || n < 0;
    });
    if (m === "rent") {
      var legalInput = dialog.querySelector('[data-f="manualLegal"]');
      var manual = String(v.manualLegal == null ? "" : v.manualLegal).trim();
      if ((legalInput && legalInput.validity && legalInput.validity.badInput) || (manual !== "" && (!isFinite(Number(manual)) || Number(manual) < 0))) invalid = true;
      var reinstatementInput = dialog.querySelector('[data-f="reinstatement"]');
      var reinstatement = String(v.reinstatement == null ? "" : v.reinstatement).trim();
      if ((reinstatementInput && reinstatementInput.validity && reinstatementInput.validity.badInput) || (reinstatement !== "" && (!isFinite(Number(reinstatement)) || Number(reinstatement) < 0))) invalid = true;
    }
    if (m === "rent" && (Number(v.years) <= 0 || Number(v.years) > 100 || Number(v.copies) > 100 || Math.floor(Number(v.copies)) !== Number(v.copies))) invalid = true;
    if (m === "buy" && v.loan === "1" && (Number(v.ltv) > 100 || Number(v.rate) > 100 || Number(v.tenure) <= 0 || Number(v.tenure) > 100)) invalid = true;
    if (invalid) {
      out.innerHTML = '<p class="tpg-error" role="alert">' + T("请检查输入：金额和月数不能小于 0，租期和贷款年限须大于 0 且不超过 100 年，副本须为 0 至 100 的整数，贷款比例和利率不能超过 100%。", "Check your entries. Amounts and months cannot be negative; lease and loan terms must be over 0 and up to 100 years; copies must be a whole number from 0 to 100; loan percentage and interest cannot exceed 100%.") + '</p>';
      return;
    }
    function buyAdd(z, e, a, b) {
      add(T(z, e), a, b);
      reportRows[reportRows.length - 1][0] = T(z, e);
    }
    function finish(info, notes) {
      currentReport = { mode: m, rows: reportRows, total: range(total, total2), info: info, notes: notes || [] };
      if (m === "rent" && v.tenantComm === "1") currentReport.tenantComm = true;
      if (pdfButton) pdfButton.disabled = !!state.pdfBusy;
    }
    if (m === "rent") {
      var monthly = Number(v.rent), years = Number(v.years), stamp = rentStamp(monthly, years), copies = Number(v.copies);
      var items = [];
      function rentAdd(z, e, a, b) {
        a = cents(a); b = b == null ? a : cents(b);
        items.push({ z: z, e: e, a: a, b: b });
        buyAdd(z, e, a, b);
      }
      rentAdd("预付租金（" + Number(v.adv) + " 个月）", "Advance rent (" + Number(v.adv) + " months)", monthly * Number(v.adv));
      rentAdd("租赁押金（" + Number(v.sec) + " 个月）", "Security deposit (" + Number(v.sec) + " months)", monthly * Number(v.sec));
      rentAdd("水电押金（" + Number(v.util) + " 个月）", "Utility deposit (" + Number(v.util) + " months)", monthly * Number(v.util));
      rentAdd("印花税按 2025 年新规则", "Stamp duty under the new 2025 rules", stamp);
      if (copies) rentAdd("副本印花税（" + copies + " 份）", "Stamp duty on additional copies (" + copies + ")", copies * 10);
      rentAdd("印花税手续费", "Stamp duty processing fee", 20);
      if (String(v.manualLegal).trim() !== "") {
        var legal = cents(Number(v.manualLegal));
        rentAdd("租约律师费 / 合同费", "Tenancy agreement legal fee", legal);
        if (v.legalSst === "1") rentAdd("律师费服务税（8%）", "Service tax on legal fee (8%)", legal * .08);
      }
      if (cents(Number(v.reinstatement)) > 0) {
        rentAdd("复原押金", "Reinstatement deposit", Number(v.reinstatement));
      }
      var commission = cents(monthly * 0.5);
      rentAdd("经纪人佣金（半个月租金）", "Agent commission (half month's rent)", commission);
      rentAdd("经纪人佣金服务税（8%）", "Service tax on agent commission (8%)", commission * 0.08);
      if (v.tenantComm === "1") {
        var tenantOneMonth = v.tenantCommMonths === "1";
        var tenantCommission = cents(monthly * (tenantOneMonth ? 1 : 0.5));
        rentAdd("Tenant Comm 租客佣金（" + (tenantOneMonth ? "1 个月租金" : "半个月租金") + "）",
                "Tenant Comm (" + (tenantOneMonth ? "1 month's rent" : "half month's rent") + ")", tenantCommission);
        rentAdd("Tenant Comm 租客佣金服务税（8% SST）", "Service tax on Tenant Comm (8% SST)", tenantCommission * 0.08);
      }
      var rate = years <= 1 ? 1 : years <= 3 ? 3 : years <= 5 ? 5 : 7;
      currentRent = { items: items, total: cents(total), total2: cents(total2) };
      show('<p class="tpg-tool-note">' + T("年租金 ", "Annual rent ") + money(monthly * 12) + " → " + units(monthly * 12, 250).toLocaleString("en-MY") + " × RM " + rate + (stamp !== units(monthly * 12, 250) * rate ? T("，按最低 RM10 计算", ", minimum RM10 applied") : "") + '</p>');
      renderShare();
      finish([
        T("月租：", "Monthly rent: ") + "RM " + Number(v.rent).toLocaleString("en-MY") + "    " + T("租期：", "Lease term: ") + Number(v.years) + T(" 年", Number(v.years) === 1 ? " year" : " years"),
        T("年租金 ", "Annual rent ") + money(monthly * 12) + " → " + units(monthly * 12, 250).toLocaleString("en-MY") + " × RM " + rate + (stamp !== units(monthly * 12, 250) * rate ? T("，按最低 RM10 计算", ", minimum RM10 applied") : "")
      ], []);
    } else {
      var p = Number(v.price), hasLoan = v.loan === "1";
      var loan = hasLoan ? p * Number(v.ltv) / 100 : 0;
      var nonCitizen = isForeignInterest(v.buyer);
      var dutyCategory = v.buyer === "foreign" && v.property === "residential" ? "foreignRes" : v.buyer;
      var dutyRate = v.buyer === "foreign" ? (v.property === "residential" ? "8%" : "4%") : "";
      var dutySuffix = dutyRate ? "（" + dutyRate + "）" : "";
      buyAdd(hasLoan ? "首付" : "全款", hasLoan ? "Down payment" : "Full purchase price", p - loan);
      var firstHome = v.firstHome === "1" && firstHomeStatus(v) === "ok";
      var baseMot = transferStamp(p, dutyCategory), mot = baseMot;
      if (firstHome) mot = p <= 500000 ? 0 : cents((baseMot - transferStamp(500000, "local")) * .5);
      var saved = baseMot - mot;
      buyAdd("产权过户印花税（MOT" + (dutyRate ? " " + dutyRate : "") + "）", "Transfer stamp duty (MOT" + (dutyRate ? " " + dutyRate : "") + ")", mot);
      var spa = legalFee(p);
      buyAdd("买卖合约律师费", "SPA legal fee", spa);
      buyAdd("买卖合约律师费服务税（8%）", "Service tax on SPA legal fee (8%)", spa * .08);
      buyAdd("买卖合约律师杂费（估算）", "SPA disbursements (estimate)", Number(v.spaDisb));
      if (nonCitizen) {
        var cf = p > 1000000 ? 3000 : p > 100000 ? 500 : 200;
        var industrial = v.property === "industrial";
        var levy = industrial ? cents(p * .04) : Math.max(30000, cents(p * .03));
        buyAdd(industrial ? "柔佛州批准费（Levy，工业 4%）" : "柔佛州批准费（Levy，3%，最低 RM30,000）",
               industrial ? "Johor state levy (industrial 4%)" : "Johor state levy (3%, minimum RM30,000)", levy);
        buyAdd("柔佛州批准申请费（1 张地契）", "Johor approval application fee (one title)", 2000);
        buyAdd("同意书律师费（估算，含 8% 服务税）", "Consent legal fee (estimate, including 8% service tax)", cf * 1.08);
      }
      var extra = "", info = [
        T("售价：", "Sale price: ") + money(p) + "    " + T("买家身份：", "Buyer: ") + (zh(document) ? buyerNameZh(v.buyer) : buyerName(v.buyer)) + (nonCitizen ? "    " + T("柔佛产业类别：", "Johor property category: ") + T(PROPERTY[v.property][0], PROPERTY[v.property][1]) : ""),
        hasLoan && loan > 0 ? T("贷款比例：", "Loan margin: ") + Number(v.ltv) + "%    " + T("年利率：", "Annual interest rate: ") + Number(v.rate) + "%    " + T("贷款年限：", "Loan term: ") + Number(v.tenure) + T(" 年", Number(v.tenure) === 1 ? " year" : " years") : T("不计入贷款", "Loan not included")
      ], notes = [];
      if (loan > 0) {
        var baseLoanDuty = Math.max(10, units(loan, 1000) * 5), loanDuty = baseLoanDuty;
        if (firstHome) loanDuty = loan <= 500000 ? 0 : cents((units(loan, 1000) - 500) * 5 * .5);
        saved += baseLoanDuty - loanDuty;
        buyAdd("贷款印花税（0.5%）", "Loan stamp duty (0.5%)", loanDuty);
        var lf = legalFee(loan);
        buyAdd("贷款律师费", "Loan legal fee", lf);
        buyAdd("贷款律师费服务税（8%）", "Service tax on loan legal fee (8%)", lf * .08);
        buyAdd("贷款合约律师杂费（估算）", "Loan disbursements (estimate)", Number(v.loanDisb));
        var ir = Number(v.rate) / 1200, n = Number(v.tenure) * 12;
        var pay = ir ? loan * ir / (1 - Math.pow(1 + ir, -n)) : loan / n;
        extra = '<p class="tpg-monthly">' + T("贷款金额 ", "Loan amount ") + money(loan) + " · " + T("预计每月供款 ", "Estimated monthly payment ") + money(pay) + '</p>';
        info.push(T("贷款金额 ", "Loan amount ") + money(loan) + "    " + T("预计每月供款 ", "Estimated monthly payment ") + money(pay));
      }
      if (v.buyerComm === "1") {
        var buyerCommission = cents(p * .01), buyerCommissionSst = cents(buyerCommission * .08);
        buyAdd("Buyer Comm（售价 1% + 8% SST）", "Buyer Comm (1% of price + 8% SST)", cents(buyerCommission + buyerCommissionSst));
        extra = '<p class="tpg-tool-note">' + T("Buyer Comm：", "Buyer Comm: ") + money(buyerCommission) + ' + SST ' + money(buyerCommissionSst) + '</p>' + extra;
      }
      if (firstHome) {
        var savedText = cents(saved);
        extra = '<p class="tpg-tool-note tpg-tool-accent" data-first-home-saved>' + T("首购族节省印花税：", "First-time buyer stamp duty saved: ") + money(savedText) + '</p>' + extra;
        notes.push(T("已计算首购族印花税减免，节省 " + money(savedText) + "。按售价估算，实际以市场价值、买卖合约签署日期及 LHDN 确认为准。", "First-time buyer stamp duty relief applied; savings " + money(savedText) + ". Estimated from the sale price; actual relief depends on market value, SPA signing date and LHDN confirmation."));
      } else if (v.firstHome === "1") {
        var noRelief = firstHomeMessage(firstHomeStatus(v));
        if (noRelief) {
          extra = '<p class="tpg-tool-note" role="status">' + esc(noRelief) + '</p>' + extra;
          notes.push(noRelief);
        }
      }
      if (nonCitizen && p < 1000000) {
        var minimumPriceNote = T("售价低于柔佛非公民一般最低购买价 RM1,000,000，能否购买需律师确认。", "The price is below Johor's general minimum of RM1,000,000 for non-citizens. Confirm with a lawyer whether this purchase is allowed.");
        notes.push(minimumPriceNote);
        extra += '<p class="tpg-error" role="status">' + minimumPriceNote + '</p>';
      }
      notes.push(T("杂费为一般估算，以律师实际报价为准。不含估价费、保险费、地契限制条款的额外同意费及其他银行费用。", "Disbursements are general estimates; actual amounts follow your lawyer’s quote. Excludes valuation, insurance, additional consent fees for restricted titles and other bank charges."));
      if (nonCitizen) notes.push(T("柔佛州费用按售价及一张地契估算；若 JPPH 估值较高，可能更高。购买资格及特殊情况需律师确认。", "Johor state charges are estimated from the sale price for one title; a higher JPPH valuation may increase them. Confirm purchase eligibility and special cases with a lawyer."));
      finish(info, notes);
      show(extra);
    }
  }

  function loadCostPdf() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
    if (!pdfLoading) pdfLoading = new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = "/vendor/tools/jspdf.umd.min.js?v=portal-tools-20261230";
      el.onload = function () {
        if (window.jspdf && window.jspdf.jsPDF) resolve();
        else { pdfLoading = null; el.remove(); reject(new Error("PDF library unavailable")); }
      };
      el.onerror = function () { pdfLoading = null; el.remove(); reject(new Error("PDF library unavailable")); };
      document.head.appendChild(el);
    });
    return pdfLoading;
  }
  var pdfWatermark = null;
  function loadPdfWatermark() {
    if (!pdfWatermark) pdfWatermark = new Promise(function (resolve, reject) {
      var img = new Image();
      var timer = setTimeout(function () { fail(); }, 15000);
      function fail() {
        clearTimeout(timer);
        pdfWatermark = null;
        reject(new Error("TPG watermark unavailable"));
      }
      img.onerror = fail;
      img.onload = function () {
        clearTimeout(timer);
        try {
          var full = document.createElement("canvas");
          full.width = img.naturalWidth; full.height = img.naturalHeight;
          var c = full.getContext("2d");
          c.drawImage(img, 0, 0);
          var image = c.getImageData(0, 0, full.width, full.height), px = image.data;
          var minX = full.width, minY = full.height, maxX = -1, maxY = -1;
          // The existing TPG logo is gold on a dark grey background. Keep only the gold mark.
          for (var y = 0; y < full.height; y++) {
            for (var x = 0; x < full.width; x++) {
              var i = (y * full.width + x) * 4;
              var alpha = Math.max(0, Math.min(1, (px[i] - px[i + 2] - 12) / 58));
              var shade = Math.max(0, Math.min(1, (px[i] - 120) / 135));
              px[i] = Math.round(170 + 35 * shade);
              px[i + 1] = Math.round(126 + 34 * shade);
              px[i + 2] = Math.round(65 + 30 * shade);
              px[i + 3] = Math.round(alpha * 255);
              if (alpha > .1) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX < minX || maxY < minY) throw new Error("TPG watermark is empty");
          c.putImageData(image, 0, 0);
          var mark = document.createElement("canvas");
          mark.width = maxX - minX + 1; mark.height = maxY - minY + 1;
          mark.getContext("2d").drawImage(full, minX, minY, mark.width, mark.height, 0, 0, mark.width, mark.height);
          resolve(mark);
        } catch (e) { fail(); }
      };
      img.src = "/assets/logo-gold.jpg";
    });
    return pdfWatermark;
  }
  function drawPdfWatermark(ctx, mark) {
    if (!mark) return;
    var c = ctx.canvas, w = c.width * .6, h = w * mark.height / mark.width;
    ctx.save();
    ctx.globalAlpha = .4;
    ctx.drawImage(mark, (c.width - w) / 2, (c.height - h) / 2, w, h);
    ctx.restore();
  }
  function pdfRowBackground(ctx, color, x, y, w, h) {
    ctx.save();
    // Keep the logo visible through the light table shading, behind the text.
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  function pdfPlainText(text) {
    var s = String(text == null ? "" : text);
    var suffix = "[A-Za-z0-9\\-._~:/?#@!$&'*+,;=%()\\[\\]]*";
    var explicit = new RegExp("(?:(?:https?|ftp|file|blob)\\s*:\\s*/{0,2}|www\\.|wa\\.me/|mailto:|whatsapp:)" + suffix, "gi");
    var domain = new RegExp("(^|[^A-Za-z0-9@._-])(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\\.)+(?:com|net|org|my|io|co|me|info|biz|app|dev|site|xyz|online|link|sg)(?:\\.[a-z]{2})?(?![A-Za-z0-9-])(?:/" + suffix + ")?", "gi");
    var cleaned = s.replace(explicit, "").replace(domain, "$1");
    if (cleaned !== s) cleaned = cleaned.split(" ").filter(Boolean).join(" ");
    return cleaned;
  }
  function downloadPdfFile(doc, filename) {
    var blob = new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.hidden = true;
    document.body.appendChild(a);
    try { a.click(); }
    finally {
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }
  }
  window.TPGPdfWatermark = { load: loadPdfWatermark, draw: drawPdfWatermark, row: pdfRowBackground, text: pdfPlainText, download: downloadPdfFile };

  function costPdf() {
    update();
    if (!currentReport || !state || state.pdfBusy) return;
    var session = state, report = currentReport, a = costAgent();
    var area = state.x && state.x.area ? String(state.x.area) : "";
    var status = dialog.querySelector("[data-cost-pdf-status]");
    var button = dialog.querySelector("[data-cost-pdf]");
    session.pdfBusy = true; button.disabled = true;
    status.textContent = T("正在生成 PDF…", "Creating PDF…");
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var contactReady = window.TPGMoreTools && window.TPGMoreTools.loadContact ? window.TPGMoreTools.loadContact() : Promise.resolve();
    Promise.all([loadCostPdf(), fontsReady, contactReady, loadPdfWatermark()]).then(function (loaded) {
      if (state !== session) return;
      update();
      if (!currentReport) throw new Error("No current calculation");
      report = currentReport;
      a = costAgent();
      var c = document.createElement("canvas"); c.width = 1240; c.height = 1754;
      var ctx = c.getContext("2d"), left = 70, width = 1100;
      var font = '"Noto Sans CJK SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
      function wrap(text, max) {
        var tokens = pdfPlainText(text || "").match(/[A-Za-z0-9][A-Za-z0-9.,%:/@+\-]*|\s+|[\s\S]/g) || [];
        var out = [], line = "";
        tokens.forEach(function (t) {
          if (ctx.measureText(line + t).width <= max) { line += t; return; }
          if (line.trim()) { out.push(line.trim()); line = ""; }
          if (/^\s+$/.test(t)) return;
          Array.from(t).forEach(function (ch) {
            if (line && ctx.measureText(line + ch).width > max) { out.push(line); line = ""; }
            line += ch;
          });
        });
        if (line.trim()) out.push(line.trim());
        return out.length ? out : [""];
      }
      function lines(text, y, size, color, bold, max) {
        ctx.font = (bold ? "700 " : "400 ") + size + "px " + font;
        ctx.fillStyle = color || "#222"; ctx.textAlign = "left";
        wrap(text, max || width).forEach(function (line) { ctx.fillText(line, left, y + size); y += size + 9; });
        return y;
      }
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      drawPdfWatermark(ctx, loaded[3]);
      ctx.fillStyle = "#29231b"; ctx.fillRect(0, 0, c.width, 190);
      ctx.fillStyle = "#c9a06a"; ctx.fillRect(0, 190, c.width, 8);
      var pdfChinese = zh(document);
      function P(z, e) { return pdfChinese ? z : e; }
      var title = report.mode === "tenancy" ? P("租约印花税计算", "Tenancy Stamp Duty Calculation") : report.mode === "rent" ? P("出租产业费用明细", "Property Rental Cost Breakdown") : P("产业买卖费用明细", "Property Purchase Cost Breakdown");
      lines("The Pillars Group", 28, 40, "#e2b57e", true);
      var heading = title + P("（参考）", " (Reference)"), headingSize = 44;
      ctx.font = "700 " + headingSize + "px " + font;
      while (headingSize > 24 && ctx.measureText(heading).width > width) { headingSize--; ctx.font = "700 " + headingSize + "px " + font; }
      lines(heading, 91, headingSize, "#fff", true);
      var date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      ctx.textAlign = "right"; ctx.font = "22px " + font; ctx.fillStyle = "#eee";
      ctx.fillText(date, left + width, 65); ctx.textAlign = "left";

      var y = 222;
      if (area) y = lines(P("地区：", "Area: ") + area.slice(0, 80), y, 25, "#222", true);
      report.info.forEach(function (t) { y = lines(t, y, 23, "#444", false); });
      y += 18;

      // Reserve fixed space at the bottom for the agent's card and disclaimer.
      var cardTop = 1390, bottom = 1710;
      var noteSize = 20;
      ctx.font = "400 " + noteSize + "px " + font;
      var noteLines = [];
      report.notes.forEach(function (t) { noteLines = noteLines.concat(wrap(t, width)); });
      var tableLimit = cardTop - 35 - noteLines.length * 29;
      var amountWidth = 330;
      function layout(size) {
        var data = report.rows.concat([[report.mode === "rent" && report.tenantComm ? P("租客初期费用总计", "Tenant total upfront cost") : report.mode === "rent" || report.mode === "tenancy" ? P("总计", "Total") : P("预计初期总现金", "Estimated initial cash"), report.total]]);
        return data.map(function (r, i) {
          var last = i === report.rows.length;
          ctx.font = (last ? "700 " : "400 ") + size + "px " + font;
          var l = wrap(r[0], width - amountWidth - 45), rr = wrap(r[1], amountWidth - 30);
          return { l: l, r: rr, last: last, h: Math.max(size + 28, Math.max(l.length, rr.length) * (size + 6) + 16) };
        });
      }
      var size = 25, data = layout(size);
      while (y + data.reduce(function (sum, r) { return sum + r.h; }, 0) > tableLimit && size > 14) { size--; data = layout(size); }
      data.forEach(function (r, i) {
        pdfRowBackground(ctx, r.last ? "#eee2ce" : i % 2 === 0 ? "#faf7f1" : "#fff", left, y, width, r.h);
        ctx.font = (r.last ? "700 " : "400 ") + size + "px " + font;
        ctx.fillStyle = r.last ? "#5e4320" : "#222";
        var lh = size + 6;
        ctx.textAlign = "left";
        var ly = y + (r.h - r.l.length * lh) / 2 + size;
        r.l.forEach(function (t, j) { ctx.fillText(t, left + 18, ly + j * lh); });
        ctx.textAlign = "right";
        var ry = y + (r.h - r.r.length * lh) / 2 + size;
        r.r.forEach(function (t, j) { ctx.fillText(t, left + width - 18, ry + j * lh); });
        ctx.textAlign = "left";
        ctx.fillStyle = "#ddd2c1"; ctx.fillRect(left, y + r.h - 1, width, 1);
        y += r.h;
      });
      y += 16;
      report.notes.forEach(function (t) { y = lines(t, y, noteSize, "#555", false); });

      ctx.fillStyle = "#a57d43"; ctx.fillRect(left, cardTop, width, 3);
      var ay = lines(P("您的房产经纪", "Your property agent") + (a.name ? P("：", ": ") + a.name : ""), cardTop + 18, 28, "#222", true);
      var contact = [a.phone, a.ren].filter(Boolean).join("    ");
      if (contact) ay = lines(contact, ay, 22, "#444", false);
      ay = lines("The Pillars Group · The Roof Realty", ay, 22, "#444", false);
      // Long edited contact names are limited by the input maxlength; keep the disclaimer separate below.
      var dy = Math.max(1545, ay + 12);
      ctx.fillStyle = "#f5efe5"; ctx.fillRect(left, dy, width, bottom - dy);
      left += 18; width -= 36;
      dy = lines(P("本计算仅供参考，准确金额须由律师准备。", "This calculation is for reference only. The accurate figures must be prepared by a lawyer."), dy + 16, pdfChinese ? 29 : 23, "#30251a", true);
      left -= 18; width += 36;

      var pdf = new window.jspdf.jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true });
      pdf.addImage(c.toDataURL("image/jpeg", .92), "JPEG", 0, 0, 210, 297);
      downloadPdfFile(pdf, "TPG-" + (report.mode === "tenancy" ? "tenancy" : report.mode === "rent" ? "rental" : "purchase") + "-cost.pdf");
      return true;
    }).then(function (ok) {
      if (ok && status && status.isConnected) status.textContent = T("PDF 已下载。", "PDF downloaded.");
    }).catch(function (err) {
      console.error("TPG cost PDF:", err);
      if (status && status.isConnected) status.textContent = T("PDF 生成失败，请重试。", "Could not create the PDF. Please try again.");
    }).then(function () {
      session.pdfBusy = false;
      if (state === session) {
        var b = dialog.querySelector("[data-cost-pdf]");
        if (b) b.disabled = !currentReport;
      }
    });
  }

  function showArticleDialog() {
    var layer = dialog.querySelector("[data-article-layer]");
    if (layer) return;
    layer = document.createElement("div");
    layer.setAttribute("data-article-layer", "");
    layer.className = "tpg-article-layer";
    layer.innerHTML = '<div class="tpg-dialog-head"><h2>' + T("知识库", "Knowledge Base") + '</h2><button type="button" class="tpg-secondary" data-close-article>' + T("返回计算器", "Back to Calculator") + '</button></div>'
      + window.TPGMoreTools.article("tenancy-legal-fees");
    dialog.appendChild(layer);
    dialog.scrollTop = 0;
    layer.querySelector("[data-close-article]").focus();
  }
  dialog.addEventListener("click", function (e) {
    var back = e.target.closest("[data-close-article]");
    if (back) {
      back.closest("[data-article-layer]").remove();
      var link = dialog.querySelector("[data-open-legal-article]");
      if (link) { link.focus(); link.scrollIntoView({block:"center"}); }
    }
  });

  function open(mode, x) {
    mode = mode === "buy" || mode === "tenancy" ? mode : "rent";
    returnFocus = document.activeElement;
    state = { mode: mode, x: x || null, v: { rent: defaults("rent", x), buy: defaults("buy", x), tenancy: { rent: x && x.rent ? x.rent : "1000", term: "1", copies: "1" } } };
    renderDialog();
    if (!dialog.open) dialog.showModal();
    if (window.TPGMoreTools && window.TPGMoreTools.loadContact) window.TPGMoreTools.loadContact();
  }
  document.addEventListener("tpg-agent-contact", function () {
    var input = dialog.querySelector('[data-cost-agent="phone"]');
    if (input && state && (!state.card || state.card.phone == null)) input.value = costAgent().phone;
  });
  function close() {
    if (dialog.open) dialog.close();
    state = null;
    dialog.innerHTML = "";
    try { if (returnFocus && returnFocus.focus) returnFocus.focus(); } catch (e) {}
  }
  dialog.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) {
      var r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      return;
    }
    if (e.target.closest("[data-close]")) { close(); return; }
    if (e.target.closest("[data-open-legal-article]")) {
      // Keep the entered values so the agent can return to this calculation.
      if (window.TPGMoreTools && window.TPGMoreTools.article) showArticleDialog();
      return;
    }
    if (e.target.closest("[data-whatsapp]")) {
      update();
      var text = shareText();
      if (text) window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
      return;
    }
    if (e.target.closest("[data-copy-cost]")) { update(); copyShare(); return; }
    if (e.target.closest("[data-cost-pdf]")) { costPdf(); return; }
    if (e.target.closest("[data-reset-disb]") && state && state.mode === "buy") {
      readValues();
      state.v.buy.spaDisbManual = false;
      state.v.buy.loanDisb = LOAN_DISB_FIXED;
      dialog.querySelector('[data-f="loanDisb"]').value = LOAN_DISB_FIXED;
      update();
      return;
    }
    var mode = e.target.closest("button[data-mode]");
    if (mode && state) { readValues(); state.mode = mode.getAttribute("data-mode"); renderDialog(); }
  });
  function onEdit(e) {
    if (!state) return;
    var el = e.target;
    if (el.hasAttribute("data-share-lang")) {
      state.shareLang = el.value === "en" ? "en" : "zh";
      renderShare();
      var select = dialog.querySelector("[data-share-lang]");
      if (select) select.focus();
      return;
    }
    if (el.hasAttribute("data-cost-agent")) {
      state.card = state.card || {};
      state.card[el.getAttribute("data-cost-agent")] = el.value;
      return;
    }
    if (!el.hasAttribute("data-f")) return;
    if (state.mode === "buy" && el.getAttribute("data-f") === "tenure") state.v.buy.tenureManual = true;
    if (state.mode === "buy" && el.getAttribute("data-f") === "property" && !state.v.buy.tenureManual) {
      var nextTerm = el.value === "residential" ? 35 : 25;
      state.v.buy.tenure = nextTerm;
      dialog.querySelector('[data-f="tenure"]').value = nextTerm;
    }
    if (state.mode === "buy" && el.getAttribute("data-f") === "spaDisb" && e.type === "input") state.v.buy.spaDisbManual = true;
    if (state.mode === "rent") {
      var rv = state.v.rent;
      if (el.getAttribute("data-f") === "sec") rv.secManual = true;
      if (el.getAttribute("data-f") === "years" && !rv.secManual && Number(el.value) > 0) {
        rv.sec = defaultSecurity(el.value);
        dialog.querySelector('[data-f="sec"]').value = rv.sec;
      }
      // Changing the deposit on blur must not destroy the button being clicked.
      var tenantControl = ["tenantComm", "tenantCommMonths"].indexOf(el.getAttribute("data-f")) >= 0;
      if (e.type === "change" && !tenantControl) return;
      if (tenantControl) {
        rv[el.getAttribute("data-f")] = el.type === "checkbox" ? (el.checked ? "1" : "0") : el.value;
        dialog.querySelector("[data-tenant-comm]").hidden = rv.tenantComm !== "1";
      }
    }
    update();
    var v = state.v[state.mode];
    [].forEach.call(dialog.querySelectorAll("[data-loan]"), function (el) { el.hidden = v.loan !== "1"; });
    [].forEach.call(dialog.querySelectorAll("[data-buyer-note]"), function (el) { el.hidden = !isForeignInterest(v.buyer); });
  }
  dialog.addEventListener("input", onEdit);
  dialog.addEventListener("change", function (e) {
    if (e.target.hasAttribute("data-share-lang")) onEdit(e);
    else if (e.target.tagName === "SELECT" || e.target.type === "checkbox") onEdit(e);
  });

  btn.addEventListener("click", function () {
    if (!document.getElementById("inbox-panel").hidden) document.getElementById("inbox-close").click();
    if (!document.getElementById("fav-panel").hidden) document.getElementById("fav-close").click();
    window.TPG.openMeetingListing("tools");
  });
  page.addEventListener("click", function (e) {
    var b = e.target.closest("[data-tool]");
    if (b) open(b.getAttribute("data-tool"), null);
  });
  document.addEventListener("tpg-langchange", function () {
    renderPage();
    if (state) { readValues(); renderDialog(); }
  });
  new MutationObserver(function () {
    if (document.getElementById("app").hidden && dialog.open) close();
  }).observe(document.getElementById("app"), { attributes: true, attributeFilter: ["hidden"] });

  window.TPGTools = {
    open: open,
    calc: { rentStamp: rentStamp, transferStamp: transferStamp, legalFee: legalFee },
    sync: function (tab) {
      var on = tab === "tools";
      page.hidden = !on;
      if (on && window.TPGMoreTools && window.TPGMoreTools.loadContact) window.TPGMoreTools.loadContact();
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      if (dialog.open) close();
    }
  };
  renderPage();
  if (!document.getElementById("app").hidden && location.hash.split("?")[0] === "#tools") window.TPGTools.sync("tools");
})();
