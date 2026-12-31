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
