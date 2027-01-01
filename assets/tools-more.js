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
              "答：银行贷款估价费一般由申请人支付，金额和所需时间视银行、估价师和产业而定。没有统一的全国收费和天数，以银行或估价师报价为准。"
            ],
            [
              "估价比售价低怎么办？",
              "答：银行通常按较低的价值计算贷款，买家可能要准备更多首付。也可以向银行了解估价依据，或按银行程序要求复核。不能要求银行必须按售价贷款。以银行为准。"
            ],
            [
              "LHDN 对成交价有疑问，会被提高印花税吗？",
              "答：有可能。转让印花税按市场价值计算。如果成交价低于市场价值，LHDN 可按评定的市场价值征收印花税。对估值有异议时，可按 LHDN 的程序提出，并准备买卖文件和估价资料。以 LHDN 的评定为准。"
            ],
            [
              "买卖前要不要自己做正式估价？",
              "答：不是每次买卖都必须自己委托估价，但正式估价有助于了解市场价值，也可在价格或印花税有争议时作为参考。银行贷款通常会安排银行估价。是否需要，视买卖和贷款情况而定。"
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

  // Johor district / mukim boundary overlay (geoBoundaries). Display only: never used by search or matching.
  function addBoundaryControls(map,w){
    var toggle=w.querySelector("[data-boundary-toggle]"),status=w.querySelector("[data-boundary-status]"),hit=w.querySelector("[data-boundary-hit]");
    if(!toggle)return;
    var layer=null,loading=false,attrib='<a href="https://www.geoboundaries.org/" target="_blank" rel="noopener">'+T("界线：geoBoundaries（CC BY 3.0 / CC BY 4.0）","Boundaries: geoBoundaries (CC BY 3.0 / CC BY 4.0)")+'</a>';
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
      if(!d&&u){d={properties:{name:u.properties.district}};}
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
      fetch("/assets/boundaries/johor-boundaries.geojson?v=boundaries-20270101").then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).then(function(data){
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
        +'<p class="tpg-tool-note">'+T("界线：geoBoundaries（CC BY 3.0 / CC BY 4.0）。仅供参考，不是地契正式界线。","Boundaries: geoBoundaries (CC BY 3.0 / CC BY 4.0). For reference only, not official title boundaries.")+'</p></div>'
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
