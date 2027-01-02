/* Additional agent tools. Uses the signed-in portal's existing data; no database writes. */
(function () {
  "use strict";
  var TPG = window.TPG, home = document.getElementById("pane-tools");
  if (!TPG || !home) return;
  var V = "portal-tools-20261230";
  function T(z, e) { return /^zh/i.test(document.documentElement.lang) ? z : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function num(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function N(v) { return num(v) ? Math.round(num(v)).toLocaleString("en-MY") : "–"; }
  function RM(v) { return "RM " + Math.round(num(v)).toLocaleString("en-MY"); }
  var TYPES = {
    D:["独立式工厂","Detached factory"],S:["半独立式工厂","Semi-D factory"],C:["簇式工厂","Cluster factory"],T:["排厂","Terrace factory"],
    W:["仓库","Warehouse"],F:["工厂","Factory"],L:["地皮","Land"],P:["店面","Shoplot"],B:["出顶生意","Business takeover"],
    E:["办公室","Office"],K:["商业楼","Commercial building"],H:["宿舍","Hostel"],O:["开放式棚","Open shed"],X:["数据中心","Data centre"]
  };
  var page = document.createElement("div");
  page.id = "pane-tools-more"; page.className = "pane scroll tpg-tools"; page.hidden = true;
  home.after(page);
  var current = "", selected = [], chartKind = "rent", mapArea = "", map = null, generation = 0, boundaryData = null;
  var cardEdits = {};
  var loaded = {};

  function load(src, css) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (resolve, reject) {
      var el = document.createElement(css ? "link" : "script");
      if (css) { el.rel = "stylesheet"; el.href = src; } else el.src = src;
      el.onload = resolve;
      el.onerror = function () { delete loaded[src]; el.remove(); reject(new Error("Could not load " + src)); };
      document.head.appendChild(el);
    });
    return loaded[src];
  }
  function typeName(t) { return TYPES[t] ? T(TYPES[t][0], TYPES[t][1]) : String(t || "–"); }
  function getIndustry() {
    return TPG.getData("industry").then(function (d) {
      return (d.FDATA.L || []).map(function (x, i) {
        var a = d.FDATA.areas[x.a] || ["", ""];
        var t = x.t || "";
        var cat = t === "L" ? "L" : t === "B" ? "B" : ["P","E","H","K"].indexOf(t) >= 0 ? "C" : "I";
        return {
          key:"industry:"+x.id, category:"industry", id:String(x.id || ""), pid:String(d.listingIds[i]),
          area:String(a[0] || ""), district:String(a[1] || a[0] || ""), type:typeName(t), cat:cat,
          rent:(x.sr === "r" || x.sr === "b" || !x.sr) ? num(x.rent) : 0,
          sale:(x.sr === "s" || x.sr === "b" || !x.sr) ? num(x.sale) : 0,
          bu:num(x.bu), land:num(x.ld), amp:num(x.amp),
          ceiling:num(x.cm) || (num(x.cf) ? Math.round(num(x.cf)*0.3048*10)/10 : 0),
          tenure:x.ten === "F" ? T("永久地契","Freehold") : x.ten === "L" ? T("租赁地契","Leasehold") : "–",
          industry:{L:T("轻工业","Light industry"),M:T("中工业","Medium industry"),H:T("重工业","Heavy industry")}[x.ind] || "–"
        };
      });
    });
  }
  function getResidential() {
    return TPG.getData("residential").then(function (d) {
      return (d.RES.L || []).map(function (r, i) {
        return {
          key:"residential:"+r[0], category:"residential", id:String(r[0] || ""), pid:String(d.listingIds[i]),
          area:String(r[18] || d.RES.areas[r[17]] || ""), district:"",
          type:String(d.RES.types[r[2]] || T("住宅","Residential")), cat:"R",
          rent:num(r[15]), sale:num(r[14]), bu:num(r[7]), land:num(r[6]), amp:0, ceiling:0,
          tenure:r[12] === "FH" ? T("永久地契","Freehold") : r[12] === "LH" ? T("租赁地契","Leasehold") : "–", industry:"–"
        };
      });
    });
  }
  function prices(x) {
    var p=[];
    if (x.rent) p.push(T("租 ","Rent ") + RM(x.rent) + T("/月","/mo"));
    if (x.sale) p.push(T("售 ","Sale ") + RM(x.sale));
    return p.join(" · ") || T("未注明价格","Price not stated");
  }
  function find(list,key) { for (var i=0;i<list.length;i++) if(list[i].key===key) return list[i]; return null; }
  function calcData(x) { return {area:x.area,rent:x.rent,sale:x.sale}; }
  function destroyMap() { if(map){map.remove();map=null;} boundaryData=null; }

  // Group the tools hub into two clear sections.
  function decorateHome() {
    var wrap=home.querySelector(".tpg-tools-wrap"), grid=wrap && wrap.querySelector(".tpg-tool-grid");
    if(!grid || wrap.querySelector("[data-extra]")) return;
    var paths={
      compare:'<path d="M4 4h7v16H4zM13 4h7v16h-7zM6 8h3m6 0h3M6 12h3m6 0h3"/>',
      chart:'<path d="M4 20V10m5 10V4m5 16v-7m5 7V7M2 20h20"/>',
      map:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
      knowledge:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16M8 7h7M8 11h7"/>'
    };
    function card(k,title,desc){
      return '<button type="button" class="tpg-tool-card" data-extra="'+k+'"><svg class="tpg-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[k]+'</svg><span><strong>'+title+'</strong><small>'+desc+'</small></span></button>';
    }
    var external=grid.querySelector("a");
    grid.insertBefore(document.createRange().createContextualFragment(card("compare",T("收藏比较和客户 PDF","Compare and Client PDF"),T("选 2 至 3 间收藏盘源，导出带有自己名片的 PDF。","Compare 2–3 favourites and export a PDF with your own contact card."))),external);
    grid.style.gridTemplateColumns="";
    grid.classList.add("tpg-grid-four");
    var h1=document.createElement("h3"); h1.className="tpg-section-title"; h1.textContent=T("客户报价和介绍","Client Offers and Presentations");
    grid.before(h1);
    var h2=document.createElement("h3"); h2.className="tpg-section-title"; h2.textContent=T("地区和行情","Areas and Asking Prices");
    grid.after(h2);
    var g2=document.createElement("div"); g2.className="tpg-tool-grid tpg-grid-two";
    g2.innerHTML=card("chart",T("地区每平方尺叫价","Area Asking Prices per sq ft"),T("工厂租金、工厂售价和地皮售价的中位数。叫价，非成交价。","Median factory rents, factory sale prices and land sale prices. Asking prices, not transactions."))
      +card("map",T("柔佛地图","Johor Map"),T("点地区查看盘源编号，并可直接计算费用。","Select an area to see listing codes and calculate costs."));
    h2.after(g2);
    var h3=document.createElement("h3"); h3.className="tpg-section-title"; h3.textContent=T("团队资料","Team Resources");
    var g3=document.createElement("div"); g3.className="tpg-tool-grid tpg-grid-two";
    g3.innerHTML=card("knowledge",T("知识库","Knowledge Base"),T("查看租约律师费和印花税说明等参考资料。","Reference articles on tenancy legal fees, stamp duty and more."));
    g2.after(h3,g3);
    var notes=wrap.querySelectorAll(":scope > p.tpg-tool-sub");
    if(notes[0]) notes[0].textContent=T("常用工具集中在这里。盘源卡片上也可以直接计算费用。","All common tools are here. You can also calculate costs directly from listing cards.");
    if(notes[1]) notes[1].remove();
  }

  // my_access returns only the name. Read this signed-in agent's phone from existing tables.
  var contactEmail="",contactPhone="",contactRequest=null,contactLoaded=false;
  function loadAgentContact() {
    var a=TPG.access || {}, email=String(a.email || "");
    if(window.TPG_TEST || !email || !TPG.sb || a.phone) return Promise.resolve();
    if(contactEmail!==email){contactEmail=email;contactPhone="";contactRequest=null;contactLoaded=false;}
    if(contactRequest) return contactRequest;
    if(contactLoaded) return Promise.resolve();
    function query(table) {
      try {
        return Promise.resolve(TPG.sb.from(table).select("phone").eq("email",email).maybeSingle()).then(function(r){
          if(r && r.error) throw r.error;
          return String((r && r.data && r.data.phone) || "").trim();
        });
      } catch(e) { return Promise.reject(e); }
    }
    var failed=false;
    var req=query("allowlist").catch(function(){failed=true;return "";}).then(function(phone){
      if(phone)return phone;
      return query("profiles").catch(function(){failed=true;return "";});
    }).then(function(phone){
      if(contactEmail!==email || !TPG.access || String(TPG.access.email || "")!==email)return;
      contactPhone=phone;
      contactLoaded=!!phone || !failed;
      contactRequest=null;
      if(phone){
        if(cardEdits.phone==null)[].forEach.call(page.querySelectorAll('[data-agent="phone"]'),function(el){el.value=phone;});
        document.dispatchEvent(new CustomEvent("tpg-agent-contact"));
      }
    });
    contactRequest=req;
    return Promise.race([req,new Promise(function(resolve){setTimeout(resolve,5000);})]);
  }
  function agentInfo() {
    var a=TPG.access || {}, sig=[];
    try { sig=String((window.TPGSettings && TPGSettings.get().wa_signature) || "").split("\n"); } catch(e) {}
    return {
      name:cardEdits.name != null ? cardEdits.name : String(a.full_name || sig[0] || ""),
      phone:cardEdits.phone != null ? cardEdits.phone : String(a.phone || (contactEmail && contactEmail===String(a.email || "") ? contactPhone : "") || ""),
      ren:String(a.ren || "")
    };
  }

  // Knowledge base: add another article to this list to publish it.
  // Each section has a Chinese heading and a list of Chinese paragraphs.
  var KNOWLEDGE_ARTICLES = [
    {
      "id": "property-loan-summary",
      "title": "马来西亚产业贷款成数与年限（简表）",
      "titleEn": "Malaysia Property Loan Margins and Tenures (Summary)",
      "summary": "个人、公司、外国人和永久居民购买住宅及非住宅产业的贷款参考。",
      "summaryEn": "Loan reference for individuals, companies, foreigners and permanent residents buying residential or non-residential property.",
      "english": "Reference only. The bank makes the final decision on the loan margin, tenure and conditions.",
      "intro": "贷款成数指贷款占产业计算价值的比例。",
      "table": {
        "headers": [
          "买家 Buyer",
          "产业 Property",
          "最高贷款成数 Max margin",
          "最长年限 Max tenure",
          "贷款结束年龄 Age cap",
          "备注 Notes"
        ],
        "rows": [
          [
            "个人 Individual",
            "住宅 Residential",
            "第1、2笔一般最高90%；第3笔起最高70%",
            "35年，或到70岁，以先到者为准",
            "70岁",
            "第3笔起70%及最长35年为国家银行规定；90%及70岁为银行惯例"
          ],
          [
            "公司 Company",
            "住宅 Residential",
            "60%",
            "一般较短，视银行而定",
            "视银行而定",
            "国家银行（BNM）规定；通常需要董事担保"
          ],
          [
            "个人 Individual",
            "非住宅 Non-residential（工厂、仓库、店面）",
            "85%",
            "30年（大多银行都是批准25年）",
            "视银行而定",
            "一般银行做法，各银行可能不同"
          ],
          [
            "公司 Company",
            "非住宅 Non-residential（工厂、仓库、店面）",
            "85%",
            "25年",
            "视银行而定",
            "一般银行做法；通常需要董事担保"
          ],
          [
            "外国人／永久居民 Foreigner / PR",
            "住宅／非住宅 Residential / Non-residential",
            "视银行而定",
            "视银行而定",
            "视银行而定",
            "银行惯例，各银行不同"
          ]
        ]
      },
      "tableNote": "以上仅供参考，实际贷款成数、年限及条件以银行最终批准为准。",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "个人买住宅，最多可以贷多少、贷多少年？",
              "个人第一笔和第二笔住宅贷款一般最高90%，第三笔起最高70%。最长贷款年限为35年，或到70岁，以先到者为准。"
            ],
            [
              "第三笔房贷是怎样计算的？",
              "按借款人名下尚未还清的住宅贷款计算，包括联名房贷和伊斯兰住宅融资。如果已有两笔未还清的房贷，按国家银行规定，新房贷最高70%。"
            ],
            [
              "公司买住宅可以贷多少、贷几年？",
              "公司购买住宅，贷款最高为60%，这是国家银行（BNM）的规定，第一笔住宅贷款就适用。贷款年限一般较短，视银行而定，通常需要董事担保。"
            ],
            [
              "个人买工厂、仓库或店面，可以贷多少、贷几年？",
              "个人购买工厂、仓库或店面等非住宅产业，一般最高贷款85%，最长30年（大多银行都是批准25年）。这是一般银行做法。"
            ],
            [
              "公司买工厂、仓库或店面，可以贷多少、贷几年？",
              "公司购买工厂、仓库或店面等非住宅产业，一般最高贷款85%，最长25年，通常需要董事担保。这是一般银行做法。"
            ],
            [
              "外国人和永久居民可以贷多少、贷几年？",
              "外国人和永久居民（PR）购买住宅或非住宅产业，贷款成数和年限都视银行而定。"
            ],
            [
              "贷款成数是按什么价格计算的？",
              "按扣除发展商折扣和回扣后的净价计算。银行通常取购价和银行估价中较低的一个作为计算基础。"
            ],
            [
              "DSR 怎么算？贷款最长可以多少年？",
              "DSR＝每月全部债务还款（包括新贷款）÷每月净收入。门户计算器的估算默认值：月净收入低于RM5,000为50%，RM5,000至RM10,000为70%，高于RM10,000为80%；各银行标准不同。个人住宅贷款最长35年，或到70岁，以先到者为准。个人或公司购买工厂、仓库、店面：个人最长30年（大多银行都是批准25年）；公司最长25年（通常需要董事担保）。公司购买住宅，年限一般较短，视银行而定。"
            ],
            [
              "产业计算器默认用多少贷款年限？",
              "产业买卖计算器的贷款年限默认：非住宅（工厂、仓库、店面）25年，住宅35年，可以自行修改。贷款能力 DSR 计算器默认25年，住宅可改为35年。这些只是计算用的默认值。"
            ],
            [
              "什么是贷款锁定期？",
              "如果在锁定期内提前全部还清贷款、转贷或卖房，银行可能收取提前结清费。锁定期和费用视银行及贷款产品而定，请查看银行批准信。"
            ],
            [
              "MRTA 和 MLTA 有什么区别？",
              "MRTA 的保障额随时间递减，MLTA 的保障额固定，保费通常较高。银行一般将这两种房贷人寿保障列为自愿，抵押产业本身则通常需要购买火险或屋主保险。"
            ],
            [
              "伊斯兰贷款和传统贷款有什么区别？",
              "传统贷款收取利息；伊斯兰融资符合伊斯兰教法，银行通过符合教法的合约赚取利润。两种住宅贷款都适用国家银行的贷款成数规定。"
            ],
            [
              "公司贷款需要董事担保吗？",
              "通常需要。公司购买住宅或非住宅产业时，银行通常会要求董事提供个人担保；具体要求视银行而定。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，实际贷款成数、年限及条件以银行最终批准为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Bank Negara Malaysia: LTV for third housing loan (2010)",
          "url": "https://www.bnm.gov.my/-/measures-in-promoting-a-stable-and-sustainable-property-market-and-sound-financial-and-debt-management-of-households"
        },
        {
          "label": "Bank Negara Malaysia: Financial Stability Report 2011 (non-individual LTV)",
          "url": "https://www.bnm.gov.my/documents/20124/856386/cp01.pdf"
        },
        {
          "label": "Bank Negara Malaysia: Maximum property financing tenure (2013)",
          "url": "https://www.bnm.gov.my/news/measures-to-further-promote-a-sound-and-sustainable-household-sector/"
        }
      ]
    },
    {
      id: "tenancy-legal-fees",
      title: "租约律师费怎么算（SRO 2023）",
      titleEn: "How Tenancy Agreement Legal Fees Are Calculated (SRO 2023)",
      summary: "租约和长约的律师费参考，以及 2025 年起的租约印花税。",
      summaryEn: "Legal fee reference for tenancies and leases, and tenancy stamp duty from 2025.",
      english: "Tenancy legal fees depend on the solicitor's quote. Enter the quoted fee in the Property Rental Calculator yourself; the calculator calculates stamp duty automatically.",
      intro: "依据《2023 年律师收费令》(Solicitors' Remuneration Order 2023) 第二附表，2023 年 7 月 15 日起生效。",
      sections: [
        { heading: "律师费", items: [
          ["租约 Tenancy", "月租 RM10,000 或以下，收月租的 30%，最低 RM500；月租超过 RM10,000，收月租的 15% 至 25%，由律师决定。"],
          ["长约 Lease", "月租 RM10,000 或以下，收月租的 60%，最低 RM1,000；月租超过 RM10,000，收月租的 30% 至 50%。"],
          ["", "以上另加 8% SST，不含杂费；租约律师费不可打折。"],
          ["", "实际收费以律师报价为准，所以计算器里律师费留空，由经纪人填写。"]
        ] },
        { heading: "印花税（2025 年起）", items: [
          ["", "全年租金每 RM250 或不足 RM250 计一份；1 年或以下 RM1，超过 1 至 3 年 RM3，超过 3 至 5 年 RM5，超过 5 年 RM7；最低 RM10；另加副本每份 RM10。"]
        ] },
        { heading: "出租产业计算：可选佣金", items: [
          ["", "佣金默认为不计入。选择半个月或 1 个月租金后，佣金会以一行「佣金（含 SST）」计入总计；不选择则不计佣金。所有计算器的 SST 都并入所属费用，页面和 PDF 标注「（含 SST）」，总数不变。"],
          ["", "Property Rental Calculator: no commission by default. If half a month or 1 month's rent is selected, the commission is included in the total as one line, Commission (incl. SST). All calculators include SST in the corresponding fee on screen and in PDFs; totals are unchanged. Otherwise, no commission is included."]
        ] }
      ],
      sources: [
        { label: "Richard Wee Chambers: The Solicitors' Remuneration Order 2023", url: "https://www.richardweechambers.com/the-solicitors-remuneration-order-2023/" },
        { label: "Finance Act 2024 (Act 862)", url: "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/2592589_BI/Act%20862%20-FINANCE%20ACT%202024.pdf" }
      ]
    },
    {
      "id": "new-home-purchase",
      "title": "买新盘（住宅）：流程、交屋、保修与管理费",
      "titleEn": "Buying a New Home: Process, Handover, Defects and Fees",
      "summary": "从选单位、签买卖合约、分期付款到交屋，以及 24 个月保修期、报修、管理费和维修基金。",
      "summaryEn": "From choosing a unit and signing the SPA to progressive payment and handover, plus the 24-month defect liability period, repairs, maintenance charges and sinking fund.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "向发展商买新住宅，流程是怎样的？",
              "答：向发展商买新住宅，标准买卖合约规定在签买卖合约（SPA）时立即付楼价的 10%，这 10% 是分期付款的第一期。根据《1989 年房屋发展（管制及执照）条例》，发展商不能收取买卖合约以外的款项，所以选单位时不需要付订金（booking fee）。一般流程是： 1. 选好单位。 2. 签买卖合约（SPA），签约时立即付楼价的 10%，这 10% 是分期付款的第一期。有地契的排屋、半独立式等用附表 G（Schedule G）；公寓、服务式公寓等分层单位用附表 H（Schedule H）。 3. 按工程进度分期付款（progressive payment），通常由银行贷款支付。 4. 工程完成并取得完工及符合证书（CCC）后，发展商发出交屋通知。 5. 买家付清交屋时应付的款项，领取钥匙，即取得空置管有权（vacant possession, VP）。 另外，住房及地方政府部长在 2026 年 12 月宣布，2027 年 1 月 1 日起增设购房选择权（Option to Purchase）：买家可用最多 5% 的订金锁定单位和楼价，订金须存入经审计的房屋发展账户；如果项目不进行，须全额退款并加年利率 4%。付款前请向律师确认项目适用的安排。之后还有分层地契发出、管理费等事项。"
            ],
            [
              "新盘分期付款是怎样分的？",
              "答：按政府标准买卖合约的付款时间表，楼价大致分为：\n- 签买卖合约（SPA）时立即付 10%。 - 建筑期间按工程阶段付，共 65%：地基 10%、结构 15%、墙身 10%、屋顶及水电等 10%、内外装修 10%、排污 5%、沟渠 2.5%、道路 2.5%。 - 交屋时付 17.5%。 - 交屋并交付转让文件和地契（分层单位为分层地契）时付 2.5%。 - 余下 5% 由发展商的律师保管：交屋后 8 个月放一半，24 个月放另一半，用来保障缺陷维修。 每期款项一般在收到发展商书面通知后 30 天内付清。如果签约时部分工程已完成，相关期数会一起到期。以买卖合约为准。"
            ],
            [
              "发展商要在多久内交屋？迟交怎么办？",
              "答：标准合约下，有地契的 landed 住宅一般在签约后 24 个月内交屋；分层住宅（附表 H）一般在签约后 36 个月内交屋。逾期交屋，发展商须按楼价的年利率 10% 按日计算迟交赔偿（LAD）。注意：36 个月是分层住宅的交屋期限，不是保修期。"
            ],
            [
              "新房交屋后保修多久？",
              "答：缺陷责任期（Defect Liability Period, DLP）一般是交屋后 24 个月，landed 和分层住宅都一样。期间因施工不良、材料问题或没有按批准图则建造而出现的缺陷，发展商须自费维修。分层住宅的公共部分也在保障范围内。如果发展商已发出收楼通知，即使买家还没拿钥匙，缺陷责任期也可能从通知后 30 天起算。正常损耗、买家自己装修造成的损坏一般不包括在内，所以最好在装修前先检查并报修。"
            ],
            [
              "新房有缺陷，怎样向发展商报修？",
              "答： 1. 把每项缺陷编号，写明位置，附上照片。 2. 以书面通知发展商，用挂号邮寄或亲手递交，保留邮寄证明或签收。 3. 副本寄给发展商的律师，以免律师保管的 5% 在修好前被放出。 4. 发展商收到书面通知后，一般有 30 天维修。 5. 如果没有修好，买家可书面告知维修费用；发展商再有 30 天自行维修。仍未修好，买家可自行安排维修，并向发展商追讨费用，通常从律师保管的 5% 中支付。 以买卖合约为准。"
            ],
            [
              "发展商不修，可以去哪里投诉？",
              "答：可以向购房者索偿仲裁庭（Tribunal for Homebuyer Claims，现属房屋及分层管理仲裁庭）提出索偿。它处理买家对受《房屋发展法令》监管的持牌发展商的索偿，例如迟交赔偿、缺陷维修费用和退款。每项索偿一般上限 RM50,000（双方书面同意可更高），申请费 RM10，一般不需要律师。缺陷索偿一般须在缺陷责任期结束后 12 个月内提出。它不处理私人之间的二手买卖纠纷。南部办事处设在新山。"
            ],
            [
              "公寓的管理费和维修基金（sinking fund）是什么？",
              "答：分层产业（公寓、condo 等）的业主须付管理费（maintenance charges），用来支付保安、清洁、电梯、公共水电等日常开销；另外还要付维修基金，用来支付重新粉刷、更换大型设备等长期维修。按《2013 年分层管理法令》第 25 条，维修基金一般为管理费的 10%；业主大会可以另定，但不能低于管理费的 10%。金额按单位的份额单位（share units）比例计算。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Housing Development (Control and Licensing) Regulations: Schedule G / H sale and purchase agreements",
          "url": "https://lom.agc.gov.my/"
        },
        {
          "label": "Progressive payment schedule (Schedule G & H)",
          "url": "https://malaysia-realestate.com/progressive-payment-schedule-malaysia/"
        },
        {
          "label": "Defect Liability Period: What Gets Fixed, and How",
          "url": "https://www.myra.com.my/library/defect-liability-period/"
        },
        {
          "label": "Tribunal for Homebuyer Claims: How to Claim",
          "url": "https://malaysiaproperty4u.com/buying-guide/homebuyer-tribunal-claims/"
        },
        {
          "label": "Strata Management Act 2013, s 25",
          "url": "https://lawplayer.com/my/article/act-757/s-25"
        },
        {
          "label": "KPKT: Housing Development (Control and Licensing) Regulations 1989",
          "url": "https://www.kpkt.gov.my/index.php/dl/64584e6c636c38784c303146546b6446546b464a49457451533151765155745551533951645745314f486b784f546735596d3156634751756347526d"
        },
        {
          "label": "The Star: 4 December 2026, new homebuyer measures from 2027",
          "url": "https://www.thestar.com.my/news/nation/2026/12/04/homebuyers-to-enjoy-greater-protection-from-jan-1"
        }
      ]
    },
    {
      "id": "title-restrictions",
      "title": "地契限制：土著单位、租约地契、州政府同意与分层地契",
      "titleEn": "Title Restrictions: Bumi Lots, Leasehold, State Consent and Strata Titles",
      "summary": "土著单位、永久与租约地契、租约延长、柔佛州政府同意和分层地契的简单说明。",
      "summaryEn": "A simple guide to Bumi lots, freehold and leasehold, lease extension, Johor state consent and strata titles.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "什么是土著单位（Bumi lot）？非土著可以买吗？",
              "答：土著单位是发展项目中保留给土著（Bumiputera）的单位，通常有折扣。非土著能否购买，要看情况： - 新盘：要看发展商是否已取得州政府的书面配额释放（release）。没有释放的土著单位不能卖给非土著。 - 二手：如果地契上注明限制，转让给非土著须取得州政府同意。 - 拍卖：拍卖公告和拍卖条件通常会写明谁可以买。 马来保留地（Malay Reserve Land）是另一套规定，一般不能卖给非马来人。外国人不能买土著单位，除非已取得柔佛州秘书处房屋部门的释放（release）；外国人也不能买马来保留地。以地契、州政府批准和律师意见为准。"
            ],
            [
              "永久地契（freehold）和租约地契（leasehold）有什么分别？",
              "答：永久地契没有期限。租约地契有固定期限，一般最长 99 年，到期后土地归还州政府。买租约地前，应做地契查册（land search），看清楚到期日和剩余年限。剩余年限短，可能影响转售和贷款。"
            ],
            [
              "租约地契到期前可以延长（续期）吗？",
              "答：可以申请。根据《国家土地法典》第 90A 条（2017 年 1 月 1 日起生效），注册业主可以在租约到期前向州政府申请延长，是否批准由州政府决定。延长后的年限加上剩余年限，一般不能超过 99 年。如果地契已抵押给银行，通常需要银行同意。分层产业由管理机构根据一致决议申请。延长须付一笔费用（premium），各州算法不同，柔佛的费率以柔佛土地及矿物局（PTG Johor）为准。如果到期前没有申请，土地会归还州政府。"
            ],
            [
              "在柔佛买卖产业，什么时候需要州政府同意（state consent）？",
              "答： - 地契上有权益限制（restriction in interest），写明转让、抵押或租赁须经州政府同意时，需要申请同意。这类限制常见于租约地契，部分永久地契也有。 - 买家是外国人或外国公司时，根据《国家土地法典》第 433B 条，须先取得州政府批准。 - 地契没有限制、买家是马来西亚公民时，一般不需要州政府同意。 是否需要，以地契查册和律师意见为准。"
            ],
            [
              "柔佛州政府同意要多久？",
              "答：柔佛官方媒体在 2025 年 6 月报道，柔佛土地及矿物局把外国人购买产业申请的批准时间缩短到 21 天。"
            ],
            [
              "什么是分层地契（strata title）？还没发出有影响吗？",
              "答：分层地契是公寓、condo、分层店面等每个单位各自的地契。分层地契还没发出时，土地在总地契（master title）下，买家的权益来自买卖合约，转售时用转让契约（Deed of Assignment）。分层地契没发出，一般仍可买卖和贷款，但手续和时间可能不同。发展商卖出单位后，有责任申请分层。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Bumi lots and non-Bumi buyers",
          "url": "https://iqiglobal.com/blog/bumi-lot-in-malaysia-2026/"
        },
        {
          "label": "Extending a leasehold title: National Land Code s 90A",
          "url": "https://propertymsia.com/knowledge/extending-a-leasehold-land-title-in-malaysia-section-90a-premium-and-process"
        },
        {
          "label": "Johor state consent for property transfer",
          "url": "https://malaysiaproperty1.com/state-consent-transfer-johor/"
        },
        {
          "label": "Strata title not issued (Strata Titles Act 1985)",
          "url": "https://malaysiaproperty4u.com/buying-guide/strata-title-not-issued/"
        },
        {
          "label": "Johor Land and Mines Office: Acquisition by foreign interests",
          "url": "https://ptj.johor.gov.my/pendaftaran/perolehan-hartanah-oleh-kepentingan-asing/"
        },
        {
          "label": "Johor Media Digital: PTG Johor improves services",
          "url": "https://mediadigitaljohor.gov.my/ptg-johor-tingkat-keupayaan-perkhidmatan-kepada-rakyat/"
        }
      ]
    },
    {
      "id": "epf-first-home-stamp-duty",
      "title": "公积金买房与首购印花税减免",
      "titleEn": "EPF Withdrawals and First-Home Stamp Duty Exemption",
      "summary": "用公积金幸福户口（原第二户口）买房或减少房贷，以及 2027 年起的首购住宅印花税减免。",
      "summaryEn": "Using EPF Akaun Sejahtera (former Account 2) to buy a home or reduce a housing loan, and the first-home stamp duty exemption from 2027.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "公积金现在分几个户口？哪个可以用来买房？",
              "答：2024 年 5 月 11 日起，公积金会员的储蓄分为三个户口： - 退休户口（Akaun Persaraan，原第一户口）：新缴款的 75%，留作退休，不能用于房屋提款。 - 幸福户口（Akaun Sejahtera，原第二户口）：新缴款的 15%，可用于买房、教育、医疗等。 - 灵活户口（Akaun Fleksibel）：新缴款的 10%，可随时提取作任何用途，但不属于房屋提款计划。 房屋提款从幸福户口（原第二户口）提取。"
            ],
            [
              "可以用公积金买房吗？可以拿多少？",
              "答：可以。未满 55 岁、幸福户口至少有 RM500 的会员，买马来西亚的住宅时，可提取的金额为「购价减贷款额」加「购价的 10%」，或幸福户口的全部余额，以较低者为准。例如 RM500,000 的房子贷款 90%，最多可提取 RM50,000 + RM50,000 = RM100,000（余额足够时）。现金购买的，最多可提取购价加 10%。一般要求买卖合约不超过 3 年，而且之前的房屋提款所涉及的产业已经出售。实际金额以公积金局（KWSP）审核为准。"
            ],
            [
              "可以用公积金减少或还清房贷吗？",
              "答：可以。未满 55 岁、幸福户口至少有 RM500 的会员，如果是房子的注册业主，房子已抵押给公积金局认可的贷款机构（例如持牌银行），可以用幸福户口减少或还清第一或第二间住宅的房贷。这项提款至少每隔一年才能做一次。已经全部还清的房贷不符合资格。"
            ],
            [
              "第一次买房子，印花税可以减免吗？（2027 年起）",
              "答：可以，适用于马来西亚公民首次购买住宅。政府已在 2026 年 12 月 30 日刊宪，2027 年 1 月 1 日起生效： - 住宅价值 RM500,000 或以下：转让文件和贷款协议的印花税 100% 豁免。原本的截止日期已延长到 2030 年 12 月 31 日。 - 住宅价值超过 RM500,000 至 RM750,000：买卖合约在 2027 年 1 月 1 日至 2030 年 12 月 31 日之间签署的，首 RM500,000 的印花税 100% 豁免，超过 RM500,000 的部分豁免 50%。 - 住宅价值超过 RM750,000：以上命令没有提供减免。 例如，价值 RM750,000 的首购住宅，转让印花税原本 RM16,500，减免后只需付 RM3,750；贷款协议印花税原本 RM3,750，减免后只需付 RM625（内陆税收局举例）。 条件：买家是马来西亚公民；签买卖合约时从未拥有任何住宅，包括继承或受赠的住宅，个人或联名持有都算；申请时须附上法定声明。住宅指房屋、公寓、condo 或 flat，并且只用作住宅。价值按市场价值计算。以律师和内陆税收局（LHDN）为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "table": {
        "headers": [
          "住宅价值 Value",
          "转让文件 Transfer",
          "贷款协议 Loan agreement",
          "买卖合约签署日期 SPA signed"
        ],
        "rows": [
          [
            "RM500,000 或以下",
            "100% 豁免",
            "100% 豁免",
            "至 2030 年 12 月 31 日"
          ],
          [
            "超过 RM500,000 至 RM750,000",
            "首 RM500,000 的印花税 100% 豁免；超过部分豁免 50%",
            "首 RM500,000 的印花税 100% 豁免；超过部分豁免 50%",
            "2027 年 1 月 1 日至 2030 年 12 月 31 日"
          ],
          [
            "超过 RM750,000",
            "没有减免",
            "没有减免",
            "—"
          ]
        ]
      },
      "tableNote": "适用于马来西亚公民首次购买住宅，而且从未拥有任何住宅（包括继承或受赠）。价值按市场价值计算。",
      "sources": [
        {
          "label": "KWSP: Account restructuring 2024",
          "url": "https://www.kwsp.gov.my/en/member/account-centre/account-restructuring"
        },
        {
          "label": "KWSP: Reduce / redeem housing loan withdrawal",
          "url": "https://www.kwsp.gov.my/ms/member/withdrawals/partial/reduce-redeem-housing-loan"
        },
        {
          "label": "P.U.(A) 461/2026 first residential property transfer remission",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901607/PUA%20461_2026.pdf"
        },
        {
          "label": "P.U.(A) 454/2026 first residential property loan agreement remission",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901591/PUA%20454.pdf"
        },
        {
          "label": "P.U.(A) 460/2026 extension to 31 December 2030 (transfer up to RM500,000)",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901606/PUA%20460.pdf"
        },
        {
          "label": "P.U.(A) 453/2026 extension to 31 December 2030 (loan agreement up to RM500,000)",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901590/PUA%20453_2026.pdf"
        }
      ]
    },
    {
      "id": "tenancy-issues",
      "title": "租房问题：续约、欠租、押金与收回房屋",
      "titleEn": "Tenancy Issues: Renewal, Arrears, Deposits and Recovering Possession",
      "summary": "房东和租客常见问题，以及住宅租赁法令的现状。",
      "summaryEn": "Common landlord and tenant questions, and the current status of the Residential Tenancy Act.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "马来西亚有专门的住宅租赁法令（Residential Tenancy Act）吗？",
              "答：截至 2026 年 12 月，还没有。政府在 2026 年表示住宅租赁法令草案正在定稿，但尚未在国会提呈。目前住宅租赁主要依据租约本身，以及《1950 年合约法令》、《1950 年特定救济法令》、《1951 年扣押法令》等一般法律。所以租约条款写清楚很重要。"
            ],
            [
              "租约到期后怎样续约？",
              "答：续约要看租约条款，例如有没有续约选择权（option to renew）、要提前多久通知。双方同意续约时，应签新租约或续约文件，并重新处理租约印花税。租约到期后租客继续住、房东继续收租的，属于逾期占用（holding over），双方最好尽快书面确定安排。"
            ],
            [
              "租客不交租，房东可以换锁或把租客赶出去吗？",
              "答：不可以。在马来西亚，房东不能自行换锁、搬走租客的物品、切断水电或赶走租客，即使租客欠租或租约已经到期。收回产业须通过合法程序，一般要先依法终止租约，再向法院申请收回管有权的命令。自行驱逐可能被租客起诉索赔。 合法做法一般是：先发书面催讨信（letter of demand）；仍不付款，可考虑通过法院追讨欠租，或根据《1951 年扣押法令》向法院申请扣押令，扣押屋内财物抵偿欠租。扣押令也不允许房东把租客锁在门外。建议先咨询律师。"
            ],
            [
              "租客提早搬走怎么办？",
              "答：要看租约条款，例如通知期、是否有提前解约条款（diplomatic clause）、押金怎样处理。如果租约没有允许提前解约，提早搬走的租客可能要承担剩余租期的租金或违约责任。双方最好书面协议退租日期、交还钥匙和押金处理。"
            ],
            [
              "房东可以扣押金吗？押金什么时候退？",
              "答：目前没有专门法律规定押金的扣款和退还，主要看租约条款。一般可以扣除的包括：欠租、未付的水电费、超出正常损耗的损坏、租约规定要恢复原状的部分。正常使用造成的损耗一般不应扣除。建议入住和退租时拍照记录房屋状况，保留租金和押金收据。双方无法达成一致时，可能需要通过法院解决。"
            ],
            [
              "租客搬走了、联络不上，房东可以自己收回房子吗？",
              "答：不要自行判断租客已经放弃房子。《1951 年扣押法令》第 23 条有针对被弃置产业的程序：例如租金至少两个月未付、租客已放弃管有、屋内财物不足以抵偿欠租等。房东须向法官申请，由执达员按法定程序进入和收回。实际情况请咨询律师。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Residential Tenancy Act Malaysia: 2026 status",
          "url": "https://www.khaweweseng.com/post/malaysia-residential-tenancy-act-status-2026"
        },
        {
          "label": "Can a landlord evict a tenant without a court order?",
          "url": "https://veerantan.com/2026/02/15/can-a-landlord-evict-a-tenant-without-a-court-order-in-malaysia/"
        },
        {
          "label": "Tenant stopped paying rent: distress and possession",
          "url": "https://jpplaw.co/insights/tenant-stopped-paying-rent-malaysia-landlord"
        }
      ]
    },
    {
      "id": "auction-property",
      "title": "拍卖屋（Lelong）：参加方法、订金与风险",
      "titleEn": "Auction Properties (Lelong): How to Join, Deposit and Risks",
      "summary": "怎样参加产业拍卖、订金和余额期限、LACA 与法院拍卖的分别，以及主要风险。",
      "summaryEn": "How to join a property auction, deposit and balance deadlines, LACA vs court auctions, and the main risks.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "怎样参加产业拍卖？",
              "答：一般步骤： 1. 从拍卖公告（Proclamation of Sale, POS）和拍卖条件了解产业详情、底价（reserve price）、订金和付款期限。 2. 拍卖前按规定登记，并准备订金，一般用银行本票（bank draft）。 3. 拍卖当天出价。 4. 得标后按拍卖公告和拍卖条件支付订金及余额。没得标的，订金会退回。 建议拍卖前请律师查看拍卖公告和地契资料。"
            ],
            [
              "拍卖屋要付多少订金？余额多久内付清？",
              "答：要看拍卖类型：\n- 法院或土地局拍卖：根据《国家土地法典》第 257 条和第 263 条，订金为底价的 10%。余额须在法院或土地局指定的日期付清，最迟为拍卖日起 120 天，不能延长。没有按时付清，订金会被没收。\n- 银行 LACA 拍卖：订金可能为底价的 5%（有些为 10%），余额常见须在 90 天内付清。这类条件只适用于银行 LACA 拍卖，具体以该单位的拍卖公告为准。"
            ],
            [
              "银行拍卖和法院拍卖（LACA 和 non-LACA）有什么分别？",
              "答： - LACA（Loan Agreement cum Assignment）：银行拍卖。通常是地契还没发出、仍在总地契下的产业，银行通过转让权益收回产业后拍卖。 - Non-LACA：高等法院或土地局拍卖，一般称为法院拍卖，地契通常已经发出。 法院或土地局拍卖的订金为底价的 10%，余额最迟在拍卖日起 120 天内付清；银行 LACA 拍卖可能收取 5% 订金，付款期常见为 90 天，以拍卖公告为准。两者在登记地点、欠费处理和转让方式上可能不同。例如，不少 LACA 个案由银行承担部分拖欠的管理费、地税和门牌税；法院拍卖的欠费一般不由银行承担。以该单位的拍卖公告为准。"
            ],
            [
              "买拍卖屋有什么风险？",
              "答： - 产业按现状（as is where is）出售，一般不能要求卖方维修。 - 可能有拖欠的管理费、维修基金、水电费、地税或门牌税，须弄清楚由谁承担。 - 可能仍有原业主、租客或其他人居住，收回空置管有权可能需要时间和法律程序。 - 通常不能入内看屋，只能从外面看。 - 地契可能有限制，例如土著单位或需要州政府同意。柔佛土地及矿物局列明，外国人一般不能取得法院发出出售令或公开拍卖的土地。 - 贷款不一定获批，但余额期限不会因此延长。 拍卖前应做地契查册，并请律师审阅拍卖公告。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "What happens after you win an auction bid",
          "url": "https://settlers.com.my/what-happens-after-winning-auction-property-malaysia/"
        },
        {
          "label": "LACA and non-LACA auctions",
          "url": "https://settlers.com.my/laca-vs-non-laca-auction-malaysia/"
        },
        {
          "label": "Auction property risks",
          "url": "https://www.lhlow.com.my/buying-auction-property-malaysia-legal-process-risks/"
        },
        {
          "label": "National Land Code s 257 and s 263",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/20201015_828_BI_WJW015175%20National%20Land%20Code%20Act%20828%20%28Pewartaan%29.pdf"
        },
        {
          "label": "Johor Land and Mines Office: Acquisition by foreign interests",
          "url": "https://ptj.johor.gov.my/pendaftaran/perolehan-hartanah-oleh-kepentingan-asing/"
        }
      ]
    },
    {
      "id": "foreigners-mm2h",
      "title": "外国人买产业与 MM2H",
      "titleEn": "Foreign Buyers and MM2H",
      "summary": "MM2H 类别、柔佛外国人最低购买价，并连结柔佛州政府费用。",
      "summaryEn": "MM2H tiers, Johor minimum prices for foreigners, with a link to Johor state fees.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "MM2H（马来西亚我的第二家园）现在分哪几类？",
              "答：联邦 MM2H 目前分为 Silver、Gold、Platinum 和 SEZ/SFZ 类别： | 类别 | 定期存款 | 须购买的住宅最低价 | 准证期限 | | --- | --- | --- | --- | | Silver | USD150,000 | RM600,000 | 5 年，可续 | | Gold | USD500,000 | RM1,000,000 | 15 年，可续 | | Platinum | USD1,000,000 | RM2,000,000 | 20 年，可续 | | SEZ/SFZ | USD65,000（21–49 岁）；USD32,000（50 岁及以上） | 按 SEZ 项目规定，只限 Forest City 发展商的新单位 | 10 年，可续 | 所有类别（包括 SEZ/SFZ）都必须在取得 MM2H 批准后购买住宅。SEZ/SFZ 类别须在获批后于柔佛森林城市（Forest City）购买住宅，最低价按柔佛州的规定。最多可用定期存款的一半支付房价。购买的住宅 10 年内不能出售，除非卖出后换购更贵的住宅。最低年龄：Silver、Gold、Platinum 为 25 岁，SEZ/SFZ 为 21 岁。以 MM2H 官方规定为准。"
            ],
            [
              "有 MM2H 就可以买比较便宜的房子吗？",
              "答：不可以。MM2H 不会降低各州对外国人的最低购买价，须同时符合 MM2H 类别的最低价和当地外国人最低价，以较高者为准。"
            ],
            [
              "外国人在柔佛买产业，最低价是多少？",
              "答：柔佛对非公民的一般最低购买价是 RM1,000,000，适用于公寓、服务式公寓和符合条件的有地住宅；直接向发展商购买或买二手都一样。柔佛的 RM1,000,000 门槛自 2014 年 5 月 1 日起实施。有地住宅只限二层或以上的排屋、Cluster 屋、半独立式洋房和独立式洋房，以及独立式洋房空地；外国人不能买单层或一层半的排屋。部分商业服务式公寓或 SOHO，经柔佛州政府批准，可以由发展商以低于 RM1,000,000 的价格出售给外国买家。部分在 2014 年 5 月 1 日前已获批的公寓项目，即使近年才建成或推出，仍可卖给外国人，售价只需高于 RM500,000。这类项目目前还有，但数量很少，须以项目的批准文件为准。除经批准的例外外，外国人不能买低于门槛的产业；也不能买廉价或中廉价屋、马来保留地，以及未获释放的土著单位；一般也不能取得法院发出出售令或公开拍卖的土地。购买资格以律师和州政府批准为准。"
            ],
            [
              "外国人在柔佛可以买低于 RM1,000,000 的公寓吗？",
              "答：部分单位可以。根据柔佛土地及矿物局自 2026 年 4 月 1 日起生效的收费表，经柔佛州政府批准，发展商可以把商业服务式公寓或 SOHO 以低于 RM1,000,000 的价格出售给外国买家（包括 PR）。这类单位的州批准费为售价的 3%，最低 RM50,000；一般住宅或商业产业的州批准费为 3%，最低 RM30,000。RM50,000 的最低批准费从 2025 年 7 月 1 日起适用。这不是所有公寓都适用：没有取得这项批准的公寓、一般二手公寓和有地住宅，仍按 RM1,000,000 的一般最低价。付款或签买卖合约前，请要求发展商出示该单位的州政府批准文件，并由律师确认。外国人买入低于 RM1,000,000 的单位后，如果日后转售时价格仍低于 RM1,000,000，一般只能卖给马来西亚买家。"
            ],
            [
              "外国人或 PR 在柔佛买产业，要付哪些州政府费用？",
              "答：请参考门户知识库「柔佛 PR / 外国人买产业的州政府费用」。简单来说：柔佛州批准费（Levy）工业产业为售价的 4%，商业或住宅为售价的 3%，最低 RM30,000（经州政府批准、低于 RM1,000,000 出售给外国买家的商业服务式公寓或 SOHO，批准费最低 RM50,000）；申请费每张地契 RM2,000；另有同意书律师费。外国人住宅的转让印花税为 8%，外国人非住宅为 4%；PR 按公民的分级税率。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "table": {
        "headers": [
          "类别 Tier",
          "定期存款 Fixed deposit",
          "须购买住宅最低价 Min home price",
          "准证期限 Pass"
        ],
        "rows": [
          [
            "Silver",
            "USD150,000",
            "RM600,000",
            "5 年，可续"
          ],
          [
            "Gold",
            "USD500,000",
            "RM1,000,000",
            "15 年，可续"
          ],
          [
            "Platinum",
            "USD1,000,000",
            "RM2,000,000",
            "20 年，可续"
          ],
          [
            "SEZ/SFZ",
            "USD65,000（21–49 岁）；USD32,000（50 岁及以上）",
            "只限 Forest City 发展商新单位",
            "10 年，可续"
          ]
        ]
      },
      "tableNote": "MM2H 不会降低各州对外国人的最低购买价，以两者较高者为准。柔佛对非公民的一般最低购买价是 RM1,000,000。",
      "sources": [
        {
          "label": "MM2H property requirements",
          "url": "https://malaysia-realestate.com/mm2h-property-requirements/"
        },
        {
          "label": "Johor state consent and foreign buyer fees",
          "url": "https://malaysiaproperty1.com/state-consent-transfer-johor/"
        },
        {
          "label": "MM2H official: SEZ / SFZ category",
          "url": "https://www.mm2h.gov.my/category/sez"
        },
        {
          "label": "MM2H official: Guidelines",
          "url": "https://www.mm2h.gov.my/apply/guidelines"
        },
        {
          "label": "Johor Land and Mines Office: Acquisition by foreign interests",
          "url": "https://ptj.johor.gov.my/pendaftaran/perolehan-hartanah-oleh-kepentingan-asing/"
        },
        {
          "label": "Johor Land and Mines Office: Fees (from 1 April 2026)",
          "url": "https://ptj.johor.gov.my/pendaftaran/maklumat-bayaran/"
        },
        {
          "label": "NST: Foreigners hit Johor property resale wall",
          "url": "https://www.nst.com.my/news/regional/2026/04/1421638/foreigners-hit-johor-property-resale-wall"
        }
      ]
    },
    {
      "id": "johor-big-projects",
      "title": "柔佛大型项目：JS-SEZ",
      "titleEn": "Major Project: JS-SEZ",
      "summary": "JS-SEZ 的简单说明。",
      "summaryEn": "A short explanation of the JS-SEZ.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "JS-SEZ 柔佛—新加坡经济特区是什么？",
              "答：JS-SEZ 是马来西亚和新加坡合作设立的经济特区。两国于 2025 年 1 月 6 日签署 JS-SEZ 协议。特区面积超过 3,500 平方公里，规划 9 个旗舰区和 11 个重点领域，包括商业服务、数字经济、教育、能源、金融服务、粮食安全、绿色经济、医疗、物流、制造和旅游。特区提供税务等奖励，详情可参考工厂知识中的 JS-SEZ 资料。这些是经济发展计划，不代表房价或租金一定会上升。"
            ],
            [
              "这些大型项目会让房价上涨吗？",
              "答：大型交通和经济发展项目可能改善交通和带动经济活动，但房价和租金受很多因素影响，例如供应、地点、经济情况等。无法保证某个项目一定会令房价上升。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考。大型项目不代表房价或租金一定会上升。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Singapore EDB: Johor-Singapore Special Economic Zone",
          "url": "https://www.edb.gov.sg/en/johor-singapore-special-economic-zone.html"
        }
      ]
    },
    {
      "id": "business-takeover",
      "title": "出顶（Business Takeover）注意事项",
      "titleEn": "Business Takeover: What to Check",
      "summary": "顶手费、原有租约与房东同意、执照、设备清单、负债和尽职调查。",
      "summaryEn": "Goodwill, the existing tenancy and landlord consent, licences, equipment list, liabilities and due diligence.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "出顶是什么？顶手费（茶钱）是什么？",
              "答：出顶（Business Takeover）是接手别人正在经营的生意，常见于店面、餐厅等。顶手费或茶钱（goodwill / key money）是接手方付给原经营者的费用，通常包括生意的商誉、现有装修、设备和客源等。金额由双方协商，没有法定标准。付款前应写清楚顶手费包括哪些东西。"
            ],
            [
              "出顶时，原来的租约怎么办？",
              "答：要先看原租约，并取得房东同意： - 如果是买下公司股份，公司仍然是租客，但要检查租约是否规定控制权变更须通知或取得房东同意。 - 如果是接手生意和资产，接手方不会自动成为租客。常见做法是由房东同意，把租约转给接手方（novation），或由接手方与房东签新租约。 要检查的内容包括：剩余租期和续约权、租金和欠款、允许用途、押金是否转给接手方、装修和还原责任、是否需要个人担保。没有房东同意就转让，可能违反租约。"
            ],
            [
              "出顶后，执照可以继续用吗？",
              "答：一般不可以直接沿用。营业执照、招牌执照等由地方政府发出，通常以持照人或公司为准，接手方一般要重新申请或办理变更。如果接手方是新公司或新商号，还要在 SSM（马来西亚公司委员会）注册。具体要求以地方政府和相关部门为准。"
            ],
            [
              "出顶前要做哪些检查（尽职调查）？",
              "答： - 租约：剩余租期、租金、押金、用途、房东是否同意转让。 - 执照：营业执照、招牌执照和其他所需准证能否重新申请。 - 设备清单：列出设备、家具、存货，写明状况和是否包括在价格内，双方签收。 - 负债：检查是否有欠租、水电费、员工薪金、供应商欠款、贷款或税务。 - 生意状况：营业额、账目和合约是否真实。 建议签书面协议，写清楚价格、包括的项目、交接日期和双方责任，并请律师审阅。"
            ],
            [
              "出顶会不会接手原来的债务？",
              "答：要看交易方式。买下公司股份的，公司原有的债务一般仍然留在公司。接手资产和生意的，一般不会自动承担原经营者的债务，但仍应在协议中写明，并查清楚欠款。员工、供应商和租约的安排也要事先谈清楚。以律师意见为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Tenancy agreements in business acquisitions",
          "url": "https://lpplaw.my/insights/e-articles/tenancy-agreement-business-acquisition/"
        }
      ]
    },
    {
      "id": "subsale-purchase",
      "title": "二手产业买卖流程与文件",
      "titleEn": "Subsale Purchase: Process and Documents",
      "summary": "从出价、订金、买卖合约到贷款和交钥匙，以及贷款没批和违约时怎样处理。",
      "summaryEn": "From offer and deposit to SPA, loan and handover, and what happens if the loan is rejected or a party defaults.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "买二手房或二手店面，流程是怎样的？",
              "答：一般流程是： 1. 看好产业，谈妥价格，签意向书或报价，并付订金（earnest deposit）。订金常见为价格的 2% 至 3%，通常由中介暂管。 2. 双方律师草拟买卖合约（SPA）。一般在约 14 至 21 天内签 SPA，并把订金补足到价格的 10%。 3. 买卖合约在马来西亚签署后，一般须在 30 天内盖印花。 4. 买家申请贷款。如地契有限制，或分层地契还没发出，可能还要办理州政府同意或发展商同意。 5. 在合约规定的完成期内付清余额，常见约为 3 个月，有时可延长并按合约付利息。 6. 办妥转让和贷款抵押登记后交钥匙。 二手买卖的时间和订金比例是常见做法，以买卖合约为准。"
            ],
            [
              "买二手产业要准备哪些文件？",
              "答：常见文件包括： - 买家和卖方的身份证或公司文件。 - 地契副本或地契查册。 - 意向书、买卖合约和付款收据。 - 贷款批准信和贷款文件（如有贷款）。 - 转让表格：地契已发出时一般用表格 14A（Form 14A）；地契还没发出时，可能用转让契约（deed of assignment）。 - 需要时的州政府同意或发展商同意。 - 地税、门牌税和管理费已缴清的证明。 实际文件以律师要求为准。"
            ],
            [
              "贷款没批，订金能退吗？",
              "答：要看买卖合约有没有贷款条款，不能只凭一般说法。 - 没有贷款条款：合约一般无条件，贷款没批仍要完成买卖，否则可能违约。 - 写明以贷款批准为条件（subject to loan approval）：在规定期限内贷款被拒，并按规定方式书面通知卖方，订金通常可以退回。 - 只写尽力申请贷款（best efforts）：即使贷款没批，合约通常仍然有效。 应先取得银行的书面拒贷信，并尽快按合约规定书面通知卖方。以买卖合约和律师意见为准。"
            ],
            [
              "签了买卖合约后，买卖双方违约怎么办？",
              "答：后果主要看买卖合约条款。 - 买家在完成期和延长期后仍不付款，卖方通常可以终止合约，并没收订金。 - 卖方违约，例如不配合转让或无法交出产业，买家一般可按合约要求退款、赔偿，或要求继续履行合约。 不要自行扣款或强行进入产业。发生争议时，应保留合约、收据和通知，并咨询律师。"
            ],
            [
              "二手买卖一般要多久？",
              "答：从签买卖合约到拿钥匙，常见约为 3 至 4 个月。如果需要州政府同意、发展商同意，或地契、贷款有问题，时间可能再延长。实际时间以买卖合约、银行和相关部门为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Subsale SPA process, deposits and completion",
          "url": "https://ogprop.my/blog/spa-process-malaysia-step-by-step"
        },
        {
          "label": "Loan rejected after SPA and the deposit",
          "url": "https://nabilaarisco.my/en/guides/loan-rejected-after-spa/"
        }
      ]
    },
    {
      "id": "selling-property",
      "title": "出售产业的步骤与卖方费用",
      "titleEn": "Selling a Property: Steps and Seller Costs",
      "summary": "卖方准备文件、结清贷款、解除抵押、RPGT 和交屋，以及有租客时怎样出售。",
      "summaryEn": "Seller documents, loan redemption, discharge of charge, RPGT and handover, including sales with a sitting tenant.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "卖房子或店面要经过哪些步骤？",
              "答：一般步骤是： 1. 准备身份证、地契、贷款资料，以及地税、门牌税和管理费收据。 2. 定价并寻找买家。 3. 买家付订金后，由律师准备买卖合约。 4. 签买卖合约。如产业仍有贷款，向银行索取结清数额（redemption statement）。 5. 买家付清余额后，先还清卖方原有贷款，解除银行抵押（discharge of charge），再把余款交给卖方。 6. 卖方在规定期限内申报产业盈利税（RPGT），并交屋、交钥匙。 有租约、地契限制或联名业主时，步骤可能更多。以律师安排为准。"
            ],
            [
              "卖方要付哪些费用？",
              "答：卖方常见费用包括： - 自己的律师费，以及解除抵押的费用（如有贷款）。 - 产业盈利税（RPGT），按持有年期和盈利计算。 - 贷款仍在锁定期内时，银行可能收取提前结清费。 - 未缴的地税、门牌税、管理费，以及交屋前按比例分担的费用。 产权过户印花税一般由买家支付。RPGT 的税率和预扣方式，可参考门户知识库的产业盈利税说明。实际金额以律师、LHDN 和银行为准。"
            ],
            [
              "卖方最后能拿到多少钱？",
              "答：大约是售价，减去未还清的贷款、解除抵押费用、卖方律师费、应付的 RPGT，以及锁定期内的提前结清费（如有）。买方律师可能先预扣一部分售价交给 LHDN，作为 RPGT 的预缴；多扣的部分在评税后退还卖方。这不是额外的税。实际到手金额以律师结算单为准。"
            ],
            [
              "还有租客的房子或店面可以卖吗？",
              "答：可以。买卖合约应写明是连同租约出售，还是交屋时必须空置（vacant possession）。 - 连同租约出售：买家一般承接原租约，押金和预收租金要结算清楚。 - 要求空置交屋：卖方须按租约合法处理租约结束和交屋，不能自行赶走租客。 租约条款、押金和交屋日期应在签约前谈清楚，并请律师写入合约。"
            ],
            [
              "卖房前要准备什么文件？",
              "答：常见包括身份证、地契或分层地契、买卖相关旧文件、贷款结清资料、地税和门牌税收据，以及管理费缴清证明。联名业主须一起签署。产业有租客时，准备租约和押金记录。以律师要求为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Selling costs and RPGT retention",
          "url": "https://propertysifu.my/guides/selling-property-malaysia-rpgt-and-costs-2026/"
        }
      ]
    },
    {
      "id": "rental-income-tax-sst",
      "title": "房东的租金所得税与租赁服务税",
      "titleEn": "Rental Income Tax and Service Tax on Leasing",
      "summary": "租金怎样报税、哪些开销可以扣除，以及出租店面、工厂的服务税现状。",
      "summaryEn": "How rental income is declared, which expenses are deductible, and the current service tax on commercial leasing.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "收租金要不要报税？",
              "答：要。在马来西亚收到的租金属于应申报收入。个人把产业出租、自己不提供积极的管理或支援服务时，租金一般按投资收入申报。居民个人没有生意收入的，一般用表格 BE；把出租当作生意经营的，一般用表格 B。联名业主各自申报自己的份额。申报日期以 LHDN 当年安排为准。"
            ],
            [
              "贷款利息、维修费和装修费哪些可以扣？",
              "答：按 LHDN 公共裁定 12/2018，为赚取租金而直接支付的费用一般可以扣除，例如： - 地税、门牌税、火险。 - 购买该产业的贷款利息。 - 为保持原状而做的维修。 - 收租费用，以及续租或更换租客时的相关费用。 一般不可以扣除的包括：贷款本金、属于增值的装修、第一次出租前的费用（例如首次招租广告、第一份租约的律师费和印花税）。空置期间如果产业仍准备出租，期间的相关费用一般仍可扣除。多间非营业出租产业的盈亏会合并计算；净亏损一般不能抵消其他收入，也不能结转。以 LHDN 为准。"
            ],
            [
              "出租店面或工厂要收 SST 吗？",
              "答：租赁或出租服务（rental or leasing services）从 2025 年 7 月 1 日起纳入服务税。2025 年 7 月 1 日至 2025 年 12 月 31 日的税率是 8%；从 2026 年 1 月 1 日起，税率是 6%。 住宅住宿一般不在服务税范围内，例如排屋、独立式、公寓和组屋。店面、办公室、工厂、仓库和土地出租，一般属于应税租赁。 提供应税租赁的人，如果 12 个月内的应税营业额超过 RM1,000,000，一般须登记服务税。未达门槛的个人房东，一般不必登记和征收。 例子：已登记的房东出租店面，租客没有豁免，月租 RM20,000 + 6% = RM21,200（其中服务税 RM1,200）。 部分中小企业租客符合条件并在 MyPMK 登记后，可以豁免支付这项服务税。以皇家关税局（JKDM）的最新规定为准。"
            ],
            [
              "住宅出租要收服务税吗？",
              "答：一般不用。住宅住宿的出租不在这项服务税范围内。但如果单位实际用作办公室或商业用途，处理可能不同。SOHO 用作住宅时一般不征税；SOFO 用作办公室时可能要征税。 如果单位实际用作商业用途，且须收服务税，适用租赁服务税的相同规定：从 2025 年 7 月 1 日起为 8%，从 2026 年 1 月 1 日起为 6%；房东 12 个月内的应税营业额超过 RM1,000,000，一般须登记。例子：月租 RM20,000 + 6% = RM21,200。以实际用途和关税局规定为准。"
            ],
            [
              "非居民房东的租金税率是多少？",
              "答：非居民个人的马来西亚租金收入，一般按净租金的 30% 征税，没有个人减免，但可先扣除允许的费用。非居民个人一般用表格 M 申报。住宅或建筑物的租金，一般不由租客预扣 10% 的预扣税。税务居民身份看在马来西亚的居留天数，不单看国籍。以 LHDN 为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "LHDN Public Ruling 12/2018, income from letting of real property",
          "url": "https://www.hasil.gov.my/wp-content/uploads/PR_12_2018.pdf"
        },
        {
          "label": "Landlord rental income deductions",
          "url": "https://speedhome.com/blog/what-expenses-can-a-landlord-deduct-from-rental-income-in-malaysi/"
        },
        {
          "label": "Service Tax Policy No. 2/2025 (Amendment No. 5), rental or leasing",
          "url": "https://moore.com.my/taxflash/01)-%5B2026.07.22%5D-SETP-No.2-2025-(Amendment-No.5)-Rental-or-Leasing-Services.pdf"
        },
        {
          "label": "Rental and leasing services guide, 2nd edition",
          "url": "https://landco.my/information-sharing/2026-rental-leasing-services-guide-update/"
        }
      ]
    },
    {
      "id": "family-transfer-inheritance",
      "title": "亲属转让与继承产业",
      "titleEn": "Family Transfers and Inheritance",
      "summary": "亲情转让的印花税、夫妻之间的豁免，以及没有遗嘱时的小遗产分配。",
      "summaryEn": "Stamp duty on love-and-affection transfers, the spouse exemption, and small-estate distribution when there is no will.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "父母把房子过户给孩子，印花税怎么算？",
              "答：亲情转让（love and affection）按转让当天的市场价值计算印花税，不是按有没有付钱。 - 夫妻之间的自愿转让：印花税豁免。 - 父母与子女之间、祖父母与孙子女之间：转让文件在 2023 年 4 月 1 日或之后签署的，市场价值首 RM1,000,000 的印花税全免；超过 RM1,000,000 的部分，按应缴印花税减免 50%。这项优惠适用于马来西亚公民的受让人。 如果孩子实际支付买价，应按买卖处理，不能当作无偿赠与。根据 P.U.(A) 178/2023，这项优惠所说的「子女」包括婚生子女、继子女和依法领养的子女。其他亲属是否适用，要以相关命令和 LHDN 为准。旧文章仍写全部减半的，可能已经过时。"
            ],
            [
              "亲情转让还要申报 RPGT 吗？",
              "答：要申报。无偿赠与仍属于产业盈利税的处置。夫妻之间、父母与子女之间、祖父母与孙子女之间，如果符合条件，赠与人可按无盈无亏处理。从 2017 年 1 月 1 日起的这项处理，赠与人须为马来西亚公民。即使最后不用缴税，仍应按时申报。以 LHDN 为准。"
            ],
            [
              "业主去世后，没有遗嘱怎样过户？",
              "答：没有遗嘱，而且遗产总值不超过 RM5,000,000 的，一般向土地及矿产总监局（JKPTG）申请小遗产分配（small estate），通过 MyLand 网上提交。这个 RM5,000,000 上限从 2024 年 7 月 15 日起实施。 - 有遗嘱：不论遗产多少，一般由遗嘱执行人向高等法院申请遗嘱认证（probate）。 - 没有遗嘱但遗产超过 RM5,000,000，或有争议：一般向高等法院申请遗产管理书（letters of administration）。 分配令发出后，受益人把分配令交给土地局，办理产业登记。非穆斯林一般按《1958 年遗产分配法令》分配；穆斯林一般按回教继承法（faraid）分配。以 JKPTG、法院和律师为准。"
            ],
            [
              "继承产业要缴遗产税吗？过户印花税呢？",
              "答：马来西亚的遗产税已于 1991 年 11 月 1 日废除，现在继承产业不用缴遗产税（1991 年 11 月 1 日以前去世的个案仍适用旧规定）。 同一遗产的一位受益人放弃继承权益、转给另一位受益人的文件，印花税是 RM10。其他继承过户文件的印花税，以 LHDN 为准。继承本身一般不是出售。以后再出售时，才可能涉及产业盈利税。"
            ],
            [
              "继承的产业再卖，RPGT 怎么算？",
              "答：继承后再出售，可能要缴产业盈利税。按 LHDN 的说明，受益人的取得日期是产业转让给该受益人的日期，取得成本是转让当天的市场价值，持有期也从转让日期起算。 如果还没转让给受益人，就由遗产执行人直接出售，计算方式不同：执行人的取得日期是死者去世当天，成本是去世当天的市场价值。以产业代替金钱遗赠等特殊情况，应以 LHDN 为准。出售前应保留继承、转让文件和转让当天的价值资料，并向 LHDN 或税务顾问确认。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Love and affection transfer stamp duty",
          "url": "https://ascolaw.co/blog/process-of-transferring-land-or-house-title-to-children-out-of-love-in-2025"
        },
        {
          "label": "Gifting property to family: stamp duty and RPGT",
          "url": "https://zagdim.com/en/malaysia/malaysia-property-gift-transfer-family/"
        },
        {
          "label": "JKPTG distribution of a deceased estate",
          "url": "https://www.jkptg.gov.my/en/services/distribution-deceaseds-estate"
        }
      ]
    },
    {
      "id": "tenancy-documents-handover",
      "title": "住宅及店面租约文件与交接",
      "titleEn": "Tenancy Documents and Handover",
      "summary": "租约应写的条款、家具清单、交屋记录，以及水电和维修责任。",
      "summaryEn": "Clauses a tenancy should cover, inventory and handover records, and who handles utilities and repairs.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "住宅或店面租约应该写哪些条款？",
              "答：建议至少写清楚： - 双方姓名、身份证或公司资料，以及产业地址。 - 租期、起租日、租金、付款日和逾期处理。 - 押金种类和金额，例如保证金、水电押金，以及可扣除的情况。 - 允许用途，例如只作住宅，或店面可经营的生意。 - 维修责任、装修和还原责任。 - 续约、提前解约和通知期。 - 水电、管理费和门牌税由谁支付。 - 家具和设备清单。 目前没有专门的住宅租赁法令，条款写清楚尤其重要。租约须盖印花。以双方签署的租约为准。"
            ],
            [
              "家具清单和交屋记录要记录什么？",
              "答：建议在入住和退租时一起检查，并书面记录： - 家具、电器、钥匙、门卡和遥控器的数量和状况。 - 墙、地、门窗、水电和冷气的状况，并拍照。 - 水电表读数和交屋日期。 - 双方签名。 这些记录有助于日后判断损坏是正常损耗还是租客造成的。"
            ],
            [
              "水电什么时候过户，由谁负责维修？",
              "答：水电和网络账户由谁申请、何时转到租客名下，应在租约写明。常见做法是入住时记录读数，退租时结清费用。 维修责任也看租约。一般原则是：结构性或非租客造成的损坏由房东负责；租客使用造成的损坏由租客负责。店面的装修、招牌和还原责任应单独写明。以租约为准。"
            ],
            [
              "店面租约和住宅租约有什么不同？",
              "答：店面租约通常还会写明营业用途、营业执照由谁申请、装修和招牌、营业时间，以及租约结束时是否要还原。店面租金如果房东须登记服务税，还可能另加服务税。住宅租约则较常涉及家具清单和居住用途。两者都以租约为准。"
            ],
            [
              "租约要不要盖印花？",
              "答：要。租约属于须盖印花的文件，印花税按租期和租金计算。计算方式可参考门户的租约印花税说明。以 LHDN 为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Tenancy issues already in the knowledge base",
          "url": "https://ai.thepillarsgroup.com"
        }
      ]
    },
    {
      "id": "quit-rent-assessment",
      "title": "地税、门牌税与持有费用",
      "titleEn": "Quit Rent, Assessment and Holding Costs",
      "summary": "地税和门牌税的分别、柔佛怎样查和缴费，以及逾期的后果。",
      "summaryEn": "The difference between quit rent and assessment, how to check and pay in Johor, and what happens if payment is late.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "地税（cukai tanah）和门牌税（cukai taksiran）有什么分别？",
              "答：两者都是业主每年要付的费用，但收款单位不同。 - 地税：交给州政府，柔佛通过土地及矿产局（PTG）或县土地局收取。按土地面积和土地用途类别计算。分层单位按份额单位分摊。 - 门牌税：交给地方政府，例如新山市议会（MBJB）、依斯干达公主城市政厅（MBIP）。按地方政府评估的年值计算，用来支付市政服务。 金额以各自的账单为准。"
            ],
            [
              "柔佛业主去哪里查和缴费？",
              "答： - 地税：可在柔佛土地局网上服务查询和缴付，或到县土地局柜台办理。需要地契号码和地段资料。 - 门牌税：向产业所在的地方政府缴付，可到柜台或使用该地方政府接受的网上或银行缴费方式。 缴费渠道可能调整，以土地局和地方政府当时的公布为准。"
            ],
            [
              "地税和门牌税什么时候要缴？过期没缴会怎样？",
              "答：地税一般须在每年 5 月 31 日或之前缴清。门牌税一般分两期：上半年在 2 月 28 日或之前，下半年在 8 月 31 日或之前。逾期可能被加收罚款。 地税长期不缴，州政府可发出通知，严重时可能依法收回土地。门牌税长期不缴，地方政府可依法追讨。实际罚款和程序以账单和相关部门为准。"
            ],
            [
              "买卖或出租时，地税和门牌税由谁付？",
              "答：业主负责缴付。买卖时，签约前通常要确认没有欠款；交屋前后的费用如何分担，看买卖合约。出租时，租约可约定由房东或租客承担，没有写明时一般仍由业主对政府负责。"
            ],
            [
              "还有哪些持有费用？",
              "答：分层产业通常还有管理费和维修基金。有贷款的还有贷款供款和保险。这些不是地税或门牌税，但都是持有成本。金额以管理处、银行和账单为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Quit rent and assessment in Johor Bahru",
          "url": "https://propcashflow.my/blog/property-tax-johor-bahru/"
        }
      ]
    },
    {
      "id": "property-valuation",
      "title": "产业正式估价",
      "titleEn": "Formal Property Valuation",
      "summary": "银行估价、市场参考价和 LHDN 市场价值的分别，以及估价偏低或有异议时怎样处理。",
      "summaryEn": "Bank valuation, market estimates and LHDN market value, and what to do if a valuation is low or disputed.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "银行估价、中介估价和 LHDN 估价有什么不同？",
              "答： - 银行估价：银行委托注册估价师评估，用来决定贷款金额。贷款成数通常按购价和银行估价中较低的一个计算。 - 中介或市场估价：用来参考叫价，不是银行或政府的正式估价，不能代替银行估价报告。 - LHDN 估价：印花税按市场价值计算。LHDN 可参考估价及产业服务局（JPPH）的估值。如果申报价格明显低于市场价值，印花税可能按较高的市场价值计算。 正式估价报告由注册估价师出具。"
            ],
            [
              "估价费谁付、要多久？",
              "答：银行贷款估价费一般由申请人支付，金额和所需时间视银行、估价师和产业而定。LPEPH 公布了注册估价师的专业收费表。一般资本估价按产业价值分级计算：首 RM100,000 收 1/4%，余下至 RM200 万收 1/5%，再余下至 RM700 万收 1/6%，余下至 RM1,500 万收 1/8%，每间产业最低 RM400，另加实际支出。完成估价所需时间请向银行或估价师确认。来源：LPEPH（估价师、评估师、地产经纪及产业管理师局）：专业收费表 https://lpeph.gov.my/fees"
            ],
            [
              "估价比售价低怎么办？",
              "答：银行通常按较低的价值计算贷款，买家可能要准备更多首付。也可以向银行了解估价依据，或按银行程序要求复核。不能要求银行必须按售价贷款。以银行为准。来源：柔佛工厂估价指南（一般实务说明，实际以银行为准） https://ctchong-industrial.com/guides/johor-factory-valuation-guide/"
            ],
            [
              "LHDN 对成交价有疑问，会被提高印花税吗？",
              "答：有可能。转让印花税按市场价值计算。如果成交价低于市场价值，LHDN 可按评定的市场价值征收印花税。对估值有异议时，可按 LHDN 的程序提出，并准备买卖文件和估价资料。以 LHDN 的评定为准。"
            ],
            [
              "买卖前要不要自己做正式估价？",
              "答：不是每次买卖都必须自己委托估价，但正式估价有助于了解市场价值，也可在价格或印花税有争议时作为参考。银行贷款通常会安排银行估价。是否需要，视买卖和贷款情况而定。来源：LPEPH：注册估价师的专业角色 https://lpeph.gov.my/role"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Loan margin and valuation",
          "url": "https://ai.thepillarsgroup.com"
        },
        {
          "label": "LPEPH（估价师、评估师、地产经纪及产业管理师局）：专业收费表",
          "url": "https://lpeph.gov.my/fees"
        },
        {
          "label": "柔佛工厂估价指南（一般实务说明，实际以银行为准）",
          "url": "https://ctchong-industrial.com/guides/johor-factory-valuation-guide/"
        },
        {
          "label": "LPEPH：注册估价师的专业角色",
          "url": "https://lpeph.gov.my/role"
        }
      ]
    },
    {
      "id": "refinance-topup-settlement",
      "title": "再融资、加贷与提前结清贷款",
      "titleEn": "Refinancing, Top-Up and Early Settlement",
      "summary": "转贷和加贷的条件、个人用途加贷的还款期，以及结清后取回地契。",
      "summaryEn": "Conditions for refinancing and top-ups, the tenure for personal-use cash-outs, and getting the title back after settlement.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "转贷或加贷要什么条件？",
              "答：转贷（refinancing）是用新贷款还清旧贷款，旧抵押解除，再登记新抵押。加贷（top-up）是在原贷款上增加贷款额。 银行一般会看还款记录、收入和债务比率（DSR）、产业估价，以及还欠多少贷款。可贷金额大约是银行估价乘以贷款成数，再减去未还余额，同时还要符合 DSR。第三笔未还清的房贷，贷款成数上限一般为 70%。以银行为准。"
            ],
            [
              "加贷拿到的现金，还款期有限制吗？",
              "答：公开资料显示，从 2027 年 1 月 1 日起，用于个人用途、超过原贷款额或超过所转贷款余额的加贷或套现，银行可能按个人融资处理，还款期不超过 10 年。只用于装修、贷款保险、律师费、教育或本身独资生意，以及取回已提前偿还的款项，可能不在这项 10 年限制内，但有条件。以银行和国家银行的规定为准。"
            ],
            [
              "提前还清房贷要付哪些费用？",
              "答：如果仍在锁定期内提前全部还清、转贷或卖房，银行可能收取提前结清费。锁定期和费用以银行批准信为准。另外可能有解除抵押的律师费和相关杂费。锁定期过后，提前结清一般不再收这项费用，但仍应向银行确认结清数额。"
            ],
            [
              "结清贷款后，怎样取得原本地契？",
              "答：向银行取得结清证明后，办理解除抵押（discharge of charge），并向土地局登记。登记完成后，抵押解除，地契交还业主。如果地契还没发出，处理方式可能是解除转让权益下的贷款安排，以银行和律师为准。"
            ],
            [
              "转贷一定比较划算吗？",
              "答：不一定。要比较新利率、律师费、印花税、估价费、解除抵押费用和锁定期费用。如果节省的利息不够支付这些费用，转贷未必值得。以银行报价和个人情况为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Refinance costs and lock-in",
          "url": "https://thewalaoeh.com/home-loan-refinance-malaysia-2026-lock-in-legal-fees-stamp-duty/"
        },
        {
          "label": "Home loan top-up and the 2027 rule",
          "url": "https://malaysiaproperty1.com/home-loan-top-up"
        }
      ]
    },
    {
      "id": "jmb-mc",
      "title": "分层管理：JMB 与 MC",
      "titleEn": "Strata Management: JMB and MC",
      "summary": "JMB 和 MC 的分别、业主怎样参与决定，以及管理纠纷去哪里投诉。",
      "summaryEn": "The difference between a JMB and an MC, how owners take part in decisions, and where to complain about management disputes.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "JMB 和 MC 有什么分别？",
              "答： - 联合管理机构（Joint Management Body, JMB）：分层地契发出前的过渡管理机构，由发展商和全体买家组成。发展商一般须在交屋后 12 个月内召开第一次年度大会。 - 管理机构（Management Corporation, MC）：分层地契发出、分层登记册开册后，依法自动成立，由全体分层业主组成。 根据《2013 年分层管理法令》第 27 条，JMB 在 MC 第一次年度大会之日起 3 个月后解散。如果 MC 在 JMB 应召开第一次年度大会之前已经成立，该项目可能不会成立 JMB。以《2013 年分层管理法令》和《1985 年分层地契法令》为准。"
            ],
            [
              "管理层加收管理费，业主可以怎样参与决定？",
              "答：管理费和维修基金的调整，一般须按法令和管理机构的程序，在大会上由业主决定，不能只由管理层私下决定。业主可出席年度大会或特别大会，查阅账目，并投票。具体通知期和表决要求以法令和管理机构章程为准。"
            ],
            [
              "公共地方漏水或管理纠纷去哪里投诉？",
              "答：先书面通知管理处或 JMB、MC，要求检查和维修，并保留照片和信件。如果属于分层管理纠纷，例如管理费、公共部分维修或违规，可向分层管理仲裁庭（Strata Management Tribunal）提出。它不代替法院处理所有私人纠纷。以仲裁庭和管理机构的程序为准。"
            ],
            [
              "业主不缴管理费会怎样？",
              "答：管理机构可依法追讨欠缴的管理费和维修基金，并可能收取法令允许的费用。长期欠费可能影响产业买卖时的结清证明。金额和程序以管理机构和管理法令为准。"
            ],
            [
              "管理费和维修基金有什么不同？",
              "答：管理费用于日常管理、保安、清洁和公共设施维护。维修基金（sinking fund）用于较长期的维修和更换，例如外墙、电梯和公共设施。两者都由分层业主缴付。详见门户知识库中买新盘的管理费说明。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "JMB and MC under the Strata Management Act",
          "url": "https://www.legalthatworks.com/blog/jmb-vs-mc-malaysia-strata-management"
        }
      ]
    },
    {
      "id": "renovation-approval",
      "title": "住宅与店面装修批准",
      "titleEn": "Renovation Approval for Homes and Shops",
      "summary": "landed 住宅、公寓和店面装修要向谁申请，以及买到违建时怎样处理。",
      "summaryEn": "Who must approve renovations for landed homes, strata units and shops, and what to do if a subsale home has unapproved works.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "哪些装修要向地方政府申请？",
              "答：有地契的 landed 住宅，粉刷、换地板、换橱柜或更换设备，一般不必向地方政府申请。一旦涉及结构、扩建、加建、新隔间、阁楼、天花板，或改变临街外观，一般须先取得地方政府的书面批准。 在新山一带，按产业所在地分别向 MBJB、MBIP 或其他地方政府申请。图则一般由合格呈交人（例如建筑师或工程师）提交。未批准前不要开工。以地方政府为准。"
            ],
            [
              "公寓装修要交什么给管理处？",
              "答：分层单位装修，不论是否涉及结构，一般须先取得 JMB 或 MC 的书面批准。常见要求包括： - 书面申请，说明工程范围，有时附图或照片。 - 装修押金，用来保障电梯、走廊等公共部分。押金金额由各座大厦规定。 - 遵守施工时间、使用指定电梯，以及湿区防水要求。 部分工程，例如加层或改动外部门窗，可能还要地方政府批准。以该大厦的装修规则为准。"
            ],
            [
              "店面装修要申请什么？",
              "答：店面装修可能同时涉及业主同意、地方政府的装修或招牌批准，以及营业执照。改动结构、外观或用途时，一般须先取得批准。如果是租来的店面，还要看租约是否允许装修，以及退租时是否要还原。以地方政府、业主和租约为准。"
            ],
            [
              "买到有违建的二手房怎么办？",
              "答：先查清楚违建是什么，例如未批准的扩建、遮盖后院或改变结构，并向地方政府了解能否补办批准，或是否须拆除。违建可能影响贷款、保险和日后出售。签约前应请律师和相关专业人士检查，不要只听口头说明。"
            ],
            [
              "没有批准就装修会怎样？",
              "答：可能被勒令停工、罚款，或被要求拆除或恢复原状。分层单位还可能被管理层按大厦规则处理。罚款金额视情况和地方政府而定，以相关部门为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Renovation approval for landed and strata property",
          "url": "https://www.duotonestudio.my/blog/renovation-approval-mbsa-dbkl-management"
        }
      ]
    },
    {
      "id": "land-conversion-subdivision",
      "title": "土地转换用途与分割",
      "titleEn": "Land Conversion and Subdivision",
      "summary": "农业地转换用途、分割地契，以及买空地前要确认的道路和水电。",
      "summaryEn": "Changing land-use category, subdividing a title, and checking access and utilities before buying vacant land.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "柔佛农业地怎样转成住宅、商业或工业地？",
              "答：地契上写明土地用途类别，例如农业、住宅、商业或工业。改变用途叫转换用途（tukar syarat），一般向土地所在的县土地局申请，并按《国家土地法典》第 124 条办理。 一般步骤是：先向土地局了解是否可行；准备申请表、地契、测量图和计划；由规划、工程、环境、电力和供水等单位提供意见；最后由州行政会议决定。获批准后，通常须缴付地价补偿金（premium），再更新地契。 能否批准，要看地方规划、道路和水电、环境限制，以及是否属于马来保留地等。所需时间和费用以土地局和州政府为准。"
            ],
            [
              "一块地可以分成几张地契吗？",
              "答：可以申请分割（pecah sempadan），把一张地契分成几张较小的地契，以便分开出售或使用。分割和转换用途是不同程序，也可以同时申请。须符合土地局和规划要求，并可能需要测量。以土地局为准。"
            ],
            [
              "买空地前怎样确认有路进出和能通水电？",
              "答：建议检查： - 地契上的用途类别、面积、期限和限制。 - 是否有合法道路或通路权可以进出。 - 附近是否有电力和供水，以及申请接通的可行性。 - 地方规划是否允许打算的用途。 - 是否有保留地、环境限制或他人占用。 可向土地局、地方政府和相关水电单位查询。不要只凭现场看起来有路或有电线就下结论。"
            ],
            [
              "土地用途和地方政府的规划分区是同一件事吗？",
              "答：不完全相同。地契上的用途类别是土地登记的用途。地方政府的地方规划则说明该区规划作什么用途。两者都要符合，才能合法发展或改变用途。以土地局和地方政府为准。"
            ],
            [
              "转换用途一定会批准吗？",
              "答：不一定。即使提出申请，州政府也可以不批准。环境敏感区、优质农田、马来保留地和容易淹水的地区，限制可能更多。买地前不要假设以后一定能转换用途。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Johor land conversion and subdivision",
          "url": "https://johorland.net/blog/johor-land-conversion-zoning-guide"
        }
      ]
    },
    {
      "id": "developer-licence-hda",
      "title": "发展商执照与买家款项保障",
      "titleEn": "Developer Licence and Buyer Fund Protection",
      "summary": "怎样在 TEDUH 查执照和销售准证、房屋发展账户，以及烂尾项目。",
      "summaryEn": "How to check a developer licence and advertising permit on TEDUH, the Housing Development Account, and abandoned projects.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "怎样查发展商有没有执照和销售准证？",
              "答：可在房屋及地方政府部（KPKT）的 TEDUH 门户或应用查看发展商执照、广告及销售准证（APDL）、项目进度，以及项目是否被列为延误、问题或烂尾。KPKT 在 2026 年 9 月再次提醒买家，买房前先查这些资料。买新住宅前应核对项目名称和发展商名称是否一致。"
            ],
            [
              "房屋发展账户（HDA）如何保障买家的钱？",
              "答：受《房屋发展法令》监管的发展商，须开设房屋发展账户。买家按工程进度支付的款项须存入这个账户。提款受房屋监管官管制，并须与核实的工程进度相关。这样做是为了把买家的钱和发展商其他用途分开，减低项目停工的风险。以法令和发展商的账户安排为准。"
            ],
            [
              "新盘烂尾怎么办？",
              "答：先向 TEDUH 查看项目状态，并向 KPKT 或国家房屋局投诉。属于购房者索偿范围的，可向购房者索偿仲裁庭提出。已有贷款的，也应通知贷款银行。项目能否复工，要看主管部门的安排，不能保证一定完成。以 KPKT 和律师为准。"
            ],
            [
              "店面、服务式公寓是否受房屋发展法令保障？",
              "答：《房屋发展法令》主要保障向持牌发展商购买的住宅。服务式公寓和 SOHO 一般也在保障范围内。商业店面、SOFO、SOVO 或办公室单位，一般不受这项法令保障，买家主要依靠买卖合约。签约前应请律师确认该单位是否受法令保障。"
            ],
            [
              "发展商没有执照可以卖房吗？",
              "答：在半岛，发展商须有执照和广告及销售准证才能销售受法令监管的住宅。没有这些批准就收款，风险很高。付款前应在 TEDUH 核对，并确认款项是付给发展商的房屋发展账户，而不是个人账户。以 KPKT 资料为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "KPKT: check developer status on TEDUH before buying",
          "url": "https://www.kpkt.gov.my/kpkt/resources/user_1/media_akhbar/2026/SM_070926_TEDUHBERSAMA_PEMBELI_RUMAH_DISERU_SEMAK_STATUS_PEMAJU_DALAM_PORTAL_TEDUH_SEBELUM_BELI.pdf"
        },
        {
          "label": "Abandoned projects and the Housing Development Account",
          "url": "https://clickbina.com/guides/abandoned-housing-project-malaysia/"
        }
      ]
    },
    {
      "id": "joint-ownership-divorce",
      "title": "联名产权与离婚分产",
      "titleEn": "Joint Ownership and Divorce",
      "summary": "共同业主一方去世、地契加人名或删人名，以及离婚时房子和贷款。",
      "summaryEn": "When a co-owner dies, adding or removing a name on the title, and the home and loan on divorce.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "共同业主中一方去世，产业归谁？",
              "答：在马来西亚半岛，按《国家土地法典》第 343(1)(c) 条，共同业主（按份共有，tenancy in common）中一方去世，他的份额归他的遗产，由遗产代表处理，不会自动归还在世的另一位业主。地契没有写明份额的，各共同业主的份额视为相等。 只有依据第 345 条，以受托人身份（as trustees）共同登记的人，才适用生存者取得权：其中一人去世后，该产业或权益归还在世的受托人。应以地契登记和律师意见为准。"
            ],
            [
              "怎样在地契上加人名或删人名？",
              "答：加人名或删人名，一般是转让全部或部分产权，须签署转让文件、处理印花税，并向土地局登记。如果产业有贷款，还要取得银行同意，或先处理贷款。亲属之间的转让，可能适用亲情转让的印花税处理，但要符合条件。以土地局、银行和律师为准。"
            ],
            [
              "离婚时房子和房贷怎么处理？",
              "答：非穆斯林的离婚财产分配，一般由民事法院按《1976 年法律改革（婚姻与离婚）法令》处理，法院会考虑双方的贡献等因素。穆斯林的离婚和财产事项，一般由回教法院处理。 离婚不会自动取消房贷。即使一方不再住在屋里，只要仍是借款人，仍可能要对银行负责。产业归谁、谁继续供款，应以双方协议或法院命令，以及银行同意为准。"
            ],
            [
              "联名贷款和联名业主是同一件事吗？",
              "答：不是。地契上的业主，不一定和贷款借款人完全相同。贷款笔数怎样计算，可参考门户的贷款问答。买卖或转让前，应同时核对地契和贷款文件。"
            ],
            [
              "一方不同意卖，另一方可以单独卖吗？",
              "答：一般不可以。出售或转让共有产业，通常须全体业主同意并签署。一方只能处理自己的份额时，也要符合法律和登记要求。有争议时应咨询律师。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Joint ownership",
          "url": "https://en.khidmatguaman.my/joint-property-ownership-in"
        },
        {
          "label": "Divorce and matrimonial property",
          "url": "https://malaysiadivorcelawyer.com/guides/matrimonial-property"
        }
      ]
    },
    {
      "id": "overseas-sale-poa",
      "title": "海外业主出售与授权书",
      "titleEn": "Selling from Overseas and Power of Attorney",
      "summary": "人在国外怎样签署卖房文件、授权书，以及海外房东的租金税务。",
      "summaryEn": "How an owner abroad signs sale documents, using a power of attorney, and tax on rent for an overseas landlord.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "人在新加坡或国外，怎样签马来西亚的卖房文件？",
              "答：常见做法有两种：本人在国外签署，再按律师和土地局接受的方式认证；或签署授权书（power of attorney），委托他人代为签署和处理。 在国外签署的文件，通常须经当地公证，或经马来西亚驻外使馆或领事官员认证。是否还要其他认证，以处理律师和土地局为准。产业盈利税可网上申报，不一定要本人到马来西亚。"
            ],
            [
              "授权书可以让别人代卖产业吗？",
              "答：可以，但授权书须写明授权范围，例如可否签买卖合约、收钱、签转让表格和办理过户。授权书一般须按规定签署和认证。在半岛，授权书通常还须向高等法院登记存放后才生效；专门用于土地局交易、并按规定见证的授权书，可能有例外。授权书也须盖印花。以律师和土地局为准。"
            ],
            [
              "海外房东的租金需要预扣税吗？",
              "答：住宅或建筑物的租金，一般不由租客预扣 10%。非居民个人一般自行申报，并按净租金的 30% 征税，可先扣除允许的费用。以 LHDN 为准。"
            ],
            [
              "海外业主卖房，RPGT 怎样申报？",
              "答：卖方仍须在规定期限内申报产业盈利税。申报可通过 MyTax 网上办理，也可由律师或税务代理协助。没有税号的，可先申请税号。买方律师可能按规定预扣一部分售价。税率和预扣见门户的产业盈利税说明。"
            ],
            [
              "授权书可以随时取消吗？",
              "答：一般可以按授权书和法律程序撤销，并通知受托人和相关机构。 例外：根据《1949 年授权书法令》第 6 条，如果授权书是为了有值代价（valuable consideration）而给予，并且在文件中写明不可撤销，授权人不能在没有受托人同意的情况下单方面撤销。 已经合法完成的事项，不一定能撤回。撤销方式和通知对象以律师意见为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Selling from abroad and power of attorney",
          "url": "https://zagdim.com/en/malaysia/malaysia-sell-property-abroad-power-of-attorney/"
        },
        {
          "label": "Non-resident rental income tax",
          "url": "https://malaysiaproperty1.com/property-tax-malaysia/rental-income-tax/"
        }
      ]
    },
    {
      "id": "commercial-vs-residential-title",
      "title": "商业地契与住宅地契的分别",
      "titleEn": "Commercial Title vs Residential Title",
      "summary": "服务式公寓、店面能不能住人，以及住宅做短租的限制。",
      "summaryEn": "Serviced apartments, whether a shop can be lived in, and limits on short-term rental of a home.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "商业地契的服务式公寓和住宅公寓有什么分别？",
              "答：地契类别不一定决定能不能住。服务式公寓和 SOHO 常建在商业用途土地上，但仍作出售居住用途。分别主要在适用的收费和规定，例如水电费率和门牌税可能按商业类别计算，可能比住宅高。业主可向电力公司了解能否申请住宅电费。贷款年限和成数也可能不同，可参考门户的贷款简表。以地契、账单和银行为准。"
            ],
            [
              "店面可以住人吗？",
              "答：店面的批准用途一般是商业。能否住人，要看规划批准、地契用途和地方政府规定，不能因为店面空着就自行改为住宅。改建用途可能须申请批准。以地方政府和地契为准。"
            ],
            [
              "住宅可以开店或做 Airbnb 吗？",
              "答：住宅一般应按住宅用途使用。开设商店或办公室，可能违反用途规定，须先向地方政府了解。 短租方面，马来西亚没有全国禁止 Airbnb，但分层大厦的管理机构可以通过 house rules 禁止短租。联邦法院在 2020 年确认，管理机构根据《2013 年分层管理法令》第 70 条订立的这类规则可以执行。地方政府的执照不能推翻大厦本身的禁令。做短租前，应查看地契用途和大厦规则。"
            ],
            [
              "商业地契会影响转售吗？",
              "答：可能影响买家、贷款和费用，但不代表不能转售。买家会关心用途、管理费、水电和门牌税，以及外国人购买时的最低价和州政府费用。出售前应准备地契和近期账单，方便买家核对。"
            ],
            [
              "怎样知道自己的单位是住宅地契还是商业地契？",
              "答：查看地契或分层地契上的土地用途类别，以及买卖合约和发展商资料。也可以向土地局查册。服务式公寓即使可以居住，地契仍可能是商业用途。以地契为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Residential and commercial title",
          "url": "https://www.propertymalaysiainvestment.com/residential-commercial-development/"
        },
        {
          "label": "Short-term rental and strata by-laws",
          "url": "https://propertysifu.my/guides/airbnb-short-term-rental-condo-malaysia/"
        }
      ]
    },
    {
      "id": "land-search-anti-scam",
      "title": "地契查册与防骗",
      "titleEn": "Land Search and Avoiding Property Scams",
      "summary": "怎样做地契查册、私人禁令是什么、怎样确认卖家是屋主，以及订金保管和虚假盘源的迹象。",
      "summaryEn": "Land searches, private caveats, checking the seller is the owner, holding deposits safely and fake listing warning signs.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "怎样做地契查册（land search）？",
              "答：柔佛土地及矿产局的网上平台 iTanah Johor 可以网上购买私人查册（carian persendirian）和正式查册（carian rasmi），付款后可下载查册文件。律师也可以代办。查册可以看到注册业主、地契类别和期限、抵押给哪家银行、有没有禁令（caveat），以及有没有权益限制。付订金前应先做查册。费用以 iTanah Johor 当时公布为准。"
            ],
            [
              "什么是私人禁令（private caveat）？",
              "答：私人禁令是登记在地契上的记录，用来保障对这块土地有权益的人，例如已签买卖合约的买家。《国家土地法典》第 322 条规定私人禁令的效力：禁令有效期间，土地局一般不会登记转让、抵押或租赁，除非禁令登记人同意。第 323 条规定谁可以申请登记，例如声称拥有该土地业权或可登记权益的人。私人禁令有效期最长 6 年。查册看到禁令时，应请律师查清楚是谁登记、为什么登记，再决定是否继续交易。"
            ],
            [
              "怎样确认卖家真的是屋主？",
              "答：可以这样做：\n- 做地契查册，核对注册业主姓名。\n- 请卖家出示身份证，核对姓名和身份证号码是否与地契一致。\n- 出售整间联名产业，须全部联名业主同意并签署文件。根据《国家土地法典》第 214 条，联名业主可以自行出售自己全部的未分割份额（undivided share），但不能只转让自己份额的一部分；转让仍受法律和地契限制约束。\n- 卖家是公司时，核对公司文件和授权签署人。\n- 卖家是代理人时，查看授权书（power of attorney）是否有效。\n- 查看近期的地税、门牌税或水电账单上的名字。\n有疑问时请律师核实，不要只凭口头说明。"
            ],
            [
              "订金应该交给谁保管？",
              "答：较稳妥的做法是把订金交给律师，存入律师的客户户口（client account），由律师作为保管人（stakeholder），按买卖合约的条件处理。通过注册中介公司付款时，订金应存入中介公司的客户户口，不要转入个人户口。付款后要索取收据，并保留转账记录。"
            ],
            [
              "虚假盘源有哪些迹象？",
              "答：要小心这些情况：\n- 要求把订金转入个人户口。\n- 对方在 LPEPH 官方网站查不到有效登记。\n- 对方使用的电话号码与 LPEPH 登记的电话号码不同。\nLPEPH 在 2026 年 9 月提醒，骗子会冒充注册中介，在广告中使用真实中介的姓名、照片或 REN 登记号码，却留下骗子自己的电话号码。付款或签约前，应到 https://lpeph.gov.my/ 或扫描 REN 证上的二维码查询，核实中介登记有效，并核对其电话号码是否与登记的电话号码一致。\n遇到可疑情况，先暂停付款，做地契查册并请律师核实。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "iTanah Johor",
          "url": "https://itanah.johor.gov.my/"
        },
        {
          "label": "Solicitors' Account Rules 1990, rule 3",
          "url": "https://www.malaysianbar.org.my/solicitors_account_rules_1990/rule_3._duty_to_pay_money_into_client_account.html"
        },
        {
          "label": "Private caveat effects, NLC s 322",
          "url": "https://lawplayer.com/my/article/act-828/s-322"
        },
        {
          "label": "Private caveat applications, NLC s 323",
          "url": "https://lawplayer.com/my/article/act-828/s-323"
        },
        {
          "label": "Transfers of undivided shares, NLC s 214",
          "url": "https://lawplayer.com/my/article/act-828/s-214"
        },
        {
          "label": "LPEPH warning on fake agents (Utusan, 27 Sep 2026)",
          "url": "https://www.utusan.com.my/ekonomi/2026/09/elak-terpedaya-ejen-hartanah-palsu/"
        },
        {
          "label": "LPEPH official website",
          "url": "https://lpeph.gov.my/"
        }
      ]
    },
    {
      "id": "agent-earnest-deposit",
      "title": "中介与订金规矩",
      "titleEn": "Estate Agents and Earnest Deposits",
      "summary": "订金的常见做法、由谁保管、交易不成怎样退，以及怎样查中介的 REN/REA 登记。",
      "summaryEn": "Common earnest deposit practice, who holds it, refunds when a deal fails, and how to check a REN or REA registration.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "买房付的订金（earnest deposit）一般是多少？",
              "答：二手买卖中，买家常见先付价格的 2% 至 3% 作为订金，签买卖合约（SPA）时再补足到 10%。这是常见做法，不是法律规定，实际金额以双方同意和意向书为准。向发展商买新住宅的付款安排不同，可参考门户知识库的买新盘说明。"
            ],
            [
              "订金由谁保管？",
              "答：注册中介公司代收的订金属于客户款项。根据产业代理相关规则（《1986 年估价师、鉴定师、产业代理及产业管理经理规则》第 49 至 52 条），中介公司收到客户款项后，须立即存入客户户口（client's account）（第 49 条），不能和公司自己的钱混在一起。也可以约定由律师作为保管人。不要把订金转入中介个人的户口。"
            ],
            [
              "交易不成，订金可以退吗？",
              "答：要看意向书、订房表格或买卖合约的条款：\n- 卖方不卖或违约：一般应退还订金，具体按条款处理。\n- 买家改变主意：订金可能被没收，视条款而定。\n- 贷款没批：要看有没有写明以贷款批准为条件，可参考门户知识库的二手买卖说明。\n签约前应看清楚退款条件，并保留收据和书面通知。有争议时请律师协助。"
            ],
            [
              "怎样查中介有没有登记？",
              "答：可以在产业代理监管机构 LPEPH（也称 LPPEH、BOVAEP，估价师、鉴定师、产业代理及产业管理经理理事会）的官方网站 https://lpeph.gov.my/，按姓名或登记号码查询：\n- REN 是房地产谈判员（Real Estate Negotiator），须在注册中介公司旗下工作。\n- 注册产业代理（Registered Estate Agent）可以独立执业。\n查询结果应显示当年有效（Active），并核对所属公司和登记的电话号码。谈判员须佩戴有二维码的 REN 证，扫码应显示相同资料。"
            ],
            [
              "付款前要检查什么？",
              "答：付款前先在 LPEPH 官方网站 https://lpeph.gov.my/ 核实中介，确认收款户口是中介公司的客户户口，不是个人户口。保留收据和意向书。如果发现对方没有登记，应停止交易，可向 LPEPH 举报。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Valuers, Appraisers and Estate Agents Rules 1986, rules 49-52",
          "url": "https://www.miea.my/assets/landing/uploads/my_valuers_appraisers_and_estate_agents_rules_1986.pdf"
        },
        {
          "label": "LPEPH official website",
          "url": "https://lpeph.gov.my/"
        }
      ]
    },
    {
      "id": "utilities-handover",
      "title": "水电过户与交屋检查",
      "titleEn": "Utilities Transfer and Handover Checklist",
      "summary": "TNB 电表过户、柔佛 Ranhill SAJ 水表过名和押金、IWK 排污费，以及交钥匙时的检查清单。",
      "summaryEn": "TNB account transfer, Ranhill SAJ water account and deposit in Johor, IWK sewerage, and a key handover checklist.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "买卖或出租后，TNB 电表怎样过户？",
              "答：TNB 把更换账户持有人称为 Change of Tenancy。TNB 说明，租客入住前可以把电费账户转到租客名下，由租客全权负责该账户。不过，账户转到租客名下后，如果租客拖欠每月电费，业主没有权利要求 TNB 断电。业主也可以登记 myTNB，查看租客每月的用电量和付款情况。过户所需文件、押金和费用，请直接向 TNB 确认。"
            ],
            [
              "柔佛的水表怎样过名？押金多少？",
              "答：柔佛的供水由 Ranhill SAJ 负责。更换账户名，须填写供水服务申请表，交到 Ranhill SAJ 柜台：\n- 业主：身份证副本、见证人身份证副本、买卖合约副本和地契副本。\n- 租客：身份证副本、见证人身份证副本和租约；也可能需要法定声明、业主确认信或门牌税单。\n- 公司租户：另须公司注册文件。\n批准后按产业类别缴付押金、重接费和印花税（如适用）。押金金额以 Ranhill SAJ 为准。"
            ],
            [
              "IWK 排污费怎样处理？",
              "答：产业易手时，应通知 IWK（Indah Water Konsortium）更新业主资料，可在 IWK 客户网站提交。一般须提供买卖合约的相关页（日期、双方姓名、产业地址和签名页），以及写有注册业主姓名和地址的门牌税单。如果没有事先通知 IWK，买家可能要负责该产业的排污费，所以买卖时应确认没有欠费，并在交易中结清。"
            ],
            [
              "交钥匙时要检查什么？",
              "答：建议买卖双方或房东与租客一起检查，并书面记录：\n- 钥匙、门卡、遥控器和信箱钥匙的数量。\n- 水电表读数，并拍照。\n- 墙、地、门窗、水电、冷气和固定装置的状况。\n- 附送的家具和电器清单。\n- 地税、门牌税、管理费、水电和排污费是否已结清。\n- 分层单位的管理处资料和装修规定。\n双方签名，各保留一份。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Ranhill SAJ change of account name",
          "url": "https://www.ranhillsaj.com.my/services-change-of-account-name"
        },
        {
          "label": "IWK change of ownership FAQ",
          "url": "https://customerportal.iwk.com.my/en/faq/account_changes_or_requests"
        },
        {
          "label": "TNB owner / tenant issues",
          "url": "https://www.tnb.com.my/faq/owner-tenant-issues/"
        }
      ]
    },
    {
      "id": "property-insurance",
      "title": "产业保险：火险、屋主保险与屋内财物保险",
      "titleEn": "Property Insurance: Fire, Houseowner and Householder",
      "summary": "银行贷款为什么要火险、houseowner 和 householder 的分别、房东和租客各买什么，以及公寓的大厦保险。",
      "summaryEn": "Why banks require fire insurance, houseowner vs householder cover, what landlords and tenants buy, and strata building insurance.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "银行贷款为什么要买火险？",
              "答：银行贷款买产业时，银行一般要求为建筑物购买火险或同等保障，保障期内如果发生火灾等损失，可以保障建筑物的价值。银行可以规定保障要求，但一般不能强迫借款人向指定的保险公司购买，借款人可以自行选择符合要求的保险公司或 takaful。以银行和保单为准。"
            ],
            [
              "屋主保险（houseowner）和屋内财物保险（householder）有什么分别？",
              "答：- 屋主保险（houseowner）：保障建筑物本身，包括墙、屋顶、固定装置、车库、大门和围栏，一般涵盖火灾、闪电、水管爆裂、风暴等保单列明的事故。\n- 屋内财物保险（householder）：保障屋内的家具、电器和个人物品。\n基本火险主要保障建筑物因火灾等造成的损失，保障范围较窄。实际保障以保单为准。"
            ],
            [
              "房东应该买什么保险？",
              "答：房东一般应保障建筑物，例如火险或屋主保险；有贷款时，银行通常也会要求。出租的产业可考虑加上屋内属于房东的家具和设备。分层单位的建筑物一般已由大厦的总保单保障，房东可向管理处索取保险证明。"
            ],
            [
              "租客需要买保险吗？",
              "答：房东的保险一般不保障租客自己的财物。租客可考虑购买屋内财物保险（householder），保障自己的家具、电器和个人物品。店面或工厂租户还可考虑保障货物、设备和营业中断的保险。是否购买由租客决定，以保单为准。"
            ],
            [
              "公寓的保险由谁买？",
              "答：根据《2013 年分层管理法令》第 93 条，负责管理和维修分层建筑物的机构（JMB 或 MC）须为建筑物购买损坏保险，保障火灾、闪电等造成的损失。这笔费用一般包含在管理费中。大厦总保单一般不保障屋内财物，业主可另外考虑屋内财物保险。"
            ],
            [
              "MRTA 和 MLTA 是什么？",
              "答：MRTA 和 MLTA 都是房贷人寿保障，在保障期内借款人身故或完全永久残疾时，按保单赔偿，用来偿还房贷。两者与保障建筑物的火险不同。\n- MRTA（递减定期房贷保险，Mortgage Reducing Term Assurance）：保障额随时间递减，大致跟随未还贷款余额，保费通常较低。\n- MLTA（固定定期房贷保险，Mortgage Level Term Assurance）：保障额在保障期内保持不变。赔偿额超过未还贷款的部分，按保单付给本人或指定受益人，保费通常较高。\n实际保障、保费和领取方式以银行和保单为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Allianz Houseowner & Householder",
          "url": "https://www.allianz.com.my/personal/home-motor-and-travel/home/houseowner-and-householder-insurance.html"
        },
        {
          "label": "Berjaya Sompo Houseowner / Householder",
          "url": "https://www.berjayasompo.com.my/product/houseowner-householder"
        },
        {
          "label": "Strata Management Act 2013 s 93",
          "url": "https://lawplayer.com/my/article/act-757/s-93"
        },
        {
          "label": "Alliance Bank MRTA",
          "url": "https://www.alliancebank.com.my/personal/Insurance/Life-Insurance/Mortgage-Reducing-Term-Assurance"
        },
        {
          "label": "AmBank MLTA",
          "url": "https://www.ambank.com.my/insurance-takaful/life-insurance/mortgage-level-term-assurance"
        }
      ]
    },
    {
      "id": "personal-vs-company",
      "title": "用个人名义还是公司名义买产业",
      "titleEn": "Buying Property in a Personal Name or a Company Name",
      "summary": "个人和公司买产业在贷款、税务、RPGT 上的分别，以及产业公司（RPC）股份转让的规定。",
      "summaryEn": "Differences between personal and company ownership in loans, tax and RPGT, and rules on real property company share transfers.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "用个人名义和公司名义买产业有什么分别？",
              "答：主要分别在贷款、税务和持有成本：\n- 贷款：公司买住宅的贷款成数较低，可参考下面的问题。\n- 所得税：公司收到的租金按公司所得税计算；个人按个人所得税计算。\n- 出售时的产业盈利税（RPGT）：公司和个人的税率不同。\n- 公司还要承担公司秘书、账目审计等维持费用。符合马来西亚公司委员会（SSM）条件的私人公司可以豁免审计，例如营收、总资产和员工人数中至少两项低于规定门槛；是否符合须由公司秘书或税务顾问确认。\n适合哪一种，要看用途和持有计划，建议咨询税务顾问或律师。"
            ],
            [
              "公司买住宅可以贷多少？",
              "答：公司购买住宅，贷款最高为 60%，这是国家银行（BNM）的规定，第一笔住宅贷款就适用。详情可参考门户知识库的贷款简表。"
            ],
            [
              "个人和公司出售产业，RPGT 有什么不同？",
              "答：按门户已有的 RPGT 说明：\n- 公民或永久居民个人：持有第 6 年起税率为 0%。\n- 马来西亚公司：持有第 6 年起税率仍为 10%。\n- 个人可豁免 RM10,000 或盈利的 10%，取较高者；公司没有这项个人豁免。\n税率和预扣方式可参考门户知识库的产业盈利税说明。"
            ],
            [
              "什么是产业公司（real property company, RPC）？",
              "答：产业公司是受控制公司，其拥有的马来西亚不动产、其他产业公司股份或两者的价值，不少于公司有形资产总值的 75%。受控制公司是指成员不超过 50 人，并按《1967 年所得税法令》第 139 条所述方式由不超过 5 人控制的公司。出售产业公司的股份，会被视为出售产业，可能须缴税。"
            ],
            [
              "买卖产业公司的股份要缴什么税？",
              "答：- 个人出售产业公司股份：须按产业盈利税（RPGT）处理。个人可豁免 RM10,000 或盈利的 10%，取较高者。\n- 公司、有限责任合伙、信托或合作社：从 2024 年 1 月 1 日起，买卖产业公司股份不再按 RPGT 处理，改按资本利得税（CGT）处理。例外：按《1990 年纳闽商业活动税法》第 2B 条经营的纳闽（Labuan）实体，出售产业公司股份仍须按 RPGT 处理。\n根据 LHDN 的说明，在公司属于产业公司期间取得的股份，即使出售时公司已不再是产业公司，仍属于 RPGT 下的应税资产。公司不再属于产业公司期间才取得的股份，不按这类资产计算，除非公司再次成为产业公司。\n股份转让文件还须盖印花税。实际税务以 LHDN 和税务顾问为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "LHDN shares in real property company",
          "url": "https://www.hasil.gov.my/en/ckht/saham-dalam-syarikat-harta-tanah-sht/"
        },
        {
          "label": "Share transfer stamp duty and RPC (3E Accounting)",
          "url": "https://www.3ecpa.com.my/blog/what-taxes-apply-to-a-share-transfer-in-malaysia/"
        },
        {
          "label": "SSM Practice Directive 10/2024: audit exemption",
          "url": "https://www.ssm.com.my/Pages/Legal_Framework/Document/NEW%20PD%2010-2024%20-%20Qualifying%20Criteria%20for%20Audit%20Exemption%20for%20Certain%20Categories%20of%20Private%20Companies%20(Portal).pdf"
        }
      ]
    },
    {
      "id": "factory-shop-solar-fitout",
      "title": "工厂与店面的太阳能、管理费与装修期",
      "titleEn": "Factory and Shop: Rooftop Solar, Service Charges and Fit-out",
      "summary": "NEM 结束后的屋顶太阳能计划 Solar ATAP 和自用太阳能 SELCO，以及商业分层单位的管理费和装修期。",
      "summaryEn": "Rooftop solar after NEM (Solar ATAP and SELCO), service charges for commercial strata units, and fit-out periods.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "NEM 太阳能计划还在吗？",
              "答：SEDA 确认，净能源计量计划（Net Energy Metering, NEM）已在 2025 年 6 月底结束。政府接着推出太阳能加速转型行动计划（Solar Accelerated Transition Action Programme, Solar ATAP），由 SEDA 负责执行，2026 年 1 月 1 日起可通过 eATAP 网上系统申请。Solar ATAP 只适用于马来西亚半岛。"
            ],
            [
              "Solar ATAP 是怎样运作的？",
              "答：Solar ATAP 只适用于马来西亚半岛，让用户在屋顶装太阳能，主要供自己使用，多余的电可以输出到电网，抵扣同一个电费账期的用电：\n- 住宅用户：按适用的电费单价计算抵扣。\n- 非住宅用户（例如工厂、店面）：按平均系统边际价格（Average SMP）计算抵扣。\n同一账期内没用完的抵扣不能带到下一个月。抵扣不能用来抵扣自动燃料调整（AFA）。非住宅装置的逆变器输出容量（inverter output）最高为用户最大需求（Maximum Demand）的 100%，并且太阳能装置总容量不超过 1,000kW。"
            ],
            [
              "自用太阳能（SELCO）是什么？",
              "答：自用太阳能（Solar for Self-Consumption, SELCO）由能源委员会（Suruhanjaya Tenaga）监管。根据能源委员会 2026 年 6 月版的指南，SELCO 发出的电一般供产业内的业主或使用者自己使用，不输出到电网。例外情况：如果业主持有《1990 年电力供应法令》第 9 条下的公共配电执照（public distribution licence），可以把同一产业内产生的电出售或供应给同一产业内的其他人，例如租客；不能供应到该产业以外。没有这项执照的业主，不能把太阳能电卖给租客。适合白天用电量大的工厂。选择 ATAP 还是 SELCO，可请合格的太阳能承包商评估。"
            ],
            [
              "租来的工厂或店面可以装太阳能吗？",
              "答：Solar ATAP 的申请人须是现有的电力用户，并符合计划条件；同一产业有多个租户的用户不符合资格。Solar ATAP 只适用于马来西亚半岛。已经参加 NEM 或已安装自用太阳能（SELCO）的用户，如要转为 Solar ATAP，须先终止原有合约，并符合 Solar ATAP 的相关条件。租户安装前，应先取得业主书面同意，并查看租约是否允许改装屋顶。申请和安装应由注册的太阳能承包商处理。以 SEDA、TNB 和租约为准。"
            ],
            [
              "商业分层单位要付管理费吗？装修期是什么？",
              "答：分层的店面、办公室或商业单位，业主一般也要付管理费和维修基金，金额按份额单位计算，以管理机构为准。租用店面或工厂时，租约可能约定一段装修期（fit-out period），让租户在开业前装修；装修期是否免租、有多长，由双方商定并写入租约。装修前要取得业主和管理处同意，需要时也要取得地方政府批准，可参考门户知识库的装修批准说明。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "SEDA Solar ATAP",
          "url": "https://www.seda.gov.my/reportal/atap/"
        },
        {
          "label": "SEDA Solar ATAP Guidelines (30 Dec 2025)",
          "url": "https://www.seda.gov.my/reportal/wp-content/uploads/2025/12/GUIDELINES-FOR-SOLAR-ACCELERATED.pdf"
        },
        {
          "label": "SEDA eATAP launch",
          "url": "https://www.seda.gov.my/announcement-launch-of-solar-accelerated-transition-action-programme-online-system-eatap/"
        },
        {
          "label": "Energy Commission SELCO",
          "url": "https://www.st.gov.my/sustainability/energy-transition-programmes/self-consumption-selco"
        },
        {
          "label": "Energy Commission SELCO Guidelines (June 2026)",
          "url": "https://www.st.gov.my/sites/default/files/2026-07/Guidelines-for-Solar-Photovoltaic-for-Self-Consumption-In-Peninsular-Malaysia.pdf"
        }
      ]
    },
    {
      "id": "johor-short-term-rental",
      "title": "柔佛短租与 Airbnb",
      "titleEn": "Short-Term Rental and Airbnb in Johor",
      "summary": "柔佛短租的规定现状、全国短租指南的进度，以及分层大厦的 JMB/MC 能否禁止短租。",
      "summaryEn": "Current status of short-term rental rules in Johor, national guideline progress, and whether a JMB or MC can ban short-term rental.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "在柔佛做 Airbnb 短租合法吗？",
              "答：截至目前找到的公开资料，没有找到柔佛州政府、新山市政厅（MBJB）或依斯干达公主城市政厅（MBIP）专门针对 Airbnb 短租的执照规定。柔佛州议会的官方答复如下：\n- 2023 年 6 月：州政府表示没有针对民宿或 Airbnb 申请的专门指南，柔佛各地方政府当时都没有发出相关执照；短租住宅住宿（STRA）不符合在旅游部（MOTAC）注册的资格。\n- 2025 年 5 月：州政府表示，柔佛各地方政府辖区仍没有民宿或寄宿住宿经营的专门政策或指南；未来的指南应与执照、规划批准和发展规划的法律规定一致。\n没有专门规定不等于一定获准经营。开始前应向所在地方政府确认，分层单位还要查看大厦的附例。以地方政府和州政府的最新规定为准。"
            ],
            [
              "全国有统一的短租规定吗？",
              "答：目前没有统一实施的全国短租规定。住房及地方政府部（KPKT）在 2026 年 11 月 6 日与马来西亚私人住宿协会（MySTRA）推出的短租住宿（STRA）管理框架试点，只在雪兰莪雪邦市议会（MP Sepang）辖区进行，不适用于柔佛或其他地区。KPKT 说明，参加试点不等于自动获准经营短租，现有法律和地方政府规定继续适用。全国短租规划指南仍在制定中。以 KPKT 的最新公布为准。"
            ],
            [
              "公寓的 JMB 或 MC 可以禁止短租吗？",
              "答：要看该大厦具体的附例（by-laws）。管理法团（MC）可以根据《2013 年分层管理法令》第 70 条订立附加附例，禁止或限制短租。联邦法院在 2020 年 Innab Salil 诉 Verve Suites 案中确认，依法订立的这类附例可以执行。\n但并不是所有禁止短租的规则都有效。2025 年，上诉庭在 Wawasan Raya 诉 MARC Service Residence Management Corporation 案中认定，该大厦限制短租的决议和房屋规则不能执行，因为没有按法律规定订立和登记附例。大厦的禁令是否有效，取决于该大厦具体的附例内容及其订立方式；有疑问时应请律师查看。"
            ],
            [
              "做短租前要检查什么？",
              "答：- 查看大厦的 house rules 和业主大会议决，确认有没有禁止或限制短租。\n- 查看地契用途，住宅一般应按住宅用途使用。\n- 向地方政府了解是否需要执照。\n- 有贷款或租约的，查看贷款合约或租约是否限制转租或短租。\n- 租金收入须依法申报，可参考门户知识库的租金所得税说明。\n以管理机构、地方政府和律师为准。"
            ],
            [
              "住宅可以做短租吗？",
              "答：住宅一般应按住宅用途使用。有地住宅做短租，要看地方政府规定和邻居影响；分层住宅还要看大厦规则。可参考门户知识库「商业地契与住宅地契的分别」中关于 Airbnb 的说明。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "KPKT Sepang STRA pilot (EdgeProp, 10 Nov 2026)",
          "url": "https://www.edgeprop.my/content/1918235/kpkt-tests-stra-management-framework-through-sepang-pilot"
        },
        {
          "label": "Federal Court Innab Salil v Verve Suites (BurgieLaw)",
          "url": "https://www.burgielaw.com/2021/01/08/can-a-mc-stop-short-term-rental-in-a-stratified-development-area-innab-salil-ors-v-verve-suites"
        },
        {
          "label": "Johor State Assembly answer (15 Jun 2023)",
          "url": "https://dewannegeri.johor.gov.my/wp-content/uploads/2023/06/1-SOALAN-LISAN-YANG-TIDAK-HABIS-DIJAWAB-PADA-15-JUN-2023.pdf"
        },
        {
          "label": "Johor State Assembly answer (21 May 2025)",
          "url": "https://dewannegeri.johor.gov.my/wp-content/uploads/2025/05/SOALAN-LISAN-YANG-TIDAK-HABIS-DIJAWAB-PADA-HARI-RABU-21-MEI-2025.pdf"
        },
        {
          "label": "Court of Appeal Wawasan Raya v MARC Service Residence 2025 (JUSTLaw)",
          "url": "https://www.justlaw.com.my/testing-boundaries-of-mc-on-short-term-rentals"
        }
      ]
    },
    {
      "id": "property-glossary-1",
      "title": "房地产名词与简写：文件与批准",
      "titleEn": "Property Glossary: Documents and Approvals",
      "summary": "CCC、CF、CFO、SPA / S&P / SNP、MOT、DOT、Form 14A、LO等名词和常用简写。",
      "summaryEn": "Definitions of common Malaysian and Johor property terms and abbreviations: documents and approvals.",
      "sections": [
        {
          "heading": "文件与批准",
          "items": [
            [
              "CCC 是什么？",
              "答：CCC（Certificate of Completion and Compliance / Sijil Perakuan Siap dan Pematuhan），中文：完工合格证书：建筑完工并符合批准图则及规定的证明，由负责的建筑师或工程师发出，是入住或使用新建筑的主要文件。"
            ],
            [
              "CF 是什么？",
              "答：CF（Certificate of Fitness for Occupation / Sijil Layak Menduduki），中文：入伙纸、旧入伙证书：Act 133（街道、排水及建筑法令）的修订法令 A1286 于 2007-04-12 生效后，由 CCC 取代 CF；部分过渡项目可能仍取得 CF。"
            ],
            [
              "CFO 是什么？",
              "答：CFO（Certificate of Fitness for Occupation / Sijil Layak Menduduki），中文：适合居住证书：在马来西亚房产资料中通常与 CF 意思相同，指旧式的适合入住证明；新山市政厅等地方政府的执照清单仍会要求 CFO 或 CCC。"
            ],
            [
              "SPA / S&P / SNP 是什么？",
              "答：SPA / S&P / SNP（Sale and Purchase Agreement / Perjanjian Jual Beli），中文：买卖合约：买卖双方签署的买卖合约，写明产业、价格、付款方式和交屋等条件。"
            ],
            [
              "MOT 是什么？",
              "答：MOT（Memorandum of Transfer / Memorandum Pindah Milik），中文：过户契、转让书：用来向土地局登记产业业权转让的文件，须先打印花再登记；登记后买家才成为注册业主。"
            ],
            [
              "DOT 是什么？",
              "答：DOT（Not a standard title code / Bukan kod hakmilik standard）：DOT 不是标准的地契代码；视上下文而定，有时可以理解为 document of title（地契文件）。常见的地契文件代码是 IDT（发出的地契）和 RDT（登记的地契）。"
            ],
            [
              "Form 14A 是什么？",
              "答：Form 14A（National Land Code Form 14A — Memorandum of Transfer / Borang 14A — Memorandum Pindah Milik），中文：第 14A 表格：《国家土地法典》规定的业权转让表格，也就是常见的 MOT。"
            ],
            [
              "LO 是什么？",
              "答：LO（Letter of Offer / Surat Tawaran），中文：录取书、贷款批准信、意向书：书面要约，常见的有银行列出贷款额、利率和条件的贷款批准书，也有买家或租客向业主提出条件的意向书。"
            ],
            [
              "LA / Loan Agreement 是什么？",
              "答：LA / Loan Agreement（Loan Agreement / Perjanjian Pinjaman），中文：贷款合约：借款人与银行签署的正式贷款合约；LA 通常指贷款合约（loan agreement）或土地面积（land area），含义取决于上下文。"
            ],
            [
              "DOA 是什么？",
              "答：DOA（Deed of Assignment / Surat Ikatan Penyerahhakan），中文：权益转让契约：产业还没有个别地契或分层地契时，用来转让该产业权益的契约。"
            ],
            [
              "POT / POC 是什么？",
              "答：POT / POC（Perfection of Transfer / Perfection of Charge — Penyempurnaan Pindah Milik / Penyempurnaan Gadaian），中文：完成过户、完成抵押：个别地契或分层地契发出后，把业权正式登记到买家名下（POT），并登记银行抵押（POC）的手续。"
            ],
            [
              "Form 16A / Charge 是什么？",
              "答：Form 16A / Charge（Charge / Borang 16A — Gadaian），中文：抵押、按揭契约：把土地抵押给银行或其他贷款方的登记契约，通常在申请房贷时使用。"
            ],
            [
              "Discharge of Charge 是什么？",
              "答：Discharge of Charge（Discharge of Charge, Form 16N / Penyelesaian Gadaian, Borang 16N），中文：解除抵押：贷款还清后，用来注销登记在地契上的抵押的文件。"
            ],
            [
              "Private Caveat 是什么？",
              "答：Private Caveat（Kaveat Persendirian），中文：私人禁令、冻结令：有人声称对土地拥有权益时，在地契上登记的警示；有效期间会限制转让、抵押等登记。"
            ],
            [
              "Land Search 是什么？",
              "答：Land Search（Carian Tanah），中文：地契查册：查询土地局的地契记录，可看到注册业主、地契种类、抵押、禁令和限制条件。柔佛可通过 iTanah Johor 办理。"
            ],
            [
              "State Consent 是什么？",
              "答：State Consent（Kebenaran Pihak Berkuasa Negeri），中文：州政府批准：地契限制或州政府规定要求的转让、抵押等交易，须先取得州政府批准。"
            ],
            [
              "POA 是什么？",
              "答：POA（Power of Attorney / Surat Kuasa Wakil），中文：授权书：授权另一个人代表自己处理指定事务的文件，例如代签买卖或过户文件。"
            ],
            [
              "KM / DO 是什么？",
              "答：KM / DO（Planning Permission / Kebenaran Merancang; Development Order），中文：规划批准、发展令：KM 和规划文件中的 DO 指地方政府或规划部门批准在某块土地上进行指定发展的许可。盘源帖子中的 DO 也可能指 Direct Owner（直接业主），含义取决于上下文。"
            ],
            [
              "BP 是什么？",
              "答：BP（Building Plan Approval / Kelulusan Pelan Bangunan），中文：建筑图批准：地方政府对建筑设计图的批准，动工前通常需要取得。"
            ],
            [
              "A&A 是什么？",
              "答：A&A（Additions and Alterations / Tambahan dan Ubah Suai），中文：扩建与改建：对现有建筑进行扩建或改建，通常需要地方政府批准；没批准的扩建可能影响买卖、贷款和执照。"
            ],
            [
              "Schedule G / H 是什么？",
              "答：Schedule G / H（Schedule G and Schedule H / Jadual G dan Jadual H），中文：G 表、H 表：《房屋发展法令》下发展商出售住宅所用的标准买卖合约：Schedule G 用于有地住宅，Schedule H 用于分层住宅。"
            ],
            [
              "HDA 是什么？",
              "答：HDA（Housing Development (Control and Licensing) Act / Akta Pembangunan Perumahan），中文：房屋发展法令、房屋发展户口：管理住宅发展商执照并保障新房买家的法令；同名的 Housing Development Account 是发展商存放买家购房款的房屋发展户口。"
            ],
            [
              "PDS 是什么？",
              "答：PDS（Product Disclosure Sheet; Private Debt Securities / Helaian Pendedahan Produk; Sekuriti Hutang Persendirian），中文：产品披露书：银行贷款文件中的 PDS 指产品资料披露书，列出贷款的主要条款和费用；在资本市场文件中，PDS 也指私人债务证券（Private Debt Securities）。"
            ],
            [
              "MOA / MOU 是什么？",
              "答：MOA / MOU（Memorandum of Agreement / Memorandum of Understanding — Memorandum Perjanjian / Memorandum Persefahaman），中文：协议备忘录、谅解备忘录：记录双方达成的安排或合作意向的文件；有没有法律约束力要看具体内容和用词。"
            ],
            [
              "NLC 是什么？",
              "答：NLC（National Land Code 1965 / Kanun Tanah Negara 1965），中文：国家土地法典：马来西亚半岛管理土地业权、转让、抵押和租赁登记的主要法令。"
            ],
            [
              "TA 是什么？",
              "答：TA（Tenancy Agreement / Perjanjian Penyewaan），中文：租约：房东与租客之间的租赁合约，写明租金、租期、押金和双方责任。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Easy Law - Land title types",
          "url": "https://www.easylaw.com.my/jenis-hakmilik-tanah-di-Malaysia"
        },
        {
          "label": "CCC in Malaysia",
          "url": "https://kalvinyoung.com/articles/certificate-of-completion-and-compliance-malaysia"
        },
        {
          "label": "LBS - Property abbreviations",
          "url": "https://lbs.com.my/lbs-voice/property-guides/savvy-with-property-abbreviations/"
        }
      ]
    },
    {
      "id": "property-glossary-2",
      "title": "房地产名词与简写：地契与土地",
      "titleEn": "Property Glossary: Land Titles",
      "summary": "Strata Title、Individual Title、Master Title、QT、Geran / GRN、GM、HSD / HS(D)、HSM / HS(M)等名词和常用简写。",
      "summaryEn": "Definitions of common Malaysian and Johor property terms and abbreviations: land titles.",
      "sections": [
        {
          "heading": "地契与土地",
          "items": [
            [
              "Strata Title 是什么？",
              "答：Strata Title（Hak Milik Strata），中文：分层地契：分层建筑或分层发展中，发给个别单位的地契，同时带有共用地方的权益。"
            ],
            [
              "Individual Title 是什么？",
              "答：Individual Title（Hak Milik Individu），中文：个别地契、独立地契：单独发给一块土地（例如一间有地房屋）的地契，业主直接登记在这张地契上。"
            ],
            [
              "Master Title 是什么？",
              "答：Master Title（Hak Milik Induk），中文：总地契、大地契：涵盖整个发展项目土地的总地契，通常登记在发展商名下；个别或分层地契发出后才会分开登记。"
            ],
            [
              "QT 是什么？",
              "答：QT（Qualified Title / Hak Milik Sementara），中文：临时地契：土地完成最终测量前发出的临时地契，边界和面积可能在最终测量后调整，之后再换成正式地契。"
            ],
            [
              "Geran / GRN 是什么？",
              "答：Geran / GRN（Grant (freehold) / Geran），中文：永久地契、地契：州土地及矿产局登记的永久地契；大家平时也用 Geran 泛指各种地契。"
            ],
            [
              "GM 是什么？",
              "答：GM（Mukim Grant / Geran Mukim），中文：Mukim 永久地契：县土地局登记的永久地契。"
            ],
            [
              "HSD / HS(D) 是什么？",
              "答：HSD / HS(D)（Qualified Title (Registry) / Hak Milik Sementara (Daftar)），中文：州登记临时地契：在州土地及矿产局登记的临时地契；D 代表 Daftar（登记册），不是 Daerah。"
            ],
            [
              "HSM / HS(M) 是什么？",
              "答：HSM / HS(M)（Qualified Title (Mukim) / Hak Milik Sementara Mukim），中文：Mukim 临时地契：在县土地局登记的 Mukim 临时地契。"
            ],
            [
              "PN 是什么？",
              "答：PN（State Lease / Pajakan Negeri），中文：州租赁地契：在州土地及矿产局登记的租赁地契，有到期日。"
            ],
            [
              "PM 是什么？",
              "答：PM（Mukim Lease / Pajakan Mukim），中文：Mukim 租赁地契：在县土地局登记的租赁地契，有到期日。"
            ],
            [
              "TOL 是什么？",
              "答：TOL（Temporary Occupation Licence / Lesen Menduduki Sementara），中文：临时占用执照：州政府允许临时使用州有土地的执照，不等于拥有土地业权。"
            ],
            [
              "Bumi Lot 是什么？",
              "答：Bumi Lot（Bumiputera Lot / Lot Bumiputera），中文：土著保留单位：保留给土著买家的土地或单位；要卖给非土著，通常需要先取得州政府批准或豁免。"
            ],
            [
              "Malay Reserve 是什么？",
              "答：Malay Reserve（Malay Reserve Land / Tanah Rizab Melayu），中文：马来保留地：依法保留给马来人拥有的土地，转让受到严格限制。"
            ],
            [
              "Freehold / FH 是什么？",
              "答：Freehold / FH（Freehold / Pegangan Bebas），中文：永久地契：没有固定到期日的土地业权，但仍须遵守地契上的用途和限制条件。"
            ],
            [
              "Leasehold / LH 是什么？",
              "答：Leasehold / LH（Leasehold / Pegangan Pajakan），中文：99 年地契、租赁地契：有固定年限的土地业权，常见为 99 年；买之前要看剩余年限，续期以州政府规定为准。"
            ],
            [
              "Express Condition 是什么？",
              "答：Express Condition（Express Condition and Category of Land Use / Syarat Nyata dan Kategori Kegunaan Tanah），中文：地契用途、明示条件：写在地契上的土地用途类别和使用条件，例如农业、建筑或工业。"
            ],
            [
              "Restriction in Interest 是什么？",
              "答：Restriction in Interest（Sekatan Kepentingan），中文：权益限制：地契上对转让、抵押或出租等行为的限制，例如须先取得州政府同意。"
            ],
            [
              "Land Conversion 是什么？",
              "答：Land Conversion（Conversion / Tukar Syarat Kategori Kegunaan Tanah），中文：土地转用途、改地契用途：向州政府申请改变土地用途，例如把农业地改为工业或建筑用地。"
            ],
            [
              "Subdivision / Amalgamation 是什么？",
              "答：Subdivision / Amalgamation（Subdivision / Amalgamation — Pecah Sempadan / Penyatuan），中文：分地、合地：把一块土地分成几块，或把几块相邻土地合并成一块，都需要批准。"
            ],
            [
              "IDT / RDT 是什么？",
              "答：IDT / RDT（Issue Document of Title / Register Document of Title — Dokumen Hak Milik Keluaran / Dokumen Hak Milik Daftar），中文：地契正本、登记地契：IDT 是发给业主（或由银行保管）的地契正本；RDT 是土地局保存的登记正本。"
            ],
            [
              "Mukim 是什么？",
              "答：Mukim（Mukim），中文：乡镇：县（daerah）以下的土地行政分区，地契地址上常会写明所在的 mukim。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Johor Land and Mines Office",
          "url": "https://ptj.johor.gov.my/"
        },
        {
          "label": "Easy Law - Land title types",
          "url": "https://www.easylaw.com.my/jenis-hakmilik-tanah-di-Malaysia"
        }
      ]
    },
    {
      "id": "property-glossary-3",
      "title": "房地产名词与简写：税费、贷款与管理",
      "titleEn": "Property Glossary: Taxes, Financing and Management",
      "summary": "RPGT / CKHT、SST、MOT Stamp Duty、SD、UD、Reinstatement Deposit、Earnest Deposit / Down Payment、JMB等名词和常用简写。",
      "summaryEn": "Definitions of common Malaysian and Johor property terms and abbreviations: taxes, financing and management.",
      "sections": [
        {
          "heading": "税费、贷款与管理",
          "items": [
            [
              "RPGT / CKHT 是什么？",
              "答：RPGT / CKHT（Real Property Gains Tax / Cukai Keuntungan Harta Tanah），中文：产业盈利税、房地产盈利税：出售房地产或房地产公司股份时，对所得盈利征收的税；税率取决于持有时间和卖家身份。"
            ],
            [
              "SST 是什么？",
              "答：SST（Sales and Service Tax / Cukai Jualan dan Perkhidmatan），中文：销售与服务税：对指定商品征收的销售税，以及对指定服务征收的服务税；产业出租是否须收服务税，以海关规定为准。"
            ],
            [
              "MOT Stamp Duty 是什么？",
              "答：MOT Stamp Duty（Memorandum of Transfer Stamp Duty / Duti Setem Memorandum Pindah Milik），中文：过户印花税：登记产业过户时须缴的印花税，通常按成交价或市价中较高者计算，一般由买家支付。"
            ],
            [
              "SD 是什么？",
              "答：SD（Security Deposit / Wang Deposit Sekuriti），中文：押金、保证金：租客交给房东的保证金，用作拖欠租金或损坏产业时的保障；在涉及税务的文件中，SD 也可能指 stamp duty（印花税）。"
            ],
            [
              "UD 是什么？",
              "答：UD（Utility Deposit / Deposit Utiliti），中文：水电押金：房东向租客收取、用来保障未缴水电费的押金；水电公司开户时也可能要求缴纳自己的押金。"
            ],
            [
              "Reinstatement Deposit 是什么？",
              "答：Reinstatement Deposit（Deposit Pemulihan），中文：还原押金、复原押金：为保障租客退租时按租约把产业恢复原状而收取的押金。"
            ],
            [
              "Earnest Deposit / Down Payment 是什么？",
              "答：Earnest Deposit / Down Payment（Earnest Deposit / Down Payment — Wang Pendahuluan / Bayaran Pendahuluan），中文：订金、首期：订金是买家表示确定购买时先付的款项；首期是买价中不靠贷款、由买家自己支付的部分。"
            ],
            [
              "JMB 是什么？",
              "答：JMB（Joint Management Body / Badan Pengurusan Bersama (BPB)），中文：联合管理机构：分层管理法团成立前，由发展商和买家共同组成、管理分层产业的机构。"
            ],
            [
              "MC 是什么？",
              "答：MC（Management Corporation / Perbadanan Pengurusan），中文：管理法团、管理委员会：分层地契发出并依法成立后，由全体分层业主组成、负责管理共用地方的法团。"
            ],
            [
              "Sinking Fund 是什么？",
              "答：Sinking Fund（Kumpulan Wang Penjelas），中文：储备金、维修基金：分层产业另外累积的储备金，用于大修或更换设备，与日常管理费分开记账。"
            ],
            [
              "Service Charge / Maintenance Fee 是什么？",
              "答：Service Charge / Maintenance Fee（Service Charge, Maintenance Charge / Caj Penyenggaraan），中文：管理费、服务费：分层产业定期收取的费用，用于保安、清洁、电梯等共用地方的日常管理。"
            ],
            [
              "Quit Rent 是什么？",
              "答：Quit Rent（Cukai Tanah），中文：地税：土地拥有人每年缴给州政府的土地税，由土地局收取。"
            ],
            [
              "Assessment 是什么？",
              "答：Assessment（Cukai Taksiran），中文：门牌税：地方政府按产业估值向产业征收的税，通常分为半年缴一次，用于地方公共服务。"
            ],
            [
              "DSR 是什么？",
              "答：DSR（Debt Service Ratio / Nisbah Khidmat Hutang），中文：偿债率：每月所有债务还款占每月收入的比例，银行用它判断借款人的还款能力。"
            ],
            [
              "CCRIS 是什么？",
              "答：CCRIS（Central Credit Reference Information System / Sistem Maklumat Rujukan Kredit Pusat），中文：中央信贷记录：马来西亚国家银行管理的信贷资料系统，记录个人和公司在金融机构的贷款及还款情况。"
            ],
            [
              "CTOS 是什么？",
              "答：CTOS（CTOS credit reporting agency / Agensi pelaporan kredit CTOS），中文：信贷报告：马来西亚的私人信贷报告机构，提供个人和公司的信贷、诉讼等相关报告；银行审核贷款时可能会参考。"
            ],
            [
              "MRTA / MLTA 是什么？",
              "答：MRTA / MLTA（Mortgage Reducing Term Assurance / Mortgage Level Term Assurance — Takaful atau insurans gadai janji），中文：房贷保险：与房贷有关的保险或伊斯兰保险；MRTA 的保额通常随贷款余额减少，MLTA 的保额通常维持不变。"
            ],
            [
              "OPR 是什么？",
              "答：OPR（Overnight Policy Rate / Kadar Dasar Semalaman），中文：隔夜政策利率：马来西亚国家银行制定的主要利率指标，会影响银行贷款利率。"
            ],
            [
              "SBR / BLR 是什么？",
              "答：SBR / BLR（Standardised Base Rate / Base Lending Rate — Kadar Asas Piawai / Kadar Asas Pinjaman），中文：标准基本利率、基本借贷利率：银行计算贷款利率的参考利率，实际利率通常是参考利率加上一定幅度。自 2015-01-02 起，新的零售贷款改用 Base Rate（基本利率）取代 BLR；自 2022-08-01 起，新的零售浮动利率贷款改用 SBR 取代 Base Rate。"
            ],
            [
              "MOF / LTV / Margin 是什么？",
              "答：MOF / LTV / Margin（Margin of Financing / Loan-to-Value — Margin Pembiayaan），中文：贷款成数、贷款比例：银行愿意借出的金额占房价或估值的比例，其余部分通常由买家自付。"
            ],
            [
              "Lock-in Period 是什么？",
              "答：Lock-in Period（Tempoh Kunci），中文：锁定期：贷款或租约中约定不能提前结束的期限；提前结束可能要付违约金。"
            ],
            [
              "Valuation 是什么？",
              "答：Valuation（Penilaian），中文：估价、估值：注册估价师对产业市场价值的评估；银行通常参考估值来决定贷款额。"
            ],
            [
              "Redemption Sum 是什么？",
              "答：Redemption Sum（Jumlah Penebusan），中文：赎楼款、清贷款额：卖家还清原有贷款、解除抵押所需的金额，由卖家的银行出具。"
            ],
            [
              "Refinancing 是什么？",
              "答：Refinancing（Pembiayaan Semula），中文：再融资、转贷：用一笔新贷款偿还原有贷款，可能是为了更换贷款条件或套取部分资金。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Malaysian Property Glossary",
          "url": "https://www.homebypeter.com/glossary/"
        },
        {
          "label": "LHDN",
          "url": "https://www.hasil.gov.my/"
        }
      ]
    },
    {
      "id": "property-glossary-4",
      "title": "房地产名词与简写：交易、交屋与租赁",
      "titleEn": "Property Glossary: Transactions, Handover and Leasing",
      "summary": "OTR、VP、DLP、LAD、Progressive Payment、Stakeholder、Completion Period、Lelong / Auction等名词和常用简写。",
      "summaryEn": "Definitions of common Malaysian and Johor property terms and abbreviations: transactions, handover and leasing.",
      "sections": [
        {
          "heading": "交易、交屋与租赁",
          "items": [
            [
              "OTR 是什么？",
              "答：OTR（Depends on context / Bergantung pada konteks）：车辆报价中的 OTR 指 on-the-road（上路价）；SPEEDHOME 用 OTR 表示 On-Time Rental（按时付租）。在房产文件中，OTR 没有统一的含义，应向发出资料的人确认。"
            ],
            [
              "VP 是什么？",
              "答：VP（Vacant Possession / Serahan Milikan Kosong），中文：交屋、交吉：卖家或发展商按合约把产业交给买家占有，买家通常在这时领取钥匙。"
            ],
            [
              "DLP 是什么？",
              "答：DLP（Defect Liability Period / Tempoh Tanggungan Kecacatan），中文：缺陷保修期、保修期：新屋交屋后，发展商负责修补建筑缺陷的期限；标准住宅买卖合约一般为 24 个月。"
            ],
            [
              "LAD 是什么？",
              "答：LAD（Liquidated Ascertained Damages / Ganti Rugi yang Ditentukan），中文：逾期交屋赔偿、违约赔偿金：合约预先订明的违约赔偿，常见于发展商延迟交屋时须付给买家的赔偿。"
            ],
            [
              "Progressive Payment 是什么？",
              "答：Progressive Payment（Bayaran berperingkat），中文：分期付款、按进度付款：购买在建产业时，按建筑进度分阶段支付给发展商的款项。"
            ],
            [
              "Stakeholder 是什么？",
              "答：Stakeholder（Pemegang Amanah），中文：托管人、保管人：替交易双方暂时保管订金或款项的第三方，例如律师，待条件满足后才付款。"
            ],
            [
              "Completion Period 是什么？",
              "答：Completion Period（Tempoh Penyempurnaan），中文：完成期限：买卖合约规定须付清余款并完成交易的期限。"
            ],
            [
              "Lelong / Auction 是什么？",
              "答：Lelong / Auction（Auction / Lelong），中文：拍卖屋：公开拍卖产业，常见的是贷款违约后由银行申请拍卖的产业。"
            ],
            [
              "Rent-free Period 是什么？",
              "答：Rent-free Period（Tempoh Tanpa Sewa），中文：免租期：租约约定的一段免付租金时间，常用于让租客装修。"
            ],
            [
              "Reinstatement 是什么？",
              "答：Reinstatement（Pemulihan），中文：还原、恢复原状：退租时按租约要求把产业恢复到原来的状态。"
            ],
            [
              "Option to Renew 是什么？",
              "答：Option to Renew（Opsyen Pembaharuan），中文：续租权：租约给予租客在约定期限内提出续租的权利，续租条件以租约为准。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Malaysian Property Glossary",
          "url": "https://www.homebypeter.com/glossary/"
        },
        {
          "label": "CCC replaces CFO",
          "url": "https://www.hba.org.my/news/2007/407/paradigm_shift.htm"
        }
      ]
    },
    {
      "id": "property-glossary-5",
      "title": "房地产名词与简写：机构与公用事业",
      "titleEn": "Property Glossary: Agencies and Utilities",
      "summary": "TNB、SAJ / Ranhill SAJ、IWK、TM、PBT、MBJB、MBIP、MBPG等名词和常用简写。",
      "summaryEn": "Definitions of common Malaysian and Johor property terms and abbreviations: agencies and utilities.",
      "sections": [
        {
          "heading": "机构与公用事业",
          "items": [
            [
              "TNB 是什么？",
              "答：TNB（Tenaga Nasional Berhad / Tenaga Nasional Berhad），中文：国家能源、国家电力局：马来西亚半岛的主要供电公司，负责申请电表、增加电力和收取电费。"
            ],
            [
              "SAJ / Ranhill SAJ 是什么？",
              "答：SAJ / Ranhill SAJ（Ranhill SAJ Sdn Bhd / Ranhill SAJ Sdn Bhd），中文：柔佛水务公司：柔佛的自来水供应公司，负责申请或更换水账户、收取水费。"
            ],
            [
              "IWK 是什么？",
              "答：IWK（Indah Water Konsortium / Indah Water Konsortium），中文：排污公司、污水处理公司：负责公共排污系统（污水管道和处理）的营运公司。"
            ],
            [
              "TM 是什么？",
              "答：TM（Telekom Malaysia / Telekom Malaysia），中文：马来西亚电信：马来西亚主要电信公司之一，提供固网电话和宽带网络（例如 Unifi）。"
            ],
            [
              "PBT 是什么？",
              "答：PBT（Local Authority / Pihak Berkuasa Tempatan），中文：地方政府、市议会：地方政府的统称，包括市政厅、市议会和县议会，负责门牌税、营业执照和建筑批准等。"
            ],
            [
              "MBJB 是什么？",
              "答：MBJB（Johor Bahru City Council / Majlis Bandaraya Johor Bahru），中文：新山市政局、新山市政厅：管理新山市中部及东北部等多个地区的地方政府。"
            ],
            [
              "MBIP 是什么？",
              "答：MBIP（Iskandar Puteri City Council / Majlis Bandaraya Iskandar Puteri），中文：依斯干达公主城市政局：管理新山县西部，包括士姑来和依斯干达公主城一带的地方政府。"
            ],
            [
              "MBPG 是什么？",
              "答：MBPG（Pasir Gudang City Council / Majlis Bandaraya Pasir Gudang），中文：巴西古当市政局：管理巴西古当和新山县东部部分地区的地方政府，前身为市议会 MPPG。"
            ],
            [
              "MPKu 是什么？",
              "答：MPKu（Kulai Municipal Council / Majlis Perbandaran Kulai），中文：古来市议会：管理古来、士乃等古来县地区的地方政府。"
            ],
            [
              "PTG 是什么？",
              "答：PTG（State Land and Mines Office / Pejabat Tanah dan Galian），中文：土地及矿产局：州级土地主管部门，管理土地登记和相关土地事务；官网使用 ptj.johor.gov.my。"
            ],
            [
              "Pejabat Tanah / PDT 是什么？",
              "答：Pejabat Tanah / PDT（Land Office / Pejabat Tanah; Pejabat Daerah dan Tanah），中文：土地局、县土地局：县级处理土地查册、登记、地税等事务的办事处，柔佛有些县由县署兼管。"
            ],
            [
              "LPPEH / LPEPH / BOVAEP / BOVAEA 是什么？",
              "答：LPPEH / LPEPH / BOVAEP / BOVAEA（Board of Valuers, Appraisers, Estate Agents and Property Managers / Lembaga Penilai, Pentaksir, Ejen Harta Tanah dan Pengurus Harta），中文：房地产经纪管理局：管理马来西亚估价师、房地产经纪和产业管理经理的官方机构；BOVAEA 是常用的旧称，现在英文也写作 BOVAEP。"
            ],
            [
              "REN 是什么？",
              "答：REN（Real Estate Negotiator / Perunding Harta Tanah），中文：房地产谈判员、房产经纪：在管理机构登记、隶属于注册房地产经纪公司的房地产销售人员。"
            ],
            [
              "REA 是什么？",
              "答：REA（Real Estate Agent / Registered Estate Agent — Ejen Harta Tanah Berdaftar），中文：注册房地产经纪：取得正式注册资格的房地产经纪，可担任注册经纪公司的负责人。"
            ],
            [
              "PEA 是什么？",
              "答：PEA（Probationary Estate Agent / Ejen Harta Tanah Percubaan），中文：见习房地产经纪：已通过相关考试、正在监督下累积实习经验的见习房地产经纪。"
            ],
            [
              "MIDA 是什么？",
              "答：MIDA（Malaysian Investment Development Authority / Lembaga Pembangunan Pelaburan Malaysia），中文：马来西亚投资发展局：促进马来西亚投资的联邦机构，也负责制造业执照和部分投资奖励的申请。"
            ],
            [
              "JPPH 是什么？",
              "答：JPPH（Valuation and Property Services Department / Jabatan Penilaian dan Perkhidmatan Harta），中文：估价与产业服务局：财政部属下的政府估价部门，提供产业估价和房地产市场资料。"
            ],
            [
              "NAPIC 是什么？",
              "答：NAPIC（National Property Information Centre / Pusat Maklumat Harta Tanah Negara），中文：国家产业资讯中心：JPPH 属下收集和发布全国房地产市场及成交资料的中心。"
            ],
            [
              "Bomba / JBPM 是什么？",
              "答：Bomba / JBPM（Fire and Rescue Department of Malaysia / Jabatan Bomba dan Penyelamat Malaysia），中文：消防局、消拯局：负责消防救援和审核建筑物消防安全的政府部门。"
            ],
            [
              "BOMBA Cert 是什么？",
              "答：BOMBA Cert（Fire Certificate / Sijil Perakuan Bomba），中文：消防证书：消防局发给指定场所、证明其消防安全符合要求的证书，常见于工厂和一些商业场所。"
            ],
            [
              "JKR 是什么？",
              "答：JKR（Public Works Department / Jabatan Kerja Raya），中文：公共工程局：负责政府道路、桥梁和公共建筑工程的部门。"
            ],
            [
              "DOE / JAS 是什么？",
              "答：DOE / JAS（Department of Environment / Jabatan Alam Sekitar），中文：环境局：负责环境保护和管制污染的部门，与工厂选址、排放和工业废料管理有关。"
            ],
            [
              "SIRIM 是什么？",
              "答：SIRIM（SIRIM Berhad / SIRIM Berhad），中文：马来西亚标准与工业研究院：马来西亚的机构，提供产品测试、检验和认证服务；名称源自 Standard and Industrial Research Institute of Malaysia。"
            ],
            [
              "CIDB 是什么？",
              "答：CIDB（Construction Industry Development Board / Lembaga Pembangunan Industri Pembinaan Malaysia），中文：建筑工业发展局：管理马来西亚建筑业的机构，负责建筑承包商登记等事务。"
            ],
            [
              "UEM 是什么？",
              "答：UEM（UEM Group / Kumpulan UEM），中文：UEM 集团：马来西亚的企业集团；其旗下房地产发展商 UEM Sunrise 在柔佛依斯干达公主城发展多个项目。"
            ],
            [
              "Iskandar Malaysia / IRDA 是什么？",
              "答：Iskandar Malaysia / IRDA（Iskandar Malaysia / Iskandar Regional Development Authority — Pihak Berkuasa Pembangunan Wilayah Iskandar），中文：依斯干达开发区、依斯干达区域发展局：Iskandar Malaysia 是柔佛南部的经济发展区，IRDA 是负责规划和促进该区域发展的机构。"
            ],
            [
              "JS-SEZ 是什么？",
              "答：JS-SEZ（Johor-Singapore Special Economic Zone / Zon Ekonomi Khas Johor-Singapura），中文：柔新特别经济区：柔佛与新加坡合作设立的特别经济区，区内符合条件的投资可申请相关奖励，详情以官方规定为准。"
            ],
            [
              "JCorp 是什么？",
              "答：JCorp（Johor Corporation / Johor Corporation），中文：柔佛机构：柔佛的大型企业集团，在柔佛发展和管理多个工业区等产业。"
            ],
            [
              "SPAN 是什么？",
              "答：SPAN（Suruhanjaya Perkhidmatan Air Negara / Suruhanjaya Perkhidmatan Air Negara），中文：国家水务委员会：监管供水和排污服务的国家机构。"
            ],
            [
              "ST 是什么？",
              "答：ST（Energy Commission / Suruhanjaya Tenaga），中文：能源委员会：监管电力和管道燃气等能源事务的机构。"
            ],
            [
              "LHDN / HASiL 是什么？",
              "答：LHDN / HASiL（Inland Revenue Board of Malaysia / Lembaga Hasil Dalam Negeri Malaysia），中文：内陆税收局：负责征收所得税、产业盈利税和办理印花税的联邦税务机构。"
            ],
            [
              "JUPEM 是什么？",
              "答：JUPEM（Department of Survey and Mapping Malaysia / Jabatan Ukur dan Pemetaan Malaysia），中文：测绘局：负责土地测量和绘制地图的联邦部门。"
            ],
            [
              "KPKT 是什么？",
              "答：KPKT（Ministry of Housing and Local Government / Kementerian Perumahan dan Kerajaan Tempatan），中文：房屋及地方政府部：负责房屋和地方政府事务的联邦部门，也监管住宅发展商。"
            ],
            [
              "PLANMalaysia / JPBD 是什么？",
              "答：PLANMalaysia / JPBD（Federal Department of Town and Country Planning / Jabatan Perancangan Bandar dan Desa），中文：城乡规划局：负责城乡规划政策和技术指导的联邦部门。"
            ],
            [
              "COB 是什么？",
              "答：COB（Commissioner of Buildings / Pesuruhjaya Bangunan），中文：建筑物专员：地方政府中负责监督分层楼宇管理事务的官员。"
            ],
            [
              "DOSH / JKKP 是什么？",
              "答：DOSH / JKKP（Department of Occupational Safety and Health / Jabatan Keselamatan dan Kesihatan Pekerjaan），中文：职业安全与健康局：负责工作场所安全和健康的部门，也涉及工厂机器设备的安全。"
            ],
            [
              "OSC 是什么？",
              "答：OSC（One Stop Centre / Pusat Setempat），中文：一站式中心：地方政府集中受理规划和建筑申请的单一窗口。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "KPKT - Johor local authorities",
          "url": "https://portalosc.kpkt.gov.my/osc/PBT2_index.cfm?Neg=01&Taraf=0&S=2"
        },
        {
          "label": "LPEPH",
          "url": "https://lpeph.gov.my/"
        },
        {
          "label": "Ranhill SAJ",
          "url": "https://www.ranhillsaj.com.my/"
        },
        {
          "label": "JPPH",
          "url": "https://www.jpph.gov.my/v3/?page_id=8010&lang=ms"
        }
      ]
    },
    {
      "id": "property-glossary-6",
      "title": "房地产名词与简写：工业与仓库",
      "titleEn": "Property Glossary: Industrial and Warehouses",
      "summary": "Amp / A、kVA、kW / kWh、3-phase、1-phase、PE、PPU、MD等名词和常用简写。",
      "summaryEn": "Definitions of common Malaysian and Johor property terms and abbreviations: industrial and warehouses.",
      "sections": [
        {
          "heading": "工业与仓库",
          "items": [
            [
              "Amp / A 是什么？",
              "答：Amp / A（Ampere / Ampere），中文：安培、电流：电流的单位，盘源常用“100 amp”“300 amp”表示厂房的供电容量。"
            ],
            [
              "kVA 是什么？",
              "答：kVA（Kilovolt-ampere / Kilovolt-ampere），中文：千伏安：视在功率的单位，表示供电设备需要提供的总电力容量；1,000 kVA 等于 1 MVA。"
            ],
            [
              "kW / kWh 是什么？",
              "答：kW / kWh（Kilowatt / Kilowatt-hour — Kilowatt / Kilowatt-jam），中文：千瓦、度电：kW 是设备实际消耗的功率，等于 kVA 乘以功率因数；kWh 是一段时间内用掉的电量，电费按 kWh 计算。"
            ],
            [
              "3-phase 是什么？",
              "答：3-phase（Three-phase power supply / Bekalan elektrik tiga fasa），中文：三相电、三相电源：有三条火线的供电方式，马来西亚低压三相电一般为 400V，适合工厂机器、大马达和中央空调；单相电一般是 230V。"
            ],
            [
              "1-phase 是什么？",
              "答：1-phase（Single-phase power supply / Bekalan elektrik satu fasa），中文：单相电：马来西亚常见的单相供电为 230V，多用于住宅和用电量较小的场所。"
            ],
            [
              "PE 是什么？",
              "答：PE（Electrical Substation / Pencawang Elektrik），中文：变电站、变电房：把电力降压后分配给用户的配电设施；厂房广告说有自己的 PE，通常表示该厂房有专用变电站。"
            ],
            [
              "PPU 是什么？",
              "答：PPU（Main Distribution Substation / Pencawang Pembahagian Utama），中文：主配电站：TNB 配电网中的主要配电站，通常把 33kV 电力转为 11kV，再送到下游配电站。"
            ],
            [
              "MD 是什么？",
              "答：MD（Maximum Demand / Permintaan Maksimum），中文：最高用电需求：用户在一段计费期间内录得的最高用电需求；部分商业和工业电费会按最高需求收费。"
            ],
            [
              "LV / MV / HV 是什么？",
              "答：LV / MV / HV（Low Voltage / Medium Voltage / High Voltage — Voltan Rendah / Sederhana / Tinggi），中文：低压、中压、高压：低、中、高压供电；大型工厂可能直接采用中压或高压供电。"
            ],
            [
              "Loading Bay 是什么？",
              "答：Loading Bay（Ruang Memuat dan Memunggah），中文：装卸区、卸货台：让货车停靠、装卸货物的区域。"
            ],
            [
              "Dock Leveller 是什么？",
              "答：Dock Leveller（Perata Dok），中文：装卸调节板、登车桥：安装在卸货月台上的活动平台，用来连接月台和货车车厢，让叉车直接进出装卸。"
            ],
            [
              "Ceiling Height 是什么？",
              "答：Ceiling Height（Ketinggian Siling），中文：楼高、天花板高度、净高：厂房或仓库内部的高度；比较时要分清到屋檐、到屋顶还是到最低横梁的可用净高（clear height）。"
            ],
            [
              "Floor Loading 是什么？",
              "答：Floor Loading（Muatan Lantai），中文：地面承重、地台载重：地面每单位面积可承受的重量，常用 kN/m² 或吨/平方米表示，影响能否放置重型机器或高层货架。"
            ],
            [
              "Detached Factory 是什么？",
              "答：Detached Factory（Kilang Sesebuah），中文：独立式工厂、独栋厂房：四周不与其他厂房相连的独立厂房，通常周围有自己的空地。"
            ],
            [
              "Semi-D Factory 是什么？",
              "答：Semi-D Factory（Semi-detached Factory / Kilang Berkembar），中文：半独立式工厂、双拼厂房：两间厂房共用一面墙，每间另一侧通常有通道或空地。"
            ],
            [
              "Terrace Factory 是什么？",
              "答：Terrace Factory（Kilang Teres），中文：排楼工厂、排屋式厂房：多间厂房并排相连、左右共用墙壁的厂房。"
            ],
            [
              "Cluster Factory 是什么？",
              "答：Cluster Factory（Kilang Kluster），中文：组团式工厂、群集式厂房：几间厂房组成一组的厂房形式，配置介于半独立式和排楼式之间；具体布局因项目而异。"
            ],
            [
              "I1 是什么？",
              "答：I1（Light Industry / Industri Ringan），中文：轻工业地：盘源中常用来表示轻工业用地，适合污染、噪音和环境影响较小的活动，例如轻型组装、包装和仓储。各地方规划的编号可能不同，以实际规划和地契为准。"
            ],
            [
              "I2 是什么？",
              "答：I2（Medium Industry / Industri Sederhana），中文：中型工业地、中工业地：盘源中常用来表示中型工业用地，可进行规模或环境影响介于轻、重工业之间的制造活动，例如一般五金加工。各地方规划的编号可能不同，以实际规划和地契为准。"
            ],
            [
              "I3 是什么？",
              "答：I3（Heavy Industry / Industri Berat），中文：重工业地：盘源中常用来表示重工业用地，适合需要较大空间、可能产生较多排放或污染的活动，例如钢铁和重型加工。各地方规划的编号可能不同，以实际规划和地契为准。"
            ],
            [
              "Sub-lease 是什么？",
              "答：Sub-lease（Sublease / Sub-pajakan），中文：转租、二房东：产业的租户或承租方把全部或部分产业再租给第三方；通常须先取得原业主或地契相关方的同意，并符合地契条件。"
            ],
            [
              "Lease vs Tenancy 是什么？",
              "答：Lease vs Tenancy（Registered Lease / Tenancy — Pajakan / Penyewaan），中文：长期租约与一般租约：《国家土地法典》下，Lease 一般指可登记在地契上的较长期租赁；不超过三年的租约通常属于 Tenancy，无须登记。"
            ],
            [
              "Warehouse 是什么？",
              "答：Warehouse（Gudang），中文：仓库：主要用来存放和管理货物的建筑。"
            ],
            [
              "Cold Room / Cold Storage 是什么？",
              "答：Cold Room / Cold Storage（Cold Room / Cold Storage — Bilik Sejuk / Stor Sejuk），中文：冷库、冷藏室：能控制低温、用来保存需要冷冻或冷藏的货物的设施。"
            ],
            [
              "Mezzanine 是什么？",
              "答：Mezzanine（Mezzanine Floor / Lantai Mezanin），中文：夹层、阁楼：在较高的楼层中间加建的夹层，常用来做办公室或储物；加建通常需要批准。"
            ],
            [
              "Overhead Crane 是什么？",
              "答：Overhead Crane（Kren Atas），中文：天车、行车、桥式起重机：安装在厂房上方轨道上、用来吊运重物的起重机。"
            ],
            [
              "Container Access 是什么？",
              "答：Container Access（Akses Kontena），中文：货柜车通道：表示园区道路和厂房出入口能让货柜车进出，常见写法是 20ft 或 40ft container access。"
            ],
            [
              "Apron / Open Yard 是什么？",
              "答：Apron / Open Yard（Apron / Open Yard — Laman Hadapan / Kawasan Terbuka），中文：前院、空地：厂房前面或周围的空地，可用于停车、调头、装卸或露天存放。"
            ],
            [
              "Build-to-suit / BTS 是什么？",
              "答：Build-to-suit / BTS（Build-to-suit / Bina Mengikut Keperluan），中文：定制建造：按买家或租客的规格和要求专门设计和建造的产业。"
            ],
            [
              "EIA 是什么？",
              "答：EIA（Environmental Impact Assessment / Penilaian Kesan kepada Alam Sekeliling），中文：环境影响评估：对可能造成重大环境影响的项目进行的环境评估。"
            ],
            [
              "Scheduled Waste 是什么？",
              "答：Scheduled Waste（Buangan Terjadual），中文：管制废料、工业废料：受环境法规管制的工业废料，例如废油和化学废料，须按规定处理和处置。"
            ],
            [
              "ML 是什么？",
              "答：ML（Manufacturing Licence / Lesen Pengilangan），中文：制造执照：向 MIDA 申请、允许进行制造业活动的执照；是否需要执照取决于公司规模和业务，以实际规定为准。"
            ],
            [
              "FIZ / LMW 是什么？",
              "答：FIZ / LMW（Free Industrial Zone / Licensed Manufacturing Warehouse — Zon Perindustrian Bebas / Gudang Pengilangan Berlesen），中文：自由工业区、保税工厂：海关制度下主要面向出口制造企业的安排：FIZ 是自由工业区，LMW 是持牌制造仓库，可享有特定的关税安排。"
            ],
            [
              "Plot Ratio / Plinth 是什么？",
              "答：Plot Ratio / Plinth（Plot Ratio / Plinth Area — Nisbah Plot / Luas Tapak Bangunan），中文：容积率、建筑覆盖率：容积率是总建筑面积与土地面积的比例；plinth 指建筑物底层覆盖土地的面积或其比例。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Industrial zoning",
          "url": "https://www.factoryhub.my/en/blog/light-medium-heavy-industry-malaysia"
        },
        {
          "label": "TNB substations",
          "url": "https://www.factoryhub.my/en/blog/tnb-substation-factory-malaysia"
        },
        {
          "label": "Energy Commission - single and three phase",
          "url": "https://www.st.gov.my/what-meant-single-phase-or-three-phase-equipment/"
        }
      ]
    },
    {
      "id": "property-glossary-7",
      "title": "房地产名词与简写：经纪术语与 WhatsApp 简写",
      "titleEn": "Property Glossary: Agent Jargon and WhatsApp Shorthand",
      "summary": "以下是房地产行业和 WhatsApp 中的常用说法，不是法律定义。WTB、WTR、WTS、WTL、FS / FL / FR、Co-broke、Exclusive、Direct Owner / DO等名词和常用简写。",
      "summaryEn": "Common real estate industry and WhatsApp usage, not legal definitions. Definitions of common Malaysian and Johor property terms and abbreviations: agent jargon and whatsapp shorthand.",
      "sections": [
        {
          "heading": "经纪术语与 WhatsApp 简写",
          "items": [
            [
              "WTB 是什么？",
              "答：WTB（Want to Buy / Ingin Beli），中文：求购：有买家想购买产业，后面通常写地区、类型和预算。"
            ],
            [
              "WTR 是什么？",
              "答：WTR（Want to Rent / Ingin Menyewa），中文：求租：有租客想租产业，表示寻找租房或租厂房的需求。"
            ],
            [
              "WTS 是什么？",
              "答：WTS（Want to Sell / Ingin Jual），中文：出售：业主或经纪想出售产业。"
            ],
            [
              "WTL 是什么？",
              "答：WTL（Want to Lease / Want to Let — Ingin Menyewakan），中文：出租：业主或经纪有产业要出租；与 WTR 相反，WTR 是有人要找产业来租。"
            ],
            [
              "FS / FL / FR 是什么？",
              "答：FS / FL / FR（For Sale / For Lease / For Rent — Untuk Dijual / Untuk Disewa），中文：出售、出租：盘源广告中表示出售、出租的简写。"
            ],
            [
              "Co-broke 是什么？",
              "答：Co-broke（Co-broking between agents / Kerjasama antara ejen），中文：经纪合作：代表不同客户的两位经纪互相合作，促成同一笔交易。"
            ],
            [
              "Exclusive 是什么？",
              "答：Exclusive（Exclusive Listing / Penyenaraian Eksklusif），中文：独家盘、独家代理：业主在一段时间内只授权一家经纪公司代理出售或出租其产业。"
            ],
            [
              "Direct Owner / DO 是什么？",
              "答：Direct Owner / DO（Direct Owner / Pemilik Terus），中文：业主直售、直接业主：表示发布者就是产业拥有人，或可直接联系业主；在规划文件中 DO 也可能指 Development Order。"
            ],
            [
              "Nego 是什么？",
              "答：Nego（Negotiable / Boleh Tawar），中文：可议价：表示价格可以商量。"
            ],
            [
              "psf 是什么？",
              "答：psf（Per Square Foot / Setiap Kaki Persegi），中文：每尺价、每平方英尺：每平方英尺的价格或租金，例如 RM500 psf 表示每平方英尺 RM500。"
            ],
            [
              "BU 是什么？",
              "答：BU（Built-up Area / Keluasan Binaan），中文：建筑面积：建筑物各楼层的总建筑面积。"
            ],
            [
              "LA / Land Area 是什么？",
              "答：LA / Land Area（Land Area / Keluasan Tanah），中文：土地面积：LA 通常指土地面积（land area）或贷款合约（loan agreement），含义取决于上下文；盘源面积栏中的 LA 指土地本身的面积。"
            ],
            [
              "Sqft / SF 是什么？",
              "答：Sqft / SF（Square Foot / Square Feet — Kaki Persegi），中文：平方英尺、平方尺：马来西亚房产常用的面积单位；1 英亩等于 43,560 平方英尺。"
            ],
            [
              "AC 是什么？",
              "答：AC（Acre / Ekar），中文：英亩：较大土地常用的面积单位，1 英亩约等于 0.4047 公顷；在其他上下文中 AC 也可能指空调。"
            ],
            [
              "HA / SQM 是什么？",
              "答：HA / SQM（Hectare / Square Metre — Hektar / Meter Persegi），中文：公顷、平方米：公顷是 10,000 平方米；1 平方米约等于 10.764 平方英尺。"
            ],
            [
              "FF 是什么？",
              "答：FF（Fully Furnished / Berperabot Penuh），中文：全装修家具、全家具：附带完整家具和家电，具体包括哪些物品应以照片和家私清单为准。"
            ],
            [
              "PF 是什么？",
              "答：PF（Partially Furnished / Berperabot Sebahagian），中文：部分家具：只附带部分家具或家电。"
            ],
            [
              "NF / UF 是什么？",
              "答：NF / UF（Non-furnished / Unfurnished — Tanpa Perabot），中文：无家具、空房：不附带家具。"
            ],
            [
              "Bumi 是什么？",
              "答：Bumi（Bumiputera / Bumiputera），中文：土著：马来西亚的马来人及其他土著群体；盘源写 Bumi 通常表示该单位是土著保留单位。"
            ],
            [
              "Non-bumi 是什么？",
              "答：Non-bumi（Non-Bumiputera / Bukan Bumiputera），中文：非土著：非土著人士；盘源写 Non-bumi 通常表示该单位没有土著保留限制，可由非土著购买。"
            ],
            [
              "MM2H 是什么？",
              "答：MM2H（Malaysia My Second Home / Malaysia Rumah Keduaku），中文：马来西亚第二家园：让符合条件的外国人长期居留马来西亚的计划，条件和参与资格以官方规定为准。"
            ],
            [
              "Subsale 是什么？",
              "答：Subsale（Secondary Market — Jualan Subsale / Pasaran Sekunder），中文：二手盘、转售：向现有业主购买已经转手的产业，而不是直接向发展商购买。"
            ],
            [
              "New Launch 是什么？",
              "答：New Launch（Pelancaran Baru），中文：新盘、新推盘：发展商新推出销售的项目或期数。"
            ],
            [
              "Off-plan / Under Construction 是什么？",
              "答：Off-plan / Under Construction（Off-plan / Under Construction — Dalam Pembinaan），中文：楼花、在建项目：建筑物尚未完工就出售的产业，买家通常按进度付款。"
            ],
            [
              "Rebate 是什么？",
              "答：Rebate（Rebat），中文：回扣、折扣返还：发展商或卖方退还或减免部分款项的优惠安排；实际计算和条件以合约为准。"
            ],
            [
              "Cashback 是什么？",
              "答：Cashback（Pulangan Tunai），中文：现金回馈：交易后由发展商或卖方退给买家的一笔现金优惠；银行可能要求披露，应以合约和银行规定为准。"
            ],
            [
              "出顶 / Takeover 是什么？",
              "答：出顶 / Takeover（Business Takeover / Ambil Alih Perniagaan），中文：顶让、生意转让：接手别人现有的生意，通常包括店铺装修、设备和存货；接手费和店铺租金一般分开计算。"
            ],
            [
              "Reno 是什么？",
              "答：Reno（Renovation / Pengubahsuaian），中文：装修：对产业进行装修、翻新或改建。"
            ],
            [
              "As-is 是什么？",
              "答：As-is（As is where is / Keadaan sedia ada），中文：现况出售：按产业目前的状况出售或出租，买家或租客应先检查现况。"
            ],
            [
              "Corner / End Lot 是什么？",
              "答：Corner / End Lot（Corner Lot / End Lot — Lot Sudut / Lot Hujung），中文：角头、端头：Corner 是一排房屋两端、侧面通常临路的单位；End lot 是一排房屋最末端的单位，两者有时混用。"
            ],
            [
              "Intermediate 是什么？",
              "答：Intermediate（Intermediate Lot / Lot Tengah），中文：中间单位、中间排楼：排楼中间的单位，两侧都与邻居相邻。"
            ],
            [
              "Terrace House 是什么？",
              "答：Terrace House（Terrace / Link House — Rumah Teres），中文：排楼、排屋：多间房屋并排相连的有地住宅。"
            ],
            [
              "Bungalow 是什么？",
              "答：Bungalow（Detached House — Banglo），中文：独立洋房、独栋洋房：独立一栋、不与其他房屋共用墙壁的住宅；马来西亚的 bungalow 也可以是双层或多层。"
            ],
            [
              "SOHO / SOVO / SOFO 是什么？",
              "答：SOHO / SOVO / SOFO（Small Office Home Office / Small Office Versatile Office / Small Office Flexible Office），中文：商住两用单位：可作小型办公室或混合用途的单位，很多登记为商业用途，购买前要查地契和批准用途。"
            ],
            [
              "Serviced Apartment 是什么？",
              "答：Serviced Apartment（Pangsapuri Servis），中文：服务式公寓：住宅式的公寓单位，马来西亚常见的这类单位建在商业用途土地上。"
            ],
            [
              "Shoplot 是什么？",
              "答：Shoplot（Shop Lot / Kedai），中文：店屋、店面：可作商店或办公室的店屋，楼上常可作办公或居住用途。"
            ],
            [
              "G&G 是什么？",
              "答：G&G（Gated and Guarded / Berpagar dan Berkawal），中文：围篱保安社区：设有围篱、管制出入口和保安的住宅区。"
            ],
            [
              "Asking Price 是什么？",
              "答：Asking Price（Harga Tawaran），中文：叫价、开价：卖方或房东开出的价格，不一定等于最后成交价。"
            ],
            [
              "Transacted Price 是什么？",
              "答：Transacted Price（Harga Transaksi），中文：成交价：买卖双方最终实际成交的价格。"
            ],
            [
              "ROI / Rental Yield 是什么？",
              "答：ROI / Rental Yield（Return on Investment / Rental Yield — Pulangan Pelaburan / Pulangan Sewa），中文：投资回报、租金回报率：租金回报率通常用一年租金收入除以产业价格计算；毛回报不扣费用，净回报会扣除费用。"
            ],
            [
              "PM 是什么？",
              "答：PM（PM on WhatsApp / Mesej Peribadi），中文：私信：WhatsApp 留言中的“PM me”表示请对方发私人讯息；写在地契上的 PM 则是 Mukim 租赁地契。"
            ],
            [
              "K / M 是什么？",
              "答：K / M（Thousand / Million — Ribu / Juta），中文：千、百万：价格简写，K 表示千，M 表示百万，例如 RM650K 是 RM650,000，RM1.2M 是 RM1,200,000。"
            ]
          ]
        },
        {
          "heading": "注意事项",
          "items": [
            [
              "",
              "以上仅供参考，以实际规定、相关部门、银行或律师为准。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Malaysian Property Glossary",
          "url": "https://www.homebypeter.com/glossary/"
        },
        {
          "label": "LBS - Property abbreviations",
          "url": "https://lbs.com.my/lbs-voice/property-guides/savvy-with-property-abbreviations/"
        }
      ],
      "intro": "以下是房地产行业和 WhatsApp 中的常用说法，不是法律定义。"
    },
    {
      "id": "johor-registration-fees-disbursements",
      "title": "柔佛过户注册费与买卖律师杂费",
      "titleEn": "Johor Transfer Registration Fees and Purchase Disbursements",
      "summary": "柔佛 Form 14A 过户注册费分段、Form 16A 抵押登记费，以及产业买卖计算器的杂费和首购选项。",
      "summaryEn": "Johor transfer and charge registration fees, and the purchase calculator's disbursements and first-time buyer option.",
      "intro": "以下注册费依据柔佛土地与矿产局 PTG Johor 2026 年 4 月 1 日起生效的收费表。",
      "sections": [
        {
          "heading": "过户注册费（Form 14A）及抵押登记费",
          "items": [
            [
              "柔佛买产业的过户注册费（Registration Fee）怎么算？",
              "答：在柔佛土地局办理过户（Form 14A / MOT）时，注册费按土地价值分段收取，每个分段收取一个固定金额，不是把各段相加。RM1,000,000 及以下，公民和非公民相同。例如 RM300,000 收 RM600，RM500,000 收 RM2,000，RM1,000,000 收 RM4,500。RM2,000,000 时，公民收 RM9,500，非公民收 RM12,500。这张表只适用于柔佛，其他州请查询当地土地局。"
            ],
            [
              "低于 RM25,000",
              "RM50"
            ],
            [
              "高于 RM25,000 至 RM50,000",
              "RM80"
            ],
            [
              "高于 RM50,000 至 RM100,000",
              "RM150"
            ],
            [
              "高于 RM100,000 至 RM200,000",
              "RM300"
            ],
            [
              "高于 RM200,000 至 RM300,000",
              "RM600"
            ],
            [
              "高于 RM300,000 至 RM400,000",
              "RM1,500"
            ],
            [
              "高于 RM400,000 至 RM500,000",
              "RM2,000"
            ],
            [
              "高于 RM500,000 至 RM600,000",
              "RM2,500"
            ],
            [
              "高于 RM600,000 至 RM700,000",
              "RM3,000"
            ],
            [
              "高于 RM700,000 至 RM800,000",
              "RM3,500"
            ],
            [
              "高于 RM800,000 至 RM900,000",
              "RM4,000"
            ],
            [
              "高于 RM900,000 至 RM1,000,000",
              "RM4,500"
            ],
            [
              "高于 RM1,000,000",
              "RM4,500，加上超过 RM1,000,000 的部分每 RM50,000：马来西亚公民 RM250，非公民 RM400"
            ],
            [
              "边界金额怎么计算？",
              "答：柔佛官方网页没有单列刚好 RM25,000 的金额，也没有说明超过 RM1,000,000 后不足 RM50,000 的零头怎么算，请向土地局或律师确认。门户计算器的估算方式是：刚好 RM25,000 按 RM50；超过 RM1,000,000 后，不足 RM50,000 的部分按一份计算。"
            ],
            [
              "其他过户和贷款抵押登记费",
              "答：柔佛登记本金抵押（Form 16A）、定期款项抵押（Form 16B）和解除抵押（Form 16N），均为固定 RM120，不按产业价值或贷款额分级。政府房屋贷款的抵押或解除抵押免收这项费用。部分特殊过户另有收费，例如过户给受益人（benefisiari）为 RM120；一份文件内登记后续的其他地契，每张 RM60。还没有个别地契的产业，收费请向律师确认。如果律师的固定杂费已包括抵押登记费，不要重复计算。"
            ],
            [
              "过户注册费和印花税一样吗？",
              "答：不一样。过户注册费付给柔佛土地局；印花税、专业律师费、地契限制条款的州政府批准费和外资购买的批准费都另外计算。"
            ]
          ]
        },
        {
          "heading": "产业买卖计算器：律师杂费与首购族",
          "items": [
            [
              "门户产业买卖计算器的律师杂费怎么算？",
              "答：律师杂费（disbursements）通常包括注册、查册、私人禁令、宣誓、交通、影印和邮寄等费用。门户「产业买卖计算」的买卖合约律师杂费默认 = 固定 RM2,500 + 柔佛过户注册费（Form 14A），界面和 PDF 只显示合并后的一个金额。有贷款时，贷款合约律师杂费默认固定 RM2,000；现金购买不计贷款杂费。两项都可以按律师报价手动修改。专业律师费和印花税另外计算，不会重复计入杂费。杂费为一般估算，以律师实际报价为准。"
            ],
            [
              "RM500,000 买柔佛产业的杂费例子",
              "答：过户注册费 RM2,000，买卖合约律师杂费默认 RM4,500；有贷款另加贷款合约律师杂费 RM2,000，合计 RM6,500；现金购买为 RM4,500。"
            ],
            [
              "首购族 First-time buyer",
              "答：默认不勾选。依据马来西亚联邦宪报 P.U.(A) 453、454、460、461/2026，买卖合约最迟于 2030 年 12 月 31 日签署可适用。住宅价值 RM500,000 或以下，MOT 和贷款印花税全免；超过 RM500,000 至 RM750,000，且买卖合约于 2027 年 1 月 1 日起签署，MOT 按产业价值、贷款印花税按贷款额，各自首 RM500,000 全免，其余部分收 50%；超过 RM750,000 不适用。仅限马来西亚公民购买一间只作居住用途的首个住宅，此前从未拥有任何住宅（包括继承、受赠、个人或联名），须提交法定声明，贷款须来自规定的贷款机构。计算器按售价估算，实际按市场价值及买卖合约签署日期判断。外国人、PR 和非住宅不能使用。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "PTG Johor – Maklumat Bayaran",
          "url": "https://ptj.johor.gov.my/pendaftaran/maklumat-bayaran/"
        },
        {
          "label": "P.U.(A) 460/2026 – MOT up to RM500,000",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901606/PUA%20460.pdf"
        },
        {
          "label": "P.U.(A) 461/2026 – MOT RM500,000 to RM750,000",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901607/PUA%20461_2026.pdf"
        },
        {
          "label": "P.U.(A) 453/2026 – Loan up to RM500,000",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901590/PUA%20453_2026.pdf"
        },
        {
          "label": "P.U.(A) 454/2026 – Loan RM500,000 to RM750,000",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3901591/PUA%20454.pdf"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-01",
      "title": "柔佛卖厂完整指南：流程、文件、费用与产业盈利税（RPGT）",
      "titleEn": "Selling a Factory in Johor: Process, Documents, Costs and RPGT",
      "summary": "卖厂前，业主一般要准备哪些文件、工厂还在租，可以卖吗、卖厂要交多少产业盈利税（RPGT）、买家为什么要先扣 3%、5% 或 7%？（预扣款与 60 天期限）。",
      "summaryEn": "What documents do owners usually prepare before selling; Can you sell a factory that already has a tenant; How much RPGT applies when selling a factory; Why does the buyer retain 3%, 5% or 7%? (60-day rule).",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "卖厂前，业主一般要准备哪些文件？",
          "items": [
            [
              "",
              "律师楼办理二手产业出售时，通常会请业主先准备六大类资料，不用等全部齐了才找律师，手头有什么先给律师核对，缺的再补。"
            ],
            [
              "",
              "卖家身份文件：个人业主的身份证或护照副本；如果是 Sdn Bhd 卖厂，则需 SSM 公司资料、董事与股东记录及董事会出售决议。"
            ],
            [
              "",
              "产权文件：正本或副本个人地契（Individual Title）或分层地契（Strata Title）；若还未分契，则准备原买卖合约（Principal SPA）。"
            ],
            [
              "",
              "最新地税（Cukai Tanah）和门牌税（Cukai Harta）收据，证明没有欠款。"
            ],
            [
              "",
              "银行贷款资料（如厂房仍有抵押）：银行名称、贷款账号和最近结单，方便律师向银行申请赎楼金额（Redemption Statement）。"
            ],
            [
              "",
              "建筑文件：CCC 或旧式 CF 副本、批准建筑图则，方便买家与估价师核对。"
            ],
            [
              "",
              "租约（如厂房出租中）及过往买入合约与装修发票，用于计算 RPGT 可扣成本。"
            ],
            [
              "来源",
              "ASCOLAW：二手产业出售卖家准备文件清单（二手资料）"
            ]
          ]
        },
        {
          "heading": "工厂还在租，可以卖吗？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】可以。工厂带租约出售主要看原本的租约怎么写，包括有没有提早解约条款、租期还剩多久、押金怎么移交。"
            ],
            [
              "",
              "【实务经验，不是官方规定】在实际交易里，多数是「连租约一起卖」（The Roof Realty 的标准购买意向书上也有「sold with existing Tenancy」选项）：交易完成后，由买家接手原租约，继续向租客收租，押金按合约约定转给买家。"
            ],
            [
              "",
              "【实务经验，不是官方规定】如果买家一定要空置交厂（Vacant Possession），就要先看租约是否允许提前终止，并与律师在买卖合约里写明交空日期和条件。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "卖厂要交多少产业盈利税（RPGT）？",
          "items": [
            [
              "",
              "产业盈利税（RPGT，马来文 CKHT）只针对卖厂「赚到的净盈利」征收，如果亏本卖或没有盈利，就不必交税（但仍要按规定申报）。税率按持有年期和卖家类别决定："
            ],
            [
              "",
              "3 年内: 马来西亚公民 / 永久居民：30%；马来西亚注册公司（含外资 Sdn Bhd）：30%；非公民非 PR / 外国注册公司：30%"
            ],
            [
              "",
              "第 4 年: 马来西亚公民 / 永久居民：20%；马来西亚注册公司（含外资 Sdn Bhd）：20%；非公民非 PR / 外国注册公司：30%"
            ],
            [
              "",
              "第 5 年: 马来西亚公民 / 永久居民：15%；马来西亚注册公司（含外资 Sdn Bhd）：15%；非公民非 PR / 外国注册公司：30%"
            ],
            [
              "",
              "第 6 年及以上: 马来西亚公民 / 永久居民：0%；马来西亚注册公司（含外资 Sdn Bhd）：10%；非公民非 PR / 外国注册公司：10%"
            ],
            [
              "来源",
              "内陆税收局 LHDN：产业盈利税（RPGT）税率表"
            ]
          ]
        },
        {
          "heading": "买家为什么要先扣 3%、5% 或 7%？（预扣款与 60 天期限）",
          "items": [
            [
              "",
              "按《1976 年产业盈利税法令》第 21B 条及 LHDN 2026 年操作指南，买家必须从成交价中扣下一笔预扣款，并在交易日起 60 天内汇给 LHDN："
            ],
            [
              "",
              "卖家是马来西亚公民或永久居民：预扣 3%。"
            ],
            [
              "",
              "卖家是马来西亚注册公司：持有 3 年内卖出预扣 5%，第 4 年起卖出预扣 3%。"
            ],
            [
              "",
              "卖家是非公民且非永久居民，或外国注册公司：预扣 7%。"
            ],
            [
              "",
              "从 2025 年 1 月 1 日起，卖家须通过 MyTax 电子系统（e-CKHT）在交易日起 60 天内提交 CKHT 1A；买家在 60 天内提交 CKHT 2A。预扣款只是先交的押税，最后按实际盈利结算，多退少补。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：2026 年产业盈利税操作指南（Bil. 2/2026）"
            ]
          ]
        },
        {
          "heading": "卖厂还要预算哪些费用？",
          "items": [
            [
              "",
              "律师费：按《2023 年律师薪酬令》（SRO 2023）分级计算——首 RM500,000 为 1.25%，接下来 RM7,000,000 为 1%，超过 RM7,500,000 可协商（上限 1%），另加 8% 服务税；律师可给予最多 25% 折扣。"
            ],
            [
              "来源",
              "马来西亚律师公会：《2023 年律师薪酬令》（SRO 2023）"
            ]
          ]
        },
        {
          "heading": "CKHT 3 是什么？持有工厂超过 5 年才卖，还要报 RPGT 吗？",
          "items": [
            [
              "",
              "CKHT 3 是按《1976 年产业盈利税法令》第 13(6) 条提交的通知，用于说明资产处置不须缴税或获豁免缴税。税率 0% 本身并不使卖家可以使用 CKHT 3 让买家免扣 3% 预扣款。如果买家通过 MyTax e-CKHT 收到卖家的 CKHT 3，LHDN 给予宽免，买家可不保留及不汇出第 21B 条下的预扣款。"
            ],
            [
              "",
              "要。虽然第 6 年起税率为 0%，卖家仍须在交易日起 60 天内通过 MyTax（e-CKHT）申报 CKHT 1A。"
            ],
            [
              "",
              "买家预扣款方面要分清楚：LHDN 列出可以提交 CKHT 3 的情况是自住房屋豁免、亏损或无盈亏、豁免令，以及法令本身豁免的交易，并没有把「税率 0%」列为其中一种。另外，从 2026 年 1 月 1 日起，卖家可以通知买家自己按申报计算的税款（deemed assessment）；买家收到通知后，可以选择按这个税款金额汇给 LHDN，而不是按 3%、5% 或 7% 预扣，但通知必须在买家汇款之前送达。实际怎么处理，请让过户律师按你的情况向 LHDN 确认。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：2026 年产业盈利税操作指南（Bil. 2/2026）"
            ]
          ]
        },
        {
          "heading": "产业盈利税（RPGT）怎么一步步算？",
          "items": [
            [
              "",
              "RPGT 不是用「卖价减买价」直接乘税率。LHDN 先分别算出「售价」（Disposal Price）和「买价」（Acquisition Price），两者相减才是可征税盈利。"
            ],
            [
              "",
              "① 售价：怎么算：卖厂收到的价钱，减去允许扣除的费用；可以计入的项目：提升或保持厂房价值的开支（例如扩建仓库）、维护或保障产权的开支（例如保障产权的律师费），以及卖厂的附带费用：测量师、估价师、会计师、中介和律师的专业收费"
            ],
            [
              "",
              "② 买价：怎么算：当年买入的价钱，加买入附带费用，再减去指定收入；可以计入的项目：加上买入时的测量师、估价师、会计师、中介和律师收费；减去因厂房损坏收到的赔偿、保险赔款，以及之前交易取消时被没收的订金"
            ],
            [
              "",
              "③ 可征税盈利：怎么算：售价 − 买价；可以计入的项目：如果是负数，就是亏损，不须缴税，但仍要申报"
            ],
            [
              "",
              "④ 个人豁免：怎么算：只有个人卖家享有：RM10,000 或可征税盈利的 10%，取较高者；可以计入的项目：公司卖家没有这项豁免"
            ],
            [
              "",
              "⑤ 税款：怎么算：（可征税盈利 − 个人豁免）× 适用税率；可以计入的项目：税率见上面第 3 节的税率表"
            ],
            [
              "",
              "不能扣除的项目包括：买厂贷款的利息，以及填写和提交 RPGT 申报表的费用。"
            ],
            [
              "",
              "例子 A：个人业主，第 4 年卖出（税率 20%）（示范数字）"
            ],
            [
              "",
              "卖价：RM3,000,000"
            ],
            [
              "",
              "减：卖厂附带费用（中介、律师等）：RM90,000"
            ],
            [
              "",
              "减：提升价值的开支（例如扩建）：RM110,000"
            ],
            [
              "",
              "售价：RM2,800,000"
            ],
            [
              "",
              "当年买价 + 买入附带费用：RM2,000,000 + RM40,000"
            ],
            [
              "",
              "买价：RM2,040,000"
            ],
            [
              "",
              "可征税盈利：RM760,000"
            ],
            [
              "",
              "个人豁免：760,000 × 10%：RM76,000"
            ],
            [
              "",
              "应税金额 × 20%：RM684,000 × 20%"
            ],
            [
              "",
              "RPGT 税款：RM136,800"
            ],
            [
              "",
              "买家已预扣 3% × RM3,000,000：RM90,000"
            ],
            [
              "",
              "卖家须补交的余额：RM46,800"
            ],
            [
              "",
              "示范数字，只用来说明公式，不是真实成交，也不是税务意见。实际可扣费用须有单据，并由 LHDN 审核。"
            ],
            [
              "",
              "例子 B：同样数字，卖家是马来西亚注册公司（示范数字）"
            ],
            [
              "",
              "可征税盈利：RM760,000"
            ],
            [
              "",
              "个人豁免：不适用"
            ],
            [
              "",
              "第 4 年卖出，税率 20%：RM760,000 × 20%"
            ],
            [
              "",
              "RPGT 税款：RM152,000"
            ],
            [
              "",
              "示范数字。公司在第 4 年起卖出，买家预扣 3%；3 年内卖出则预扣 5%。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：产业盈利税的「售价」与「买价」怎么计算；内陆税收局 LHDN：产业盈利税豁免（附表 4 第 2 段）"
            ]
          ]
        },
        {
          "heading": "申报、缴税期限与逾期后果",
          "items": [
            [
              "",
              "提交 CKHT 1A：谁负责：卖家；期限或后果：交易日起 60 天内，通过 MyTax 的 e-CKHT 电子提交（2025 年 1 月 1 日起强制电子申报）"
            ],
            [
              "",
              "提交 CKHT 2A 并汇出预扣款：谁负责：买家；期限或后果：交易日起 60 天内"
            ],
            [
              "",
              "缴付税款或余额：谁负责：卖家；期限或后果：交易日起 90 天内；若收到 LHDN 的原有或附加税务通知，则在通知日起 30 天内"
            ],
            [
              "",
              "逾期提交申报表：谁负责：卖家；期限或后果：罚款最高可达应缴税款的 3 倍"
            ],
            [
              "",
              "逾期缴税：谁负责：卖家；期限或后果：税款增加 10%"
            ],
            [
              "",
              "逾期汇出预扣款：谁负责：买家；期限或后果：未汇金额增加 10%"
            ],
            [
              "",
              "资料来源：LHDN 2026 年产业盈利税操作指南，以及 LHDN「罚款与税款增加」页面。"
            ],
            [
              "",
              "【实用核对清单】卖厂前，把这些单据收好（用来计算可扣费用）"
            ],
            [
              "",
              "当年买入的买卖合约和付款记录。"
            ],
            [
              "",
              "当年买入时的律师、估价师等专业收费单据。"
            ],
            [
              "",
              "扩建、改建等提升厂房价值的工程合约和发票。"
            ],
            [
              "",
              "这次卖厂的中介、律师、估价师收费单据。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：2026 年产业盈利税操作指南（Bil. 2/2026）；内陆税收局 LHDN：产业盈利税罚款与税款增加"
            ]
          ]
        },
        {
          "heading": "买卖取消了，买家已经交给 LHDN 的预扣款可以退吗？",
          "items": [
            [
              "",
              "可以申请退还。LHDN 列出的退税情况包括买卖合约取消、获得豁免、不须缴税和多缴税款。退款原则上退给卖家；如果要退给买家，卖家须提交在监誓官面前宣誓的同意书。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：产业盈利税缴付与退税程序"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "ASCOLAW：二手产业出售卖家准备文件清单（二手资料）",
          "url": "https://ascolaw.co/blog/documents-sell-subsale-home-seller-lawyer"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/sell-factory-johor-process-rpgt/"
        },
        {
          "label": "内陆税收局 LHDN：产业盈利税（RPGT）税率表",
          "url": "https://www.hasil.gov.my/en/ckht/kadar-cukai-keuntungan-harta-tanah/"
        },
        {
          "label": "内陆税收局 LHDN：2026 年产业盈利税操作指南（Bil. 2/2026）",
          "url": "https://www.hasil.gov.my/wp-content/uploads/20260317-garis-panduan-operasi-ckht-bil-2-tahun-2026.pdf"
        },
        {
          "label": "马来西亚律师公会：《2023 年律师薪酬令》（SRO 2023）",
          "url": "https://www.malaysianbar.org.my/cms/upload_files/document/Solicitors%20Remuneration%20Order%202023.pdf"
        },
        {
          "label": "内陆税收局 LHDN：产业盈利税的「售价」与「买价」怎么计算",
          "url": "https://www.hasil.gov.my/ckht/harga-pelupusan-dan-harga-pemerolehan/"
        },
        {
          "label": "内陆税收局 LHDN：产业盈利税豁免（附表 4 第 2 段）",
          "url": "https://www.hasil.gov.my/en/ckht/pengecualian/"
        },
        {
          "label": "内陆税收局 LHDN：产业盈利税罚款与税款增加",
          "url": "https://www.hasil.gov.my/ckht/pengenaan-penalti-dan-kenaikan-atas-taksiran-cukai/"
        },
        {
          "label": "内陆税收局 LHDN：产业盈利税缴付与退税程序",
          "url": "https://www.hasil.gov.my/ckht/prosedur-bayaran-ckht/"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-02",
      "title": "柔佛工厂估价怎么看：正式估价、市场参考值与租金回报率",
      "titleEn": "How Johor Factory Valuation Works: Formal Valuation vs Market Reference",
      "summary": "正式估价和市场参考有什么分别、可以参考哪些公开成交资料、业内实务上怎么看一间工厂大概值多少钱。",
      "summaryEn": "Formal valuation vs market reference; What public transaction data can you check; How to estimate a factory’s value in practice.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "正式估价和市场参考有什么分别？",
          "items": [
            [
              "",
              "谁可以做: 正式估价报告（Formal Valuation）：LPEPH 注册估价师（Registered Valuer），须遵守估价标准手册；市场参考值（Market Reference）：产业顾问或经纪按公开成交与市场行情整理"
            ],
            [
              "",
              "用途: 正式估价报告（Formal Valuation）：银行贷款、买卖法定用途、税务（如印花税/RPGT 评估）、财务报表；市场参考值（Market Reference）：放盘定价前参考、买厂前先看大概行情"
            ],
            [
              "",
              "银行承认吗？: 正式估价报告（Formal Valuation）：承认（须为该银行认可的估价师行）；市场参考值（Market Reference）：不能代替正式估价报告"
            ],
            [
              "来源",
              "LPEPH（估价师、评估师、地产经纪及产业管理师局）：专业人员角色"
            ]
          ]
        },
        {
          "heading": "可以参考哪些公开成交资料？",
          "items": [
            [
              "",
              "马来西亚估价及产业服务局（JPPH）旗下的国家产业资讯中心（NAPIC）会公开发布产业成交数据。"
            ],
            [
              "来源",
              "NAPIC / JPPH：公开产业成交数据"
            ]
          ]
        },
        {
          "heading": "业内实务上怎么看一间工厂大概值多少钱？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】以下做法不是官方估价标准："
            ],
            [
              "",
              "【实务经验，不是官方规定】先看附近同类型或相近工厂的成交记录：同样是士乃或巴西古当，独立厂、半独立厂、排厂和田字厂的成交单价（PSF）差别很大，要先找条件接近的邻近成交来对比。"
            ],
            [
              "",
              "【实务经验，不是官方规定】再看租金和租金回报率（Rental Yield / ROI）：特别是带租约出售或投资用途的厂房，有时会按年租金除以售价来反推回报率。柔佛工厂常见大约在 3.5% 至 6% ROI 左右（视地点、地契、屋龄、租客条件和电力规格而异，不是官方固定标准）。"
            ],
            [
              "",
              "【实务经验，不是官方规定】留意违建与剩余地契年限：如果厂房有未经批准的扩建，或者租赁地契剩余年限较短，银行估价师在出正式报告时可能会压低估价或扣减未批准面积。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "正式估价收费怎么算？（LPEPH 官方收费表）",
          "items": [
            [
              "",
              "LPEPH 是监管估价师的法定机构，它公布的收费表按估价用途分开。一般买卖、贷款参考常用的「其他资本估价」，按已建价值（Improved Value）分级计算："
            ],
            [
              "",
              "首 RM100,000：其他资本估价：1/4%；证券监督委员会／国家银行用途，或机器设备估价：3/8%"
            ],
            [
              "",
              "余下至 RM200 万：其他资本估价：1/5%；证券监督委员会／国家银行用途，或机器设备估价：3/10%"
            ],
            [
              "",
              "余下至 RM700 万：其他资本估价：1/6%；证券监督委员会／国家银行用途，或机器设备估价：1/4%"
            ],
            [
              "",
              "余下至 RM1,500 万：其他资本估价：1/8%；证券监督委员会／国家银行用途，或机器设备估价：3/16%"
            ],
            [
              "",
              "每间产业最低收费：其他资本估价：RM400；证券监督委员会／国家银行用途，或机器设备估价：RM2,000"
            ],
            [
              "",
              "收费表另列更新估价（最低为相应收费的 15% 或 RM400，取较高者）和重新估价（最低为相应收费的 30% 或 RM400，取较高者）。以上不含实际支出。"
            ],
            [
              "",
              "例子：工厂估价 RM3,000,000（其他资本估价）（示范数字）"
            ],
            [
              "",
              "首 RM100,000 × 1/4%：RM250"
            ],
            [
              "",
              "余下 RM1,900,000 × 1/5%：RM3,800"
            ],
            [
              "",
              "估价费（未含实际支出）：RM4,050"
            ],
            [
              "",
              "示范计算，按 LPEPH 收费表公式。银行指定的估价师行实际报价以该行与银行的安排为准。"
            ],
            [
              "",
              "例子：同一间厂，估价 RM5,000,000（示范数字）"
            ],
            [
              "",
              "首 RM100,000 × 1/4%：RM250"
            ],
            [
              "",
              "接下来 RM1,900,000 × 1/5%：RM3,800"
            ],
            [
              "",
              "余下 RM3,000,000 × 1/6%：RM5,000"
            ],
            [
              "",
              "估价费（未含实际支出）：RM9,050"
            ],
            [
              "",
              "示范计算，按 LPEPH 收费表公式。"
            ],
            [
              "",
              "【估价费以外】如需出席与律师、顾问或政府部门的会议，或出庭作证，估价师也可以按 LPEPH 收费表另计费用。"
            ],
            [
              "来源",
              "LPEPH（估价师、评估师、地产经纪及产业管理师局）：专业收费表"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "LPEPH（估价师、评估师、地产经纪及产业管理师局）：专业人员角色",
          "url": "https://lpeph.gov.my/role"
        },
        {
          "label": "NAPIC / JPPH：公开产业成交数据",
          "url": "https://napic.jpph.gov.my/en/open-sales-data?category=36&id=241"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/johor-factory-valuation-guide/"
        },
        {
          "label": "LPEPH（估价师、评估师、地产经纪及产业管理师局）：专业收费表",
          "url": "https://lpeph.gov.my/fees"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-03",
      "title": "本地企业家柔佛买厂完整流程：从看厂、付订金到拿钥匙",
      "titleEn": "Buying a Factory in Johor (Local Buyers): Step-by-Step from Viewing to Keys",
      "summary": "本地企业家买厂的主要环节、订金一定要交给 Stakeholder（代管方）、本地买家买厂需要申请州政府批准吗、如果银行贷款不批，订金可以退吗。",
      "summaryEn": "Main stages of buying a factory as a local buyer; Always pay deposits to a Stakeholder; Does a local buyer need state approval to buy a factory; Can I get my booking deposit back if my bank loan is rejected.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "本地企业家买厂的主要环节",
          "items": [
            [
              "",
              "付订金前查地契与文件：请律师向柔佛土地及矿务局（PTG Johor）做正式土地查询（Carian Rasmi），核对注册业主、土地用途、权益限制、抵押和禁令，并核对 CCC/CF 与批准图则。"
            ],
            [
              "",
              "【实务经验，不是官方规定】申请银行贷款与估价：付订金后通常会给买家约 1 至 1.5 个月时间办理贷款和签买卖合约（SPA）。建议同时请两到三家银行评估，避免拖延。"
            ],
            [
              "",
              "过户登记（MOT）与交钥匙：PTG Johor 办理产权过户登记（客户宪章列明 1–14 天），收齐余款并结清地税、门牌税和水电后，正式交钥匙。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：正式土地查询（Carian Rasmi）；马来西亚律师公会：产权查册的重要性；柔佛土地及矿务局 PTG Johor：注册组客户宪章；工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "订金一定要交给 Stakeholder（代管方）",
          "items": [
            [
              "",
              "代管方（Stakeholder）就是暂时替买卖双方保管订金的第三方——通常是律师楼或注册地产公司的客户账户（Client Account）。在标准购买意向书（例如 The Roof Realty 的 Purchase Form）上，会专门列明 Stakeholder 栏位，付款后也会开出正式收据（Official Receipt）。"
            ],
            [
              "",
              "提醒企业家：不论熟不熟，千万不要把订金转到任何地产经纪的个人银行户口。转账前也要先核对对方 REN 编号和公司名称。"
            ],
            [
              "来源",
              "RLSE 律师楼：马来西亚订金与意向书的法律效力（二手资料）；LPEPH BIS：查询注册地产公司与 REN（二手资料）"
            ]
          ]
        },
        {
          "heading": "本地买家买厂需要申请州政府批准吗？",
          "items": [
            [
              "",
              "外资 433B 批准：马来西亚公民、永久居民，以及由本地人控股的马来西亚注册公司买工业产业，一般不需要申请《国家土地法典》第 433B 条的外资州政府批准。但如果地契本身写有「权益限制」（Sekatan Kepentingan），则不论本地或外资都要先办该项限制的批准。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：外国利益购买产业"
            ]
          ]
        },
        {
          "heading": "如果银行贷款不批，订金可以退吗？",
          "items": [
            [
              "",
              "要看你签的意向书（OTP / Letter of Offer）怎么写。法律没有规定贷款不批就自动退订金，所以付钱前一定要把退款条件（例如需要几封银行拒贷信）白纸黑字写清楚。"
            ],
            [
              "来源",
              "RLSE 律师楼：马来西亚订金与意向书的法律效力（二手资料）"
            ]
          ]
        },
        {
          "heading": "地契有「权益限制」时：柔佛批准费怎么算？",
          "items": [
            [
              "",
              "有些工业地契写明转让、抵押或租赁须先得到州政府同意，这叫「权益限制」（Sekatan Kepentingan）。PTG Johor 公布的收费如下："
            ],
            [
              "",
              "申请费：收费：每份地契 RM100"
            ],
            [
              "",
              "工业地／工业用途土地批准费：收费：每份地契 RM3,500"
            ],
            [
              "",
              "工业地，土著保留地段（Lot Bumiputera）：收费：每份地契 RM8,000"
            ],
            [
              "",
              "批准后首 6 个月过后申请延长：收费：每份地契 RM50"
            ],
            [
              "",
              "申请被拒后上诉：收费：每份地契 RM100"
            ],
            [
              "",
              "如果业主持有产业少于 5 年，PTG Johor 收费表另列罚款倍数：少于 1 年 5 倍批准费，2 年 4 倍，3 年 3 倍，4 年 2 倍，5 年 1 倍。是否适用于你的地契，请向土地局或律师确认。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：注册与批准收费表（2026 年 4 月 1 日起）"
            ]
          ]
        },
        {
          "heading": "过户注册费与贷款抵押登记费",
          "items": [
            [
              "",
              "注册费是交给土地局的费用，和印花税不同。按 PTG Johor 2026 年 4 月 1 日起的收费表，RM300 万工厂由马来西亚公民或本地公司买入，过户注册费（Form 14A）是 RM4,500 + 40 × RM250 = RM14,500。贷款抵押登记（Form 16A）和解除抵押（Form 16N）各 RM120。完整分段表和更多例子见《柔佛产业注册费指南》。"
            ],
            [
              "",
              "【实用核对清单】付订金前，请律师核对这几项"
            ],
            [
              "",
              "正式土地查询：注册业主、土地用途、权益限制、抵押和禁令。"
            ],
            [
              "",
              "地契是否有权益限制；如有，批准费和时间要算进预算和期限。"
            ],
            [
              "",
              "意向书上的订金代管方（Stakeholder）和退款条件。"
            ],
            [
              "",
              "CCC 或 CF，以及批准建筑图则是否和现场一致。"
            ],
            [
              "",
              "注册费交给土地局，用来登记过户或抵押；印花税交给 LHDN，按文件种类和金额计算。买厂时两笔都要预算。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：注册与批准收费表（2026 年 4 月 1 日起）；LHDN：《1949 年印花税法令》"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "柔佛土地及矿务局 PTG Johor：正式土地查询（Carian Rasmi）",
          "url": "https://ptj.johor.gov.my/pendaftaran/salinan-sah-carian-rasmi/"
        },
        {
          "label": "马来西亚律师公会：产权查册的重要性",
          "url": "https://www.malaysianbar.org.my/article/about-us/committees/conveyancing-practice/importance-of-a-property-title-search"
        },
        {
          "label": "柔佛土地及矿务局 PTG Johor：注册组客户宪章",
          "url": "https://ptj.johor.gov.my/piagam-pelanggan-pendaftaran/"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/local-buyer-buy-factory-johor/"
        },
        {
          "label": "RLSE 律师楼：马来西亚订金与意向书的法律效力（二手资料）",
          "url": "https://rlse.law/only-a-booking-the-legal-effect-of-earnest-deposits-booking-fees-and-letter-of-offer-in-malaysia/"
        },
        {
          "label": "LPEPH BIS：查询注册地产公司与 REN（二手资料）",
          "url": "https://bis.lpeph.gov.my/search"
        },
        {
          "label": "柔佛土地及矿务局 PTG Johor：外国利益购买产业",
          "url": "https://ptj.johor.gov.my/pendaftaran/perolehan-hartanah-oleh-kepentingan-asing/"
        },
        {
          "label": "柔佛土地及矿务局 PTG Johor：注册与批准收费表（2026 年 4 月 1 日起）",
          "url": "https://ptj.johor.gov.my/pendaftaran/maklumat-bayaran/"
        },
        {
          "label": "LHDN：《1949 年印花税法令》",
          "url": "https://www.hasil.gov.my/wp-content/uploads/Stamp-Act-Act-378-online-version-as-at-1-January-2026.pdf"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-04",
      "title": "工厂贷款：利率怎么看、要准备什么文件、为什么批不下来？",
      "titleEn": "Factory Loan in Malaysia: Interest Rates, Required Documents and Rejection Reasons",
      "summary": "工厂贷款利率怎么算、申请工厂贷款，银行一般要准备什么文件、为什么工厂贷款会批不下来，或批得比预期少。",
      "summaryEn": "How are factory loan interest rates set; What documents do banks typically ask for; Why are factory loans rejected or approved for less.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "工厂贷款利率怎么算？",
          "items": [
            [
              "",
              "国家银行（BNM）在 2026 年 11 月 5 日的货币政策声明中，维持隔夜政策利率（OPR）在 2.75%。OPR 是马来西亚银行体系的基准利率，OPR 变动时，浮动利率贷款的月供也会跟着调整。"
            ],
            [
              "",
              "未找到官方的工厂贷款统一利率数字。银行给商业与工业产业的报价通常挂钩银行的基准借贷利率（BLR / BFR，如 HLB 商业房贷页面所述）或基准利率，再按公司盈利能力、现金流、贷款额和抵押厂房条件加减利差。"
            ],
            [
              "来源",
              "马来西亚国家银行 BNM：2026 年 11 月 5 日货币政策声明（OPR 2.75%）；丰隆银行 HLB：SME Business Mortgage 产品页面"
            ]
          ]
        },
        {
          "heading": "申请工厂贷款，银行一般要准备什么文件？",
          "items": [
            [
              "",
              "不同银行的产品清单会略有差别（以你申请那家银行的最新清单为准）。综合马来西亚商业产业贷款常见要求，通常分为三类文件："
            ],
            [
              "",
              "公司注册与身份文件（Sdn Bhd）：SSM 公司注册资料、公司章程、董事与股东名单（旧称 Form 24 / 49 或 Section 58 / 78）、所有董事及担保人的身份证或护照副本。"
            ],
            [
              "",
              "财务与收入文件：最近 2 至 3 年经审计财务报表（Audited Accounts）或管理账目、最近 6 个月公司银行月结单、公司及董事报税记录（Form C / Form B 与缴税收据）、现有贷款与分期付款明细。"
            ],
            [
              "",
              "厂房交易文件：已签的购买意向书（OTP / Letter of Offer）或买卖合约（SPA）、地契副本、CCC/CF 副本（如有）。"
            ],
            [
              "来源",
              "EdgeProp：马来西亚商业产业贷款常见申请文件指南（二手资料）"
            ]
          ]
        },
        {
          "heading": "为什么工厂贷款会批不下来，或批得比预期少？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】最常见卡关的原因有两个："
            ],
            [
              "",
              "【实务经验，不是官方规定】现有负债偏高：公司或董事名下已有较多贷款、厂房分期、机械融资或信用额度，导致银行计算偿债比率（DSR）后认为还款压力过大。"
            ],
            [
              "",
              "【实务经验，不是官方规定】申报收入偏低：公司虽然有生意在做，但报税和账面上申报的利润或董事收入偏低，账面收入不足以支撑想要的贷款额。"
            ],
            [
              "",
              "其他常见因素（综合银行审核常规）：厂房银行估价低于售价、厂房有未批准扩建、租赁地契剩余年限太短，或公司成立时间不足（部分银行中小企商业产业贷款要求营运至少 2 年，如 RHB 页面所列）。"
            ],
            [
              "来源",
              "RHB：SME 商业产业贷款产品页面；工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "基准利率：SBR、BLR 和 BFR 有什么分别？",
          "items": [
            [
              "",
              "浮动利率贷款的利率，通常是「基准利率 + 利差」。国家银行说明，从 2022 年 8 月 1 日起，个人名义的新浮动利率贷款（例如房屋贷款和个人贷款）采用标准化基准利率（SBR），而 SBR 等于国家银行的隔夜政策利率（OPR），所有银行都一样。"
            ],
            [
              "",
              "较早的个人贷款可能仍按旧的基准利率（BR）或基本贷款利率（BLR）计算，这些利率也会随 OPR 调整。公司名义的商业贷款，银行常用基本贷款利率（BLR）或基本融资利率（BFR）报价。你的贷款用哪一个基准，以银行批准信写明的为准。"
            ],
            [
              "来源",
              "马来西亚国家银行 BNM：标准化基准利率（SBR）消费者指南；丰隆银行 HLB：SME Business Mortgage 产品页面"
            ]
          ]
        },
        {
          "heading": "月供怎么算？一个示范例子",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】【一般贷款月供计算公式】一般分期偿还的贷款，月供可以用这个公式计算：月供 = P × r × (1 + r)ⁿ ÷ [(1 + r)ⁿ − 1]。P 是贷款额，r 是月利率（年利率 ÷ 12），n 是还款月数（年期 × 12）。"
            ],
            [
              "",
              "【实务经验，不是官方规定】例子：贷款 RM2,000,000，20 年（示范数字）"
            ],
            [
              "",
              "【实务经验，不是官方规定】假设年利率 4.50%，月供：约 RM12,653"
            ],
            [
              "",
              "【实务经验，不是官方规定】20 年总还款：约 RM3,036,717"
            ],
            [
              "",
              "【实务经验，不是官方规定】其中利息：约 RM1,036,717"
            ],
            [
              "",
              "【实务经验，不是官方规定】若年利率变为 4.75%，月供：约 RM12,924"
            ],
            [
              "",
              "【实务经验，不是官方规定】示范数字，不是任何银行的报价，也不是工厂贷款的市场利率。实际利率、锁定期和还款方式以银行批准信为准。利率上升 0.25 个百分点，这个例子的月供大约多 RM271。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "申请前，先自己看一次 CCRIS 信贷报告",
          "items": [
            [
              "",
              "CCRIS 是国家银行管理的中央信贷资讯系统，列出借款人过去 12 个月的融资和还款记录。国家银行说明，CCRIS 只是银行审核贷款的其中一个资料来源，不是坏账黑名单。个人或公司都可以免费查看自己的报告。"
            ],
            [
              "",
              "国家银行页面目前提示 eCCRIS 门户暂时无法使用；急需信贷资料时，可以联络 Credit Bureau Malaysia、CTOS 或 Experian，或者向申请贷款的银行查询。"
            ],
            [
              "",
              "eCCRIS 暂时无法使用时，可以联络获批准的信贷报告机构，或请银行协助。"
            ],
            [
              "来源",
              "马来西亚国家银行 BNM：CCRIS 信贷报告说明"
            ]
          ]
        },
        {
          "heading": "OPR 不变，我的工厂贷款月供会不会变？",
          "items": [
            [
              "",
              "有可能。国家银行说明，除了基准利率，还款也可能受借款人的信用状况影响，例如没有按时还款。另外，固定利率或不同还款方式的贷款，算法也不同。以你的贷款合约为准。"
            ],
            [
              "来源",
              "马来西亚国家银行 BNM：标准化基准利率（SBR）消费者指南"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "马来西亚国家银行 BNM：2026 年 11 月 5 日货币政策声明（OPR 2.75%）",
          "url": "https://www.bnm.gov.my/-/monetary-policy-statement-05112026"
        },
        {
          "label": "丰隆银行 HLB：SME Business Mortgage 产品页面",
          "url": "https://www.hlb.com.my/en/business-banking/group-sme-banking/loan/business-mortgage.html"
        },
        {
          "label": "EdgeProp：马来西亚商业产业贷款常见申请文件指南（二手资料）",
          "url": "https://www.edgeprop.my/guides/home-financing/documents-needed-for-a-commercial-property-loan-in-malaysia"
        },
        {
          "label": "RHB：SME 商业产业贷款产品页面",
          "url": "https://www.rhbgroup.com/business/financing/property-loan/index.html"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/factory-loan-rates-documents-rejection/"
        },
        {
          "label": "马来西亚国家银行 BNM：标准化基准利率（SBR）消费者指南",
          "url": "https://www.bnm.gov.my/standardised-base-rate"
        },
        {
          "label": "马来西亚国家银行 BNM：CCRIS 信贷报告说明",
          "url": "https://www.bnm.gov.my/financial-consumers/ccris-report/"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-05",
      "title": "工厂开工前要办哪些执照和批准？（MIDA、PBT、Bomba、DOE、DOSH 等）",
      "titleEn": "Factory Licences and Approvals Before Operating (MIDA, PBT, Bomba, DOE, DOSH and More)",
      "summary": "大多数工厂需要的执照，以及某些行业才需要的 DOE、DOSH、消防等批准。",
      "summaryEn": "Licences needed by most factories and approvals required only for certain industries, including DOE, DOSH and fire approvals.",
      "intro": "各部局的要求不同：有些适用于大多数工厂，有些只适用于某些行业。这是一般整理，不是完整清单；开工前请向各主管部门，或向 MIDA / Invest Johor 确认。",
      "sections": [
        {
          "heading": "开工厂要办什么执照？工厂开工前的执照和批准",
          "items": [
            [
              "",
              "大多数工厂：MIDA 制造业执照或豁免信（制造企业，看规模）；地方政府（PBT）营业场所执照；厂房本身要有 CCC（或旧式 CF）。DOSH / JKKP 的职业安全要求也适用于大多数工厂（风险评估等内部合规，不是开工执照）。"
            ],
            [
              "",
              "某些行业：消防局 Bomba 消防证书只限「指定场所」；环境局 DOE 的 EIA、书面通知、指定场所执照和指定废料通知，看行业、规模以及有没有排放或废料；DOSH 合格证书只限使用蒸汽锅炉、压力容器和起重机械的工厂。"
            ],
            [
              "",
              "某些行业：能源委员会 ST、原子能执照局 AELB、关税局 JKDM 国产税、KPDN、NPRA、SPAN 的要求，取决于行业、设备或排放。JKDM 的 LMW 和 JAKIM 清真认证属于自愿申请。"
            ],
            [
              "",
              "这是一般整理，不是完整清单；开工前请向各主管部门，或向 MIDA / Invest Johor 确认。"
            ],
            [
              "官方来源",
              "马来西亚投资发展局 MIDA：制造业执照申请指南（2024-06-06）；新山市政厅 MBJB：营业场所及招牌执照申请清单；总检察署：《1998 年消防服务（指定场所）令》（截至 2023-04-01）；联邦宪报 P.U.(A) 195/2015：《2015 年环境素质（指定活动）（环境影响评估）令》；职业安全与健康局 DOSH：《2024 年职业安全与健康（须持合格证书机械）规例》第 3 条；Invest Johor：柔佛投资机构（说明 MIDA 与 Invest Johor 可协助投资者处理批准、执照与准证）"
            ]
          ]
        },
        {
          "heading": "MIDA（马来西亚投资发展局）：制造业执照与豁免信",
          "items": [
            [
              "",
              "适用对象：大多数工厂。"
            ],
            [
              "",
              "什么情况需要：大多数制造企业。股东资金 RM250 万或以上，或全职受薪员工 75 人或以上，须申请制造业执照；两者都未达到，可申请豁免确认信。"
            ],
            [
              "",
              "办什么：制造业执照或 ICA10 豁免信"
            ],
            [
              "",
              "根据《1975 年工业协调法令》（ICA 1975）及 MIDA 2024 年 6 月 6 日申请指南，从事制造活动的公司，只要符合以下任何一项，就必须向 MIDA 申请制造业执照："
            ],
            [
              "",
              "门槛：股东资金（Shareholders’ Funds）达到 RM250 万或以上；或雇用 75 名或以上全职受薪员工。"
            ],
            [
              "",
              "未达门槛（豁免）：员工少于 75 人且股东资金少于 RM250 万，可透过 MIDA 网上系统提交 ICA10 申请制造业执照豁免确认信（持豁免信的公司也可按条件申请机器或原材料免税）。"
            ],
            [
              "",
              "主要审批条件：每名员工资本投资（CIPE）至少 RM140,000；全职员工至少 80% 为马来西亚公民；管理、技术及督导人员（MTS）至少 25%，或产品附加值（VA）至少 40%。"
            ],
            [
              "",
              "问：小厂不到 75 名员工、资本不到 RM250 万，就完全不用理 MIDA 吗？不需要申请正式制造业执照，但通常仍建议上网提交 ICA10 拿一份「豁免确认信」（Exemption Letter）。很多地方政府、关税免税申请或银行审核都会看这份确认信。"
            ],
            [
              "官方来源",
              "MIDA 批准与执照；马来西亚投资发展局 MIDA：制造业执照申请指南（2024-06-06）"
            ]
          ]
        },
        {
          "heading": "地方政府 PBT（如 MBJB、MBIP、MBPG、MPKu）",
          "items": [
            [
              "",
              "适用对象：大多数工厂。"
            ],
            [
              "",
              "什么情况需要：大多数工厂。在厂房营业须有营业场所执照；装招牌一般也要招牌执照。视行业而定，可能要附 Bomba、DOSH、DOE 等部门支持信。"
            ],
            [
              "",
              "办什么：营业场所执照、招牌执照"
            ],
            [
              "",
              "柔佛不同工业区属于不同地方政府管辖，例如新山市政厅（MBJB）、依斯干达公主城市政厅（MBIP）、巴西古当市政厅（MBPG）、古来市议会（MPKu）等，各地方政府清单略有不同，须向所在地 PBT 核实。以 MBJB 的营业场所及招牌执照清单为例，工厂申请一般需要："
            ],
            [
              "",
              "SSM 公司注册文件（公司章程、董事与股东资料，或商业注册 Borang D）。"
            ],
            [
              "",
              "工厂或私人建筑的完工与合格证书（CCC）或旧式入伙纸（CFO）副本。"
            ],
            [
              "",
              "最新已缴清的门牌税（Cukai Harta）收据，以及已盖印花的租约（如属租客）。"
            ],
            [
              "",
              "招牌设计图（须先经国家语文局 DBP 核准马来文写法）及如有改建或雨棚，须附建筑部门批准或雨棚准证。"
            ],
            [
              "",
              "视行业性质而定：可能需要消防局（Bomba）、职业安全与健康局（DOSH / JKKP）、环境局（DOE）等部门的支持信，以及工业固体废料承包商合约。"
            ],
            [
              "",
              "问：没有 CCC 或厂房有违建，可以拿到 PBT 营业执照吗？以 MBJB 清单为例，工厂申请执照必须附 CFO/CCC 副本；有改建或雨棚也须附建筑部门批准。缺文件可能导致执照申请或更新受阻，所以签约前一定要先查清楚。"
            ],
            [
              "官方来源",
              "MBJB 清单；《1976 年城乡规划法令》（Act 172）第 2、19 条"
            ]
          ]
        },
        {
          "heading": "地方政府：规划与建筑（CCC）",
          "items": [
            [
              "",
              "适用对象：大多数工厂（厂房本身要有 CCC 或旧式 CF）；规划批准只适用于新建、扩建或改变用途的情况。"
            ],
            [
              "",
              "什么情况需要：新建厂房、扩建，或把建筑物改作其他用途（例如把仓库改为工厂）时，须先取得规划批准。厂房完工后须有 CCC（旧式为 CF）。"
            ],
            [
              "",
              "办什么：规划批准（Kebenaran Merancang）；CCC"
            ],
            [
              "",
              "规划批准（Kebenaran Merancang）：根据《1976 年城乡规划法令》（Act 172）第 19 条，除地方政府外，任何人未取得规划批准，不得开始、进行或实施「development」。「development」包括建筑工程，也包括对土地或建筑物用途作出实质改变。所以新建、扩建或改变用途前，要先问地方政府。"
            ],
            [
              "",
              "山市政厅 MBJB：营业场所及招牌执照申请清单: https://www.mbjb.gov.my/sites/default/files/2022-06/senarai_semak.pdf | 《1976 年城乡规划法令》（Act 172）第 2、19 条: https://faolex.fao.org/docs/pdf/mal130374.pdfCCC：完工与合规证书由 principal submitting person（主要呈交人，例如建筑师或工程师）签发。以 MBJB 清单为例，工厂申请营业执照须附 CCC/CFO 副本。"
            ],
            [
              "官方来源",
              "《1976 年城乡规划法令》；CCC 条文（Act A1286）；新山市政厅 MBJB：营业场所及招牌执照申请清单"
            ]
          ]
        },
        {
          "heading": "消防局 Bomba",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些厂房。只有「指定场所」须领消防证书，例如总楼面面积 2,000 平方米或以上并装有自动洒水系统的工厂；证书每年更新。"
            ],
            [
              "",
              "办什么：消防证书（Fire Certificate）"
            ],
            [
              "",
              "工厂（Factories）: 需要消防证书的规模 / 条件（全马适用）：单层或多层，总楼面面积 2,000 平方米或以上且装有自动洒水系统；或涉及危险工序的特殊结构"
            ],
            [
              "",
              "储存与一般用途（Storage and general）: 需要消防证书的规模 / 条件（全马适用）：总楼面面积 1,000 平方米或以上，或总容积 7,000 立方米或以上，且装有自动洒水系统；或 2,000 平方米以上地下停车场（装有洒水系统）"
            ],
            [
              "",
              "申请程序包括递交表格和现场消防检查，必要时整改后复检；官方没有统一固定天数。"
            ],
            [
              "官方来源",
              "myGP 消防证书程序；总检察署：《1998 年消防服务（指定场所）令》（截至 2023-04-01）；总检察署：《1988 年消防法令》（Act 341）"
            ]
          ]
        },
        {
          "heading": "需要 DOE 批准吗？环境局 DOE / JAS：EIA 及其他要求",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些行业和规模。只有列入《2015 年 EIA 令》的「指定活动」才要做 EIA，例如达到一定产能的化工、石化、钢铁、水泥、纸浆造纸、有色金属冶炼，以及 20 公顷或以上的工业园开发。一般中小型工厂通常不在名单内。"
            ],
            [
              "",
              "办什么：由合格人员做 EIA 报告，交 DOE 审批"
            ],
            [
              "",
              "环境局的要求主要看三件事：你的行业和规模、生产过程有没有空气排放或工业废水、有没有产生 scheduled waste。一般没有排放、没有这类废料的小型工厂，通常不需要 DOE 的批准；但地方政府申请营业执照时，仍可能要求 DOE 支持信，要向所在地 PBT 确认。"
            ],
            [
              "",
              "EIA：《1974 年环境素质法令》第 34A 条规定，要进行「指定活动」的人，须委任合格人员做环境影响评估并提交报告。《2015 年 EIA 令》把指定活动分为第一附表和第二附表，工业类包括达到一定产能的化工、石化、水泥、石灰、钢铁、纸浆造纸、回收纸、有色金属冶炼、造船厂，以及 20 公顷或以上的工业园开发。"
            ],
            [
              "",
              "DOE 其他要求：会有新的空气排放源或工业废水排放源的工厂，须事先提交书面通知；产生 scheduled waste 的工厂须通知 DOE；指定场所执照只限少数行业。地方政府可能按行业要求 DOE 支持信，建议把工序告诉 DOE 和所在地 PBT 确认。"
            ],
            [
              "官方来源",
              "EIA 令 2015；新山市政厅 MBJB：营业场所及招牌执照申请清单；总检察署：《1974 年环境素质法令》（Act 127）第 18、34A 条；联邦宪报 P.U.(A) 151/2014：《2014 年环境素质（清洁空气）规例》第 3、5 条"
            ]
          ]
        },
        {
          "heading": "环境局 DOE / JAS：空气排放",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。工业或商业场所如会有新的空气排放源（例如烟囱、排气或通风系统、锅炉、烘干、喷漆等），须事先向 DOE 提交书面通知。"
            ],
            [
              "",
              "办什么：书面通知，至少提前 30 天"
            ],
            [
              "",
              "空气排放：《2014 年清洁空气规例》适用于工业或商业用途的场所。第 5 条规定，没有事先向 DOE 总监提交书面通知，不得进行会产生排放源的工程、建造会带来新排放源的建筑物，或改装设备导致排放量或性质有实质改变。书面通知须在工程开始前至少 30 天提交。"
            ],
            [
              "官方来源",
              "《2014 年清洁空气规例》；DOE 排气系统书面通知表格"
            ]
          ]
        },
        {
          "heading": "环境局 DOE / JAS：工业废水",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。生产过程会产生工业废水并排放的场所（第一附表所列除外），如有新的排放源，须事先向 DOE 提交书面通知。"
            ],
            [
              "",
              "办什么：书面通知（施工前 30 天内）"
            ],
            [
              "",
              "工业废水：《2009 年工业废水规例》第 4 条规定，没有事先书面通知 DOE，不得进行会产生新工业废水排放源的工程或建设。通知须在施工前 30 天内提交。"
            ],
            [
              "官方来源",
              "《2009 年工业废水规例》"
            ]
          ]
        },
        {
          "heading": "环境局 DOE / JAS：指定废料",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。生产过程产生 scheduled waste 的，例如废溶剂、废机油、含重金属污泥、废化学品容器等，须通知 DOE。"
            ],
            [
              "",
              "办什么：产生后 30 天内通知 DOE；按规定储存、记录，并交由持照承包商处理"
            ],
            [
              "",
              "Scheduled waste：《2005 年指定废料规例》第 3 条规定，产生 scheduled waste 的人须在产生之日起 30 天内通知 DOE 总监。"
            ],
            [
              "官方来源",
              "《2005 年指定废料规例》"
            ]
          ]
        },
        {
          "heading": "环境局 DOE / JAS：指定场所",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：少数行业。例如原棕油加工厂、原天然橡胶加工厂（部分有产量门槛），以及场外 scheduled waste 储存、处理、回收、焚化或安全填埋设施，须持有 DOE 执照。"
            ],
            [
              "",
              "办什么：指定场所执照"
            ],
            [
              "",
              "指定场所执照：第 18 条规定，部长可指定某些场所为「指定场所」，没有执照而占用或使用这些场所即属违法。已核实的例子包括原棕油加工厂、原天然橡胶加工厂，以及 scheduled waste 的场外储存、处理、回收、焚化和安全填埋设施。"
            ],
            [
              "官方来源",
              "《1974 年环境素质法令》第 18 条；环境局 DOE：《1977 年环境素质（指定场所）（原棕油）令》；《1978 年环境素质（指定场所）（原天然橡胶）规例》；《1989 年环境素质（指定场所）（指定废料处理与处置设施）令》"
            ]
          ]
        },
        {
          "heading": "DOSH / JKKP：职业安全",
          "items": [
            [
              "",
              "适用对象：大多数工厂。"
            ],
            [
              "",
              "什么情况需要：大多数工厂。自 2024 年 6 月 1 日起，《1994 年职业安全与健康法令》适用于所有工作场所（少数例外）。雇主须做风险评估；有 5 名或以上员工的，一般须委任职业安全与健康协调员（须聘安全与健康主任的行业除外）。"
            ],
            [
              "",
              "办什么：风险评估；委任 OSH 协调员（内部合规，不是执照）"
            ],
            [
              "",
              "《工厂与机械法令》（FMA 1967）是否已经废除？是的。《2022 年工厂与机械（废除）法令》（Act 835）已由部长通过宪报 P.U.(B) 127 指定于 2024 年 6 月 1 日生效，FMA 1967 从那天起废除。原本在 FMA 下发出的注册、批准、合格证书等，改由《1994 年职业安全与健康法令》（OSHA 1994）处理。"
            ],
            [
              "官方来源",
              "OSHA 1994（截至 2024-06-01）；《2022 年工厂与机械（废除）法令》（Act 835）；联邦宪报 P.U.(B) 127/2024：指定 2024 年 6 月 1 日为 Act 835 生效日期"
            ]
          ]
        },
        {
          "heading": "DOSH / JKKP：合格证书（CF）",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。使用蒸汽锅炉、压力容器或起重机械（例如起重机、升降机、吊机）的工厂。"
            ],
            [
              "",
              "办什么：先取得安装批准，安装检验后再拿合格证书"
            ],
            [
              "",
              "合格证书：OSHA 第 27B 至 27D 条规定，部长可指定须持合格证书的机械；安装前须取得总监书面批准，安装后经检验合格才发出合格证书。《2024 年须持合格证书机械规例》自 2024 年 6 月 1 日起生效，指定的机械是蒸汽锅炉、压力容器和起重机械。"
            ],
            [
              "官方来源",
              "DOSH 2024 年合格证书规例；总检察署：《1994 年职业安全与健康法令》（Act 514，截至 2024-06-01）第 27A–27D、29A 条；职业安全与健康局 DOSH：《2000 年职业安全与健康（使用与暴露标准－危害健康化学品）规例》第 9 条"
            ]
          ]
        },
        {
          "heading": "DOSH：化学品健康风险评估（CHRA）",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。工作中会或可能会让员工接触到危害健康化学品的，例如使用溶剂、酸碱、化学品原料的工序。"
            ],
            [
              "",
              "办什么：书面化学品健康风险评估（CHRA）"
            ],
            [
              "",
              "CHRA：《2000 年使用与暴露标准（危害健康化学品）规例》（USECHH）第 9 条规定，雇主不得进行会或可能会让员工接触危害健康化学品的工作，除非已就该化学品对员工健康造成的风险作出书面评估。"
            ],
            [
              "官方来源",
              "USECHH 规例 2000 第 9 条"
            ]
          ]
        },
        {
          "heading": "能源委员会 ST",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。自备发电机（例如柴油发电机）或自有太阳能等发电设备，而发电机容量超过 5 千瓦的。"
            ],
            [
              "",
              "办什么：私人装置执照"
            ],
            [
              "",
              "能源委员会（ST）：根据《1990 年供电法令》第 9 条，使用或操作装置须有执照；但 1994 年豁免通知规定，使用自备发电来源而发电机容量超过 5 千瓦的，不在豁免范围内。ST 执照申请指南把自用的柴油发电机、太阳能等列为私人装置。"
            ],
            [
              "官方来源",
              "ST 执照申请指南；1994 年豁免通知（5 千瓦）"
            ]
          ]
        },
        {
          "heading": "原子能执照局 AELB",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。持有或使用放射性物质或辐射装置的，例如工业 X 光检测、测厚仪等。"
            ],
            [
              "",
              "办什么：AELB 执照"
            ],
            [
              "",
              "原子能执照局（AELB）：《1984 年原子能执照法令》第 12 条规定，没有有效执照，任何人不得买卖、持有或处置放射性物质或辐射装置（irradiating apparatus）。"
            ],
            [
              "官方来源",
              "《1984 年原子能执照法令》"
            ]
          ]
        },
        {
          "heading": "皇家关税局 JKDM：LMW",
          "items": [
            [
              "",
              "适用对象：某些行业（自愿申请）。"
            ],
            [
              "",
              "什么情况需要：自愿申请，适合以出口为主的制造公司。"
            ],
            [
              "",
              "办什么：持牌制造仓库（LMW）执照"
            ],
            [
              "",
              "LMW（持牌制造仓库）是根据《1967 年关税法令》第 65A 条发给以出口为主的制造公司的执照，属于自愿申请。"
            ],
            [
              "官方来源",
              "关税局 LMW 简介"
            ]
          ]
        },
        {
          "heading": "皇家关税局 JKDM：国产税",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些行业。蒸馏、发酵或以其他方式制造应课国产税货品，或制造烟草、酒类的。"
            ],
            [
              "",
              "办什么：国产税制造执照"
            ],
            [
              "官方来源",
              "《1976 年国产税法令》第 20 条"
            ]
          ]
        },
        {
          "heading": "国内贸易及生活费部 KPDN",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。在业务中使用或取得超过规定数量的管制物品，例如柴油超过 20 公升、液化石油气超过 42 公斤。"
            ],
            [
              "",
              "办什么：管制物品准证"
            ],
            [
              "",
              "KPDN：在业务中使用或取得超过规定数量的管制物品，须申请管制物品准证。KPDN 指南列出的物品包括面粉、糖、食油、液化石油气、汽油和柴油，各有数量门槛。"
            ],
            [
              "官方来源",
              "KPDN 准证申请指南"
            ]
          ]
        },
        {
          "heading": "国家药品监管局 NPRA（卫生部）",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：制药和化妆品行业。制造在药品管制局（DCA）注册产品的公司须有制造执照；化妆品则采用通报制度。"
            ],
            [
              "",
              "办什么：制造执照（药品等）；化妆品通报"
            ],
            [
              "",
              "NPRA：制造在药品管制局注册产品的公司，须在开始制造前申请制造执照；申请条件之一是厂房须持有地方政府（PBT）执照。化妆品自 2008 年 1 月 1 日起采用通报制度。"
            ],
            [
              "官方来源",
              "NPRA 执照申请指南；NPRA 化妆品专页"
            ]
          ]
        },
        {
          "heading": "JAKIM 清真认证",
          "items": [
            [
              "",
              "适用对象：某些行业（自愿申请）。"
            ],
            [
              "",
              "什么情况需要：不是开工执照，属于认证；食品、饮料、化妆品等想使用清真标志的企业可申请。"
            ],
            [
              "",
              "办什么：马来西亚清真认证证书"
            ],
            [
              "",
              "JAKIM 清真认证：属于认证，不是开工执照。是否需要，视客户和市场要求而定。"
            ],
            [
              "官方来源",
              "JAKIM 清真认证申请流程"
            ]
          ]
        },
        {
          "heading": "国家水务委员会 SPAN：污水系统",
          "items": [
            [
              "",
              "适用对象：某些行业。"
            ],
            [
              "",
              "什么情况需要：某些工厂。把废水排入公共污水管或公共污水处理厂的，不得排放法规列为「禁止排放的废水」。"
            ],
            [
              "",
              "办什么：确认排放符合规定；具体申请程序请向 SPAN 或污水服务商确认"
            ],
            [
              "",
              "污水：《2021 年水务工业（禁止排放废水）规例》第 3 条规定，任何人不得把附表所列的「禁止排放的废水」排入公共污水管或公共污水处理厂。工厂废水若排入公共污水系统，须确认符合这项规定。"
            ],
            [
              "官方来源",
              "《2021 年禁止排放废水规例》"
            ]
          ]
        },
        {
          "heading": "DOSH 27A 适用工厂吗？工厂注册与工作场所占用通知",
          "items": [
            [
              "",
              "适用范围尚未确认，请向 DOSH 查询。"
            ],
            [
              "",
              "《工厂与机械法令 1967》已于 2024 年 6 月 1 日废除，相关事项改由《1994 年职业安全与健康法令》处理。蒸汽锅炉、压力容器和起重机械仍须取得合格证书。至于 OSHA 第 27A 条的占用通知是否适用于工厂，我们未能从官方资料确认，请向 DOSH 查询。"
            ],
            [
              "",
              "OSHA 第 27A 条的「工作场所占用通知」只适用于部长指定的工作场所和活动。"
            ],
            [
              "",
              "哪些部门适用于自己的工厂，可先列出产品、工序、化学品、机器和废料，再向各主管部门或 MIDA / Invest Johor 确认。"
            ],
            [
              "官方来源",
              "总检察署：《1994 年职业安全与健康法令》（Act 514，截至 2024-06-01）第 27A–27D、29A 条；联邦宪报 P.U.(B) 127/2024：指定 2024 年 6 月 1 日为 Act 835 生效日期；职业安全与健康局 DOSH：《2024 年职业安全与健康（须持合格证书机械）规例》第 3 条；Invest Johor：柔佛投资机构（说明 MIDA 与 Invest Johor 可协助投资者处理批准、执照与准证）"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "马来西亚投资发展局 MIDA：制造业执照申请指南（2024-06-06）",
          "url": "https://www.mida.gov.my/wp-content/uploads/2024/06/GD_ML_06062024.pdf"
        },
        {
          "label": "新山市政厅 MBJB：营业场所及招牌执照申请清单",
          "url": "https://www.mbjb.gov.my/sites/default/files/2022-06/senarai_semak.pdf"
        },
        {
          "label": "总检察署：《1998 年消防服务（指定场所）令》（截至 2023-04-01）",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/1695099_BI/P.U.%20%28A%29%20276.1998-MUKTAMAD%20reprint%20as%20at%201.4.2023.pdf.pdf"
        },
        {
          "label": "联邦宪报 P.U.(A) 195/2015：《2015 年环境素质（指定活动）（环境影响评估）令》",
          "url": "https://faolex.fao.org/docs/pdf/mal223383.pdf"
        },
        {
          "label": "职业安全与健康局 DOSH：《2024 年职业安全与健康（须持合格证书机械）规例》第 3 条",
          "url": "https://dosh.gov.my/wp-content/uploads/2025/01/Peraturan%E2%80%93Peraturan-Keselamatan-dan-Kesihatan-Pekerjaan-Loji-Yang-Menghendaki-Perakuan-Kelayakan-2024.pdf"
        },
        {
          "label": "Invest Johor：柔佛投资机构（说明 MIDA 与 Invest Johor 可协助投资者处理批准、执照与准证）",
          "url": "https://www.investjohor.gov.my/"
        },
        {
          "label": "MIDA 批准与执照",
          "url": "https://www.mida.gov.my/setting-up-content/approvals-and-licensing/"
        },
        {
          "label": "《1976 年城乡规划法令》（Act 172）第 2、19 条",
          "url": "https://faolex.fao.org/docs/pdf/mal130374.pdf"
        },
        {
          "label": "CCC 条文（Act A1286）",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/3009432_BI/ACT%20A1286.pdf"
        },
        {
          "label": "myGP 消防证书程序",
          "url": "https://www.mygp.gov.my/tatacara-permohonan-perakuan-bomba-fc"
        },
        {
          "label": "总检察署：《1988 年消防法令》（Act 341）",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/1695102_BI/Act%20341-reprint%20(1.4.2023).pdf"
        },
        {
          "label": "总检察署：《1974 年环境素质法令》（Act 127）第 18、34A 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/2194944_BI/Act%20127%20(Online%202025).pdf"
        },
        {
          "label": "联邦宪报 P.U.(A) 151/2014：《2014 年环境素质（清洁空气）规例》第 3、5 条",
          "url": "https://faolex.fao.org/docs/pdf/mal176891.pdf"
        },
        {
          "label": "DOE 排气系统书面通知表格",
          "url": "https://www.doe.gov.my/wp-content/uploads/2021/07/AS_PUB_N-CHIMMEY-PEMBERITAHUAN-BERTULIS-EKZOS-SISTEM-PENGUDARAAN-WRITTEN-NOTIFICATION-EXHAUST-VENT.pdf"
        },
        {
          "label": "《2009 年工业废水规例》",
          "url": "https://faolex.fao.org/docs/pdf/mal102817.pdf"
        },
        {
          "label": "《2005 年指定废料规例》",
          "url": "https://faolex.fao.org/docs/pdf/mal54629.pdf"
        },
        {
          "label": "环境局 DOE：《1977 年环境素质（指定场所）（原棕油）令》",
          "url": "https://www.doe.gov.my/wp-content/uploads/2021/08/Environmental-Quality-Prescribed-Premises-Crude-Palm-Oil-Order-1977-P.U.A199-77.pdf"
        },
        {
          "label": "《1978 年环境素质（指定场所）（原天然橡胶）规例》",
          "url": "https://faolex.fao.org/docs/pdf/mal13285.pdf"
        },
        {
          "label": "《1989 年环境素质（指定场所）（指定废料处理与处置设施）令》",
          "url": "https://faolex.fao.org/docs/pdf/mal13291.pdf"
        },
        {
          "label": "OSHA 1994（截至 2024-06-01）",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/2417052_BI/Act%20514%20-%20Final%20(1.6.2024).pdf"
        },
        {
          "label": "《2022 年工厂与机械（废除）法令》（Act 835）",
          "url": "https://dosh.gov.my/wp-content/uploads/2024/10/Akta-Kilang-dan-Jentera-Pemansuhan-2022-Akta-835.pdf"
        },
        {
          "label": "联邦宪报 P.U.(B) 127/2024：指定 2024 年 6 月 1 日为 Act 835 生效日期",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/2086439/PUB%20127.pdf"
        },
        {
          "label": "职业安全与健康局 DOSH：《2000 年职业安全与健康（使用与暴露标准－危害健康化学品）规例》第 9 条",
          "url": "https://dosh.gov.my/wp-content/uploads/2025/01/Peraturan-Keselamatan-dan-Kesihatan-Pekerjaan-Penggunaan-dan-Standard-Pendedahan-Bahan-Kimia-Berbahaya-Kepada-Kesihatan-2000.pdf"
        },
        {
          "label": "ST 执照申请指南",
          "url": "https://www.st.gov.my/sites/default/files/2026-02/GUIDELINES-ON-LICENCE-APPLICATION.pdf"
        },
        {
          "label": "1994 年豁免通知（5 千瓦）",
          "url": "https://www.st.gov.my/electricity-supply-act-1990-electricity-supply-exemption-notification-1994-pu-b-156"
        },
        {
          "label": "《1984 年原子能执照法令》",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/LOM/EN/Act%20304.pdf"
        },
        {
          "label": "关税局 LMW 简介",
          "url": "https://www.customs.gov.my/en/business/facilitation/license-manufacturing-warehouse-lmw/introduction"
        },
        {
          "label": "《1976 年国产税法令》第 20 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/2010390_BI/ACT%20176%20AS%20AT%2030.12.2023%20(FINAL).pdf"
        },
        {
          "label": "KPDN 准证申请指南",
          "url": "https://www.kpdn.gov.my/images/muat-turun/borang-P/GARIS%20PANDUAN%20PERMOHONAN%20PERMIT%20BARANG%20KAWALAN%20BERJADUAL%20DAN%20PERMIT%20KHAS.pdf"
        },
        {
          "label": "NPRA 执照申请指南",
          "url": "https://www.npra.gov.my/images/2025/License/Guideline_on_Application_of_Licenses_3rd_Edition_March_2025___27032025.pdf"
        },
        {
          "label": "NPRA 化妆品专页",
          "url": "https://npra.gov.my/index.php/my/cosmetic-main-page"
        },
        {
          "label": "JAKIM 清真认证申请流程",
          "url": "https://www.halal.gov.my/pdf/panduan/PhampletCartaAlir.pdf"
        },
        {
          "label": "《2021 年禁止排放废水规例》",
          "url": "https://faolex.fao.org/docs/pdf/mal210007.pdf"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-06",
      "title": "工厂印花税怎么算：买厂过户、贷款合约与租约（含 2027 年新规定）",
      "titleEn": "Factory Stamp Duty in Malaysia: Purchase, Loan and Tenancy (Including 2027 Rules)",
      "summary": "工厂贷款合约印花税、工厂租约印花税按什么计算、在哪里办理。",
      "summaryEn": "Stamp duty on factory loan agreements; What is factory tenancy stamp duty based on, and where is it processed.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "工厂贷款合约印花税",
          "items": [
            [
              "",
              "一般商业/工厂贷款：按贷款额的 0.5% 计算（2027 年 7 月 1 日前按每 RM1,000 或不足 RM1,000 收 RM5；2027 年 7 月 1 日起按 Act 890 新附表直接乘 0.5%，不再向上进位）。"
            ],
            [
              "",
              "符合条件的中小企业（SME）贷款：按同一年内的累计贷款额分级计算。截至 2026 年 1 月 1 日的《印花税法令》：首 RM250,000 每 RM1,000 收 RM0.50（即 0.05%），接下来至 RM1,000,000 每 RM1,000 收 RM2.50（即 0.25%），超过 RM1,000,000 每 RM1,000 收 RM5（即 0.5%）。2027 年 7 月 1 日起的新附表写法是：不超过 RM250,000 为 0.05%；超过 RM250,000 至 RM1,000,000 为 RM125 加超出部分的 0.25%；超过 RM1,000,000 为 RM2,000 加超出部分的 0.5%。是否符合中小企业资格，由银行和律师核对。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：《1949 年印花税法令》（截至 2026-01-01 版本）；联邦宪报：《2026 年财政法令》（Finance Act 2026, Act 890，2026-12-26 御准、2026-12-31 刊宪）"
            ]
          ]
        },
        {
          "heading": "工厂租约印花税按什么计算、在哪里办理？",
          "items": [
            [
              "",
              "租约印花税按年平均租金（含配套服务或设施费）和租期计算，通常由租客缴付。STAMPS 系统已于 2025 年 12 月 31 日停用，2026 年 1 月 1 日起透过 MyTax 自评系统（STSDS）办理。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：印花税自评系统（STSDS）；联邦宪报：《2026 年财政法令》（Finance Act 2026, Act 890，2026-12-26 御准、2026-12-31 刊宪）"
            ]
          ]
        },
        {
          "heading": "中小企业贷款印花税：两个示范计算",
          "items": [
            [
              "",
              "截至 2026 年 1 月 1 日的《印花税法令》，把中小企业定义为：制造业年营业额不超过 RM5,000 万，或全职员工不超过 200 人；服务业及其他行业年营业额不超过 RM2,000 万，或全职员工不超过 75 人。贷款是否符合中小企业资格，由银行和律师按当时适用的定义核对。"
            ],
            [
              "",
              "例子：中小企业贷款 RM500,000（示范数字）"
            ],
            [
              "",
              "首 RM250,000 × 0.05%：RM125"
            ],
            [
              "",
              "余下 RM250,000 × 0.25%：RM625"
            ],
            [
              "",
              "印花税：RM750"
            ],
            [
              "",
              "同样金额，若按一般 0.5%：RM2,500"
            ],
            [
              "",
              "示范数字。2027 年 7 月 1 日起的新写法 RM125 + 0.25% × RM250,000，结果同样是 RM750。"
            ],
            [
              "",
              "例子：中小企业贷款 RM1,500,000（示范数字）"
            ],
            [
              "",
              "首 RM250,000 × 0.05%：RM125"
            ],
            [
              "",
              "接下来 RM750,000 × 0.25%：RM1,875"
            ],
            [
              "",
              "超过 RM1,000,000 的 RM500,000 × 0.5%：RM2,500"
            ],
            [
              "",
              "印花税：RM4,500"
            ],
            [
              "",
              "示范数字。新附表写法 RM2,000 + 0.5% × RM500,000，结果同样是 RM4,500。分级按同一年内的累计贷款额计算。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：《1949 年印花税法令》（截至 2026-01-01 版本）；联邦宪报：《2026 年财政法令》（Finance Act 2026, Act 890，2026-12-26 御准、2026-12-31 刊宪）"
            ]
          ]
        },
        {
          "heading": "逾期盖印花的罚款，以及不确定税额时的裁定",
          "items": [
            [
              "",
              "在马来西亚签署的应税文件，原则上须在签署之前或签署当时盖印花。"
            ],
            [
              "",
              "逾期盖印花：超过期限后 3 个月内补盖，罚款为 RM50 或不足税额的 10%，取较高者；超过 3 个月，罚款为 RM100 或不足税额的 20%，取较高者。征收官可以酌情减少或免除罚款。"
            ],
            [
              "",
              "文件裁定（Adjudikasi）：如果不确定一份文件应缴多少印花税，可以向印花税征收官申请裁定，确认文件按正确税额盖印。没有妥善盖印的文件，不能在法庭作为证据。"
            ],
            [
              "",
              "LHDN 说明，裁定的目的是确认文件按正确税额盖印，并被视为已妥善盖印。申请须连同相关文件一起提交。"
            ],
            [
              "来源",
              "内陆税收局 LHDN：《1949 年印花税法令》（截至 2026-01-01 版本）；内陆税收局 LHDN：文件裁定（Adjudikasi Surat Cara）"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "内陆税收局 LHDN：《1949 年印花税法令》（截至 2026-01-01 版本）",
          "url": "https://www.hasil.gov.my/wp-content/uploads/Stamp-Act-Act-378-online-version-as-at-1-January-2026.pdf"
        },
        {
          "label": "联邦宪报：《2026 年财政法令》（Finance Act 2026, Act 890，2026-12-26 御准、2026-12-31 刊宪）",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/3901594_BI/ACT%20890%20-%20FINANCE%20ACT%202026.pdf"
        },
        {
          "label": "内陆税收局 LHDN：印花税自评系统（STSDS）",
          "url": "https://www.hasil.gov.my/en/duti-setem/sistem-taksir-sendiri-duti-setem-stsds/"
        },
        {
          "label": "内陆税收局 LHDN：文件裁定（Adjudikasi Surat Cara）",
          "url": "https://www.hasil.gov.my/duti-setem/adjudikasi-surat-cara/"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-07",
      "title": "永久地契与租赁地契工厂：柔佛租借地到期与续期怎么算？",
      "titleEn": "Freehold vs Leasehold Factories in Johor: Expiry and Lease Renewal Explained",
      "summary": "永久地契（Freehold）和租赁地契（Leasehold）差在哪里、法律怎么规定续期？（《国家土地法典》第 90A 条）、柔佛工业地续期的申请费与补地价（官方记录）。",
      "summaryEn": "Freehold vs Leasehold at a glance; How does lease extension work under NLC s.90A; Johor application fees & premium (official records).",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "永久地契（Freehold）和租赁地契（Leasehold）差在哪里？",
          "items": [
            [
              "",
              "年限: 永久地契（Freehold）：没有届满日期；租赁地契（Leasehold）：固定年限，最长不超过 99 年（常见 60 年或 99 年）"
            ],
            [
              "",
              "到期后果: 永久地契（Freehold）：不适用；租赁地契（Leasehold）：土地归还州政府，不会自动延长"
            ],
            [
              "",
              "银行贷款与转售: 永久地契（Freehold）：不受剩余年限限制；租赁地契（Leasehold）：剩余年限会影响银行贷款成数/年限及转售，每家银行标准不同"
            ],
            [
              "来源",
              "总检察署：《国家土地法典》（National Land Code, Act 828）第 76 及 90A 条"
            ]
          ]
        },
        {
          "heading": "法律怎么规定续期？（《国家土地法典》第 90A 条）",
          "items": [
            [
              "",
              "必须在原期限「届满前」提出申请（第 90A(2) 条）。"
            ],
            [
              "",
              "按 PTG Johor 通告 3/2017，注册业主随时可以申请续期，不必等到快到期。"
            ],
            [
              "",
              "如土地已抵押给银行或有其他登记权益人，须取得对方同意（或由州政府酌情免除）（第 90A(4) 条）。"
            ],
            [
              "",
              "批准或拒绝完全由州政府酌情决定；获批后土地局会发出 Form 5A 通知，业主须在指定期限内缴付补地价及其他费用，逾期未缴批准即失效（第 90A(5)–(6) 条）。"
            ],
            [
              "来源",
              "总检察署：《国家土地法典》（National Land Code, Act 828）第 76 及 90A 条；柔佛土地及矿务局 PTG Johor：2017 年第 3 号通告（租赁期延长申请指南）"
            ]
          ]
        },
        {
          "heading": "柔佛工业地续期的申请费与补地价（官方记录）",
          "items": [
            [
              "",
              "申请费（PTG Johor 通告 3/2017，2017-08-01 起实施）：轻工业 RM800、中工业 RM900、重工业 RM1,000（商业建筑 RM600）。"
            ],
            [
              "",
              "补地价（2018-11-29 柔佛州议会书面答复，引 PTG 通告 1/2012）：商业／工业地若地契已走过少于 15 年，申请至 60 年为市场价值的 30%，申请至 99 年为市场价值的 50%；若已走过超过 15 年，则按剩余年限与申请增加的年数（总计不超过 99 年）结合 30%（60 年）或 50%（99 年）计算（原文件该行公式排版错位，故此处不列具体算式）。"
            ],
            [
              "",
              "重要提醒：上述补地价说明来自 2018 年柔佛州议会答复，之后柔佛州政府是否有调整算法，目前未找到更新的公开官方文件。实际费用与最新算法，请直接向柔佛土地及矿务局（PTG Johor）或相关县土地局确认。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：2017 年第 3 号通告（租赁期延长申请指南）；柔佛州议会：2018 年 11 月 29 日书面答复（问题 B63，补地价计算说明）"
            ]
          ]
        },
        {
          "heading": "柔佛续期怎么申请？要准备哪些文件？",
          "items": [
            [
              "",
              "PTG Johor 2017 年第 3 号通告说明，注册业主可以随时申请延长租赁期，不受剩余年限限制。申请交给县土地局，用通告附录 A 的申请信。"
            ],
            [
              "",
              "申请信上可选择把年限延长至 21、30、60 或 99 年。"
            ],
            [
              "",
              "收到完整申请后，土地局会在登记地契上注明已收到续期申请，再准备报告交给州政府考虑。"
            ],
            [
              "",
              "州政府批准后，业主缴清 Form 5A 通知上的费用，土地局才在地契上注明新的到期日。如果批准后没有在期限内缴付，批准会失效。"
            ],
            [
              "",
              "通告写明，补地价的计算方法继续沿用 PTG Johor 2012 年第 1 号通告。"
            ],
            [
              "",
              "【实用核对清单】申请信须附上（通告附录 A）"
            ],
            [
              "",
              "申请费。"
            ],
            [
              "",
              "利益相关方的同意信。"
            ],
            [
              "",
              "发出地契文件（dokumen hakmilik keluaran）。"
            ],
            [
              "",
              "申请人或公司的身份文件。"
            ],
            [
              "",
              "最新地税收据副本。"
            ],
            [
              "",
              "不过，续期申请必须在原期限届满前提出。"
            ],
            [
              "",
              "批准与否由州政府决定。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：2017 年第 3 号通告（租赁期延长申请指南）；总检察署：《国家土地法典》（National Land Code, Act 828）第 76 及 90A 条"
            ]
          ]
        },
        {
          "heading": "补地价示范：地契已走过少于 15 年",
          "items": [
            [
              "",
              "2018 年柔佛州议会书面答复说明：商业或工业地如果地契已走过少于 15 年，申请延长至 60 年，补地价是市场价值的 30%；申请延长至 99 年，是市场价值的 50%。已走过超过 15 年的算法，原文件该行排版错位，所以这里不列出算式。"
            ],
            [
              "",
              "例子：工业地市场价值 RM2,000,000，已走过少于 15 年（示范数字）"
            ],
            [
              "",
              "申请延长至 60 年：RM2,000,000 × 30%：RM600,000"
            ],
            [
              "",
              "申请延长至 99 年：RM2,000,000 × 50%：RM1,000,000"
            ],
            [
              "",
              "另加申请费（轻工业）：RM800"
            ],
            [
              "",
              "示范数字，市场价值是假设的，不是估价结果。这是 2018 年州议会答复所引的算法，之后是否修订未找到更新的官方文件。申请前请直接向 PTG Johor 确认现行算法和市场价值。"
            ],
            [
              "来源",
              "柔佛州议会：2018 年 11 月 29 日书面答复（问题 B63，补地价计算说明）"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "总检察署：《国家土地法典》（National Land Code, Act 828）第 76 及 90A 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/20201015_828_BI_WJW015175%20National%20Land%20Code%20Act%20828%20%28Pewartaan%29.pdf"
        },
        {
          "label": "柔佛土地及矿务局 PTG Johor：2017 年第 3 号通告（租赁期延长申请指南）",
          "url": "https://ptj.johor.gov.my/wp-content/uploads/2020/10/ptg-2017-Bil3.pdf"
        },
        {
          "label": "柔佛州议会：2018 年 11 月 29 日书面答复（问题 B63，补地价计算说明）",
          "url": "https://dewannegeri.johor.gov.my/wp-content/uploads/2019/08/20181129-SDJB.pdf"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-08",
      "title": "独立厂、半独立厂、排厂和田字厂有什么分别？",
      "titleEn": "Detached, Semi-D, Terrace and Cluster Factories: How to Tell Them Apart",
      "summary": "四种厂房类型怎么分？（市场常见说法）、为什么最准确还是看地契。",
      "summaryEn": "The four factory formats (common market descriptions); Why checking the land title is the most exact way.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "四种厂房类型怎么分？（市场常见说法）",
          "items": [
            [
              "",
              "以下厂房外形说明来自二手资料，属于市场常见说法，不是官方法定定义。"
            ],
            [
              "",
              "独立厂（Detached）: 建筑相连方式（市场常见）：单独一栋，四面不与其他单位共用外墙；选厂时常见考量：院子空间大、私密性高、大型货柜车回转较方便，通常总价最高"
            ],
            [
              "",
              "半独立厂（Semi-D）: 建筑相连方式（市场常见）：两间成对，通常与隔壁共用一面墙，其余三面有空地；选厂时常见考量：成长型中小企业常见折中选择，兼顾装卸空间与预算"
            ],
            [
              "",
              "田字厂 / 集群厂（Cluster）: 建筑相连方式（市场常见）：通常四间成一组（呈「田」字排列），每间有两面与隔壁相连、两面朝外；选厂时常见考量：柔佛新工业园（如 Eco Business Park 等）常见，现代规划、面积介于排厂和半独立厂之间"
            ],
            [
              "",
              "排厂（Terrace / Link）: 建筑相连方式（市场常见）：一排相连，中间单位左右两面与邻居共用墙；选厂时常见考量：入手门槛相对较低，常见于轻工业、组装、工程配套或小型仓储"
            ],
            [
              "来源",
              "Terra Group：马来西亚独立厂、半独立厂与排厂比较（二手资料）"
            ]
          ]
        },
        {
          "heading": "为什么最准确还是看地契？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】看厂时眼睛一看就能分出独立、半独立、排厂或田字厂。不过，不同发展商给项目取的名字有时会让人混淆（例如把连排端头单位叫成半独立，或分层工业园内的独立外观单位）。"
            ],
            [
              "",
              "真正影响银行估价、用途限制和过户的，是地契（Individual Title / Strata Title）上的官方记载——包括土地用途类别（工业）、明示条件（Syarat Nyata）和建筑面积。所以看中厂房后，请务必透过正式土地查询（Carian Rasmi）核对地契原文。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：正式土地查询（Carian Rasmi）；工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "比较四种厂房时，可以逐项核对什么？",
          "items": [
            [
              "",
              "【实务经验，不是官方法定标准】"
            ],
            [
              "",
              "【实务经验，不是官方规定】四种名称没有统一的法定定义，所以比较时不要只看广告名称。下面是看厂和查文件时可以逐项核对的项目，方便把不同厂房放在同一张表上比较。这不是官方分类标准。"
            ],
            [
              "",
              "【实务经验，不是官方规定】建筑相连方式：为什么要核对：分辨独立、半独立、排厂或田字厂，主要看共用墙和朝外的面；在哪里核对：现场外观；名称有疑问时看地契"
            ],
            [
              "",
              "【实务经验，不是官方规定】地契记载：为什么要核对：贷款、估价和买卖合约以地契为准，包括土地用途和明示条件；在哪里核对：正式土地查询（Carian Rasmi）"
            ],
            [
              "",
              "【实务经验，不是官方规定】地契类型：为什么要核对：个别地契和分层地契的管理、维修责任不同；在哪里核对：地契"
            ],
            [
              "",
              "【实务经验，不是官方规定】土地面积与建筑面积：为什么要核对：同样叫半独立厂，院子和可用面积可能差很多；在哪里核对：地契、批准图则"
            ],
            [
              "",
              "【实务经验，不是官方规定】货车进出与装卸空间：为什么要核对：排厂中间单位通常只有正面可以进出；在哪里核对：现场"
            ],
            [
              "",
              "【实务经验，不是官方规定】电力、净高、地面承重：为什么要核对：这些规格往往比厂房类型更直接影响能不能用；在哪里核对：供电资料、批准图则"
            ],
            [
              "",
              "【实务经验，不是官方规定】【实用核对清单】看厂时可以带上的核对清单"
            ],
            [
              "",
              "【实务经验，不是官方规定】广告上的类型名称，和现场外观是否一致。"
            ],
            [
              "",
              "【实务经验，不是官方规定】地契是个别地契还是分层地契。"
            ],
            [
              "",
              "【实务经验，不是官方规定】土地用途是不是工业，明示条件有没有限制行业。"
            ],
            [
              "",
              "【实务经验，不是官方规定】货车从哪一面进出，有没有足够的回转空间。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "广告写半独立厂，就一定是半独立厂吗？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】不一定。按业内实务经验，有些发展商的叫法会让人混淆，例如把连排端头单位叫成半独立。贷款、估价或买卖用途，最准确是看地契怎么写。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "分层工业厂房和个别地契厂房，比较时要注意什么？",
          "items": [
            [
              "",
              "先确认地契类型。分层地契和个别地契在管理和维修责任上不同，不能只按外观判断。请通过正式土地查询核对地契原文。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：正式土地查询（Carian Rasmi）"
            ]
          ]
        },
        {
          "heading": "选厂房类型时，要不要一起看电力和承重？",
          "items": [
            [
              "",
              "【实务经验，不是官方法定标准】要。厂房类型主要说明建筑怎么相连；能不能放你的机器，还要看电力、净高和地面承重。可以参考本网站的工厂规格指南。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Terra Group：马来西亚独立厂、半独立厂与排厂比较（二手资料）",
          "url": "https://terragroup.my/blogs/detached-vs-semi-detached-vs-terrace-factory-selangor"
        },
        {
          "label": "柔佛土地及矿务局 PTG Johor：正式土地查询（Carian Rasmi）",
          "url": "https://ptj.johor.gov.my/pendaftaran/salinan-sah-carian-rasmi/"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/factory-types-detached-semi-d-terrace-cluster/"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-09",
      "title": "新加坡企业到柔佛设厂：买厂、租厂、开公司与 JS-SEZ 注意事项",
      "titleEn": "Singapore Companies Setting Up a Factory in Johor: Buying, Renting and JS-SEZ",
      "summary": "新加坡企业先租厂设厂、JS-SEZ 与新加坡官方支援、在马来西亚开 Sdn Bhd，对董事有什么要求、新加坡企业家来柔佛设厂，选厂时要注意什么。",
      "summaryEn": "Singapore companies renting a factory first; JS-SEZ and official Singapore support; What director is required to set up a Malaysian Sdn Bhd; What Singapore business owners should consider when choosing a factory.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "新加坡企业先租厂设厂",
          "items": [
            [
              "",
              "新加坡的外资公司先租厂：3 年或以下的短期租约（Tenancy）免登记，不需要申请第 433B 条州政府批准，也没有最低租金门槛；超过 3 年的长期租赁（Lease）须登记，并适用 4% 批准费。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：外国利益购买产业规定；柔佛土地及矿务局 PTG Johor：2025 年第 3 号通告（外资 4% 批准费）；联邦宪报：《2026 年财政法令》（Act 890）第 16 条"
            ]
          ]
        },
        {
          "heading": "JS-SEZ 与新加坡官方支援",
          "items": [
            [
              "",
              "新加坡与马来西亚政府于 2025 年 1 月 6 日签署柔佛—新加坡经济特区（JS-SEZ）协议，涵盖超过 3,500 平方公里、9 个旗舰区和 11 个重点行业（包括制造业和物流业）。"
            ],
            [
              "",
              "新加坡于 2025 年 4 月成立 JS-SEZ 项目办公室（JS-SEZ Project Office），集合新加坡能源、贸易与工业部（METI）、经济发展局（EDB）和企业发展局（Enterprise Singapore），为赴柔佛发展的新加坡企业提供协调支援。"
            ],
            [
              "来源",
              "新加坡经济发展局 EDB：柔佛—新加坡经济特区（JS-SEZ）与项目办公室"
            ]
          ]
        },
        {
          "heading": "在马来西亚开 Sdn Bhd，对董事有什么要求？",
          "items": [
            [
              "",
              "在马来西亚开 Sdn Bhd：《2016 年公司法》第 196 条规定至少须有 1 名通常居住在马来西亚的董事。"
            ],
            [
              "来源",
              "马来西亚公司委员会 SSM：《2016 年公司法》第 196 条（常住董事）"
            ]
          ]
        },
        {
          "heading": "新加坡企业家来柔佛设厂，选厂时要注意什么？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】新加坡企业家来柔佛看厂时，最容易忽略的是「行业分区」——同样是工业园，轻工业园（Light Industry）和中工业园（Medium Industry）能批准的生产活动、排污和噪音标准完全不同。"
            ],
            [
              "",
              "【实务经验，不是官方规定】所以第一步应先了解企业家的商业模式和生产流程，帮大家确认属于轻工业、中工业还是重工业，再结合电力需求、与关卡的距离和预算，给出针对性的工业区和厂房建议。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "新加坡公司可以在柔佛买厂吗？可以用全外资的马来西亚 Sdn Bhd 买厂吗？",
          "items": [
            [
              "",
              "可以，但所购买的柔佛工业产业，买卖价格必须达到 RM1,000,000 或以上。RM1,000,000 是外国买家（包括新加坡公司）在柔佛购买工业产业的最低产业价格门槛，不是对外资投入金额的要求。此外，须申请 PTG Johor 的 433B 州政府批准（批准费 4% + RM2,000/地契）。另外，从 2027 年 1 月 1 日起，按已刊宪的《2026 年财政法令》（Act 890），外资控股的马来西亚 Sdn Bhd 在印花税法下也视为外国公司，购买工厂的过户印花税统一为 4%。"
            ],
            [
              "来源",
              "柔佛土地及矿务局 PTG Johor：外国利益购买产业规定；联邦宪报：《2026 年财政法令》（Act 890）第 16 条"
            ]
          ]
        },
        {
          "heading": "在马来西亚营业：本地 Sdn Bhd，还是外国公司分支？",
          "items": [
            [
              "",
              "SSM 的外国公司注册指南说明，在外国注册的公司可以透过两种方式在马来西亚营业：成为按《2016 年公司法》第 14 条注册的本地公司的股东，或者按第 562 条注册为外国公司。"
            ],
            [
              "",
              "性质：本地 Sdn Bhd（第 14 条）：在马来西亚另行注册的公司，外国公司可以是股东；外国公司注册（第 562 条）：外国公司本身在马来西亚登记营业"
            ],
            [
              "",
              "董事：本地 Sdn Bhd（第 14 条）：至少 1 名通常居住在马来西亚的董事；外国公司注册（第 562 条）：由注册代理人处理注册申请"
            ],
            [
              "",
              "注册费：本地 Sdn Bhd（第 14 条）：按本地公司注册程序办理；外国公司注册（第 562 条）：有股本：RM5,000 至 RM70,000；没有股本：RM70,000。名称保留费 RM50"
            ],
            [
              "",
              "之后：本地 Sdn Bhd（第 14 条）：营业前仍须取得相关部门的执照或批准；外国公司注册（第 562 条）：注册通知发出后，营业前仍须取得相关部门的执照或批准"
            ],
            [
              "",
              "资料来源：SSM 外国公司注册指南；常住董事规定见《2016 年公司法》第 196 条。"
            ],
            [
              "来源",
              "马来西亚公司委员会 SSM：外国公司注册指南（第 562 条）；马来西亚公司委员会 SSM：《2016 年公司法》第 196 条（常住董事）"
            ]
          ]
        },
        {
          "heading": "外资可以持有马来西亚制造公司 100% 股权吗？",
          "items": [
            [
              "",
              "MIDA 说明，从 2003 年 6 月起，外国投资者可以在新的制造业项目，以及现有公司的扩充或多元化项目中持有 100% 股权，不论出口比例，也不排除任何产品或活动。2003 年 6 月 17 日之前已附加的股权和出口条件继续保留，但公司可以申请取消，按个案审批。"
            ],
            [
              "",
              "持股比例和买地批准是两件事。即使可以 100% 持股，外资或外资控股公司在柔佛买工业产业，仍须按州政府规定申请批准。从 2027 年 1 月 1 日起，外资持股 50% 或以上的马来西亚公司，印花税上也视为外国公司。"
            ],
            [
              "来源",
              "MIDA：制造业股权政策；柔佛土地及矿务局 PTG Johor：外国利益购买产业规定；联邦宪报：《2026 年财政法令》（Act 890）第 16 条"
            ]
          ]
        },
        {
          "heading": "新加坡公司一定要在马来西亚开 Sdn Bhd 吗？",
          "items": [
            [
              "",
              "不一定。SSM 说明，外国公司可以成为本地公司的股东，也可以按第 562 条注册为外国公司。选哪一种涉及税务和法律责任，建议咨询公司秘书和会计师。"
            ],
            [
              "来源",
              "马来西亚公司委员会 SSM：外国公司注册指南（第 562 条）"
            ]
          ]
        },
        {
          "heading": "注册外国公司分支，注册费是多少？",
          "items": [
            [
              "",
              "按 SSM 指南：有股本的外国公司，注册费 RM5,000 至 RM70,000；没有股本的，RM70,000。名称保留费 RM50。"
            ],
            [
              "来源",
              "马来西亚公司委员会 SSM：外国公司注册指南（第 562 条）"
            ]
          ]
        },
        {
          "heading": "制造业外资持股有没有上限？",
          "items": [
            [
              "",
              "MIDA 说明，从 2003 年 6 月起，新的制造业项目以及扩充或多元化项目，外资可以持有 100% 股权。个别执照或批准仍可能有特定条件。"
            ],
            [
              "来源",
              "MIDA：制造业股权政策"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "柔佛土地及矿务局 PTG Johor：外国利益购买产业规定",
          "url": "https://ptj.johor.gov.my/pendaftaran/perolehan-hartanah-oleh-kepentingan-asing/"
        },
        {
          "label": "柔佛土地及矿务局 PTG Johor：2025 年第 3 号通告（外资 4% 批准费）",
          "url": "https://ptj.johor.gov.my/wp-content/uploads/2025/09/pekeliling-PTG-Bil-3-Tahun-2025-.pdf"
        },
        {
          "label": "联邦宪报：《2026 年财政法令》（Act 890）第 16 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/3901594_BI/ACT%20890%20-%20FINANCE%20ACT%202026.pdf"
        },
        {
          "label": "新加坡经济发展局 EDB：柔佛—新加坡经济特区（JS-SEZ）与项目办公室",
          "url": "https://www.edb.gov.sg/en/johor-singapore-special-economic-zone.html"
        },
        {
          "label": "马来西亚公司委员会 SSM：《2016 年公司法》第 196 条（常住董事）",
          "url": "https://www.ssm.com.my/Pages/Legal_Framework/Document/Companies%20Act%202016_as%20at%2031%20January%202025.pdf#page=106"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/singapore-companies-setup-factory-johor/"
        },
        {
          "label": "马来西亚公司委员会 SSM：外国公司注册指南（第 562 条）",
          "url": "https://www.ssm.com.my/bm/Pages/Legal_Framework/GUIDELINES/7.0-PENDAFTARAN-SYARIKAT-ASING.pdf"
        },
        {
          "label": "MIDA：制造业股权政策",
          "url": "https://www.mida.gov.my/setting-up-content/equity-policy-protect-foreign-investment/"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-10",
      "title": "看厂必看规格：地面承重、净高、卷闸门与货柜车进出",
      "titleEn": "Factory Specifications Checklist: Floor Loading, Clear Height, Roller Shutters and Lorry Access",
      "summary": "地面承重（Floor Loading）怎么查、净高、卷闸门与大门口动线、如果厂内要装天车（行车）或压力设备。",
      "summaryEn": "How to verify floor loading; Clear height, roller shutters and main gate access; If installing overhead cranes or regulated machinery.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "地面承重（Floor Loading）怎么查？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】看厂时地面承重不是靠肉眼猜，主要是看文件：向业主索取工厂的批准建筑图则（Building Plans）或结构图，上面会标明设计承重。广告上写的承重数字不足以作准；如果准备放冲压机、注塑机、重型 CNC 或高层货架，一定要请结构工程师按机器点荷载和基础情况复核。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "净高、卷闸门与大门口动线",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】卷闸门净开口（看厂重点）：一定要量清楚卷闸门升到顶后的实际净高度和宽度，确认大型机器、高柜或带托盘叉车能顺利进出。"
            ],
            [
              "",
              "【实务经验，不是官方规定】大门口与转弯空间（看厂重点）：看工业园入口、道路宽度、厂房大门口宽度以及厂前空地，判断 20 尺或 40 尺货柜车、罗厘进出和倒车卸货方不方便。如果工厂有夜班装卸，也要先问清楚工业园管理方和地方政府对夜间货柜进出的限制。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "如果厂内要装天车（行车）或压力设备",
          "items": [
            [
              "",
              "若厂房需要安装行车（Overhead Crane）、货梯、蒸汽锅炉或压力容器，除建筑结构承重外，还须遵守职业安全与健康局（DOSH / JKKP）的合格证书（CF / PMA / PMT）登记与检验规定（一般自检查日起有效 15 个月，部分小型起重机例外）。"
            ],
            [
              "来源",
              "职业安全与健康局 DOSH：2024 年须持合格证书机械规例"
            ]
          ]
        },
        {
          "heading": "看厂规格核对表",
          "items": [
            [
              "",
              "【实务经验，不是官方法定标准】"
            ],
            [
              "",
              "【实务经验，不是官方规定】下面把看厂时要核对的规格放在一张表里。马来西亚没有统一的官方厂房地面承重或净高标准数字，所以表里不列「合格数字」，只列要核对什么、向谁要文件。"
            ],
            [
              "",
              "【实务经验，不是官方规定】地面承重：要核对什么：批准图则上写明的设计承重；重型机器还要看点荷载；文件或现场：批准建筑图则或结构图；必要时请结构工程师"
            ],
            [
              "",
              "【实务经验，不是官方规定】净高：要核对什么：梁底、行车轨道、消防管道和风管下方的最低点；文件或现场：现场实测"
            ],
            [
              "",
              "【实务经验，不是官方规定】卷闸门：要核对什么：升到顶后的净高度和宽度；文件或现场：现场实测"
            ],
            [
              "",
              "【实务经验，不是官方规定】货车与货柜车进出：要核对什么：门口宽度、厂前空地、转弯和倒车空间；文件或现场：现场，以及工业园道路"
            ],
            [
              "",
              "【实务经验，不是官方规定】电力：要核对什么：现有供电安培数是否够用；文件或现场：供电资料；见电力指南"
            ],
            [
              "",
              "【实务经验，不是官方规定】天车、货梯、锅炉：要核对什么：是否须向 DOSH 登记并持有合格证书；文件或现场：DOSH 文件"
            ],
            [
              "",
              "【实务经验，不是官方规定】【实用核对清单】签约或签长约前"
            ],
            [
              "",
              "【实务经验，不是官方规定】向业主索取批准建筑图则，核对地面承重。"
            ],
            [
              "",
              "【实务经验，不是官方规定】沿搬运路线量净高，不要只量屋脊。"
            ],
            [
              "",
              "【实务经验，不是官方规定】量卷闸门净开口，并实际看货车怎么进出。"
            ],
            [
              "",
              "【实务经验，不是官方规定】如果设备很重而图则找不到，考虑请结构工程师评估。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "广告写的地面承重可以直接相信吗？",
          "items": [
            [
              "",
              "【实务经验，不是官方规定】不宜直接当作准。按业内实务经验，地面承重主要看批准建筑图则上写明的设计承重。准备放重型设备前，应再由结构工程师核对。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "净高要量哪里？",
          "items": [
            [
              "",
              "【实务经验，不是官方法定标准】量搬运和安装路线上最矮的位置，包括钢梁底部、行车轨道、消防喷淋管道和风管下方，而不是屋脊最高点。"
            ],
            [
              "来源",
              "工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "厂内装天车，只看地面承重够吗？",
          "items": [
            [
              "",
              "不够。除了结构承重，行车、货梯、锅炉或压力容器还须遵守 DOSH 的合格证书登记与检验规定。"
            ],
            [
              "来源",
              "职业安全与健康局 DOSH：2024 年须持合格证书机械规例"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/factory-specs-floor-loading-height-loading-bay/"
        },
        {
          "label": "职业安全与健康局 DOSH：2024 年须持合格证书机械规例",
          "url": "https://dosh.gov.my/wp-content/uploads/2025/01/Peraturan%E2%80%93Peraturan-Keselamatan-dan-Kesihatan-Pekerjaan-Loji-Yang-Menghendaki-Perakuan-Kelayakan-2024.pdf"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-11",
      "title": "仓库和工厂有什么分别？保税仓库（持牌仓库）与 LMW 说明",
      "titleEn": "Warehouse vs Factory in Malaysia: Licensed Bonded Warehouses and LMW Explained",
      "summary": "仓库和工厂有什么分别、什么是保税仓库（持牌仓库，Licensed Warehouse）、LMW（持牌制造仓库）与自由工业区（FIZ）有什么分别、普通租来的仓库可以直接当作保税仓用吗。",
      "summaryEn": "Key differences between a warehouse and a factory; What is a Licensed Warehouse (bonded warehouse); LMW vs Free Industrial Zone (FIZ); Can an ordinary rented warehouse be used immediately as a bonded warehouse.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "仓库和工厂有什么分别？",
          "items": [
            [
              "",
              "业务定义：《1975 年工业协调法令》把「制造活动」定义为制造、改装、混合、装饰、加工或装配零件等，但不包括一般零售或批发贸易涉及的活动。纯仓储不属制造，不必办 MIDA 制造业执照。"
            ],
            [
              "",
              "消防证书门槛不同：按《指定场所令》，工厂为 2,000 平方米或以上（装有洒水系统）或危险工序；而「储存及一般用途」门槛较低，为 1,000 平方米或以上（或 7,000 立方米或以上，装有洒水系统）。"
            ],
            [
              "",
              "【实务经验，不是官方规定】选址重点不同：找工厂的企业家往往先看电力安培数、行业分区和机器排布；而找仓库的企业家更看重交通方便（靠近大道与港口）、靠近上下游客户或供应商，以及方便报关运回新加坡。"
            ],
            [
              "来源",
              "MIDA：制造业执照申请指南（制造活动定义）；总检察署：《1998 年消防服务（指定场所）令》；工厂网站指南（实务经验来源）"
            ]
          ]
        },
        {
          "heading": "什么是保税仓库（持牌仓库，Licensed Warehouse）？",
          "items": [
            [
              "",
              "根据马来西亚皇家关税局（JKDM），持牌仓库（Gudang Berlesen, GB）是依《1967 年关税法令》第 65 条发出的执照，用来存放须缴关税/税务的货物。货物存放在持牌仓库期间暂缓缴税，直到取出供本地销售或再出口时才按规定处理。"
            ],
            [
              "",
              "公共持牌仓库（GBA）: 主要申请条件（关税局官方网页）：限 SSM 注册 Bhd 或 Sdn Bhd；至少 30% 土著股权及 30% 土著董事/管理层；实收资本最低 RM100 万（关键货物）或 RM25 万（非关键）；最低面积 50,000 平方尺（关键）或 20,000 平方尺（非关键）"
            ],
            [
              "",
              "私人持牌仓库（GBP）: 主要申请条件（关税局官方网页）：SSM/PBT 注册公司；只可存放持牌人自己拥有的获批货物；实收资本最低 RM15 万（关键/混合）或 RM10 万（非关键）"
            ],
            [
              "",
              "PEKEMA 持牌仓库 / 港口及机场公共持牌仓库: 主要申请条件（关税局官方网页）：分别限 PEKEMA 会员（MITI 批准 AP）或港口/机场营运方申请"
            ],
            [
              "",
              "建筑基本条件：持牌仓库必须具备 CFO / CCC 或地方政府批准、单一主出入口、海关可访问的 CCTV、24 小时警报系统、电子库存系统及银行担保；私人执照费 RM2,400/年。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：持牌仓库（Licensed Warehouse）简介；马来西亚皇家关税局 JKDM：持牌仓库执照申请条件与要求"
            ]
          ]
        },
        {
          "heading": "LMW（持牌制造仓库）与自由工业区（FIZ）有什么分别？",
          "items": [
            [
              "",
              "LMW（Licensed Manufacturing Warehouse，马来文 GPB）：依据《1967 年关税法令》第 65A 条发给以出口为导向的制造公司，让企业在普通工业区也能享有类似保税的关税便利，开展制造和获准活动。"
            ],
            [
              "",
              "自由工业区（FIZ / Free Zone）：把工厂直接设在政府宪报公布的自由区内（例如港口自由区），进出货物按自由区法令管理。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：持牌制造仓库（LMW / GPB）简介；马来西亚皇家关税局 JKDM：自由区（Free Zone）规定"
            ]
          ]
        },
        {
          "heading": "普通租来的仓库可以直接当作保税仓用吗？",
          "items": [
            [
              "",
              "不行。必须先向关税局申请并获发第 65 条持牌仓库执照，且厂房须满足 CFO/CCC、单一主出入口、CCTV、警报、围栏、电子库存和银行担保等全套条件。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：持牌仓库执照申请条件与要求"
            ]
          ]
        },
        {
          "heading": "LMW 可以豁免哪些进口税和销售税？",
          "items": [
            [
              "",
              "直接用于制造的原料、组件、配件和包装材料：关税局说明：可获进口税豁免，并且不征收销售税。申请交给州关税局局长或关税部门总监"
            ],
            [
              "",
              "从持牌仓库、自由区或其他 LMW 购买：关税局说明：上述原料等也可以从这些地方购买"
            ],
            [
              "",
              "洁净室设备和直接用于制造的辅助工具：关税局说明：可以考虑给予进口税豁免，并且不征收销售税"
            ],
            [
              "",
              "机器、设备和零件：关税局说明：关税局页面目前注明「正在更新」，这里不列具体条件"
            ],
            [
              "",
              "资料来源：马来西亚皇家关税局 LMW「进口税与销售税」页面（2026 年 2 月 23 日更新）。进口申报须使用 LMW 进口交易代码。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：LMW 进口税与销售税"
            ]
          ]
        },
        {
          "heading": "LMW 持牌公司要定期提交什么？",
          "items": [
            [
              "",
              "附录 H：分包工作月报：期限：下个月 28 日或之前"
            ],
            [
              "",
              "附录 M1：原料／组件月报：期限：下个月 28 日或之前"
            ],
            [
              "",
              "附录 M2：成品月报：期限：下个月 28 日或之前"
            ],
            [
              "",
              "附录 M3：IPC／RDC 活动月报：期限：下个月 28 日或之前"
            ],
            [
              "",
              "附录 M4：年报，附独立审计的年度财务报告：期限：下一年 1 月 31 日之前"
            ],
            [
              "",
              "董事变更、清盘决议等：期限：14 天内书面通知负责监管的关税官员"
            ],
            [
              "",
              "建筑结构、已批准图则、成品清单或业务模式改变：期限：须向负责监管的关税官员报告"
            ],
            [
              "",
              "资料来源：关税局「LMW 持牌公司的责任」页面。火灾、失窃等影响免税货物的事故，须立即通知。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：LMW 持牌公司的责任"
            ]
          ]
        },
        {
          "heading": "LMW 进口的原料，销售税也免吗？",
          "items": [
            [
              "",
              "关税局说明，直接用于制造的原料、组件、配件和包装材料，可获进口税豁免，并且不征收销售税。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：LMW 进口税与销售税"
            ]
          ]
        },
        {
          "heading": "LMW 的月报最迟什么时候交？",
          "items": [
            [
              "",
              "附录 H、M1、M2 和 M3 须在下个月 28 日或之前提交。年报 M4 须在下一年 1 月 31 日之前提交，并附上经审计的年度财务报告。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：LMW 持牌公司的责任"
            ]
          ]
        },
        {
          "heading": "LMW 工厂要改建，需要通知关税局吗？",
          "items": [
            [
              "",
              "要。关税局列出须报告的改变，包括建筑结构、已批准图则、成品清单，以及不寻常的业务模式。未经批准的改变，可能被采取行动。"
            ],
            [
              "来源",
              "马来西亚皇家关税局 JKDM：LMW 持牌公司的责任"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "MIDA：制造业执照申请指南（制造活动定义）",
          "url": "https://www.mida.gov.my/wp-content/uploads/2024/06/GD_ML_06062024.pdf"
        },
        {
          "label": "总检察署：《1998 年消防服务（指定场所）令》",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/1695099_BI/P.U.%20%28A%29%20276.1998-MUKTAMAD%20reprint%20as%20at%201.4.2023.pdf.pdf"
        },
        {
          "label": "工厂网站指南（实务经验来源）",
          "url": "https://ctchong-industrial.com/guides/warehouse-vs-factory-bonded-lmw-malaysia/"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：持牌仓库（Licensed Warehouse）简介",
          "url": "https://www.customs.gov.my/en/business/facilitation/licensed-warehouse/introduction"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：持牌仓库执照申请条件与要求",
          "url": "https://www.customs.gov.my/en/business/facilitation/licensed-warehouse/licensing"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：持牌制造仓库（LMW / GPB）简介",
          "url": "https://www.customs.gov.my/en/business/facilitation/license-manufacturing-warehouse-lmw/introduction"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：自由区（Free Zone）规定",
          "url": "https://www.customs.gov.my/en/procedure/customs/free-zone"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：LMW 进口税与销售税",
          "url": "https://www.customs.gov.my/en/business/facilitation/license-manufacturing-warehouse-lmw/import-duty-and-sales-tax"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：LMW 持牌公司的责任",
          "url": "https://www.customs.gov.my/en/business/facilitation/license-manufacturing-warehouse-lmw/responsibilities-of-lmw"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-12",
      "title": "工厂装修和扩建要不要批准？地方政府、消防与电力法定规定",
      "titleEn": "Factory Renovation and Extension Approvals in Johor: Council, Bomba and TNB Rules",
      "summary": "建筑与内部结构改建：《1974 年街道、排水及建筑法令》（Act 133）、消防与电力改动的法定要求、租客拿了业主书面同意，就能直接加建夹层或雨棚吗。",
      "summaryEn": "Building & structural works: Street, Drainage and Building Act 1974 (Act 133); Statutory fire and electrical approval rules; If the landlord gives written consent, can the tenant build a mezzanine or awning right away.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "建筑与内部结构改建：《1974 年街道、排水及建筑法令》（Act 133）",
          "items": [
            [
              "",
              "按《1974 年街道、排水及建筑法令》（Act 133）第 70 及 79 条，没有地方政府（PBT）事先书面批准，不得建造、改建建筑，也不得在厂内加建隔间、夹层、阁楼、屋顶或天花板等结构。"
            ],
            [
              "",
              "业主书面同意装修，不等于政府已经批准。而且第 70(17) 条推定土地上的建筑是土地业主所建，除非能证明不是。"
            ],
            [
              "",
              "未经事先书面批准建造或改建建筑（第 70(11) 条）: 法定后果：定罪后罚款最高 RM25,000；法庭可下令修改或拆除"
            ],
            [
              "",
              "未经批准改变建筑用途（第 70(12) 条）: 法定后果：罚款最高 RM25,000；收到停用通知后继续违规，每天另罚最高 RM500"
            ],
            [
              "",
              "不按批准图施工或违规建造（第 70(13) 条）: 法定后果：罚款最高 RM50,000，或监禁最高 3 年，或两者兼施；持续违规每天另罚 RM1,000"
            ],
            [
              "",
              "尚未被起诉前事后补交图则（第 70(14) 条）: 法定后果：须缴付规定费用的 5 倍至 20 倍（且不保证一定获批）"
            ],
            [
              "",
              "未经事先书面批准加建隔间、夹层、阁楼、屋顶或天花板（第 79 条）: 法定后果：属违法，地方政府可要求拆除并采取执法行动"
            ],
            [
              "",
              "此外，第 72 条允许地方政府通知业主拆除违建；新山市政厅（MBJB）营业执照清单也要求有改建或雨棚者须附建筑部门批准或雨棚准证。"
            ],
            [
              "来源",
              "总检察署：《1974 年街道、排水及建筑法令》（Act 133）第 70、72 及 79 条；新山市政厅 MBJB：营业场所执照清单（改建与雨棚批准）"
            ]
          ]
        },
        {
          "heading": "消防与电力改动的法定要求",
          "items": [
            [
              "",
              "消防局通知（Bomba）：按《1988 年消防法令》第 32(2) 条，持有消防证书的指定场所如打算进行重大改动，使用人须在动工前通知消防局。"
            ],
            [
              "",
              "电力扩建或更改：按《1990 年供电法令》第 22 条，扩建或更改电力装置须通知能源委员会并事先取得批准（获豁免情况除外）；按《1994 年电力规章》第 11 及 75(1) 条，布线、重新布线或扩展线路须事先取得供电方书面批准，并由注册电力承包商施工。"
            ],
            [
              "来源",
              "总检察署：《1988 年消防法令》（Act 341）第 32(2) 条；总检察署：《1990 年供电法令》（Act 447）第 22 条；能源委员会 ST：《1994 年电力规章》第 11 及 75(1) 条"
            ]
          ]
        },
        {
          "heading": "租客拿了业主书面同意，就能直接加建夹层或雨棚吗？",
          "items": [
            [
              "",
              "不能。业主同意只代表不违反租约，不代表政府批准。按 Act 133 第 70 及 79 条，仍须通过合格建筑师或工程师向地方政府提交图则并取得事先书面批准。"
            ],
            [
              "来源",
              "总检察署：《1974 年街道、排水及建筑法令》（Act 133）第 70、72 及 79 条"
            ]
          ]
        },
        {
          "heading": "规划批准：《1976 年城乡规划法令》（Act 172）",
          "items": [
            [
              "",
              "除了建筑批准，发展工程还涉及规划批准。Act 172 第 19(1) 条规定，除地方政府外，任何人未取得规划批准，不得开始、进行或实施发展。法令所指的发展包括建筑工程，以及土地或建筑物用途的实质改变。"
            ],
            [
              "",
              "第 19(2) 条有一项例外：只影响建筑物内部的维修、改善或其他改建，如果不改变用途、不实质影响外观、不增加高度或楼面面积、不影响排水、卫生设施或结构稳固，也不违反地方规划，就不需要规划批准。夹层、扩建或改变用途通常不符合这项例外。"
            ],
            [
              "",
              "第 26(1) 条规定，未经规划批准进行发展，定罪后罚款最高 RM500,000，或监禁最高 2 年，或两者兼施；持续违法的，首次定罪后每天可另罚最高 RM5,000。除非能证明相反，土地业主会被推定允许了该违法行为。"
            ],
            [
              "来源",
              "总检察署：《1976 年城乡规划法令》（Act 172）第 19 及 26 条"
            ]
          ]
        },
        {
          "heading": "动工前核对清单",
          "items": [
            [
              "",
              "【实用核对清单】加建夹层、雨棚、扩建或改用途之前"
            ],
            [
              "",
              "确认工程是否只在室内，而且不增加楼面面积、不改变用途、不影响结构。"
            ],
            [
              "",
              "通过合格建筑师或工程师，向地方政府提交图则，取得事先书面批准。"
            ],
            [
              "",
              "如果是持有消防证书的指定场所，重大改动须在动工前通知消防局。"
            ],
            [
              "",
              "电力扩建或重新布线，须事先取得批准，并由注册电力承包商施工。"
            ],
            [
              "",
              "如果是租客，业主书面同意不能代替政府批准。"
            ],
            [
              "",
              "如果厂房是 LMW，建筑结构或已批准图则的改变，还须向负责监管的关税官员报告。"
            ],
            [
              "来源",
              "总检察署：《1976 年城乡规划法令》（Act 172）第 19 及 26 条；总检察署：《1974 年街道、排水及建筑法令》（Act 133）第 70、72 及 79 条；总检察署：《1988 年消防法令》（Act 341）第 32(2) 条；能源委员会 ST：《1994 年电力规章》第 11 及 75(1) 条；马来西亚皇家关税局 JKDM：LMW 持牌公司的责任"
            ]
          ]
        },
        {
          "heading": "只在厂房里面改，也要规划批准吗？",
          "items": [
            [
              "",
              "要看工程内容。Act 172 第 19(2) 条只豁免符合条件的室内维修或改建：不改变用途、不实质影响外观、不增加高度或楼面面积、不影响排水、卫生或结构，也不违反地方规划。加建夹层会增加楼面面积，通常不在这项例外之内。"
            ],
            [
              "来源",
              "总检察署：《1976 年城乡规划法令》（Act 172）第 19 及 26 条"
            ]
          ]
        },
        {
          "heading": "没有规划批准就动工，罚款是多少？",
          "items": [
            [
              "",
              "按 Act 172 第 26(1) 条，定罪后罚款最高 RM500,000，或监禁最高 2 年，或两者兼施；持续违法每天可另罚最高 RM5,000。"
            ],
            [
              "来源",
              "总检察署：《1976 年城乡规划法令》（Act 172）第 19 及 26 条"
            ]
          ]
        },
        {
          "heading": "租客违规加建，业主会不会受影响？",
          "items": [
            [
              "",
              "有可能。Act 172 第 26(2) 条规定，除非能证明相反，土地业主会被推定允许了该违法行为。Act 133 第 70(17) 条也推定土地上的建筑是土地业主所建。租客动工前，业主宜确认已取得批准。"
            ],
            [
              "来源",
              "总检察署：《1976 年城乡规划法令》（Act 172）第 19 及 26 条；总检察署：《1974 年街道、排水及建筑法令》（Act 133）第 70、72 及 79 条"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "总检察署：《1974 年街道、排水及建筑法令》（Act 133）第 70、72 及 79 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/LOM/EN/Act%20133.pdf"
        },
        {
          "label": "新山市政厅 MBJB：营业场所执照清单（改建与雨棚批准）",
          "url": "https://www.mbjb.gov.my/sites/default/files/2022-06/senarai_semak.pdf"
        },
        {
          "label": "总检察署：《1988 年消防法令》（Act 341）第 32(2) 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/1695102_BI/Act%20341-reprint%20(1.4.2023).pdf"
        },
        {
          "label": "总检察署：《1990 年供电法令》（Act 447）第 22 条",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/1802865_BI/WJW23%EF%80%A21149%20Act%20447.pdf"
        },
        {
          "label": "能源委员会 ST：《1994 年电力规章》第 11 及 75(1) 条",
          "url": "https://www.st.gov.my/sites/default/files/2026-02/Electricity-Regulations-1994.pdf"
        },
        {
          "label": "总检察署：《1976 年城乡规划法令》（Act 172）第 19 及 26 条",
          "url": "https://lom.agc.gov.my/act-detail.php?act=172"
        },
        {
          "label": "马来西亚皇家关税局 JKDM：LMW 持牌公司的责任",
          "url": "https://www.customs.gov.my/en/business/facilitation/license-manufacturing-warehouse-lmw/responsibilities-of-lmw"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-13",
      "title": "柔佛私人禁令及相关土地登记费",
      "titleEn": "Johor Private Caveat and Related Land Registration Fees",
      "summary": "柔佛登记和撤回私人禁令要多少钱。",
      "summaryEn": "What are the Johor fees for registering and withdrawing a private caveat.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "柔佛登记和撤回私人禁令要多少钱？",
          "items": [
            [
              "",
              "2026 年 4 月 1 日起，柔佛登记私人禁令收费 RM500，自行撤回私人禁令收费 RM120。"
            ],
            [
              "来源",
              "柔佛土地与矿产局 PTG Johor：登记收费资料（Kaedah-Kaedah Tanah Johor (No. 1) (Pindaan) 2026，2026 年 4 月 1 日起生效）"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "柔佛土地与矿产局 PTG Johor：登记收费资料（Kaedah-Kaedah Tanah Johor (No. 1) (Pindaan) 2026，2026 年 4 月 1 日起生效）",
          "url": "https://ptj.johor.gov.my/pendaftaran/maklumat-bayaran/"
        }
      ]
    },
    {
      "id": "factory-guide-20270102-14",
      "title": "《2026 年财政法令》（Finance Act 2026，Act 890）",
      "titleEn": "Finance Act 2026 (Act 890)",
      "summary": "Act 890 改了什么？外国公司新定义、2027 年 7 月 1 日起印花税新第一附表及修正申报。",
      "summaryEn": "What did Act 890 change? New definition of foreign company; New stamp duty First Schedule from 1 July 2027 and amendments to returns.",
      "intro": "标为「实务经验」的内容属于业内实务经验，不是官方规定或保证。标为「二手资料」的内容来自第三方资料。实际规定以相关部门、银行或律师为准。",
      "sections": [
        {
          "heading": "Act 890 改了什么？外国公司新定义",
          "items": [
            [
              "",
              "《2026 年财政法令》（Finance Act 2026，Act 890）于 2026 年 12 月 26 日获御准，2026 年 12 月 31 日刊宪，是已刊宪的法令。"
            ],
            [
              "",
              "从 2027 年 1 月 1 日起，新的「外国公司」定义已生效（第 15(1)、16 条）。在印花税法下，「外国公司」包括："
            ],
            [
              "",
              "《2016 年公司法》所定义的外国公司；"
            ],
            [
              "",
              "在马来西亚依《2016 年公司法》注册的公司，只要符合以下任何一项：非公民或外国公司（或两者）直接或间接持有 50% 或以上已发行股本；直接或间接行使 50% 或以上表决权股份；或直接或间接控制公司事务、管理或董事局组成。"
            ],
            [
              "",
              "刚好 50% 也包括在内。符合上述定义的公司购买工厂、仓库或工业地，过户印花税统一为 4%；例如 RM3,000,000 为 RM120,000。外国人购买住宅的 8% 税率不适用于工厂。"
            ],
            [
              "来源",
              "Finance Act 2026 (Act 890)；LHDN Stamp Act 1949"
            ]
          ]
        },
        {
          "heading": "2027 年 7 月 1 日起印花税新第一附表及修正申报",
          "items": [
            [
              "",
              "Act 890 第 15(2) 及 24–25 条：2027 年 7 月 1 日起，新的第一附表取代旧附表，第三附表删除。新附表直接按百分比计算，取消向上进位，并列出每类文件由谁缴税；过户文件的印花税由受让人缴付。"
            ],
            [
              "",
              "Act 890 第 23 条新增《印花税法令》第 35C 条，自 2027 年 1 月 1 日起生效：已提交的印花税申报可以用电子方式修正。不影响应缴税款的文件描述或详情，可在提交后随时修正；影响应缴税款的事实，须在提交申报后 30 天内修正，而且只能在核定税款尚未缴付时修正。每份文件只能修正一次，并须获印花税局批准。不影响应缴税款的修正不会改变原本的打印期限。"
            ],
            [
              "来源",
              "Finance Act 2026 (Act 890)"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "Finance Act 2026 (Act 890)",
          "url": "https://lom.agc.gov.my/ilims/upload/portal/akta/outputaktap/3901594_BI/ACT%20890%20-%20FINANCE%20ACT%202026.pdf"
        },
        {
          "label": "LHDN Stamp Act 1949",
          "url": "https://www.hasil.gov.my/wp-content/uploads/Stamp-Act-Act-378-online-version-as-at-1-January-2026.pdf"
        }
      ]
    }
  ];
  var currentArticle = "";
  function articleHtml(id) {
    var a=KNOWLEDGE_ARTICLES.filter(function(x){return x.id===id;})[0];
    if(!a) return "";
    return '<article class="tpg-kb-article" lang="zh-Hans"><h3>'+esc(a.title)+'</h3>'
      +(a.english?'<p class="tpg-kb-en" lang="en">'+esc(a.english)+'</p>':'')
      +(a.intro?'<p>'+esc(a.intro)+'</p>':'')
      +(a.table?'<div class="tpg-kb-table-wrap" style="overflow-x:auto;max-width:100%;margin:12px 0"><table class="tpg-kb-table" style="width:100%;border-collapse:collapse;min-width:640px;text-align:left">'
        +'<thead><tr>'+a.table.headers.map(function(h){return '<th scope="col" style="border:1px solid rgba(128,128,128,.4);padding:8px;vertical-align:top">'+esc(h)+'</th>';}).join("")+'</tr></thead>'
        +'<tbody>'+a.table.rows.map(function(r){return '<tr>'+r.map(function(cell){return '<td style="border:1px solid rgba(128,128,128,.4);padding:8px;vertical-align:top">'+esc(cell)+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>'
        +(a.tableNote?'<p>'+esc(a.tableNote)+'</p>':''):'')
      +a.sections.map(function(sec){
        return '<h4>'+esc(sec.heading)+'</h4><ul>'+sec.items.map(function(it){
          return '<li>'+(it[0]?'<strong>'+esc(it[0])+'</strong>：':'')+esc(it[1])+'</li>';
        }).join("")+'</ul>';
      }).join("")
      +'<h4>来源 / Sources</h4><ul>'+a.sources.map(function(src){
        return '<li><a href="'+esc(src.url)+'" target="_blank" rel="noopener noreferrer">'+esc(src.label)+'</a></li>';
      }).join("")+'</ul></article>';
  }
  var kbQuery = "", kbLoad = null, kbFailed = false, kbIndex = null, kbSignature = "", kbSource = null;
  var KB_VERSION = "kbsearch-20270101";
  function kbScript(src) {
    return new Promise(function (resolve, reject) {
      var el=document.createElement("script"), done=false;
      var timer=setTimeout(function(){finish(false);},8000);
      function finish(ok) {
        if(done)return;
        done=true;clearTimeout(timer);
        el.onload=null;el.onerror=null;
        if(ok)resolve();else{el.remove();reject(new Error("Could not load "+src));}
      }
      el.src=src;
      el.onload=function(){finish(true);};
      el.onerror=function(){finish(false);};
      document.head.appendChild(el);
    });
  }
  function kbPlain(q) {
    var n=function(v){return String(v==null?"":v).normalize("NFKC").toLowerCase();};
    var s=n(q).trim(), words=s.split(/\s+/).filter(Boolean);
    if(!words.length)return [];
    function texts(v,out) {
      if(typeof v==="string"||typeof v==="number")out.push(String(v));
      else if(Array.isArray(v))v.forEach(function(x){texts(x,out);});
      else if(v&&typeof v==="object")Object.keys(v).forEach(function(k){if(k!=="id"&&k!=="url"&&k!=="sources")texts(v[k],out);});
      return out;
    }
    return KNOWLEDGE_ARTICLES.map(function(a){
      var parts=texts(a,[]), all=n(parts.join("\n"));
      if(!words.every(function(w){return all.indexOf(w)>=0;}))return null;
      var hit=parts.filter(function(p){return n(p).indexOf(words[0])>=0 && p!==a.title && p!==a.titleEn;})[0]||a.summary||"";
      var start=Math.max(0,n(hit).indexOf(words[0])-28);
      return {article:a,snippet:(start?"…":"")+hit.slice(start,start+120)+(hit.length>start+120?"…":""),score:n(String(a.title||"")+" "+String(a.titleEn||"")).indexOf(s)>=0?1:0};
    }).filter(Boolean).sort(function(a,b){return b.score-a.score;});
  }
  function kbEnsure() {
    if(kbLoad)return kbLoad;
    kbFailed=false;
    var tasks=[];
    if(!window.MiniSearch)tasks.push(kbScript("/vendor/tools/minisearch-7.3.0.min.js?v="+KB_VERSION));
    if(!window.TPGKBSearch)tasks.push(kbScript("/assets/kb-search.js?v="+KB_VERSION));
    kbLoad=Promise.all(tasks).then(function(){
      if(typeof window.MiniSearch!=="function"||!window.TPGKBSearch)throw new Error("Search unavailable");
      kbFailed=false;
      kbDraw();
    }).catch(function(){
      kbFailed=true;kbLoad=null;kbIndex=null;kbSignature="";
      kbDraw();
    });
    return kbLoad;
  }
  function kbResults(q) {
    if(!kbFailed&&window.MiniSearch&&window.TPGKBSearch) {
      try {
        var sig=JSON.stringify(KNOWLEDGE_ARTICLES);
        if(!kbIndex||kbSource!==KNOWLEDGE_ARTICLES||sig!==kbSignature) {
          kbIndex=window.TPGKBSearch.build(KNOWLEDGE_ARTICLES,window.MiniSearch);
          kbSignature=sig;kbSource=KNOWLEDGE_ARTICLES;
        }
        return kbIndex.search(q);
      } catch(e) {
        kbFailed=true;kbIndex=null;kbSignature="";
      }
    }
    return kbPlain(q);
  }
  var kbTimer=null;
  function kbDraw() {
    var box=page.querySelector("[data-kb-search]");
    if(!box)return;
    var input=box.querySelector("input"), list=page.querySelector("[data-kb-articles]");
    var status=box.querySelector("[data-kb-status]"), results=box.querySelector("[data-kb-results]");
    var clear=box.querySelector("[data-kb-clear]");
    var q=input.value.trim();
    results.replaceChildren();
    clear.hidden=!input.value;
    if(list)list.hidden=!!q;
    if(!q){status.textContent="";return;}
    var found=kbResults(q);
    status.textContent=found.length?T("找到 "+found.length+" 篇文章",found.length+" articles found"):T("没有找到相关文章","No articles found");
    if(!kbFailed&&!window.MiniSearch&&kbLoad)status.textContent+=" · "+T("正在加载搜索…","Loading search…");
    if(kbFailed)status.textContent+=" · "+T("已改用普通文字搜索","Using basic text search");
    found.slice(0,20).forEach(function(r){
      var b=document.createElement("button");
      b.type="button";b.className="tpg-tool-card tpg-kb-result";
      b.setAttribute("data-kb-article",r.article.id);
      var span=document.createElement("span"), title=document.createElement("strong"), sn=document.createElement("small");
      title.textContent=T(r.article.title,r.article.titleEn||r.article.title)||"";
      sn.textContent=r.snippet||"";
      span.append(title,sn);b.appendChild(span);results.appendChild(b);
    });
  }
  function kbSearchHtml() {
    return '<div class="tpg-kb-search" role="search" data-kb-search><div class="tpg-kb-search-row">'
      +'<input type="search" id="tpg-kb-search-input" placeholder="搜索知识库（可打错字）" aria-label="搜索知识库（可打错字）" autocomplete="off" maxlength="120" enterkeyhint="search">'
      +'<button type="button" class="tpg-secondary tpg-kb-clear" data-kb-clear hidden>'+esc(T("清除","Clear"))+'</button></div>'
      +'<p class="tpg-kb-status" role="status" aria-live="polite" data-kb-status></p><div class="tpg-kb-list" data-kb-results></div></div>';
  }
  function kbBind() {
    var box=page.querySelector("[data-kb-search]");
    if(!box)return;
    var input=box.querySelector("input"), composing=false;
    input.value=kbQuery;
    function update() {
      clearTimeout(kbTimer);
      kbQuery=input.value;
      kbTimer=setTimeout(kbDraw,100);
    }
    input.addEventListener("focus",function(){kbEnsure();});
    input.addEventListener("compositionstart",function(){composing=true;});
    input.addEventListener("compositionend",function(){composing=false;if(!kbFailed)kbEnsure();update();});
    input.addEventListener("input",function(e){
      if(composing||e.isComposing)return;
      if(!kbFailed)kbEnsure();update();
    });
    box.querySelector("[data-kb-clear]").addEventListener("click",function(){
      clearTimeout(kbTimer);input.value="";kbQuery="";kbDraw();input.focus();
    });
    input.addEventListener("keydown",function(e){
      if(e.isComposing)return;
      if(e.key==="Enter"){e.preventDefault();clearTimeout(kbTimer);kbDraw();}
      else if(e.key==="Escape"&&input.value){clearTimeout(kbTimer);input.value="";kbQuery="";kbDraw();}
    });
    kbDraw();
  }

  function renderKnowledge() {
    if(currentArticle && articleHtml(currentArticle)) {
      shell(T("知识库","Knowledge Base"),'<div class="tpg-kb-nav"><button type="button" class="tpg-secondary" data-kb-list>← '+T("全部文章","All articles")+'</button></div>'+articleHtml(currentArticle));
      return;
    }
    shell(T("知识库","Knowledge Base"),kbSearchHtml()+'<p class="tpg-tool-sub">'+T("团队常用的产业知识参考。","Reference articles for the team.")+'</p><div class="tpg-kb-list" data-kb-articles>'
      +KNOWLEDGE_ARTICLES.map(function(a){
        return '<button type="button" class="tpg-tool-card" data-kb-article="'+esc(a.id)+'"><span><strong>'+esc(T(a.title,a.titleEn||a.title))+'</strong><small>'+esc(T(a.summary,a.summaryEn||a.summary))+'</small></span></button>';
      }).join("")+'</div>');
    kbBind();
  }

  function shell(title,body) {
    if(map) destroyMap();
    page.innerHTML='<div class="tpg-tools-wrap"><div class="tpg-more-head"><button type="button" class="tpg-secondary" data-back>← '+T("返回工具","Back to Tools")+'</button><h2>'+title+'</h2></div>'+body+'</div>';
    return page.querySelector(".tpg-tools-wrap");
  }
  function failure(e) {
    var w=page.querySelector("[data-content]");
    if(w) w.innerHTML='<p class="tpg-error">'+T("资料加载失败，请返回工具页重试。","Could not load data. Return to Tools and try again.")+'</p>';
    console.error(e);
  }
  function view(kind) {
    if(!TPG.access || document.getElementById("app").hidden) return;
    loadAgentContact();
    current=kind;
    currentArticle="";
    kbQuery="";
    if(window.TPGFav) TPGFav.close();
    document.getElementById("inbox-close").click();
    TPG.openMeetingListing("tools-more");
  }
  function render() {
    var ticket=++generation;
    if(current==="knowledge") return renderKnowledge();
    if(current==="compare") return renderCompare(ticket);
    if(current==="chart") return renderChart(ticket);
    if(current==="map") return renderMap(ticket);
  }
  function loading(title) { return shell(title,'<div data-content><p class="tpg-tool-sub">'+T("加载中…","Loading…")+'</p></div>'); }

  var RES_TYPES = {
    terrace:["排屋","Terrace"], "semi-d":["半独立","Semi-D"], bungalow:["独立洋房","Bungalow"],
    cluster:["Cluster 住宅","Cluster House"], condo:["公寓","Condo"], condominium:["公寓","Condominium"],
    "serviced apartment":["服务式公寓","Serviced Apartment"], apartment:["公寓","Apartment"],
    flat:["组屋","Flat"], townhouse:["Townhouse","Townhouse"], penthouse:["顶楼单位","Penthouse"],
    "duplex/loft":["复式","Duplex/Loft"], "highrise (unspecified)":["高楼住宅","High-rise"],
    land:["地皮","Land"], "residential land":["住宅地","Residential Land"], shoplot:["店面","Shoplot"],
    factory:["工厂","Factory"], other:["其他","Other"], residential:["住宅","Residential"], "住宅":["住宅","Residential"]
  };
  function comparisonValue(value) {
    var pairs=Object.keys(TYPES).map(function(k){return TYPES[k];}).concat([
      ["永久地契","Freehold"],["租赁地契","Leasehold"],
      ["轻工业","Light industry"],["中工业","Medium industry"],["重工业","Heavy industry"]
    ]);
    for(var i=0;i<pairs.length;i++)if(value===pairs[i][0]||value===pairs[i][1])return T(pairs[i][0],pairs[i][1]);
    return value || "–";
  }
  function comparison(list) {
    var rows=[
      [T("盘源编号","Listing"),function(x){return x.id;}],
      [T("地区","Area"),function(x){return x.area || "–";}],
      [T("类型","Type"),function(x){
        if(x.category==="residential"){
          var key=String(x.type || "").toLowerCase();
          var hit=Object.prototype.hasOwnProperty.call(RES_TYPES,key)?RES_TYPES[key]:null;
          if(!hit){Object.keys(RES_TYPES).forEach(function(k){if(RES_TYPES[k][0]===x.type||String(RES_TYPES[k][1]).toLowerCase()===key)hit=hit||RES_TYPES[k];});}
          return hit?T(hit[0],hit[1]):(x.type || T("住宅","Residential"));
        }
        return comparisonValue(x.type);
      }],
      [T("叫价","Asking price"),prices],
      [T("建筑面积","Built-up area"),function(x){return x.bu?N(x.bu)+" sf":"–";}],
      [T("土地面积","Land area"),function(x){return x.land?N(x.land)+" sf":"–";}],
      [T("电力","Power"),function(x){return x.amp?N(x.amp)+" A":"–";}],
      [T("楼高","Ceiling height"),function(x){return x.ceiling?x.ceiling+" m":"–";}],
      [T("工业用途","Industry"),function(x){return comparisonValue(x.industry);}],
      [T("地契","Tenure"),function(x){return x.tenure==="Freehold"||x.tenure==="永久地契"?T("永久地契","Freehold"):x.tenure==="Leasehold"||x.tenure==="租赁地契"?T("租赁地契","Leasehold"):(x.tenure || "–");}]
    ];
    return rows.map(function(r){return [r[0]].concat(list.map(r[1]));});
  }

  function renderCompare(ticket) {
    loading(T("收藏比较和客户 PDF","Compare and Client PDF"));
    var favs=window.TPGFav && TPGFav.list ? TPGFav.list() : [];
    var needInd=favs.some(function(f){return f.category==="industry";});
    var needRes=favs.some(function(f){return f.category==="residential";});
    Promise.all([needInd?getIndustry():Promise.resolve([]),needRes?getResidential():Promise.resolve([])]).then(function(parts){
      if(ticket!==generation)return;
      var all=parts[0].concat(parts[1]);
      var list=favs.map(function(f){return find(all,f.category+":"+f.src_id);}).filter(Boolean);
      selected=selected.filter(function(k){return !!find(list,k);});
      var w=page.querySelector("[data-content]"), ag=agentInfo();
      function draw(){
        var chosen=selected.map(function(k){return find(list,k);}).filter(Boolean), ok=chosen.length>=2 && chosen.length<=3;
        var a=agentInfo();
        w.innerHTML='<p class="tpg-tool-sub">'+T("勾选 2 至 3 间收藏盘源。可在盘源卡片上点星号收藏。","Select 2–3 favourites. Use the star on a listing card to save it.")+'</p>'
          +(list.length?'<div class="tpg-fav-grid">'+list.map(function(x){
            var on=selected.indexOf(x.key)>=0;
            return '<label class="tpg-fav-choice'+(on?' on':'')+'"><input type="checkbox" data-select="'+esc(x.key)+'"'+(on?' checked':'')+'><span><strong>'+esc(x.id)+' · '+esc(x.area)+'</strong><small>'+esc(x.type)+'</small><small class="tpg-tool-accent">'+esc(prices(x))+'</small></span></label>';
          }).join("")+'</div>':'<p class="tpg-tool-sub">'+T("目前没有可比较的收藏盘源。","There are no saved listings to compare.")+'</p>')
          +'<p class="tpg-tool-note" data-select-msg role="status">'+T("已选 ","Selected ")+chosen.length+' / 3</p>'
          +(ok?'<div class="tpg-compare-wrap"><table class="tpg-compare">'+comparison(chosen).map(function(r){return '<tr><th scope="row">'+esc(r[0])+'</th>'+r.slice(1).map(function(c){return '<td>'+esc(c)+'</td>';}).join("")+'</tr>';}).join("")+'</table></div>'
            +'<h3 class="tpg-section-title">'+T("PDF 上的本人名片","Your contact card on the PDF")+'</h3><div class="tpg-fields tpg-three">'
            +'<label>'+T("姓名","Name")+'<input data-agent="name" maxlength="80" value="'+esc(a.name)+'"></label>'
            +'<label>'+T("电话","Phone")+'<input data-agent="phone" maxlength="30" value="'+esc(a.phone)+'"></label>'
            +'<label>REN<input data-agent="ren" readonly maxlength="40" value="'+esc(a.ren)+'"></label></div>'
            +'<div class="tpg-more-actions"><button type="button" class="tpg-share-wa" data-pdf>'+T("下载客户 PDF","Download Client PDF")+'</button><button type="button" class="tpg-secondary" data-print>'+T("打印 / 另存 PDF","Print / Save as PDF")+'</button></div>'
            +'<p class="tpg-tool-note" data-pdf-status role="status">'+T("PDF 只印上面这位经纪人的名片，不包含其他经纪人的资料或内部备注。","The PDF uses only the contact card above and excludes other agents’ details and internal notes.")+'</p>':'');
      }
      draw();
      w.onchange=function(e){
        var k=e.target.getAttribute("data-select"); if(!k)return;
        if(e.target.checked){
          if(selected.length>=3){e.target.checked=false;w.querySelector("[data-select-msg]").textContent=T("最多选择 3 间，请先取消一间。","Select up to 3 listings. Deselect one first.");return;}
          selected.push(k);
        }else selected=selected.filter(function(x){return x!==k;});
        draw();
      };
      w.oninput=function(e){var k=e.target.getAttribute("data-agent");if(k)cardEdits[k]=e.target.value;};
      w.onclick=function(e){
        var dl=e.target.closest("[data-pdf]"), pr=e.target.closest("[data-print]");
        if(!dl&&!pr)return;
        var chosen=selected.map(function(k){return find(list,k);}).filter(Boolean);
        if(chosen.length<2||chosen.length>3)return;
        var status=w.querySelector("[data-pdf-status]");
        if(pr){loadAgentContact().then(function(){printPDF(chosen);});return;}
        dl.disabled=true;status.textContent=T("正在生成 PDF…","Creating PDF…");
        loadAgentContact().then(function(){return downloadPDF(chosen);}).then(function(){status.textContent=T("PDF 已下载。","PDF downloaded.");}).catch(function(){status.textContent=T("PDF 下载失败，请使用「打印 / 另存 PDF」。","PDF download failed. Use Print / Save as PDF.");}).then(function(){dl.disabled=false;});
      };
    }).catch(failure);
  }

  function printPDF(list) {
    var old=document.getElementById("tpg-print-frame");if(old)old.remove();
    var f=document.createElement("iframe");f.id="tpg-print-frame";f.title="Client PDF";
    f.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    var a=agentInfo(),d=f.contentDocument;
    var css="@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:12px/1.4 Arial,sans-serif;color:#222;margin:16px}h1{font-size:22px;margin:0 0 5px}p{color:#555}table{width:100%;border-collapse:collapse;margin:18px 0;table-layout:fixed}th,td{border:1px solid #ccc;padding:8px;text-align:left;overflow-wrap:anywhere;vertical-align:top}th{background:#f5efe5;width:20%}footer{border-top:2px solid #a57d43;padding-top:12px;margin-top:20px}";
    var html="<style>"+css+"</style><h1>The Pillars Group · "+esc(T("盘源比较","Property Comparison"))+"</h1>"
      +"<p>"+esc(T("叫价，非成交价","Asking prices, not transaction prices"))+(window.TPG_TEST?" · "+esc(T("测试样本","Test sample")):"")+"</p><table>"
      +comparison(list).map(function(r){return "<tr><th>"+esc(r[0])+"</th>"+r.slice(1).map(function(c){return "<td>"+esc(c)+"</td>";}).join("")+"</tr>";}).join("")
      +"</table><footer><strong>"+esc(a.name)+"</strong><br>"+esc([a.phone,a.ren].filter(Boolean).join(" · "))+"<br>The Pillars Group · The Roof Realty</footer>"
      +"<p>"+esc(T("价格可能变动，详情以现场和正式文件为准。","Prices may change. Confirm details on site and in official documents."))+"</p>";
    d.open();d.write('<!doctype html><html lang="'+(/^zh/i.test(document.documentElement.lang)?"zh-CN":"en")+'"><head><meta charset="utf-8"><title>The Pillars Group</title></head><body>'+html+'</body></html>');d.close();
    f.contentWindow.focus();f.contentWindow.print();
  }

  function wrapText(ctx,text,width) {
    var out=[],line="",newline=String.fromCharCode(10);
    String(text||"").split(" · ").join(newline).split("").forEach(function(ch){
      if(ch===newline){out.push(line);line="";return;}
      if(ctx.measureText(line+ch).width>width && line){
        var cut=line.lastIndexOf(" ");
        if(cut>0 && ch!==" "){out.push(line.slice(0,cut));line=line.slice(cut+1)+ch;}
        else {out.push(line);line=ch===" "?"":ch;}
      }else line+=ch;
    });
    if(line)out.push(line);
    return out.length?out:[""];
  }
  function downloadPDF(list) {
    return load("/vendor/tools/jspdf.umd.min.js?v="+V).then(function(){
      var c=document.createElement("canvas");c.width=1240;c.height=1754;
      var ctx=c.getContext("2d"),rows=comparison(list),left=60,top=190,width=1120,first=190,col=(width-first)/list.length;
      ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);
      var font='"Noto Sans","Noto Sans CJK SC",Arial,sans-serif';
      ctx.fillStyle="#6e502b";ctx.font="600 42px "+font;ctx.fillText("The Pillars Group",left,85);
      ctx.fillStyle="#222";ctx.font="32px "+font;ctx.fillText(T("盘源比较","Property Comparison"),left,135);
      ctx.textAlign="right";ctx.font="21px "+font;ctx.fillStyle="#666";
      ctx.fillText(T("叫价，非成交价","Asking prices, not transaction prices")+(window.TPG_TEST?" · "+T("测试样本","Test sample"):""),left+width,135);ctx.textAlign="left";
      function layout(size){
        ctx.font=size+"px "+font;
        return rows.map(function(r){
          var cells=r.map(function(v,i){return wrapText(ctx,v,(i===0?first:col)-24);});
          return {cells:cells,h:Math.max(64,Math.max.apply(null,cells.map(function(x){return x.length;}))*(size+9)+24)};
        });
      }
      var size=23,data=layout(size);
      while(data.reduce(function(s,r){return s+r.h;},0)>1230 && size>12){size--;data=layout(size);}
      var y=top;
      data.forEach(function(r){
        var x=left;
        r.cells.forEach(function(lines,i){
          var w=i===0?first:col;
          if(i===0){ctx.fillStyle="#f5efe5";ctx.fillRect(x,y,w,r.h);}
          ctx.strokeStyle="#d4c8b7";ctx.strokeRect(x,y,w,r.h);
          ctx.fillStyle="#222";ctx.font=(i===0?"600 ":"")+size+"px "+font;
          lines.forEach(function(line,j){ctx.fillText(line,x+12,y+size+13+j*(size+9));});
          x+=w;
        });
        y+=r.h;
      });
      var a=agentInfo();y=Math.max(y+70,1460);
      ctx.fillStyle="#a57d43";ctx.fillRect(left,y-30,width,3);
      ctx.fillStyle="#222";
      [a.name,[a.phone,a.ren].filter(Boolean).join(" · "),"The Pillars Group · The Roof Realty"].forEach(function(line,i){
        ctx.font=(i===0?"600 28px ":"23px ")+font;
        ctx.fillText(line,left,y+i*38,width);
      });
      ctx.font="19px "+font;ctx.fillStyle="#666";
      ctx.fillText(T("价格可能变动，详情以现场和正式文件为准。","Prices may change. Confirm details on site and in official documents."),left,1690);
      var pdf=new window.jspdf.jsPDF({orientation:"p",unit:"mm",format:"a4",compress:true});
      pdf.addImage(c.toDataURL("image/jpeg",.92),"JPEG",0,0,210,297);
      pdf.save("TPG-"+list.map(function(x){return x.id.replace(/[^A-Za-z0-9_-]/g,"");}).join("-")+".pdf");
    });
  }

  function median(xs){xs=xs.slice().sort(function(a,b){return a-b;});var m=Math.floor(xs.length/2);return xs.length%2?xs[m]:(xs[m-1]+xs[m])/2;}
  function renderChart(ticket) {
    loading(T("地区每平方尺叫价","Area Asking Prices per sq ft"));
    getIndustry().then(function(list){
      if(ticket!==generation)return;
      var w=page.querySelector("[data-content]");
      function draw(){
        var groups=Object.create(null);
        list.forEach(function(x){
          var v=0;
          if(chartKind==="rent" && x.cat==="I" && x.rent && x.bu>=500){v=x.rent/x.bu;if(v<.3||v>8)v=0;}
          if(chartKind==="sale" && x.cat==="I" && x.sale && x.bu>=500){v=x.sale/x.bu;if(v<40||v>10000)v=0;}
          if(chartKind==="land" && x.cat==="L" && x.sale && x.land>=500){v=x.sale/x.land;if(v<5||v>3000)v=0;}
          if(v && x.area){(groups[x.area]||(groups[x.area]=[])).push(v);}
        });
        var items=Object.keys(groups).filter(function(a){return groups[a].length>=3;}).map(function(a){
          var g=groups[a];return {area:a,n:g.length,mid:median(g),lo:Math.min.apply(null,g),hi:Math.max.apply(null,g)};
        }).sort(function(a,b){return b.n-a.n || a.area.localeCompare(b.area);}).slice(0,14);
        var max=Math.max.apply(null,[1].concat(items.map(function(x){return x.mid;})));
        var fmt=function(v){return "RM "+v.toLocaleString("en-MY",{maximumFractionDigits:2});};
        var opts=[["rent",T("工厂租金","Factory rent")],["sale",T("工厂售价","Factory sale")],["land",T("地皮售价","Land sale")]];
        w.innerHTML='<p class="tpg-tool-accent">'+T("叫价，非成交价","Asking prices, not transaction prices")+'</p>'
          +'<div class="tpg-mode tpg-chart-tabs">'+opts.map(function(o){return '<button type="button" data-chart="'+o[0]+'" aria-pressed="'+(chartKind===o[0])+'">'+o[1]+'</button>';}).join("")+'</div>'
          +'<p class="tpg-tool-note">'+(chartKind==="rent"?T("每平方尺每月租金中位数","Median monthly rent per sq ft"):T("每平方尺售价中位数","Median sale price per sq ft"))+(chartKind==="land"?T("，按土地面积计算。",", using land area."):T("，按建筑面积计算。",", using built-up area."))+'</p>'
          +'<div class="tpg-chart">'+(items.length?items.map(function(x){return '<div class="tpg-bar-row"><div class="tpg-bar-label">'+esc(x.area)+'<small>'+x.n+T(" 条盘源"," listings")+'</small></div><div class="tpg-bar-track"><div class="tpg-bar" style="width:'+Math.max(1,x.mid/max*100)+'%"></div></div><div class="tpg-bar-value">'+fmt(x.mid)+'<small>'+T("范围 ","Range ")+fmt(x.lo)+' – '+fmt(x.hi)+'</small></div></div>';}).join("")
          :'<p class="tpg-tool-sub">'+T("暂无足够资料。每个地区至少需要 3 条盘源。","Not enough data. Each area needs at least 3 listings.")+'</p>')+'</div>'
          +'<p class="tpg-tool-note">'+T("最多显示盘源数量最多的 14 个地区，每个地区至少 3 条。已排除明显异常的数值。","Shows up to 14 areas with the most listings, with at least 3 listings per area. Extreme values are excluded.")+'</p>';
      }
      w.onclick=function(e){var b=e.target.closest("[data-chart]");if(b){chartKind=b.getAttribute("data-chart");draw();}};
      draw();
    }).catch(failure);
  }

  // Johor district / mukim boundary overlay (geoBoundaries). Display only: never used by search or matching.
  function addBoundaryControls(map,w){
    var toggle=w.querySelector("[data-boundary-toggle]"),status=w.querySelector("[data-boundary-status]"),hit=w.querySelector("[data-boundary-hit]");
    if(!toggle)return;
    var layer=null,loading=false,attrib='<a href="https://www.geoboundaries.org/" target="_blank" rel="noopener">'+T("界线：geoBoundaries（CC BY 3.0 / CC BY 4.0）","Boundaries: geoBoundaries (CC BY 3.0 / CC BY 4.0)")+'</a>'+' · <a href="https://commons.wikimedia.org/wiki/File:Map_of_Peninsular_Malaysia_with_third-level_administrative_divisions.svg" target="_blank" rel="noopener">'+T("丰盛港补充：UPI 2021（CC BY-SA 4.0）","Mersing additions: UPI 2021 (CC BY-SA 4.0)")+'</a>';
    if(!map.getPane("tpgBounds")){map.createPane("tpgBounds").style.zIndex=350;}
    function dName(p){return p.zh&&/^zh/i.test(document.documentElement.lang)?p.name+"（"+p.zh+"）":p.name;}
    function unitName(p){
      if(p.level==="town")return T("城镇","Town")+" "+p.name;
      return "Mukim "+p.name;
    }
    function label(d,u){
      var s=d?T("县：","District: ")+dName(d.properties):"";
      if(u)s+=(s?" · ":"")+(u.properties.level==="town"?unitName(u.properties):"Mukim "+u.properties.name);
      return s;
    }
    function inRing(lat,lng,ring){
      var inside=false;
      for(var i=0,j=ring.length-1;i<ring.length;j=i++){
        var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
        if(((yi>lat)!==(yj>lat))&&(lng<(xj-xi)*(lat-yi)/(yj-yi)+xi))inside=!inside;
      }
      return inside;
    }
    function inPoly(lat,lng,poly){
      if(!poly.length||!inRing(lat,lng,poly[0]))return false;
      for(var h=1;h<poly.length;h++)if(inRing(lat,lng,poly[h]))return false;
      return true;
    }
    function contains(f,lat,lng){
      var g=f.geometry;if(!g)return false;
      if(g.type==="Polygon")return inPoly(lat,lng,g.coordinates);
      if(g.type==="MultiPolygon"){for(var i=0;i<g.coordinates.length;i++)if(inPoly(lat,lng,g.coordinates[i]))return true;}
      return false;
    }
    function size(f){
      var g=f.geometry,c=g.type==="Polygon"?[g.coordinates]:g.coordinates,a=0;
      c.forEach(function(poly){var r=poly[0]||[];for(var i=0,j=r.length-1;i<r.length;j=i++)a+=r[j][0]*r[i][1]-r[i][0]*r[j][1];});
      return Math.abs(a);
    }
    function locate(lat,lng){
      var d=null,units=[];
      boundaryData.features.forEach(function(f){
        if(!contains(f,lat,lng))return;
        if(f.properties.level==="district"){if(!d)d=f;}else units.push(f);
      });
      units.sort(function(a,b){return (a.properties.level==="town"?0:1)-(b.properties.level==="town"?0:1)||size(a)-size(b);});
      var u=units[0]||null;
      if(!d&&u){var districts=boundaryData.features.filter(function(f){return f.properties.level==='district'&&f.properties.name===u.properties.district;});d={properties:districts.length?districts[0].properties:{name:u.properties.district}};}
      return {d:d,u:u};
    }
    function show(latlng){
      if(!boundaryData||!toggle.checked)return;
      var r=locate(latlng.lat,latlng.lng);
      hit.textContent=(r.d||r.u)?label(r.d,r.u):T("这个位置不在柔佛界线内。","This point is outside the Johor boundaries.");
    }
    map.on("click",function(e){show(e.latlng);});
    function style(f){
      if(f.properties.level==="district")return {pane:"tpgBounds",color:"#8b6230",weight:2.2,opacity:.9,fill:false,interactive:true};
      if(f.properties.level==="town")return {pane:"tpgBounds",color:"#6b7f99",weight:.8,opacity:.8,fillColor:"#9fb3cc",fillOpacity:.18};
      return {pane:"tpgBounds",color:"#7a6a55",weight:.8,opacity:.75,dashArray:"3,3",fillColor:"#c8a46a",fillOpacity:.06};
    }
    function draw(data){
      boundaryData=data;
      layer=L.geoJSON(data,{pane:"tpgBounds",style:style,onEachFeature:function(f,l){
        var text=f.properties.level==="district"?T("县：","District: ")+dName(f.properties):unitName(f.properties)+" · "+T("县：","District: ")+f.properties.district;
        l.bindTooltip(esc(text),{sticky:true,direction:"top"});
        l.on("click",function(e){show(e.latlng);});
      }}).addTo(map);
      map.attributionControl.addAttribution(attrib);
      status.textContent="";
    }
    toggle.addEventListener("change",function(){
      if(!toggle.checked){
        if(layer){map.removeLayer(layer);map.attributionControl.removeAttribution(attrib);}
        layer=null;hit.textContent=T("开启界线后，点地图任意位置，查看该处属于哪个县和 Mukim。","Turn on the boundaries, then tap anywhere on the map to see its district and mukim.");
        return;
      }
      if(layer||loading)return;
      if(boundaryData){draw(boundaryData);return;}
      loading=true;status.textContent=T("正在载入界线…","Loading boundaries…");
      fetch("/assets/boundaries/johor-boundaries.geojson?v=mersing-20270101").then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).then(function(data){
        loading=false;
        if(!map||!toggle.isConnected)return;
        if(toggle.checked)draw(data);else status.textContent="";
      }).catch(function(){loading=false;status.textContent=T("界线载入失败，请稍后再试。","Could not load boundaries. Please try again later.");toggle.checked=false;});
    });
  }

  function renderMap(ticket) {
    loading(T("柔佛地图","Johor Map"));
    Promise.all([getIndustry(),load("/vendor/tools/leaflet.css?v="+V,true),load("/vendor/tools/leaflet.js?v="+V).then(function(){
        return Promise.all([load("/vendor/tools/MarkerCluster.css?v=boundaries-20270101",true),load("/vendor/tools/MarkerCluster.Default.css?v=boundaries-20270101",true),load("/vendor/tools/leaflet.markercluster.js?v=boundaries-20270101")]);
      })]).then(function(parts){
      if(ticket!==generation)return;
      var list=parts[0],groups=Object.create(null),unplaced=[];
      list.forEach(function(x){(groups[x.area]||(groups[x.area]=[])).push(x);});
      var w=page.querySelector("[data-content]");
      w.innerHTML='<p class="tpg-tool-sub">'+T("点地图上的地区，查看该区盘源。原有的关键字搜索不变。","Select an area on the map to see its listings. Existing keyword search is unchanged.")+'</p>'
        +'<div class="tpg-map-layout"><div id="tpg-map" aria-label="'+T("柔佛地图","Johor Map")+'"></div><div class="tpg-map-side"><label>'+T("地区","Area")+'<select data-map-area><option value="">'+T("选择地区","Select an area")+'</option>'
        +Object.keys(groups).sort().map(function(a){return '<option value="'+esc(a)+'">'+esc(a)+' ('+groups[a].length+')</option>';}).join("")+'</select></label><div data-map-list></div></div></div>'
        +'<div class="tpg-map-bounds"><label class="tpg-map-toggle"><input type="checkbox" data-boundary-toggle> '+T("显示县 / Mukim 界线","Show district / mukim boundaries")+'</label>'
        +'<span class="tpg-tool-note" data-boundary-status></span>'
        +'<p class="tpg-map-zone" data-boundary-hit>'+T("开启界线后，点地图任意位置，查看该处属于哪个县和 Mukim。","Turn on the boundaries, then tap anywhere on the map to see its district and mukim.")+'</p>'
        +'<p class="tpg-tool-note">'+T("界线：geoBoundaries（CC BY 3.0 / CC BY 4.0）。丰盛港补充：UPI 2021（CC BY-SA 4.0）。仅供参考，不是地契正式界线。","Boundaries: geoBoundaries (CC BY 3.0 / CC BY 4.0). Mersing additions: UPI 2021 (CC BY-SA 4.0). For reference only, not official title boundaries.")+'</p></div>'
        +'<p class="tpg-tool-note" data-map-note></p>';
      map=L.map(w.querySelector("#tpg-map"),{scrollWheelZoom:false}).setView([1.55,103.72],10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
      var pins=window.TPG_TOOL_PINS || {areas:{},districts:{}},bounds=[];
      function own(o,k){return Object.prototype.hasOwnProperty.call(o,k)?o[k]:null;}
      var limit=30;
      function showArea(a){
        mapArea=a;limit=30;
        w.querySelector("[data-map-area]").value=a;
        drawList();
      }
      function drawList(){
        var a=mapArea,box=w.querySelector("[data-map-list]"),rows=groups[a]||[];
        if(!a){box.innerHTML='<p class="tpg-tool-note">'+T("圆点越大，该地区的盘源越多。","Larger dots represent areas with more listings.")+'</p>';return;}
        box.innerHTML='<h3>'+esc(a)+'</h3><p class="tpg-tool-note">'+rows.length+T(" 条盘源"," listings")+'</p>'+rows.slice(0,limit).map(function(x,i){
          return '<div class="tpg-map-item"><strong>'+esc(x.id)+'</strong> · '+esc(x.type)+'<div class="tpg-tool-accent">'+esc(prices(x))+'</div><div class="tpg-map-buttons"><button type="button" class="tpg-secondary" data-open-listing="'+esc(x.pid)+'" data-cat="'+x.cat+'">'+T("查看盘源","View listing")+'</button>'
            +(x.cat==="I"?'<button type="button" class="tpg-secondary" data-map-calc="'+i+'">'+T("计算费用","Calculate Costs")+'</button>':'')+'</div></div>';
        }).join("")+(rows.length>limit?'<button type="button" class="tpg-secondary" data-map-more>'+T("显示更多","Show more")+'</button>':'');
      }
      var cluster=L.markerClusterGroup({showCoverageOnHover:false,maxClusterRadius:44,spiderfyOnMaxZoom:true,zoomToBoundsOnClick:true,chunkedLoading:true});
      Object.keys(groups).forEach(function(a){
        var rows=groups[a],p=own(pins.areas,a);
        if(!p) {
          // Keep unmatched areas in the list; district centres are approximate display pins.
          p=own(pins.districts,rows[0].district);
        }
        if(!p){unplaced.push(a);return;}
        bounds.push(p);
      });
      // Combine areas sharing the same coordinate into selectable stacked markers only when exact.
      Object.keys(groups).forEach(function(a){
        var rows=groups[a],p=own(pins.areas,a)||own(pins.districts,rows[0].district);
        if(!p)return;
        var marker=L.circleMarker(p,{radius:Math.max(7,Math.min(19,6+Math.sqrt(rows.length)*1.7)),color:"#8b6230",weight:2,fillColor:"#E2B57E",fillOpacity:.85});
        cluster.addLayer(marker);
        marker.bindTooltip(esc(a)+" · "+rows.length);
        marker.on("click",function(){showArea(a);});
      });
      map.addLayer(cluster);
      addBoundaryControls(map,w);
      if(bounds.length)map.fitBounds(bounds,{padding:[30,30],maxZoom:11});
      w.querySelector("[data-map-note]").textContent=T("坐标只用于显示，不参与搜索或配对。","Coordinates are for display only and do not affect search or matching.")
        +(unplaced.length?" "+T("未定位的地区仍可从列表选择：","Areas without a map location can still be selected from the list: ")+unplaced.join("、"):"");
      w.addEventListener("change",function(e){if(e.target.hasAttribute("data-map-area"))showArea(e.target.value);});
      w.addEventListener("click",function(e){
        var b=e.target.closest("button");if(!b)return;
        if(b.hasAttribute("data-map-more")){limit+=30;drawList();}
        else if(b.hasAttribute("data-map-calc")){
          var x=(groups[mapArea]||[])[Number(b.getAttribute("data-map-calc"))];
          if(x)TPGTools.open(x.rent||!x.sale?"rent":"buy",calcData(x));
        }else if(b.hasAttribute("data-open-listing")){
          var cat=b.getAttribute("data-cat");
          TPG.openMeetingListing(cat==="L"?"land":cat==="C"||cat==="B"?"commercial":"industry",b.getAttribute("data-open-listing"));
        }
      });
      if(mapArea && !groups[mapArea])mapArea="";
      showArea(mapArea);
      setTimeout(function(){if(map)map.invalidateSize();},80);
    }).catch(failure);
  }

  // Add comparison to the existing favourites sheet.
  var favPanel=document.getElementById("fav-panel");
  var favButton=document.createElement("button");
  favButton.type="button";favButton.className="tpg-share-wa tpg-fav-compare";favButton.id="tpg-fav-compare";
  if(favPanel){favPanel.querySelector(".inbox-head").after(favButton);}
  function labelFav(){favButton.textContent=T("比较收藏 / 客户 PDF","Compare Favourites / Client PDF");}
  favButton.addEventListener("click",function(){view("compare");});
  labelFav();

  home.addEventListener("click",function(e){var b=e.target.closest("[data-extra]");if(b)view(b.getAttribute("data-extra"));});
  page.addEventListener("click",function(e){
    if(e.target.closest("[data-back]")){TPG.openMeetingListing("tools");return;}
    var ar=e.target.closest("[data-kb-article]");
    if(ar){currentArticle=ar.getAttribute("data-kb-article");renderKnowledge();page.scrollTop=0;return;}
    if(e.target.closest("[data-kb-list]")){currentArticle="";renderKnowledge();page.scrollTop=0;}
  });
  document.addEventListener("tpg-langchange",function(){decorateHome();labelFav();if(!page.hidden)render();});
  decorateHome();labelFav();

  window.TPGMoreTools={
    view:view,
    loadContact:loadAgentContact,
    article:articleHtml,
    agent:agentInfo,
    sync:function(tab){
      var on=tab==="tools-more";
      page.hidden=!on;
      if(on){document.getElementById("tools-btn").setAttribute("aria-pressed","true");render();}
      else{generation++;destroyMap();}
    }
  };
})();
