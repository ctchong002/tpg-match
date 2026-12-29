/* TPG Tools: frontend-only cost estimates. No network requests or stored listing data. */
(function () {
  "use strict";
  var frame = document.querySelector("script[data-cat]");
  var parentTools = null;
  if (frame) {
    if (frame.getAttribute("data-cat") !== "industry") return;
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
        id: b.getAttribute("data-id") || "",
        area: b.getAttribute("data-area") || "",
        rent: positive(b.getAttribute("data-rent")),
        sale: positive(b.getAttribute("data-sale")),
        floor: b.getAttribute("data-floor") === "1",
        varies: b.getAttribute("data-varies") === "1"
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
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'
  };
  function icon(k) { return '<svg class="tpg-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[k] + '</svg>'; }

  function renderPage() {
    btn.setAttribute("aria-label", T("工具", "Tools"));
    btn.setAttribute("title", T("工具", "Tools"));
    var toolLabel = btn.querySelector(".tpg-tools-label");
    if (toolLabel) toolLabel.textContent = T("工具", "Tools");
    page.innerHTML = '<div class="tpg-tools-wrap"><h2>' + T("工具", "Tools") + '</h2>'
      + '<p class="tpg-tool-sub">' + T("帮客户快速估算租厂和买厂的费用。", "Quickly estimate rental and purchase costs for your clients.") + '</p>'
      + '<div class="tpg-tool-grid">'
      + '<button type="button" class="tpg-tool-card" data-tool="rent">' + icon("rent") + '<span><strong>' + T("租厂费用计算", "Rental Cost Calculator") + '</strong><small>' + T("预付租金、押金、印花税和律师费", "Advance rent, deposits, stamp duty and legal fees") + '</small><small class="tpg-tool-accent">' + T("印花税按 2025 年新规则（估算）", "Stamp duty under the new 2025 rules (estimate)") + '</small></span></button>'
      + '<button type="button" class="tpg-tool-card" data-tool="buy">' + icon("buy") + '<span><strong>' + T("买厂费用计算", "Purchase Cost Calculator") + '</strong><small>' + T("首付、产权过户印花税、律师费和贷款", "Down payment, transfer stamp duty, legal fees and loan") + '</small></span></button>'
      + '<a class="tpg-tool-card" href="https://www.easylaw.com.my/tenancy2025" target="_blank" rel="noopener noreferrer">' + icon("ext") + '<span><strong>EasyLaw · ' + T("2025 租约印花税计算器", "Tenancy Stamp Duty Calculator 2025") + '</strong><small>' + T("外部网站，在新标签页打开 ↗", "External website, opens in a new tab ↗") + '</small></span></a>'
      + '</div><p class="tpg-tool-sub">' + T("工业盘源卡片上的「计算费用」会自动带入该盘源的价格。", "Use Calculate Costs on an Industry listing to fill in that listing’s price.") + '</p></div>';
  }

  function field(key, label, value, attrs) {
    return '<label>' + label + '<input type="number" inputmode="decimal" data-f="' + key + '" min="0" step="any" value="' + esc(value) + '" ' + (attrs || "") + '></label>';
  }
  function defaults(mode, x) {
    if (mode === "rent") return { rent: x && x.rent ? x.rent : "", years: 2, adv: 1, sec: 2, util: 0.5, copies: 0, secManual: false };
    return { price: x && x.sale ? x.sale : "", buyer: "local", consent: "1", loan: "1", ltv: 70, rate: 4.5, tenure: 20 };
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

  // Same tenancy legal-fee ranges as https://ctchong-industrial.com/tools/rental-calculator/
  function rentalLegalFee(monthly, years) {
    var lo, hi;
    if (years > 3) {
      lo = hi = monthly <= 10000 ? Math.max(1000, monthly * 0.6) : monthly * 0.3;
      if (monthly > 10000) hi = monthly * 0.5;
    } else {
      lo = hi = monthly <= 10000 ? Math.max(500, monthly * 0.3) : monthly * 0.15;
      if (monthly > 10000) hi = monthly * 0.25;
    }
    lo = cents(lo); hi = cents(hi);
    return { lo: lo, hi: hi, sstLo: cents(lo * 0.08), sstHi: cents(hi * 0.08) };
  }

  var currentRent = null;
  function shareText() {
    if (!state || state.mode !== "rent" || !currentRent) return "";
    var d = currentRent, v = state.v.rent;
    var english = (state.shareLang || (zh(document) ? "zh" : "en")) === "en";
    function L(z, e) { return english ? e : z; }
    var lines = ["*" + L("租厂费用明细", "Rental Cost Breakdown") + "*"];
    if (state.x && state.x.id) lines.push(L("盘源编号：", "Listing: ") + state.x.id);
    lines.push(L("月租：", "Monthly rent: ") + money(Number(v.rent)));
    lines.push(L("租期：", "Lease term: ") + Number(v.years) + L(" 年", Number(v.years) === 1 ? " year" : " years"));
    lines.push("");
    d.items.forEach(function (it) {
      lines.push("• " + L(it.z, it.e) + L("：", ": ") + range(it.a, it.b));
    });
    lines.push("");
    lines.push("*" + L("总计：", "Total: ") + range(d.total, d.total2) + "*");
    lines.push("");
    lines.push(L("印花税按 2025 年新规则（估算）。以上费用为估算，仅供参考，实际金额以律师楼、LHDN 及双方确认为准。",
                 "Stamp duty under the new 2025 rules (estimate). All amounts are estimates for reference only; actual amounts are subject to confirmation by the solicitor, LHDN and both parties."));
    return lines.join("\n");
  }
  function renderShare() {
    var box = dialog.querySelector(".tpg-share");
    if (!box) return;
    if (!currentRent || !state || state.mode !== "rent") { box.innerHTML = ""; return; }
    var lang = state.shareLang || (zh(document) ? "zh" : "en");
    box.innerHTML = '<div class="tpg-share-actions"><label>' + T("分享语言", "Message language")
      + '<select data-share-lang>' + option("zh", "中文", lang) + option("en", "English", lang) + '</select></label>'
      + '<button type="button" class="tpg-share-wa" data-whatsapp>' + T("生成 WhatsApp", "Generate WhatsApp") + '</button>'
      + '<button type="button" class="tpg-secondary" data-copy-cost>' + T("复制明细", "Copy Breakdown") + '</button></div>'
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

  function renderDialog() {
    if (!state) return;
    var x = state.x, m = state.mode, v = state.v[m];
    var h = '<div class="tpg-dialog-head"><h2 id="tpg-cost-title">' + (m === "rent" ? T("租厂费用计算", "Rental Cost Calculator") : T("买厂费用计算", "Purchase Cost Calculator")) + (x && x.id ? " · " + esc(x.id) : "") + '</h2>'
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
      h += '<p class="tpg-tool-accent tpg-rule">' + T("印花税按 2025 年新规则（估算）", "Stamp duty under the new 2025 rules (estimate)") + '</p>'
        + '<div class="tpg-fields">'
        + field("rent", T("月租（RM）", "Monthly rent (RM)"), v.rent)
        + field("years", T("租期（年）", "Lease term (years)"), v.years, 'max="100"')
        + field("adv", T("预付租金（月数）", "Advance rent (months)"), v.adv)
        + field("sec", T("租赁押金（月数）", "Security deposit (months)"), v.sec)
        + field("util", T("水电押金（月数）", "Utility deposit (months)"), v.util)
        + field("copies", T("额外盖章副本（份）", "Additional stamped copies"), v.copies, 'max="100" step="1"')
        + '</div>' + '<p class="tpg-tool-note">' + T("默认租赁押金：1 至 2 年 2 个月，3 年或以上 3 个月。所有项目均可按实际调整。", "Default security deposit: 2 months for 1–2 years, 3 months for 3 years or longer. All fields can be adjusted.") + '</p>';
    } else {
      h += '<div class="tpg-fields">' + field("price", T("售价（RM）", "Sale price (RM)"), v.price)
        + '<label>' + T("买家身份", "Buyer") + '<select data-f="buyer">'
        + option("local", T("马来西亚公民、永久居民或本地公司", "Malaysian citizen, permanent resident or local company"), v.buyer)
        + option("foreign", T("外资：工厂、商业或其他非住宅", "Foreign buyer: factory, commercial or other non-residential"), v.buyer)
        + option("foreignRes", T("外资：住宅", "Foreign buyer: residential"), v.buyer)
        + '</select></label></div>'
        + '<div data-consent ' + (v.buyer === "foreign" ? "" : "hidden") + '>' + check("consent", T("计入柔佛工业产业外资同意书费用（1 张地契）", "Include Johor industrial foreign-interest consent costs (one title)"), v.consent) + '</div>'
        + check("loan", T("计入贷款（可选）", "Include loan (optional)"), v.loan)
        + '<div class="tpg-fields tpg-three" data-loan ' + (v.loan === "1" ? "" : "hidden") + '>'
        + field("ltv", T("贷款比例（%）", "Loan percentage (%)"), v.ltv, 'max="100"')
        + field("rate", T("年利率（%）", "Annual interest rate (%)"), v.rate, 'max="100"')
        + field("tenure", T("贷款年限（年）", "Loan term (years)"), v.tenure, 'max="100"')
        + '</div>';
    }
    h += '<div class="tpg-result" aria-live="polite"></div>';
    if (m === "rent") {
      h += '<div class="tpg-share"></div>'
        + '<p class="tpg-tool-note">' + T("全年租金每 RM250 或不足 RM250：租期 1 年或以下 RM1；超过 1 年至 3 年 RM3；超过 3 年至 5 年 RM5；超过 5 年 RM7。不再有 RM2,400 豁免，正本最低 RM10。每份额外副本 RM10。默认只算正本。", "For every RM250 or part of annual rent: up to 1 year RM1; over 1 to 3 years RM3; over 3 to 5 years RM5; over 5 years RM7. The RM2,400 exemption no longer applies. Minimum duty on the original is RM10. Each additional copy is RM10. Only the original is included by default.")
        + ' <a href="https://www.hasil.gov.my/wp-content/uploads/Stamp-Act-Act-378-online-version-as-at-1-January-2026.pdf" target="_blank" rel="noopener noreferrer">LHDN</a> · <a href="https://www.easylaw.com.my/tenancy2025" target="_blank" rel="noopener noreferrer">EasyLaw ↗</a></p>'
        + '<p class="tpg-tool-note">' + T("律师费按《2023 年律师酬金令》估算，另加 8% 服务税。押金由双方协商。假设月租不变。", "Legal fees are estimated under SRO 2023, plus 8% service tax. Deposits are negotiable. Monthly rent is assumed to stay the same.") + '</p>';
    } else {
      h += '<p class="tpg-tool-note">' + T("外资购买非住宅的过户印花税为 4%，住宅为 8%。律师费按未折扣的《2023 年律师酬金令》估算，另加 8% 服务税。不含杂费、估价费和地契注册费。", "Foreign buyers pay 4% transfer duty on non-residential property and 8% on residential property. Legal fees use undiscounted SRO 2023 rates, plus 8% service tax. Excludes disbursements, valuation and land registration fees.") + '</p>';
    }
    h += '<p class="tpg-tool-note">' + T("估算，仅供参考。实际金额以律师楼、LHDN 和银行为准。", "Estimate for reference only. Actual amounts are confirmed by the solicitor, LHDN and the bank.") + '</p>';
    dialog.innerHTML = h;
    update();
  }

  function update() {
    if (!state) return;
    readValues();
    currentRent = null;
    var shareBox = dialog.querySelector(".tpg-share");
    if (shareBox) shareBox.innerHTML = "";
    var m = state.mode, v = state.v[m], out = dialog.querySelector(".tpg-result");
    var rows = [], total = 0, total2 = 0;
    function add(label, a, b) {
      if (b == null) b = a;
      rows.push([label, range(a, b)]);
      total += a; total2 += b;
    }
    function show(extra) {
      out.innerHTML = '<table><tbody>' + rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join("")
        + '<tr class="tpg-total"><th scope="row">' + (m === "rent" ? T("总计", "Total") : T("预计初期总现金", "Estimated initial cash")) + '</th><td>' + range(total, total2) + '</td></tr></tbody></table>' + (extra || "");
    }
    var primary = m === "rent" ? v.rent : v.price;
    if (primary === "" || Number(primary) === 0) {
      out.innerHTML = '<p class="tpg-tool-sub">' + T("输入价格后显示估算结果。", "Enter a price to see the estimate.") + '</p>';
      return;
    }
    var keys = m === "rent" ? ["rent","years","adv","sec","util","copies"] : ["price"];
    if (m === "buy" && v.loan === "1") keys = keys.concat(["ltv","rate","tenure"]);
    var invalid = keys.some(function (k) {
      var n = Number(v[k]);
      return v[k] === "" || !isFinite(n) || n < 0;
    });
    if (m === "rent" && (Number(v.years) <= 0 || Number(v.years) > 100 || Number(v.copies) > 100 || Math.floor(Number(v.copies)) !== Number(v.copies))) invalid = true;
    if (m === "buy" && v.loan === "1" && (Number(v.ltv) > 100 || Number(v.rate) > 100 || Number(v.tenure) <= 0 || Number(v.tenure) > 100)) invalid = true;
    if (invalid) {
      out.innerHTML = '<p class="tpg-error" role="alert">' + T("请检查输入：金额和月数不能小于 0，租期和贷款年限须大于 0 且不超过 100 年，副本须为 0 至 100 的整数，贷款比例和利率不能超过 100%。", "Check your entries. Amounts and months cannot be negative; lease and loan terms must be over 0 and up to 100 years; copies must be a whole number from 0 to 100; loan percentage and interest cannot exceed 100%.") + '</p>';
      return;
    }
    if (m === "rent") {
      var monthly = Number(v.rent), years = Number(v.years), stamp = rentStamp(monthly, years), copies = Number(v.copies);
      var items = [];
      function rentAdd(z, e, a, b) {
        a = cents(a); b = b == null ? a : cents(b);
        items.push({ z: z, e: e, a: a, b: b });
        add(T(z, e), a, b);
      }
      rentAdd("预付租金（" + Number(v.adv) + " 个月）", "Advance rent (" + Number(v.adv) + " months)", monthly * Number(v.adv));
      rentAdd("租赁押金（" + Number(v.sec) + " 个月）", "Security deposit (" + Number(v.sec) + " months)", monthly * Number(v.sec));
      rentAdd("水电押金（" + Number(v.util) + " 个月）", "Utility deposit (" + Number(v.util) + " months)", monthly * Number(v.util));
      rentAdd("印花税按 2025 年新规则（估算）", "Stamp duty under the new 2025 rules (estimate)", stamp);
      if (copies) rentAdd("副本印花税（" + copies + " 份）", "Stamp duty on additional copies (" + copies + ")", copies * 10);
      rentAdd("印花税手续费", "Stamp duty processing fee", 20);
      var legal = rentalLegalFee(monthly, years);
      rentAdd("租约律师费", "Tenancy agreement legal fee", legal.lo, legal.hi);
      rentAdd("律师费服务税（8%）", "Service tax on legal fee (8%)", legal.sstLo, legal.sstHi);
      var commission = cents(monthly * 0.5);
      rentAdd("经纪人佣金（半个月租金）", "Agent commission (half month's rent)", commission);
      rentAdd("经纪人佣金服务税（8%）", "Service tax on agent commission (8%)", commission * 0.08);
      var rate = years <= 1 ? 1 : years <= 3 ? 3 : years <= 5 ? 5 : 7;
      currentRent = { items: items, total: cents(total), total2: cents(total2) };
      show('<p class="tpg-tool-note">' + T("年租金 ", "Annual rent ") + money(monthly * 12) + " → " + units(monthly * 12, 250).toLocaleString("en-MY") + " × RM " + rate + (stamp !== units(monthly * 12, 250) * rate ? T("，按最低 RM10 计算", ", minimum RM10 applied") : "") + '</p>');
      renderShare();
    } else {
      var p = Number(v.price), hasLoan = v.loan === "1";
      var loan = hasLoan ? p * Number(v.ltv) / 100 : 0;
      add(hasLoan ? T("首付", "Down payment") : T("全款", "Full purchase price"), p - loan);
      add(T("产权过户印花税（MOT）", "Transfer stamp duty (MOT)"), transferStamp(p, v.buyer));
      var spa = legalFee(p);
      add(T("买卖合约律师费", "SPA legal fee"), spa);
      add(T("买卖合约律师费服务税（8%）", "Service tax on SPA legal fee (8%)"), spa * .08);
      if (v.buyer === "foreign" && v.consent === "1") {
        var cf = p > 1000000 ? 3000 : p > 100000 ? 500 : 200;
        add(T("柔佛州同意书费用（4%）及 RM2,000 申请费", "Johor consent (4%) and RM2,000 application fee"), p * .04 + 2000);
        add(T("同意书律师费（含 8% 服务税）", "Consent legal fee (including 8% service tax)"), cf * 1.08);
      }
      var extra = "";
      if (loan > 0) {
        add(T("贷款印花税（0.5%）", "Loan stamp duty (0.5%)"), Math.max(10, units(loan, 1000) * 5));
        var lf = legalFee(loan);
        add(T("贷款律师费", "Loan legal fee"), lf);
        add(T("贷款律师费服务税（8%）", "Service tax on loan legal fee (8%)"), lf * .08);
        var ir = Number(v.rate) / 1200, n = Number(v.tenure) * 12;
        var pay = ir ? loan * ir / (1 - Math.pow(1 + ir, -n)) : loan / n;
        extra = '<p class="tpg-monthly">' + T("贷款金额 ", "Loan amount ") + money(loan) + " · " + T("预计每月供款 ", "Estimated monthly payment ") + money(pay) + '</p>';
      }
      show(extra);
    }
  }

  function open(mode, x) {
    mode = mode === "buy" ? "buy" : "rent";
    returnFocus = document.activeElement;
    state = { mode: mode, x: x || null, v: { rent: defaults("rent", x), buy: defaults("buy", x) } };
    renderDialog();
    if (!dialog.open) dialog.showModal();
  }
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
    if (e.target.closest("[data-whatsapp]")) {
      update();
      var text = shareText();
      if (text) window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
      return;
    }
    if (e.target.closest("[data-copy-cost]")) { update(); copyShare(); return; }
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
    if (!el.hasAttribute("data-f")) return;
    if (state.mode === "rent") {
      var rv = state.v.rent;
      if (el.getAttribute("data-f") === "sec") rv.secManual = true;
      if (el.getAttribute("data-f") === "years" && !rv.secManual && Number(el.value) > 0) {
        rv.sec = defaultSecurity(el.value);
        dialog.querySelector('[data-f="sec"]').value = rv.sec;
      }
      // Changing the deposit on blur must not destroy the button being clicked.
      if (e.type === "change") return;
    }
    update();
    var v = state.v[state.mode];
    var loan = dialog.querySelector("[data-loan]"), consent = dialog.querySelector("[data-consent]");
    if (loan) loan.hidden = v.loan !== "1";
    if (consent) consent.hidden = v.buyer !== "foreign";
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
    calc: { rentStamp: rentStamp, transferStamp: transferStamp, legalFee: legalFee, rentalLegalFee: rentalLegalFee },
    sync: function (tab) {
      var on = tab === "tools";
      page.hidden = !on;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      if (dialog.open) close();
    }
  };
  renderPage();
  if (!document.getElementById("app").hidden && location.hash.split("?")[0] === "#tools") window.TPGTools.sync("tools");
})();
