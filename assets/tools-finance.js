/* Investment calculators. Frontend only; no database reads or writes. */
(function () {
  "use strict";
  function c(n) { return Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100; }
  function v(o, k) { var x = o[k]; return x === "" || x == null ? 0 : Number(x); }
  function instalment(p, annual, years) {
    if (!(p > 0)) return 0;
    var n = years * 12, r = annual / 1200;
    return r === 0 ? p / n : p * r / (1 - Math.pow(1 + r, -n));
  }
  function principal(payment, annual, years) {
    if (!(payment > 0)) return 0;
    var n = years * 12, r = annual / 1200;
    return r === 0 ? payment * n : payment * (1 - Math.pow(1 + r, -n)) / r;
  }
  function yieldCalc(o) {
    var price = v(o,"price"), annual = v(o,"rent") * 12;
    var vacancy = annual * v(o,"vacancy") / 12;
    var costs = v(o,"assessment") + v(o,"quit") + v(o,"maintenance") + v(o,"insurance") + v(o,"other");
    var noi = annual - vacancy - costs;
    var loan = o.loan ? price * v(o,"ltv") / 100 : 0;
    var monthly = o.loan ? c(instalment(loan, v(o,"rate"), v(o,"tenure"))) : 0;
    var cash = price - loan + v(o,"upfront");
    var flow = noi - monthly * 12;
    return {
      annual: annual, vacancy: vacancy, costs: costs, noi: noi,
      gross: annual / price * 100, net: noi / price * 100,
      multiple: annual > 0 ? price / annual : null,
      payback: noi > 0 ? price / noi : null,
      loan: loan, monthly: monthly, cash: cash, flow: flow,
      coc: o.loan && cash > 0 ? flow / cash * 100 : null
    };
  }
  function dsrTier(net) { return net < 5000 ? 50 : net <= 10000 ? 70 : 80; }
  function dsrCalc(o) {
    var income = o.basis === "gross" ? v(o,"gross") : v(o,"net");
    var max = Math.max(0, c(income * v(o,"target") / 100 - v(o,"commit")));
    var loan = Math.floor(principal(max, v(o,"rate"), v(o,"tenure")));
    var price = v(o,"price");
    var usable = price > 0 ? Math.min(loan, price) : loan;
    return { income: income, max: max, loan: loan, price: price,
      margin: price > 0 ? loan / price * 100 : null, usable: usable,
      down: price > 0 ? price - usable : null,
      newPayment: price > 0 ? c(instalment(usable, v(o,"rate"), v(o,"tenure"))) : max };
  }
  function parse(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y:y, m:mo, d:d };
  }
  function anniversary(a, n) {
    var y = a.y + n, d = a.d;
    if (a.m === 2 && d === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) d = 28;
    return y + "-" + String(a.m).padStart(2,"0") + "-" + String(d).padStart(2,"0");
  }
  function rpgtCalc(o) {
    var a = parse(o.buyDate), completed = 0;
    while (completed < 6 && o.sellDate > anniversary(a, completed + 1)) completed++;
    var category = o.category || "citizen";
    var individual = category === "citizen" || category === "pr" || category === "foreign";
    var part = category === "company" ? 2 : category === "foreign" || category === "foreignCompany" ? 3 : 1;
    var rate;
    if (completed < 3) rate = 30;
    else if (part === 3) rate = completed < 5 ? 30 : 10;
    else if (completed === 3) rate = 20;
    else if (completed === 4) rate = 15;
    else rate = part === 1 ? 0 : 10;
    var buyCosts = v(o,"stamp") + v(o,"buyLegal") + v(o,"buyAgent");
    var sellCosts = v(o,"sellLegal") + v(o,"sellAgent");
    var costs = buyCosts + sellCosts + v(o,"renovation");
    var gain = c(v(o,"sellPrice") - costs - v(o,"buyPrice"));
    var exemption = individual && gain > 0 ? Math.min(gain, Math.max(10000, gain * .1)) : 0;
    var privateResidence = !!o.privateResidence && (category === "citizen" || category === "pr");
    var chargeable = privateResidence || gain <= 0 ? 0 : c(gain - exemption);
    var tax = c(chargeable * rate / 100);
    var retentionRate = part === 1 ? 3 : part === 3 ? 7 : completed < 3 ? 5 : 3;
    var standardRetention = privateResidence ? 0 : c(v(o,"sellPrice") * retentionRate / 100);
    var useDeclared = !!o.declared && o.sellDate >= "2026-01-01";
    var retention = useDeclared ? Math.min(standardRetention, tax) : standardRetention;
    var sell = v(o,"sellPrice");
    return {
      completed: completed, year: completed + 1, rate: rate, part: part, individual: individual,
      buyCosts: buyCosts, sellCosts: sellCosts, costs: costs, gain: gain,
      exemption: c(exemption), privateResidence: privateResidence, chargeable: chargeable, tax: tax,
      retentionRate: retentionRate, standardRetention: standardRetention, retention: retention,
      balanceTax: c(Math.max(0, tax - retention)), refund: c(Math.max(0, retention - tax)),
      completion: c(sell - sellCosts - retention - v(o,"outstanding")),
      net: c(sell - sellCosts - tax - v(o,"outstanding")),
      profit: c(gain - tax),
      anniversary: [1,2,3,4,5].some(function (n) { return o.sellDate === anniversary(a,n); })
    };
  }
  var CALC = { yieldCalc:yieldCalc, dsrCalc:dsrCalc, rpgtCalc:rpgtCalc, instalment:instalment, principal:principal };
  if (typeof module !== "undefined" && module.exports) module.exports = CALC;

  var home = document.getElementById("pane-tools"), app = document.getElementById("app");
  if (!home || !app) return;
  function zh() { return /^zh/i.test(document.documentElement.lang || ""); }
  function T(z,e) { return zh() ? z : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g,function(x){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x];}); }
  function num(n) { return Number(n).toLocaleString("en-MY",{maximumFractionDigits:2}); }
  function money(n) { var x=c(n); return (x<0?"-":"")+"RM "+Math.abs(x).toLocaleString("en-MY",{minimumFractionDigits:Math.abs(x-Math.round(x))<.005?0:2,maximumFractionDigits:2}); }
  function pct(n) { return n == null ? "–" : n.toFixed(2)+"%"; }
  function today() {
    var p = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    var o={}; p.forEach(function(x){o[x.type]=x.value;}); return o.year+"-"+o.month+"-"+o.day;
  }

  var BASE = "https://www.hasil.gov.my/en/ckht/";
  var RPGT_SOURCES = [
    ["税率","Rates",BASE+"kadar-cukai-keuntungan-harta-tanah/"],
    ["日期","Dates",BASE+"tarikh-pelupusan-dan-tarikh-pemerolehan-2/"],
    ["可扣除费用","Allowable costs",BASE+"harga-pelupusan-dan-harga-pemerolehan/"],
    ["盈利计算","Chargeable gain",BASE+"penentuan-keuntungan-yang-boleh-dikenakan-cukai-atau-kerugian-dibenarkan/"],
    ["豁免","Exemptions",BASE+"pengecualian/"],
    ["买方预扣","Retention",BASE+"pegangan-dan-remitan-wang-oleh-pemeroleh/"]
  ];
  var CATS = [
    ["citizen","马来西亚公民（个人）","Malaysian citizen (individual)"],
    ["pr","永久居民 PR（个人）","Permanent resident (individual)"],
    ["foreign","非公民、非 PR（个人）","Non-citizen, non-PR (individual)"],
    ["company","马来西亚注册公司","Company incorporated in Malaysia"],
    ["foreignCompany","外国注册公司","Company incorporated outside Malaysia"]
  ];
  // Field: key, Chinese, English, default, options.
  function N(k,z,e,d,o){return Object.assign({k:k,z:z,e:e,d:d == null ? "" : String(d),type:"number"},o||{});}
  function S(k,z,e,list,d,o){return Object.assign({k:k,z:z,e:e,d:d,type:"select",list:list,wide:true},o||{});}
  function C(k,z,e,o){return Object.assign({k:k,z:z,e:e,d:false,type:"checkbox",wide:true},o||{});}
  function D(k,z,e,d){return {k:k,z:z,e:e,d:d||"",type:"date",required:true,wide:false};}
  function H(z,e,show){return {type:"heading",z:z,e:e,show:show};}
  function loan(o){return !!o.loan;}
  var TOOLS = {
    yield:{
      z:"回酬率计算",e:"Rental Yield Calculator",
      dz:"毛回酬、净回酬、回本年数和贷款后的现金回报",de:"Gross and net yield, payback and cash-on-cash return",
      path:'<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>',
      fields:function(){return [
        N("price","产业价格（RM）","Property price (RM)","",{required:true,positive:true}),
        N("rent","月租（RM）","Monthly rent (RM)","",{required:true,positive:true}),
        H("每年费用（选填）","Yearly costs (optional)"),
        N("assessment","每年门牌税（RM）","Annual assessment (RM)"),
        N("quit","每年地税（RM）","Annual quit rent (RM)"),
        N("maintenance","每年管理维修费（RM）","Annual maintenance (RM)"),
        N("insurance","每年保险费（RM）","Annual insurance (RM)"),
        N("vacancy","每年空置月数","Vacant months per year","",{max:12}),
        N("other","其他每年费用（RM）","Other annual costs (RM)"),
        H("贷款（选填）","Loan (optional)"),
        C("loan","加入贷款计算","Include a loan"),
        N("ltv","贷款比例（%）","Loan margin (%)",70,{show:loan,required:true,max:100}),
        N("rate","贷款年利率（%）","Annual interest rate (%)",4.5,{show:loan,required:true,max:100}),
        N("tenure","贷款年限（年）","Loan term (years)",30,{show:loan,required:true,positive:true,max:100}),
        N("upfront","其他初期自付费用（RM，选填）","Other upfront cash costs (RM, optional)","",{show:loan}),
      ];}
    },
    dsr:{
      z:"贷款能力 DSR",e:"Loan Eligibility (DSR)",
      dz:"按收入和现有供款，估算最高贷款额和贷款比例",de:"Estimate loan amount and margin from income and commitments",
      path:'<path d="M3 21h18M5 10h14M12 3l9 5H3zM7 10v8m5-8v8m5-8v8"/>',
      fields:function(){return [
        N("gross","每月总收入（RM）","Gross monthly income (RM)","",{required:true,positive:true}),
        N("net","每月净收入（RM）","Net monthly income (RM)","",{required:true,positive:true}),
        S("basis","用哪一种收入计算","Income used for calculation",[
          ["net","每月净收入","Net monthly income"],["gross","每月总收入","Gross monthly income"]],"net"),
        N("commit","现有每月供款及债务（RM）","Existing monthly commitments (RM)",0,{required:true,wide:true}),
        N("target","目标 DSR（%）","Target DSR (%)","",{required:true,positive:true,max:100}),
        N("rate","贷款年利率（%）","Annual interest rate (%)",4.5,{required:true,max:100}),
        N("tenure","贷款年限（年）","Loan term (years)",30,{required:true,positive:true,max:100}),
        N("price","产业价格（RM，选填）","Property price (RM, optional)","",{positive:true})
      ];}
    },
    rpgt:{
      z:"产业盈利税 RPGT",e:"Real Property Gains Tax",
      dz:"按卖方身份和持有年数，估算盈利税、预扣额和实得金额",de:"Estimate tax, buyer retention and net proceeds",
      path:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 14l6-6M9 9h.01M15 14h.01"/>',
      fields:function(){return [
        S("category","卖方身份","Seller (disposer) category",CATS,"citizen"),
        D("buyDate","买入日期（买卖合约日）","Acquisition date (SPA)"),
        N("buyPrice","买入价（RM）","Purchase price (RM)","",{required:true,positive:true}),
        D("sellDate","出售日期（买卖合约日）","Disposal date (SPA)",today()),
        N("sellPrice","出售价（RM）","Disposal price (RM)","",{required:true,positive:true}),
        H("买入费用（RM）","Acquisition costs (RM)"),
        N("stamp","过户印花税","Transfer stamp duty"),
        N("buyLegal","买入律师费","Purchase legal fees"),
        N("buyAgent","买入时支付的经纪费","Agent fees paid on purchase"),
        N("renovation","装修增值费用","Renovation / enhancement costs"),
        H("出售费用（RM）","Disposal costs (RM)"),
        N("sellAgent","出售经纪费","Selling agent fees"),
        N("sellLegal","出售律师费","Selling legal fees"),
        H("其他（选填）","Other (optional)"),
        N("outstanding","未还清贷款（RM）","Outstanding loan (RM)","",{wide:true}),
        C("privateResidence","使用一生一次的自住住宅豁免（已提交 CKHT 3）","Use once-in-a-lifetime private residence exemption (CKHT 3 submitted)",{show:function(o){return o.category==="citizen"||o.category==="pr";}}),
        C("declared","买方改按实际税额预扣（2026 年起，卖方须事先通知买方）","Buyer retains the declared tax (from 2026; seller must notify buyer beforehand)",{show:function(o){return !o.sellDate || o.sellDate>="2026-01-01";}})
      ];}
    }
  };
  function visible(f,o){return !f.show || f.show(o);}
  function validate(st){
    var o=st.v;
    for(var i=0;i<st.fields.length;i++){
      var f=st.fields[i];
      if(f.type!=="number" && f.type!=="date") continue;
      if(!visible(f,o)) continue;
      var x=o[f.k], empty=x===""||x==null;
      if(empty){
        if(f.required){
          var allEmpty=st.fields.every(function(g){return !g.required||g.type!=="number"||o[g.k]===""||o[g.k]==null||!g.positive;});
          if(allEmpty) return {initial:true,text:T("填写以上资料后会自动计算。","Enter the details above to calculate.")};
          return {text:T("请填写「"+f.z+"」。","Please enter "+f.e+".")};
        }
        continue;
      }
      if(f.type==="date"){
        if(!parse(x))return {text:T("请填写有效日期。","Enter a valid date.")};
        continue;
      }
      var n=Number(x);
      if(!isFinite(n)||n<0||(f.positive&&n<=0)||(f.max!=null&&n>f.max)){
        return {text:T("「"+f.z+"」的数值不正确。","Invalid value: "+f.e+".")};
      }
    }
    if(st.mode==="dsr" && Number(o.net)>Number(o.gross))return {text:T("每月净收入不能高于每月总收入。","Net monthly income cannot exceed gross monthly income.")};
    if(st.mode==="rpgt"){
      if(o.sellDate<o.buyDate)return {text:T("出售日期不能早于买入日期。","Disposal date cannot be before the acquisition date.")};
      if(o.sellDate<"2022-01-01")return {text:T("此计算器只适用于 2022 年 1 月 1 日或之后的出售。较早的交易需律师/税务确认。","This calculator supports disposals from 1 January 2022. For earlier disposals, confirm with a lawyer or tax adviser.")};
    }
    return null;
  }
  function activeValues(st){
    var o=Object.assign({},st.v);
    st.fields.forEach(function(f){if(f.k&&!visible(f,o))o[f.k]=f.type==="checkbox"?false:"";});
    return o;
  }
  function yearsText(n,en){return n==null?"–":n.toFixed(2)+(en?" years":" 年");}
  var DSR_Z="默认 DSR 按每月净收入自动设定：少于 RM5,000 为 50%；RM5,000 至 RM10,000（含）为 70%；超过 RM10,000 为 80%。可手动修改，最终以银行决定为准。";
  var DSR_E="Default DSR is set automatically from net monthly income: below RM5,000, 50%; RM5,000 to RM10,000 inclusive, 70%; above RM10,000, 80%. You can edit it. The bank makes the final decision.";
  function dsrInfo(en){
    var o=st.v, net=o.net===""||o.net==null?NaN:Number(o.net);
    var has=isFinite(net)&&net>0;
    var amount=has?"RM"+Number(net).toLocaleString("en-MY",{maximumFractionDigits:2}):"";
    var manual=o.target===""||o.target==null?"":o.target;
    if(st.dsrManual){
      if(!has)return en?"Manual DSR: "+(manual===""?"–":manual+"%"):"手动 DSR："+(manual===""?"–":manual+"%");
      return en?"Net income "+amount+" → Manual DSR "+(manual===""?"–":manual+"%")+" (automatic tier: "+dsrTier(net)+"%)":
        "净收入 "+amount+" → 手动 DSR "+(manual===""?"–":manual+"%")+"（按收入自动为 "+dsrTier(net)+"%）";
    }
    if(!has)return en?"Enter net monthly income to set DSR automatically.":"填写每月净收入后会自动设定 DSR。";
    return en?"Net income "+amount+" → DSR "+dsrTier(net)+"%":"净收入 "+amount+" → DSR "+dsrTier(net)+"%";
  }
  function report(st,en){
    var o=activeValues(st), info=[], rows=[], notes=[], pdfNotes=[];
    function L(z,e){return en?e:z;}
    function I(z,e,val){info.push(L(z,e)+L("：",": ")+val);}
    function R(z,e,val,strong,main){rows.push({z:z,e:e,val:val,strong:!!strong,main:main!==false});}
    function note(z,e,inPdf){notes.push(L(z,e));if(inPdf)pdfNotes.push(L(z,e));}
    var title=L(TOOLS[st.mode].z,TOOLS[st.mode].e);
    if(st.mode==="yield"){
      var y=yieldCalc(o);
      I("产业价格","Property price",money(v(o,"price")));
      I("月租","Monthly rent",money(v(o,"rent")));
      R("全年租金","Annual gross rent",money(y.annual));
      R("空置损失","Vacancy loss",money(y.vacancy),false,y.vacancy>0);
      R("每年费用合计","Total yearly costs",money(y.costs));
      R("每年净租金收入","Annual net rental income",money(y.noi));
      R("毛回酬率","Gross yield",pct(y.gross),true);
      R("净回酬率","Net yield",pct(y.net),true);
      R("售价相当于几年租金","Price per year of rent",yearsText(y.multiple,en));
      R("回本年数（扣除费用后）","Payback period (net)",yearsText(y.payback,en),true);
      if(o.loan){
        R("贷款金额","Loan amount",money(y.loan));
        R("每月供款","Monthly instalment",money(y.monthly),true);
        R("自付现金","Cash invested",money(y.cash));
        R("贷款后每年现金流","Annual cash flow after loan",money(y.flow));
        R("现金回报率","Cash-on-cash return",y.coc==null?"–":pct(y.coc),true);
      }
      note("估算。毛回酬率＝全年租金÷产业价格；净回酬率＝扣除空置和每年费用后的租金÷产业价格。回本年数按产业价格÷每年净租金收入，不含贷款。",
        "Estimate. Gross yield = annual rent ÷ property price. Net yield = rent after vacancy and yearly costs ÷ property price. Payback = property price ÷ annual net rental income, before loan payments.",true);
      if(o.loan)note("现金回报率＝贷款后每年现金流÷自付现金。自付现金＝首付＋其他初期自付费用。",
        "Cash-on-cash return = annual cash flow after loan payments ÷ cash invested. Cash invested = down payment + other upfront cash costs.",true);
      note("未计算租金所得税、产业升值和出售费用。","Rental income tax, appreciation and selling costs are excluded.",false);
    } else if(st.mode==="dsr"){
      var d=dsrCalc(o);
      I("计算用的收入","Income used",L(o.basis==="gross"?"每月总收入 ":"每月净收入 ",o.basis==="gross"?"Gross monthly income ":"Net monthly income ")+money(d.income));
      I("目标 DSR","Target DSR",num(v(o,"target"))+"% "+(st.dsrManual?L("（手动）","(manual)"):L("（按净收入自动）","(automatic, based on net income)")));
      info.push(dsrInfo(en));
      I("现有每月供款及债务","Existing monthly commitments",money(v(o,"commit")));
      I("利率及年限","Interest rate and term",num(v(o,"rate"))+"%"+" · "+num(v(o,"tenure"))+L(" 年"," years"));
      R("估算最高每月供款","Estimated maximum monthly instalment",money(d.max),true);
      R("估算最高贷款额","Estimated maximum loan",money(d.loan),true);
      R("现有债务 DSR","Current DSR",pct(v(o,"commit")/d.income*100));
      if(d.price>0){
        I("产业价格","Property price",money(d.price));
        R("估算贷款比例","Estimated loan margin",pct(d.margin),true);
        R("该产业可估算的贷款额","Estimated loan for this property",money(d.usable),false,d.margin>100);
        R("最少首付","Minimum down payment",money(d.down),true);
        var pay=d.newPayment;
        R("按上述贷款计算的每月供款","Monthly instalment for this loan",money(pay));
        R("新贷款后的 DSR（总收入）","DSR after new loan (gross income)",pct((v(o,"commit")+pay)/v(o,"gross")*100));
        R("新贷款后的 DSR（净收入）","DSR after new loan (net income)",pct((v(o,"commit")+pay)/v(o,"net")*100));
        if(d.margin>100)note("按还款能力算出的贷款额高于产业价格，贷款比例显示为实际比值；首付以 0 计算。实际贷款比例仍受银行上限限制。",
          "Affordability exceeds the property price. The margin shown is the calculated ratio; down payment is shown as zero. The bank's maximum margin still applies.",true);
      }
      if(d.max===0)note("现有债务已达到或超过目标 DSR，按此设置没有额外还款空间。","Existing commitments meet or exceed the target DSR, leaving no capacity for a new instalment.",true);
      note("估算。"+DSR_Z,
        "Estimate only. "+DSR_E,true);
      note("最高每月供款＝收入×目标 DSR－现有每月债务。贷款比例＝最高贷款额÷产业价格。首付未包括印花税、律师费等费用。",
        "Maximum monthly instalment = income × target DSR − existing monthly commitments. Loan margin = maximum loan ÷ property price. Down payment excludes stamp duty, legal fees and other costs.",false);
    } else {
      var r=rpgtCalc(o), cat=CATS.filter(function(x){return x[0]===o.category;})[0];
      I("卖方身份","Seller",L(cat[1],cat[2]));
      I("买入","Acquisition",o.buyDate+" · "+money(v(o,"buyPrice")));
      I("出售","Disposal",o.sellDate+" · "+money(v(o,"sellPrice")));
      R("持有期间","Holding period",r.completed>=5?L("第 6 年或之后","6th year onwards"):L("第 "+r.year+" 年","Year "+r.year));
      R("买入费用","Acquisition costs",money(r.buyCosts));
      R("装修增值费用","Renovation / enhancement",money(v(o,"renovation")),false,v(o,"renovation")>0);
      R("出售费用","Disposal costs",money(r.sellCosts));
      R(r.gain<0?"亏损":"扣除费用后的盈利",r.gain<0?"Loss":"Gain after costs",money(r.gain));
      if(r.privateResidence)R("自住住宅豁免","Private residence exemption",money(Math.max(0,r.gain)));
      else if(r.individual)R("个人豁免（RM 10,000 或 10%）","Individual exemption (RM 10,000 or 10%)",money(r.exemption));
      R("应税盈利","Chargeable gain",money(r.chargeable));
      R("RPGT 税率","RPGT rate",r.rate+"%");
      R("应付产业盈利税","RPGT payable",money(r.tax),true);
      R(r.privateResidence?"买方预扣（须已提交 CKHT 3）":o.declared?"买方预扣（按申报税额）":"买方标准预扣（售价的 "+r.retentionRate+"%）",
        r.privateResidence?"Buyer retention (CKHT 3 required)":o.declared?"Buyer retention (declared tax)":"Standard buyer retention ("+r.retentionRate+"% of price)",money(r.retention),true);
      if(r.balanceTax>0)R("卖方须补缴税款","Balance of tax payable by seller",money(r.balanceTax));
      if(r.refund>0)R("多扣税款（可向 LHDN 申请退还）","Excess retention (refund from LHDN)",money(r.refund));
      R("交易完成时卖方收到的现金","Cash to seller at completion",money(r.completion));
      R("卖方最终实得金额（扣税后）","Final net proceeds to seller after tax",money(r.net),true);
      if(v(o,"stamp")>0)note("过户印花税已计入扣除；印花税是否可扣除：需律师/税务确认。贷款合约的印花税和律师费、贷款利息不计入。",
        "Transfer stamp duty has been deducted; deductibility: confirm with a lawyer or tax adviser. Loan agreement stamp duty, loan legal fees and loan interest are excluded.",true);
      if(r.anniversary)note("出售日期刚好是买入周年日。本计算仍按上一个持有年段的税率；当日税率需律师/税务确认。",
        "The disposal date is an acquisition anniversary. This calculation uses the ending holding period; confirm the applicable rate with a lawyer or tax adviser.",true);
      if(r.part===1&&o.buyDate<"2013-01-01")note("公民或 PR 在 2013 年 1 月 1 日前买入的产业可能须按 2013 年 1 月 1 日市值计算。本计算使用所填金额：需律师/税务确认。",
        "A citizen's or PR's property acquired before 1 January 2013 may be based on its market value on 1 January 2013. This uses the amounts entered: confirm with a lawyer or tax adviser.",true);
      if(o.buyDate<"1970-01-01")note("1970 年前买入的产业：需律师/税务确认。","Property acquired before 1970: confirm with a lawyer or tax adviser.",false);
      if(o.sellDate>"2026-12-31")note("2027 年或之后的出售，税率如有新预算案更改：需律师/税务确认。","For disposals in 2027 or later, confirm any budget changes with a lawyer or tax adviser.",false);
      if(r.privateResidence)note("自住住宅豁免只限公民或 PR，一生一次。","The private residence exemption is available once in a lifetime to citizens or PRs only.",true);
      note("买方预扣是预缴税款，不是额外税费。最终实得金额＝售价－出售费用－产业盈利税－未还清贷款，已计及多扣税款的退还。",
        "Buyer retention is an advance tax payment, not an additional tax. Final net proceeds = disposal price − selling costs − RPGT − outstanding loan, including any refund of excess retention.",true);
      note("按一名卖方出售全部权益计算。持有期以买卖合约日期计算；如须政府或州政府批准，以批准日期为准。联合拥有、分期出售、赠与、继承、以前的亏损及其他豁免：需律师/税务确认。",
        "Calculated for one seller disposing of the entire interest. Holding period uses SPA dates, or government/state approval dates where approval is required. Joint ownership, partial disposals, gifts, inheritance, previous losses and other exemptions: confirm with a lawyer or tax adviser.",false);
      note("装修只包括能提升或维持产业价值、且出售时仍反映其价值的支出，须保留单据。贷款利息不可扣除。",
        "Renovation covers expenditure that enhances or preserves the property's value and is reflected at disposal. Keep receipts. Loan interest is not deductible.",false);
    }
    if(o.listing)info.unshift(L("盘源编号：","Listing: ")+o.listing);
    return {title:title,info:info,rows:rows,notes:notes,pdfNotes:pdfNotes};
  }

  var dialog=document.createElement("dialog"), st=null, previous=null, pdfLoading=null;
  dialog.id="tpg-finance-dialog";
  dialog.className="tpg-tools";
  dialog.setAttribute("aria-labelledby","tpg-finance-title");
  app.appendChild(dialog);

  function label(z,e){return '<span class="tpg-fin-label">'+esc(T(z,e))+(zh()?'<small>'+esc(e)+'</small>':'')+'</span>';}
  function agent(){
    var a={};
    if(window.TPGMoreTools&&window.TPGMoreTools.agent)a=window.TPGMoreTools.agent();
    else{var me=(window.TPG&&window.TPG.access)||{};a={name:me.full_name||"",phone:me.phone||"",ren:me.ren||me.ren_no||""};}
    var card=st&&st.card||{};
    return {name:String(card.name!=null?card.name:a.name||""),phone:String(card.phone!=null?card.phone:a.phone||""),ren:String(card.ren!=null?card.ren:a.ren||"")};
  }
  function input(f){
    var value=st.v[f.k], attrs=' data-fin="'+f.k+'"';
    if(f.type==="heading")return '<h3 class="tpg-section-title tpg-fin-wide" data-fin-wrap="'+f.k+'">'+label(f.z,f.e)+'</h3>';
    if(f.type==="checkbox")return '<label class="tpg-check tpg-fin-wide" data-fin-wrap="'+f.k+'"><input type="checkbox"'+attrs+(value?' checked':'')+'>'+label(f.z,f.e)+'</label>';
    var control;
    if(f.type==="select")control='<select'+attrs+'>'+f.list.map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===value?' selected':'')+'>'+esc(T(x[1],x[2]))+'</option>';}).join("")+'</select>';
    else if(f.type==="date")control='<input type="date"'+attrs+' value="'+esc(value)+'">';
    else if(f.type==="text")control='<input type="text" maxlength="30"'+attrs+' value="'+esc(value)+'">';
    else control='<input type="number" inputmode="decimal" min="0"'+(st.mode==="dsr"&&f.k==="target"?' placeholder="'+T("自动","Auto")+'"':'')+(f.max!=null?' max="'+f.max+'"':'')+' step="any"'+attrs+' value="'+esc(value)+'">';
    return '<label class="'+(f.wide?'tpg-fin-wide':'')+'" data-fin-wrap="'+f.k+'">'+label(f.z,f.e)+control+'</label>';
  }
  function render(){
    if(!st)return;
    var t=TOOLS[st.mode], a=agent();
    var openCard=!!dialog.querySelector("[data-fin-cardbox][open]");
    var openRates=!!dialog.querySelector("[data-fin-rates][open]");
    var h='<div class="tpg-dialog-head"><h2 id="tpg-finance-title">'+esc(T(t.z,t.e))+(zh()?'<small class="tpg-fin-en">'+esc(t.e)+'</small>':'')+'</h2><button type="button" class="tpg-secondary" data-fin-close aria-label="'+T("关闭","Close")+'">'+T("关闭","Close")+'</button></div>';
    h+='<p class="tpg-tool-note">'+T("估算，仅供参考。","Estimate for reference only.")+'</p><div class="tpg-fields">';
    h+=input({k:"listing",z:"盘源编号（选填）",e:"Listing code (optional)",type:"text",wide:true});
    h+=st.fields.map(input).join("")+'</div>';
    if(st.mode==="dsr")h+='<div class="tpg-fin-dsr"><span data-fin-dsr-tier aria-live="polite"></span><button type="button" class="tpg-secondary" data-fin-dsr-auto hidden>'+T("按收入自动","Auto by income")+'</button></div><p class="tpg-tool-note">'+T(DSR_Z,DSR_E)+'</p>';
    h+='<div class="tpg-result" aria-live="polite" data-fin-result></div><div data-fin-notes></div>';
    if(st.mode==="rpgt"){
      h+='<details class="tpg-fin-details" data-fin-rates'+(openRates?' open':'')+'><summary>'+T("查看 RPGT 税率表","View RPGT rates")+'</summary><div class="tpg-result"><table class="tpg-fin-rates"><thead><tr><th>'+T("持有期","Period")+'</th><th>'+T("公民 / PR","Citizens / PR")+'</th><th>'+T("马来西亚公司","Malaysian companies")+'</th><th>'+T("外国人 / 外国公司","Foreigners / foreign companies")+'</th></tr></thead><tbody>'
      +[[T("1–3 年","Years 1–3"),30,30,30],[T("第 4 年","Year 4"),20,20,30],[T("第 5 年","Year 5"),15,15,30],[T("第 6 年起","Year 6+"),0,10,10]].map(function(r){return '<tr><th scope="row">'+r[0]+'</th><td>'+r[1]+'%</td><td>'+r[2]+'%</td><td>'+r[3]+'%</td></tr>';}).join("")
      +'</tbody></table></div><p class="tpg-tool-note">'+T("买方标准预扣：公民 / PR 为售价的 3%；马来西亚公司 3 年内 5%，第 4 年起 3%；外国人 / 外国公司 7%。2026 年起，如卖方事先通知，买方可选择只预扣申报税额。","Standard buyer retention: citizens / PR 3% of price; Malaysian companies 5% within 3 years and 3% from year 4; foreigners / foreign companies 7%. From 2026, if the seller notifies the buyer beforehand, the buyer may retain only the declared tax.")+'</p></details>'
      +'<p class="tpg-tool-note">'+T("来源：Real Property Gains Tax Act 1976（经修订）及 LHDN：","Sources: Real Property Gains Tax Act 1976 (as amended) and LHDN: ")
      +RPGT_SOURCES.map(function(s){return '<a href="'+s[2]+'" target="_blank" rel="noopener noreferrer">LHDN '+esc(T(s[0],s[1]))+'</a>';}).join(" · ")
      +'</p>';
    }
    h+='<div class="tpg-fin-share"><div class="tpg-share-actions"><label>'+T("分享语言","Message language")+'<select data-fin-lang><option value="zh"'+(st.lang==="zh"?' selected':'')+'>中文</option><option value="en"'+(st.lang==="en"?' selected':'')+'>English</option></select></label>'
      +'<button type="button" class="tpg-share-wa" data-fin-wa disabled>'+T("生成 WhatsApp","Generate WhatsApp")+'</button>'
      +'<button type="button" class="tpg-secondary" data-fin-copy disabled>'+T("复制","Copy")+'</button></div>'
      +'<p class="tpg-tool-note" data-fin-copy-status role="status" hidden></p></div>'
      +'<div class="tpg-cost-pdf"><button type="button" class="tpg-share-wa" data-fin-pdf disabled>'+T("生成 PDF","Generate PDF")+'</button>'
      +'<details data-fin-cardbox'+(openCard?' open':'')+'><summary>'+T("PDF 上的本人名片","Your contact card on the PDF")+'</summary><div class="tpg-fields tpg-three">'
      +'<label>'+T("姓名","Name")+'<input data-fin-agent="name" maxlength="80" value="'+esc(a.name)+'"></label>'
      +'<label>'+T("电话","Phone")+'<input data-fin-agent="phone" maxlength="30" value="'+esc(a.phone)+'"></label>'
      +'<label>REN<input data-fin-agent="ren" maxlength="40" value="'+esc(a.ren)+'"></label></div></details>'
      +'<p class="tpg-tool-note" data-fin-pdf-status role="status">'+T("生成中文 PDF。","Creates a Chinese PDF.")+'</p></div>';
    var scroll=dialog.scrollTop;
    dialog.innerHTML=h;
    update();
    dialog.scrollTop=scroll;
  }
  function update(){
    if(!st)return;
    var o=st.v;
    if(st.mode==="dsr"){
      if(!st.dsrManual){
        var net=Number(o.net);
        o.target=o.net!==""&&o.net!=null&&isFinite(net)&&net>0?String(dsrTier(net)):"";
        var target=dialog.querySelector('[data-fin="target"]');
        if(target&&target.value!==o.target)target.value=o.target;
      }
      var tier=dialog.querySelector("[data-fin-dsr-tier]");
      if(tier){
        var detail=dsrInfo(!zh());
        if(o.basis==="gross")detail+=T("（贷款额目前按总收入计算）"," (loan currently calculated from gross income)");
        tier.textContent=detail;
      }
      var auto=dialog.querySelector("[data-fin-dsr-auto]");
      if(auto)auto.hidden=!st.dsrManual;
    }
    st.fields.forEach(function(f){
      var w=dialog.querySelector('[data-fin-wrap="'+f.k+'"]');
      if(w)w.hidden=!visible(f,o);
    });
    var err=validate(st), box=dialog.querySelector("[data-fin-result]"), notes=dialog.querySelector("[data-fin-notes]");
    st.valid=!err;
    if(err){
      box.innerHTML='<p class="'+(err.initial?'tpg-tool-note':'tpg-error')+'">'+esc(err.text)+'</p>';
      notes.innerHTML="";
    }else{
      var r=report(st,!zh());
      box.innerHTML='<h3 class="tpg-section-title">'+esc(T("计算结果（估算）","Results (estimate)"))+'</h3><table><tbody>'
        +r.rows.filter(function(x){return x.main;}).map(function(x){
          return '<tr'+(x.strong?' class="tpg-total"':'')+'><th scope="row">'+esc(T(x.z,x.e))+(zh()?'<small class="tpg-fin-en">'+esc(x.e)+'</small>':'')+'</th><td>'+esc(x.val)+'</td></tr>';
        }).join("")+'</tbody></table>';
      notes.innerHTML=r.notes.map(function(n){return '<p class="tpg-tool-note">'+esc(n)+'</p>';}).join("");
    }
    ["wa","copy","pdf"].forEach(function(k){
      var b=dialog.querySelector("[data-fin-"+k+"]");
      if(b)b.disabled=!!err||(k==="pdf"&&!!st.busy);
    });
    var cp=dialog.querySelector("[data-fin-copy-status]");
    if(cp)cp.hidden=true;
    var fb=dialog.querySelector("[data-fin-fallback]");if(fb)fb.remove();
  }
  function share(){
    if(!st||!st.valid)return "";
    var en=st.lang==="en",r=report(st,en),a=agent();
    var out=["*"+r.title+(en?" (Estimate)":"（估算）")+"*"].concat(r.info,[""]);
    r.rows.filter(function(x){return x.main;}).forEach(function(x){
      var line=(en?x.e:x.z)+(en?": ":"：")+x.val;
      out.push(x.strong?"*"+line+"*":"• "+line);
    });
    out.push("");
    out=out.concat(r.pdfNotes);
    out.push(disclaimer(en));
    if(st.mode==="rpgt")out.push((en?"Source: LHDN ":"来源：LHDN ")+RPGT_SOURCES[0][2],RPGT_SOURCES[5][2]);
    var contact=[a.name,a.phone,a.ren].filter(Boolean).join(" · ");
    if(contact)out.push("",contact);
    return out.join("\n");
  }
  function disclaimer(en){
    if(!st)return "";
    if(st.mode==="dsr")return en?"This calculation is for reference only. Final approval is decided by the bank.":"本计算仅供参考，最终贷款批准以银行为准。";
    if(st.mode==="rpgt")return en?"This calculation is for reference only. Accurate figures must be confirmed by a lawyer or tax adviser.":"本计算仅供参考，准确金额须由律师或税务顾问确认。";
    return en?"This calculation is for reference only. Actual figures may differ.":"本计算仅供参考，实际金额可能不同。";
  }
  function copy(){
    var text=share();if(!text)return;
    var session=st;
    function done(ok){
      if(st!==session)return;
      var s=dialog.querySelector("[data-fin-copy-status]");
      s.hidden=false;s.textContent=ok?T("已复制。","Copied."):T("无法自动复制，请手动复制下面的文字。","Could not copy automatically. Copy the text below.");
      if(!ok){
        var old=dialog.querySelector("[data-fin-fallback]");if(old)old.remove();
        var ta=document.createElement("textarea");ta.readOnly=true;ta.rows=10;ta.value=text;ta.setAttribute("data-fin-fallback","");
        dialog.querySelector(".tpg-fin-share").appendChild(ta);ta.focus();ta.select();
      }
    }
    function fallback(){
      var ta=document.createElement("textarea");ta.value=text;ta.style.cssText="position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
      dialog.appendChild(ta);var ok=false;
      try{ta.select();ok=document.execCommand("copy");}catch(e){}
      ta.remove();done(ok);
    }
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(function(){done(true);},fallback);
    else fallback();
  }
  function loadContact(){
    return window.TPGMoreTools&&window.TPGMoreTools.loadContact?window.TPGMoreTools.loadContact():Promise.resolve();
  }
  document.addEventListener("tpg-agent-contact",function(){
    var input=dialog.querySelector('[data-fin-agent="phone"]');
    if(input&&st&&st.card.phone==null)input.value=agent().phone;
  });
  function loadPdf(){
    if(window.jspdf&&window.jspdf.jsPDF)return Promise.resolve();
    if(!pdfLoading)pdfLoading=new Promise(function(resolve,reject){
      var el=document.createElement("script");el.src="/vendor/tools/jspdf.umd.min.js?v=finance-tools-20261230";
      el.onload=function(){if(window.jspdf&&window.jspdf.jsPDF)resolve();else{pdfLoading=null;el.remove();reject(new Error("PDF library unavailable"));}};
      el.onerror=function(){pdfLoading=null;el.remove();reject(new Error("PDF library unavailable"));};
      document.head.appendChild(el);
    });
    return pdfLoading;
  }
  function pdf(){
    if(!st||!st.valid||st.busy)return;
    var session=st,r=report(st,false),a=agent(),mode=st.mode;
    var dis=disclaimer(false),disEn=disclaimer(true);
    session.busy=true;
    var status=dialog.querySelector("[data-fin-pdf-status]");
    status.textContent=T("正在生成 PDF…","Creating PDF…");
    dialog.querySelector("[data-fin-pdf]").disabled=true;
    var contactReady=loadContact();
    Promise.all([loadPdf(),document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve(),contactReady]).then(function(){
      if(session.closed)return;
      a=agent();
      var font='"Noto Sans CJK SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
      var doc=new window.jspdf.jsPDF({orientation:"p",unit:"mm",format:"a4",compress:true});
      var pages=[],canvas,ctx,y=0,left=70,width=1100;
      function wrap(text,max,size,bold){
        ctx.font=(bold?"700 ":"400 ")+size+"px "+font;
        var tokens=String(text||"").match(/[A-Za-z0-9][A-Za-z0-9.,%:/@+\-]*|\s+|[\s\S]/g)||[];
        var out=[],line="";
        tokens.forEach(function(t){
          if(ctx.measureText(line+t).width<=max){line+=t;return;}
          if(line.trim()){out.push(line.trim());line="";}
          if(/^\s+$/.test(t))return;
          Array.from(t).forEach(function(ch){if(line&&ctx.measureText(line+ch).width>max){out.push(line);line=ch;}else line+=ch;});
        });
        if(line.trim())out.push(line.trim());
        return out.length?out:[""];
      }
      function text(t,size,color,bold){
        wrap(t,width,size,bold).forEach(function(line){
          ensure(size+9);
          ctx.font=(bold?"700 ":"400 ")+size+"px "+font;ctx.fillStyle=color||"#222";ctx.textAlign="left";
          ctx.fillText(line,left,y+size);y+=size+9;
        });
      }
      function newPage(){
        canvas=document.createElement("canvas");canvas.width=1240;canvas.height=1754;ctx=canvas.getContext("2d");
        pages.push(canvas);
        ctx.fillStyle="#fff";ctx.fillRect(0,0,1240,1754);
        ctx.fillStyle="#29231b";ctx.fillRect(0,0,1240,190);
        ctx.fillStyle="#c9a06a";ctx.fillRect(0,190,1240,8);
        y=28;text("The Pillars Group",40,"#e2b57e",true);
        y=91;text(r.title+"（参考）",44,"#fff",true);
        ctx.textAlign="right";ctx.font="22px "+font;ctx.fillStyle="#eee";ctx.fillText(today(),left+width,65);ctx.textAlign="left";
        y=222;
      }
      var limit=1360;
      function ensure(h){if(y+h>limit)newPage();}
      newPage();
      r.info.forEach(function(t){text(t,23,"#444",false);});
      y+=16;
      r.rows.filter(function(x){return x.main;}).forEach(function(row,i){
        var size=24,l=wrap(row.z,650,size,row.strong),rr=wrap(row.val,370,size,row.strong);
        var count=Math.max(l.length,rr.length),h=Math.max(54,count*30+18);
        ensure(h);
        ctx.fillStyle=row.strong?"#eee2ce":i%2===0?"#faf7f1":"#fff";ctx.fillRect(left,y,width,h);
        ctx.font=(row.strong?"700 ":"400 ")+size+"px "+font;ctx.fillStyle=row.strong?"#5e4320":"#222";
        ctx.textAlign="left";l.forEach(function(t,j){ctx.fillText(t,left+18,y+(h-l.length*30)/2+size+j*30);});
        ctx.textAlign="right";rr.forEach(function(t,j){ctx.fillText(t,left+width-18,y+(h-rr.length*30)/2+size+j*30);});
        ctx.textAlign="left";ctx.fillStyle="#ddd2c1";ctx.fillRect(left,y+h-1,width,1);y+=h;
      });
      y+=18;
      ensure(60);
      r.pdfNotes.forEach(function(t){text(t,20,"#555",false);y+=3;});
      if(mode==="rpgt"){
        text("来源：Real Property Gains Tax Act 1976（经修订）；LHDN 产业盈利税页面",18,"#555",false);
        text("https://www.hasil.gov.my/en/ckht/",18,"#555",false);
      }
      pages.forEach(function(p,i){
        canvas=p;ctx=p.getContext("2d");
        ctx.fillStyle="#a57d43";ctx.fillRect(left,1390,width,3);
        function fixed(t,yy,size,color,bold,x){
          ctx.font=(bold?"700 ":"400 ")+size+"px "+font;ctx.fillStyle=color;ctx.textAlign="left";
          wrap(t,width-36,size,bold).slice(0,1).forEach(function(line){
            ctx.font=(bold?"700 ":"400 ")+size+"px "+font;
            ctx.fillText(line,x==null?left:x,yy+size);
          });
        }
        // Fit the contact card without discarding long names.
        var nameLines=wrap("您的房产经纪"+(a.name?"："+a.name:""),width,26,true).slice(0,2);
        var ay=1404;
        nameLines.forEach(function(t){fixed(t,ay,26,"#222",true);ay+=32;});
        var contact=[a.phone,a.ren].filter(Boolean).join("    ");
        fixed((contact?contact+"    ·    ":"")+"The Pillars Group · The Roof Realty",Math.max(ay,1470),20,"#444",false);
        ctx.fillStyle="#f5efe5";ctx.fillRect(left,1540,width,165);
        var dy=1554;
        fixed(dis,dy,27,"#30251a",true,left+18);dy+=45;
        wrap(disEn,width-36,20,false).forEach(function(t){fixed(t,dy,20,"#444",false,left+18);dy+=28;});
        if(pages.length>1){ctx.textAlign="right";ctx.font="18px "+font;ctx.fillStyle="#777";ctx.fillText((i+1)+" / "+pages.length,left+width,1736);ctx.textAlign="left";}
        if(i)doc.addPage("a4","p");
        doc.addImage(p.toDataURL("image/jpeg",.92),"JPEG",0,0,210,297);
      });
      var id=String(session.v.listing||"").replace(/[^A-Za-z0-9_-]/g,"");
      doc.save("TPG-"+mode+(id?"-"+id:"")+".pdf");
      if(st===session)setStatus(T("PDF 已下载。","PDF downloaded."));
    }).catch(function(err){
      console.error("TPG finance PDF:",err);
      if(st===session)setStatus(T("PDF 生成失败，请重试。","Could not create the PDF. Please try again."));
    }).then(function(){
      session.busy=false;
      if(st===session){var b=dialog.querySelector("[data-fin-pdf]");if(b)b.disabled=!st.valid;}
    });
  }
  function setStatus(t){var s=dialog.querySelector("[data-fin-pdf-status]");if(s)s.textContent=t;}
  function close(){
    if(dialog.open)dialog.close();
    if(st)st.closed=true;
    st=null;dialog.innerHTML="";
    try{if(previous&&previous.isConnected&&previous.focus)previous.focus();}catch(e){}
  }
  function open(mode){
    if(!TOOLS[mode]||app.hidden)return;
    previous=document.activeElement;
    var fields=TOOLS[mode].fields(),values={listing:""};
    fields.forEach(function(f,i){if(f.type==="heading")f.k="_h"+i;else values[f.k]=f.d;});
    st={mode:mode,fields:fields,v:values,lang:zh()?"zh":"en",card:{}};
    dialog.innerHTML="";render();dialog.scrollTop=0;
    if(!dialog.open)dialog.showModal();
    loadContact();
  }
  function edit(e){
    if(!st)return;
    var el=e.target;
    if(el.hasAttribute("data-fin-agent")){st.card[el.getAttribute("data-fin-agent")]=el.value;return;}
    if(el.hasAttribute("data-fin-lang")){st.lang=el.value==="en"?"en":"zh";return;}
    if(!el.hasAttribute("data-fin"))return;
    var key=el.getAttribute("data-fin");
    st.v[key]=el.type==="checkbox"?el.checked:el.value;
    if(st.mode==="dsr"&&key==="target")st.dsrManual=true;
    // Avoid rebuilding the share/status area on blur; use change only for selects and checkboxes.
    update();
  }
  dialog.addEventListener("input",function(e){if(e.target.tagName!=="SELECT"&&e.target.type!=="checkbox")edit(e);});
  dialog.addEventListener("change",function(e){if(e.target.tagName==="SELECT"||e.target.type==="checkbox")edit(e);});
  dialog.addEventListener("cancel",function(e){e.preventDefault();close();});
  dialog.addEventListener("click",function(e){
    var t=e.target;
    if(t===dialog){var r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();return;}
    if(t.closest("[data-fin-close]")){close();return;}
    if(t.closest("[data-fin-dsr-auto]")){if(st&&st.mode==="dsr"){st.dsrManual=false;update();}return;}
    if(t.closest("[data-fin-wa]")){var text=share();if(text)window.open("https://wa.me/?text="+encodeURIComponent(text),"_blank","noopener,noreferrer");return;}
    if(t.closest("[data-fin-copy]")){copy();return;}
    if(t.closest("[data-fin-pdf]"))pdf();
  });
  function decorate(){
    var wrap=home.querySelector(".tpg-tools-wrap");
    if(!wrap||wrap.querySelector("[data-fin-section]"))return;
    var h=document.createElement("h3");h.className="tpg-section-title";h.setAttribute("data-fin-section","");
    h.textContent=T("投资、贷款和税务","Investment, Loans and Tax");
    var g=document.createElement("div");g.className="tpg-tool-grid";g.setAttribute("data-fin-grid","");
    g.innerHTML=Object.keys(TOOLS).map(function(k){
      var t=TOOLS[k];
      return '<button type="button" class="tpg-tool-card" data-fin-tool="'+k+'"><svg class="tpg-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+t.path+'</svg><span><strong>'+esc(T(t.z,t.e))+'</strong>'
        +(zh()?'<small class="tpg-tool-accent">'+esc(t.e)+'</small>':'')+'<small>'+esc(T(t.dz,t.de))+'</small></span></button>';
    }).join("");
    var grids=wrap.querySelectorAll(":scope > .tpg-tool-grid");
    if(grids.length)grids[0].after(h,g);else wrap.append(h,g);
  }
  home.addEventListener("click",function(e){var b=e.target.closest("[data-fin-tool]");if(b)open(b.getAttribute("data-fin-tool"));});
  document.addEventListener("tpg-langchange",function(){setTimeout(function(){decorate();if(st)render();},0);});
  // tools.js rebuilds the hub on language changes; restore this section afterwards.
  new MutationObserver(decorate).observe(home,{childList:true,subtree:true});
  new MutationObserver(function(){if((app.hidden||home.hidden)&&dialog.open)close();}).observe(app,{attributes:true,subtree:true,attributeFilter:["hidden"]});
  decorate();
  window.TPGFinanceTools={open:open,calc:CALC};
})();
