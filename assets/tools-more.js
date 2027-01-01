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
  var current = "", selected = [], chartKind = "rent", mapArea = "", map = null, generation = 0;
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
  function destroyMap() { if(map){map.remove();map=null;} }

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
      "summary": "从订购、签买卖合约、分期付款到交屋，以及 24 个月保修期、报修、管理费和维修基金。",
      "summaryEn": "From booking and SPA to progressive payment and handover, plus the 24-month defect liability period, repairs, maintenance charges and sinking fund.",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "向发展商买新住宅，流程是怎样的？",
              "答：一般流程是： 1. 选好单位，付订金（booking fee）预订。订金金额由发展商决定，通常会算进楼价。 2. 在指定期限内签买卖合约（SPA）。有地契的排屋、半独立式等用附表 G（Schedule G）；公寓、服务式公寓等分层单位用附表 H（Schedule H）。 3. 按工程进度分期付款（progressive payment），通常由银行贷款支付。 4. 工程完成并取得完工及符合证书（CCC）后，发展商发出交屋通知。 5. 买家付清交屋时应付的款项，领取钥匙，即取得空置管有权（vacant possession, VP）。 之后还有分层地契发出、管理费等事项。"
            ],
            [
              "新盘分期付款是怎样分的？",
              "答：按政府标准买卖合约的付款时间表，楼价大致分为： - 建筑期间按工程阶段付，共 65%：地基 10%、结构 15%、墙身 10%、屋顶及水电等 10%、内外装修 10%、排污 5%、沟渠 2.5%、道路 2.5%。 - 交屋时付 17.5%。 - 交屋并交付转让文件和地契（分层单位为分层地契）时付 2.5%。 - 余下 5% 由发展商的律师保管：交屋后 8 个月放一半，24 个月放另一半，用来保障缺陷维修。 每期款项一般在收到发展商书面通知后 30 天内付清。如果签约时部分工程已完成，相关期数会一起到期。以买卖合约为准。"
            ],
            [
              "发展商要在多久内交屋？迟交怎么办？",
              "答：标准合约下，有地契的 landed 住宅一般在签约后 24 个月内交屋；分层住宅（附表 H）一般在签约后 36 个月内交屋。逾期交屋，发展商须按年利率 10% 按日计算迟交赔偿（LAD）。注意：36 个月是分层住宅的交屋期限，不是保修期。"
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
              "答：土著单位是发展项目中保留给土著（Bumiputera）的单位，通常有折扣。非土著能否购买，要看情况： - 新盘：要看发展商是否已取得州政府的书面配额释放（release）。没有释放的土著单位不能卖给非土著。 - 二手：如果地契上注明限制，转让给非土著须取得州政府同意。 - 拍卖：拍卖公告和拍卖条件通常会写明谁可以买。 马来保留地（Malay Reserve Land）是另一套规定，一般不能卖给非马来人。外国人也不能买土著单位和马来保留地。以地契、州政府批准和律师意见为准。"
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
              "答：柔佛土地及矿物局没有公布固定的处理时间。一般需要几个星期到几个月，视文件是否齐全、是否需要估价而定。柔佛在 2025 年 6 月宣布，外国人购买的批准目标为 21 天，但这是目标，实际时间以当局为准。买卖合约通常会为取得同意预留时间（常见 4 至 12 个月）。批准后，转让一般须在 6 个月内注册。"
            ],
            [
              "什么是分层地契（strata title）？还没发出有影响吗？",
              "答：分层地契是公寓、condo、分层店面等每个单位各自的地契。分层地契还没发出时，土地在总地契（master title）下，买家的权益来自买卖合约，转售时用转让契约（Deed of Assignment）。分层地契没发出，一般仍可买卖和贷款，但手续和时间可能不同。发展商卖出单位后，有责任申请分层。分层地契发出后，原业主须在 30 天内办理转让。"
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
              "答：一般步骤： 1. 从拍卖公告（Proclamation of Sale, POS）和拍卖条件了解产业详情、底价（reserve price）、订金和付款期限。 2. 拍卖前按规定登记，并准备订金，一般用银行本票（bank draft）。 3. 拍卖当天出价。 4. 得标后当场签买卖合同（Contract of Sale），并把订金补足到成交价的规定比例。没得标的，订金会退回。 建议拍卖前请律师查看拍卖公告和地契资料。"
            ],
            [
              "拍卖屋要付多少订金？余额多久内付清？",
              "答：订金按底价计算，常见为底价的 10%，有些是 5%，以拍卖公告为准。得标后要补足到成交价的相应比例。余额一般须在 90 天内付清，有时是 120 天，以拍卖公告为准。没有合理理由逾期，可能被罚款，甚至失去订金。"
            ],
            [
              "银行拍卖和法院拍卖（LACA 和 non-LACA）有什么分别？",
              "答： - LACA（Loan Agreement cum Assignment）：银行拍卖。通常是地契还没发出、仍在总地契下的产业，银行通过转让权益收回产业后拍卖。 - Non-LACA：高等法院或土地局拍卖，一般称为法院拍卖，地契通常已经发出。 两者在登记地点、欠费处理和转让方式上可能不同。例如，不少 LACA 个案由银行承担部分拖欠的管理费、地税和门牌税；法院拍卖的欠费一般不由银行承担。以该单位的拍卖公告为准。"
            ],
            [
              "买拍卖屋有什么风险？",
              "答： - 产业按现状（as is where is）出售，一般不能要求卖方维修。 - 可能有拖欠的管理费、维修基金、水电费、地税或门牌税，须弄清楚由谁承担。 - 可能仍有原业主、租客或其他人居住，收回空置管有权可能需要时间和法律程序。 - 通常不能入内看屋，只能从外面看。 - 地契可能有限制，例如土著单位或需要州政府同意。 - 贷款不一定获批，但余额期限不会因此延长。 拍卖前应做地契查册，并请律师审阅拍卖公告。"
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
              "答：联邦 MM2H 目前分为 Silver、Gold、Platinum 和 SEZ/SFZ 类别： | 类别 | 定期存款 | 须购买的住宅最低价 | 准证期限 | | --- | --- | --- | --- | | Silver | USD150,000 | RM600,000 | 5 年，可续 | | Gold | USD500,000 | RM1,000,000 | 15 年，可续 | | Platinum | USD1,000,000 | RM2,000,000 | 20 年，可续 | | SEZ/SFZ | USD65,000（21–49 岁）；USD32,000（50 岁及以上） | 按 SEZ 项目规定，只限 Forest City 发展商的新单位 | 10 年，可续 | 一般须在准证批准后 1 年内完成购房（SEZ 类别须在批准前购买）。最多可用定期存款的一半支付房价。购买的住宅 10 年内不能出售，除非卖出后换购更贵的住宅。最低年龄：Silver、Gold、Platinum 为 25 岁，SEZ/SFZ 为 21 岁。以 MM2H 官方规定为准。"
            ],
            [
              "有 MM2H 就可以买比较便宜的房子吗？",
              "答：不可以。MM2H 不会降低各州对外国人的最低购买价，须同时符合 MM2H 类别的最低价和当地外国人最低价，以较高者为准。"
            ],
            [
              "外国人在柔佛买产业，最低价是多少？",
              "答：柔佛对非公民的一般最低购买价是 RM1,000,000。例外：由发展商直接出售的商业地契服务式公寓或 SOHO，可从 RM600,000 起，但须取得州政府批准，批准费最低 RM50,000；二手单位不能用这个例外。外国人不能买低于门槛的产业、廉价或中廉价屋、马来保留地和土著单位。购买资格以律师和州政府批准为准。"
            ],
            [
              "外国人或 PR 在柔佛买产业，要付哪些州政府费用？",
              "答：请参考门户知识库「柔佛 PR / 外国人买产业的州政府费用」。简单来说：柔佛州批准费（Levy）工业产业为售价的 4%，商业或住宅为售价的 3%，最低 RM30,000；申请费每张地契 RM2,000；另有同意书律师费。外国人住宅的转让印花税为 8%，外国人非住宅为 4%；PR 按公民的分级税率。"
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
          "label": "MM2H property requirements and Johor minimum price",
          "url": "https://malaysia-realestate.com/mm2h-property-requirements/"
        },
        {
          "label": "Johor state consent and foreign buyer fees",
          "url": "https://malaysiaproperty1.com/state-consent-transfer-johor/"
        }
      ]
    },
    {
      "id": "johor-big-projects",
      "title": "柔佛大型项目：RTS、JS-SEZ、ECRL",
      "titleEn": "Major Projects: RTS Link, JS-SEZ and ECRL",
      "summary": "RTS Link、JS-SEZ 和 ECRL 的现状与时间表（截至 2027 年 1 月 1 日）。",
      "summaryEn": "Status and timeline of the RTS Link, JS-SEZ and ECRL (as of 1 January 2027).",
      "sections": [
        {
          "heading": "常见问题",
          "items": [
            [
              "RTS Link 新柔地铁现在进度怎样？",
              "答：RTS Link 是连接新加坡兀兰北站（Woodlands North）和新山武吉查卡站（Bukit Chagar）的跨境轨道交通，全长约 4 公里，车程约 5 分钟。2026 年 12 月 31 日，营运公司 RTS Operations 宣布系统测试和试运行已经完成，接下来进入马来西亚和新加坡的营运及安全认证和执照审批阶段。预计 2027 年 2 月开始载客。已公布的单程票价：从新加坡出发 S$9，从马来西亚出发 RM9。实际通车日期以官方公布为准。"
            ],
            [
              "JS-SEZ 柔佛—新加坡经济特区是什么？",
              "答：JS-SEZ 是马来西亚和新加坡合作设立的经济特区。两国于 2025 年 1 月 6 日签署 JS-SEZ 协议。特区面积超过 3,500 平方公里，规划 9 个旗舰区和 11 个重点领域，包括商业服务、数字经济、教育、能源、金融服务、粮食安全、绿色经济、医疗、物流、制造和旅游。特区提供税务等奖励，详情可参考工厂知识中的 JS-SEZ 资料。这些是经济发展计划，不代表房价或租金一定会上升。"
            ],
            [
              "ECRL 东海岸铁路现在进度怎样？",
              "答：ECRL 连接东海岸和西海岸，目前不经过柔佛。 - 第一阶段：哥打峇鲁（Kota Bharu）至鹅唛（Gombak），2026 年 12 月 12 日起开始客运服务，共 16 个车站。 - 第二阶段：鹅唛至巴生港（Port Klang），预计 2027 年 12 月完成，计划 2028 年 1 月开始营运。 - 延长线：内阁已批准约 32 公里的延长线，通往马泰边境，目前处于技术研究和征地阶段。 以上为截至 2027 年 1 月 1 日的公开资料，时间表以官方公布为准。"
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
              "以上为截至 2027 年 1 月 1 日的公开资料，时间表以官方公布为准。大型项目不代表房价或租金一定会上升。"
            ]
          ]
        }
      ],
      "sources": [
        {
          "label": "CNA: RTS Link completes testing ahead of planned February 2027 opening",
          "url": "https://www.channelnewsasia.com/singapore/rts-link-rtso-singapore-johor-bahru-rail-service-6744626"
        },
        {
          "label": "Singapore EDB: Johor-Singapore Special Economic Zone",
          "url": "https://www.edb.gov.sg/en/johor-singapore-special-economic-zone.html"
        },
        {
          "label": "ECRL passenger service from 12 December 2026",
          "url": "https://www.therakyatpost.com/news/2026/12/04/ecrl-tickets-go-on-sale-starting-5-december-with-30-off-for-malaysians/"
        },
        {
          "label": "ECRL Gombak to Port Klang phase due end-2027",
          "url": "https://cj.my/163680/ecrls-gombak-to-port-klang-phase-is-due-by-end-2027-loke-says/"
        },
        {
          "label": "ECRL extension to the Malaysia-Thailand border",
          "url": "https://www.nst.com.my/news/nation/2026/10/1559677/ecrl-extension-land-acquisition-technical-studies-underway-construction"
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
  function renderKnowledge() {
    if(currentArticle && articleHtml(currentArticle)) {
      shell(T("知识库","Knowledge Base"),'<div class="tpg-kb-nav"><button type="button" class="tpg-secondary" data-kb-list>← '+T("全部文章","All articles")+'</button></div>'+articleHtml(currentArticle));
      return;
    }
    shell(T("知识库","Knowledge Base"),'<p class="tpg-tool-sub">'+T("团队常用的产业知识参考。","Reference articles for the team.")+'</p><div class="tpg-kb-list">'
      +KNOWLEDGE_ARTICLES.map(function(a){
        return '<button type="button" class="tpg-tool-card" data-kb-article="'+esc(a.id)+'"><span><strong>'+esc(T(a.title,a.titleEn||a.title))+'</strong><small>'+esc(T(a.summary,a.summaryEn||a.summary))+'</small></span></button>';
      }).join("")+'</div>');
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

  function comparison(list) {
    var rows=[
      [T("盘源编号","Listing"),function(x){return x.id;}],
      [T("地区","Area"),function(x){return x.area || "–";}],
      [T("类型","Type"),function(x){return x.type || "–";}],
      [T("叫价","Asking price"),prices],
      [T("建筑面积","Built-up area"),function(x){return x.bu?N(x.bu)+" sf":"–";}],
      [T("土地面积","Land area"),function(x){return x.land?N(x.land)+" sf":"–";}],
      [T("电力","Power"),function(x){return x.amp?N(x.amp)+" A":"–";}],
      [T("楼高","Ceiling height"),function(x){return x.ceiling?x.ceiling+" m":"–";}],
      [T("工业用途","Industry"),function(x){return x.industry || "–";}],
      [T("地契","Tenure"),function(x){return x.tenure || "–";}]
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
    d.open();d.write('<!doctype html><html><head><meta charset="utf-8"><title>The Pillars Group</title></head><body>'+html+'</body></html>');d.close();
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

  function renderMap(ticket) {
    loading(T("柔佛地图","Johor Map"));
    Promise.all([getIndustry(),load("/vendor/tools/leaflet.css?v="+V,true),load("/vendor/tools/leaflet.js?v="+V)]).then(function(parts){
      if(ticket!==generation)return;
      var list=parts[0],groups=Object.create(null),unplaced=[];
      list.forEach(function(x){(groups[x.area]||(groups[x.area]=[])).push(x);});
      var w=page.querySelector("[data-content]");
      w.innerHTML='<p class="tpg-tool-sub">'+T("点地图上的地区，查看该区盘源。原有的关键字搜索不变。","Select an area on the map to see its listings. Existing keyword search is unchanged.")+'</p>'
        +'<div class="tpg-map-layout"><div id="tpg-map" aria-label="'+T("柔佛地图","Johor Map")+'"></div><div class="tpg-map-side"><label>'+T("地区","Area")+'<select data-map-area><option value="">'+T("选择地区","Select an area")+'</option>'
        +Object.keys(groups).sort().map(function(a){return '<option value="'+esc(a)+'">'+esc(a)+' ('+groups[a].length+')</option>';}).join("")+'</select></label><div data-map-list></div></div></div>'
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
        var marker=L.circleMarker(p,{radius:Math.max(7,Math.min(19,6+Math.sqrt(rows.length)*1.7)),color:"#8b6230",weight:2,fillColor:"#E2B57E",fillOpacity:.85}).addTo(map);
        marker.bindTooltip(esc(a)+" · "+rows.length);
        marker.on("click",function(){showArea(a);});
      });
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
