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
    return { annual: annual, gross: annual / price * 100 };
  }
  function dsrTier(net) { return net < 5000 ? 50 : net <= 10000 ? 70 : 80; }
  function dsrCalc(o) {
    var income = v(o,"net");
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
  var TOOLS = {
    yield:{
      z:"回酬率计算",e:"Rental Yield Calculator",
      dz:"全年租金和毛回酬率",de:"Annual rent and gross yield",
      path:'<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>',
      fields:function(){return [
        N("price","产业价格（RM）","Property price (RM)","",{required:true,positive:true}),
        N("rent","月租（RM）","Monthly rent (RM)","",{required:true,positive:true}),
      ];}
    },
    dsr:{
      z:"贷款能力 DSR",e:"Loan Eligibility (DSR)",
      dz:"按每月净收入和现有供款，估算最高贷款额和贷款比例",de:"Estimate loan amount and margin from net monthly income and commitments",
      path:'<path d="M3 21h18M5 10h14M12 3l9 5H3zM7 10v8m5-8v8m5-8v8"/>',
      fields:function(){return [
        N("net","每月净收入（RM）","Net monthly income (RM)","",{required:true,positive:true,wide:true}),
        N("commit","现有每月供款及债务（RM）","Existing monthly commitments (RM)",0,{required:true,wide:true}),
        N("target","目标 DSR（%）","Target DSR (%)","",{required:true,positive:true,max:100}),
        N("rate","贷款年利率（%）","Annual interest rate (%)",4.2,{required:true,max:100}),
        N("tenure","贷款年限（年）","Loan term (years)",25,{required:true,positive:true,max:100}),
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
  var DSR_Z="目标 DSR 按每月净收入自动设定，可手动修改。";
  var DSR_E="Target DSR is set automatically from net monthly income and can be edited.";
  function dsrInfo(en){
    var o=st.v, net=o.net===""||o.net==null?NaN:Number(o.net);
    var has=isFinite(net)&&net>0;
    var manual=o.target===""||o.target==null?"":o.target;
    if(st.dsrManual)return en?"Manual DSR: "+(manual===""?"–":manual+"%"):"手动 DSR："+(manual===""?"–":manual+"%");
    if(!has)return en?"Enter net monthly income to set DSR automatically.":"填写每月净收入后会自动设定 DSR。";
    return en?"Automatic DSR: "+dsrTier(net)+"%":"自动 DSR："+dsrTier(net)+"%";
  }
  function report(st,en){
    var o=activeValues(st), info=[], rows=[], notes=[], pdfNotes=[], waInfo=[];
    function L(z,e){return en?e:z;}
    function I(z,e,val,parts){
      var line=L(z,e)+L("：",": ")+val;
      info.push(line);
      if(parts)parts.forEach(function(x){waInfo.push(L(x[0],x[1])+L("：",": ")+x[2]);});
      else waInfo.push(line);
    }
    function R(z,e,val,strong,main){rows.push({z:z,e:e,val:val,strong:!!strong,main:main!==false});}
    function note(z,e,inPdf){notes.push(L(z,e));if(inPdf)pdfNotes.push(L(z,e));}
    var title=L(TOOLS[st.mode].z,TOOLS[st.mode].e);
    if(st.mode==="yield"){
      var y=yieldCalc(o);
      I("产业价格","Property price",money(v(o,"price")));
      I("月租","Monthly rent",money(v(o,"rent")));
      R("全年租金","Annual gross rent",money(y.annual));
      R("每年净租金收入","Annual net rental income",money(y.annual));
      rows[rows.length-1].duplicateNet=true;
      R("毛回酬率","Gross yield",pct(y.gross),true);
    } else if(st.mode==="dsr"){
      var d=dsrCalc(o);
      I("每月净收入","Net monthly income",money(d.income));
      I("目标 DSR","Target DSR",num(v(o,"target"))+"% "+(st.dsrManual?L("（手动）","(manual)"):L("（按净收入自动）","(automatic, based on net income)")),
        [["目标 DSR","Target DSR",num(v(o,"target"))+"%"+L("", " ")+(st.dsrManual?L("（手动）","(manual)"):L("（按净收入自动）","(automatic, based on net income)"))]]);
      I("现有每月供款及债务","Existing monthly commitments",money(v(o,"commit")));
      I("利率及年限","Interest rate and term",num(v(o,"rate"))+"%"+" · "+num(v(o,"tenure"))+L(" 年"," years"),
        [["贷款年利率","Annual interest rate",num(v(o,"rate"))+"%"],
         ["贷款年限","Loan term",num(v(o,"tenure"))+L(" 年"," years")]]);
      R("估算最高每月供款","Estimated maximum monthly instalment",money(d.max),true);
      R("估算最高贷款额","Estimated maximum loan",money(d.loan),true);
      R("现有债务 DSR（净收入）","Current DSR (net income)",pct(v(o,"commit")/d.income*100));
      if(d.price>0){
        I("产业价格","Property price",money(d.price));
        R("估算贷款比例","Estimated loan margin",pct(d.margin),true);
        R("该产业可估算的贷款额","Estimated loan for this property",money(d.usable),false,d.margin>100);
        R("最少首付","Minimum down payment",money(d.down),true);
        var pay=d.newPayment;
        R("按上述贷款计算的每月供款","Monthly instalment for this loan",money(pay));
        R("新贷款后的 DSR（净收入）","DSR after new loan (net income)",pct((v(o,"commit")+pay)/v(o,"net")*100));
        if(d.margin>100)note("按还款能力算出的贷款额高于产业价格，贷款比例显示为实际比值；首付以 0 计算。实际贷款比例仍受银行上限限制。",
          "Affordability exceeds the property price. The margin shown is the calculated ratio; down payment is shown as zero. The bank's maximum margin still applies.",true);
      }
      if(d.max===0)note("现有债务已达到或超过目标 DSR，按此设置没有额外还款空间。","Existing commitments meet or exceed the target DSR, leaving no capacity for a new instalment.",true);
    } else {
      var r=rpgtCalc(o), cat=CATS.filter(function(x){return x[0]===o.category;})[0];
      I("卖方身份","Seller",L(cat[1],cat[2]));
      I("买入","Acquisition",o.buyDate+" · "+money(v(o,"buyPrice")),
        [["买入日期","Acquisition date",o.buyDate],["买入价","Purchase price",money(v(o,"buyPrice"))]]);
      I("出售","Disposal",o.sellDate+" · "+money(v(o,"sellPrice")),
        [["出售日期","Disposal date",o.sellDate],["出售价","Disposal price",money(v(o,"sellPrice"))]]);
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
      if(r.anniversary)note("出售日期刚好是买入周年日。本计算仍按上一个持有年段的税率；当日税率需律师/税务确认。",
        "The disposal date is an acquisition anniversary. This calculation uses the ending holding period; confirm the applicable rate with a lawyer or tax adviser.",true);
      if(r.part===1&&o.buyDate<"2013-01-01")note("公民或 PR 在 2013 年 1 月 1 日前买入的产业可能须按 2013 年 1 月 1 日市值计算。本计算使用所填金额：需律师/税务确认。",
        "A citizen's or PR's property acquired before 1 January 2013 may be based on its market value on 1 January 2013. This uses the amounts entered: confirm with a lawyer or tax adviser.",true);
      if(o.buyDate<"1970-01-01")note("1970 年前买入的产业：需律师/税务确认。","Property acquired before 1970: confirm with a lawyer or tax adviser.",false);
    }
    return {title:title,info:info,waInfo:waInfo,rows:rows,notes:notes,pdfNotes:pdfNotes};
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
    else{var me=(window.TPG&&window.TPG.access)||{};a={name:me.full_name||"",phone:me.phone||"",ren:me.ren||""};}
    var card=st&&st.card||{};
    return {name:String(card.name!=null?card.name:a.name||""),phone:String(card.phone!=null?card.phone:a.phone||""),ren:String(a.ren||"")};
  }
  function input(f){
    var value=st.v[f.k], attrs=' data-fin="'+f.k+'"';
    if(f.type==="heading")return '<h3 class="tpg-section-title tpg-fin-wide" data-fin-wrap="'+f.k+'">'+label(f.z,f.e)+'</h3>';
    if(f.type==="checkbox")return '<label class="tpg-check tpg-fin-wide" data-fin-wrap="'+f.k+'"><input type="checkbox"'+attrs+(value?' checked':'')+'>'+label(f.z,f.e)+'</label>';
    var control;
    if(f.type==="select")control='<select'+attrs+'>'+f.list.map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===value?' selected':'')+'>'+esc(T(x[1],x[2]))+'</option>';}).join("")+'</select>';
    else if(f.type==="date")control='<input type="date"'+attrs+' value="'+esc(value)+'">';
    else control='<input type="number" inputmode="decimal" min="0"'+(st.mode==="dsr"&&f.k==="target"?' placeholder="'+T("自动","Auto")+'"':'')+(f.max!=null?' max="'+f.max+'"':'')+' step="any"'+attrs+' value="'+esc(value)+'">';
    return '<label class="'+(f.wide?'tpg-fin-wide':'')+'" data-fin-wrap="'+f.k+'">'+label(f.z,f.e)+control+'</label>';
  }
  function render(){
    if(!st)return;
    var t=TOOLS[st.mode], a=agent();
    var openCard=!!dialog.querySelector("[data-fin-cardbox][open]");
    var h='<div class="tpg-dialog-head"><h2 id="tpg-finance-title">'+esc(T(t.z,t.e))+(zh()?'<small class="tpg-fin-en">'+esc(t.e)+'</small>':'')+'</h2><button type="button" class="tpg-secondary" data-fin-close aria-label="'+T("关闭","Close")+'">'+T("关闭","Close")+'</button></div>';
    h+='<div class="tpg-fields">';
    h+=st.fields.map(input).join("")+'</div>';
    if(st.mode==="dsr")h+='<div class="tpg-fin-dsr"><span data-fin-dsr-tier aria-live="polite"></span><button type="button" class="tpg-secondary" data-fin-dsr-auto hidden>'+T("按收入自动","Auto by income")+'</button></div><p class="tpg-tool-note">'+T(DSR_Z,DSR_E)+'</p>';
    h+='<div class="tpg-result" aria-live="polite" data-fin-result></div><div data-fin-notes></div>';
    h+='<div class="tpg-fin-share"><div class="tpg-share-actions"><label>'+T("分享语言","Message language")+'<select data-fin-lang><option value="zh"'+(st.lang==="zh"?' selected':'')+'>中文</option><option value="en"'+(st.lang==="en"?' selected':'')+'>English</option></select></label>'
      +'<button type="button" class="tpg-share-wa" data-fin-wa disabled>'+T("生成 WhatsApp","Generate WhatsApp")+'</button>'
      +'<button type="button" class="tpg-secondary" data-fin-copy disabled>'+T("复制","Copy")+'</button></div>'
      +'<p class="tpg-tool-note" data-fin-copy-status role="status" hidden></p></div>'
      +'<div class="tpg-cost-pdf"><button type="button" class="tpg-share-wa" data-fin-pdf disabled>'+T("生成 PDF","Generate PDF")+'</button>'
      +'<details data-fin-cardbox'+(openCard?' open':'')+'><summary>'+T("PDF 上的本人名片","Your contact card on the PDF")+'</summary><div class="tpg-fields tpg-three">'
      +'<label>'+T("姓名","Name")+'<input data-fin-agent="name" maxlength="80" value="'+esc(a.name)+'"></label>'
      +'<label>'+T("电话","Phone")+'<input data-fin-agent="phone" maxlength="30" value="'+esc(a.phone)+'"></label>'
      +'<label>REN<input data-fin-agent="ren" readonly maxlength="40" value="'+esc(a.ren)+'"></label></div></details>'
      +'<p class="tpg-tool-note" data-fin-pdf-status role="status">'+T("生成中文 PDF。","Creates an English PDF.")+'</p></div>';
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
      box.innerHTML='<h3 class="tpg-section-title">'+esc(st.mode==="yield"?T("计算结果","Results"):T("计算结果（估算）","Results (estimate)"))+'</h3><table><tbody>'
        +r.rows.filter(function(x){return x.main&&!x.duplicateNet;}).map(function(x){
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
    var key=st.mode==="yield"?"Gross yield":st.mode==="dsr"?"Estimated maximum loan":"RPGT payable";
    var out=["*"+r.title+(st.mode==="yield"?"":en?" (Estimate)":"（估算）")+"*"].concat(r.waInfo,[""]);
    var rows=r.rows.filter(function(x){return x.main&&!x.duplicateNet;});
    rows.filter(function(x){return x.e!==key;}).forEach(function(x){
      out.push((en?x.e:x.z)+(en?": ":"：")+x.val);
    });
    rows.filter(function(x){return x.e===key;}).forEach(function(x){
      out.push("","*"+(en?x.e:x.z)+(en?": ":"：")+x.val+"*");
    });
    if(st.mode!=="yield"){
      out.push("");
      out=out.concat(r.pdfNotes);
      out.push(disclaimer(en));
    }
    out=out.map(function(t){return t.replace(/\bRM[ \t]*(-?\d)/g,"RM $1");});
    var contact=[a.name,[a.phone,a.ren].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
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
    var pdfEn=!zh(),session=st,r=report(st,pdfEn),a=agent(),mode=st.mode;
    function P(z,e){return pdfEn?e:z;}
    var dis=disclaimer(pdfEn);
    session.busy=true;
    var status=dialog.querySelector("[data-fin-pdf-status]");
    status.textContent=T("正在生成 PDF…","Creating PDF…");
    dialog.querySelector("[data-fin-pdf]").disabled=true;
    var contactReady=loadContact();
    Promise.all([loadPdf(),document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve(),contactReady,window.TPGPdfWatermark?window.TPGPdfWatermark.load():Promise.reject(new Error("TPG watermark unavailable"))]).then(function(loaded){
      if(session.closed)return;
      pdfEn=!zh();r=report(st,pdfEn);dis=disclaimer(pdfEn);
      a=agent();
      var font='"Noto Sans CJK SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
      var doc=new window.jspdf.jsPDF({orientation:"p",unit:"mm",format:"a4",compress:true});
      var pages=[],canvas,ctx,y=0,left=70,width=1100;
      function wrap(text,max,size,bold){
        ctx.font=(bold?"700 ":"400 ")+size+"px "+font;
        var tokens=window.TPGPdfWatermark.text(text||"").match(/[A-Za-z0-9][A-Za-z0-9.,%:/@+\-]*|\s+|[\s\S]/g)||[];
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
        window.TPGPdfWatermark.draw(ctx,loaded[3]);
        ctx.fillStyle="#29231b";ctx.fillRect(0,0,1240,190);
        ctx.fillStyle="#c9a06a";ctx.fillRect(0,190,1240,8);
        y=28;text("The Pillars Group",40,"#e2b57e",true);
        y=91;text(r.title+P("（参考）"," (Reference)"),44,"#fff",true);
        ctx.textAlign="right";ctx.font="22px "+font;ctx.fillStyle="#eee";ctx.fillText(today(),left+width,65);ctx.textAlign="left";
        y=222;
      }
      var limit=1360;
      function ensure(h){if(y+h>limit)newPage();}
      newPage();
      var details=r.waInfo.map(function(t){return t.replace(/\bRM[ \t]*(-?\d)/g,"RM $1");});
      for(var di=0;di<details.length;){
        var pair=details.slice(di,di+2),colWidth=(width-36-32)/2;
        ctx.font="400 23px "+font;
        var two=pair.length===2&&pair.every(function(t){return ctx.measureText(t).width<=colWidth;});
        if(two){
          ensure(64);
          pair.forEach(function(t,j){
            ctx.font="400 23px "+font;ctx.fillStyle="#444";ctx.textAlign="left";
            ctx.fillText(window.TPGPdfWatermark.text(t),left+18+j*(colWidth+32),y+23);
          });
          y+=36;di+=2;
        }else{
          wrap(details[di],width-36,23,false).forEach(function(t){
            ensure(36);
            ctx.font="400 23px "+font;ctx.fillStyle="#444";ctx.textAlign="left";
            ctx.fillText(t,left+18,y+23);y+=36;
          });
          di++;
        }
      }
      y+=14;
      r.rows.filter(function(x){return x.main;}).forEach(function(row,i){
        var size=24,l=wrap(P(row.z,row.e),650,size,row.strong),rr=wrap(row.val.replace(/\bRM[ \t]*(-?\d)/g,"RM $1"),370,size,row.strong);
        var count=Math.max(l.length,rr.length),h=Math.max(56,count*30+18);
        ensure(h);
        window.TPGPdfWatermark.row(ctx,row.strong?"#eee2ce":i%2===0?"#faf7f1":"#fff",left,y,width,h);
        ctx.font=(row.strong?"700 ":"400 ")+size+"px "+font;ctx.fillStyle=row.strong?"#5e4320":"#222";
        ctx.textAlign="left";l.forEach(function(t,j){ctx.fillText(t,left+18,y+(h-l.length*30)/2+size+j*30);});
        ctx.textAlign="right";rr.forEach(function(t,j){ctx.fillText(t,left+width-18,y+(h-rr.length*30)/2+size+j*30);});
        ctx.textAlign="left";ctx.fillStyle="#ddd2c1";ctx.fillRect(left,y+h-1,width,1);y+=h;
      });
      y+=22;
      ensure(60);
      r.pdfNotes.forEach(function(t){
        wrap(t,width-18,20,false).forEach(function(line){
          ensure(32);
          ctx.font="400 20px "+font;ctx.fillStyle="#555";ctx.textAlign="left";
          ctx.fillText(line,left+18,y+20);y+=29;
        });
        y+=3;
      });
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
        var nameLines=a.name?wrap(a.name,width,26,true).slice(0,2):[];
        var ay=1408;
        nameLines.forEach(function(t){fixed(t,ay,26,"#222",true);ay+=34;});
        var contact=[a.phone,a.ren].filter(Boolean).join("    ");
        if(contact){fixed(contact,ay,22,"#444",false);ay+=31;}
        fixed("The Pillars Group · The Roof Realty",ay,22,"#444",false);ay+=31;
        var dy=Math.max(1540,ay+12);
        ctx.font="700 23px "+font;
        var disclaimerSize=23;
        while(disclaimerSize>18&&ctx.measureText(dis).width>width-36){disclaimerSize--;ctx.font="700 "+disclaimerSize+"px "+font;}
        var disclaimerLines=wrap(dis,width-36,disclaimerSize,true);
        ctx.fillStyle="#f5efe5";ctx.fillRect(left,dy,width,disclaimerLines.length*(disclaimerSize+8)+48);
        dy+=16;
        disclaimerLines.forEach(function(t){fixed(t,dy,disclaimerSize,"#30251a",true,left+18);dy+=disclaimerSize+8;});

        if(pages.length>1){ctx.textAlign="right";ctx.font="18px "+font;ctx.fillStyle="#777";ctx.fillText((i+1)+" / "+pages.length,left+width,1736);ctx.textAlign="left";}
        if(i)doc.addPage("a4","p");
        doc.addImage(p.toDataURL("image/jpeg",.92),"JPEG",0,0,210,297);
      });
      window.TPGPdfWatermark.download(doc,"TPG-"+mode+".pdf");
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
    var fields=TOOLS[mode].fields(),values={};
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
