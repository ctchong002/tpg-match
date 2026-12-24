/* Finder -> Demand. Customer labels never enter the shared requirement or its title. */
(function (root) {
  "use strict";
  function list(v) { return Array.isArray(v) ? v.slice() : []; }
  function number(v) { if (v === "" || v == null) return null; var n = Number(v); if (!isFinite(n) || n < 0) throw new Error("筛选数字无效 / Invalid filter number"); return n; }
  function normalise(s, overrides) {
    var p = Object.assign({}, s, overrides || {}), res = p.library === "residential";
    var kind = p.sr === "s" || p.sr === "S" || p.sr === "t" ? "WTB" : p.sr === "r" || p.sr === "R" ? "WTR" : "";
    if (!kind) throw new Error("请选择购买或租用 / Choose Buy or Rent");
    var areas = list(p.areas).map(String).filter(Boolean);
    if (!areas.length) throw new Error("请选择需求地区 / Choose at least one area");
    if (res && ["ld", "hr"].indexOf(p.family) < 0) throw new Error("请选择 Landed 或 Highrise / Choose a residential group");
    var top = res ? (p.family === "ld" ? "Landed" : "Highrise") : p.cat === "L" ? "Land" : p.sr === "t" || p.cat === "B" ? "Business Takeover" : p.cat === "C" ? "Commercial" : "Industry";
    var fineMap = res ? { terrace:"terrace",cluster:"cluster",semi:"semi-d",bung:"bungalow",apt:"apartment",townhouse:"townhouse" } : { D:"detached",S:"semi-d",C:"cluster",T:"terrace",P:"shoplot",E:"office",B:"takeover" };
    var selectedTypes=list(p.types).filter(function(x){return x!=="lmc";});
    var fine = selectedTypes.map(function (x) { return fineMap[x]; }).filter(Boolean);
    // Mixed Detached / Warehouse is an OR; do not narrow it to Detached.
    if(fine.length!==selectedTypes.length)fine=[];
    var row = { kind:kind,category:res?"residential":"industry",property_types:[top],fine_types:fine,areas:areas,
      price_min:number(p.minP),price_max:number(p.maxP),built_up_min:number(p.minBu),built_up_max:number(p.maxBu),land_min:number(p.minLd),land_max:number(p.maxLd),
      power_min:res?null:number(p.minAmp),ceiling_min_m:res?null:number(p.minCeil),floor_load_min:res?null:number(p.minFl),
      tenure:({F:"freehold",FH:"freehold",L:"leasehold",LH:"leasehold"})[p.ten]||null,
      zonings:res?[]:list(p.ind),bedrooms_min:res?number(p.bedrooms):null,furnishings:res&&kind==="WTR"&&p.furn?[p.furn]:[],lot_types:res&&p.bumi?[p.bumi]:[],lmc:res&&p.lmc===true,
      snapshot:{library:p.library,cat:p.cat||"",family:p.family||"",types:list(p.types),groups:list(p.groups),q:String(p.q||"").trim(),kw:String(p.kw||"").trim(),q_phrase:String(p.q_phrase||""),max_amp:res?null:number(p.maxAmp),furnishing:res?String(p.furn||""):""} };
    [["price_min","price_max"],["built_up_min","built_up_max"],["land_min","land_max"]].forEach(function (pair) { if (row[pair[0]]!=null&&row[pair[1]]!=null&&row[pair[0]]>row[pair[1]]) throw new Error("最低不能高于最高 / Min cannot exceed max"); });
    if (!res && row.power_min!=null && row.snapshot.max_amp!=null && row.power_min>row.snapshot.max_amp) throw new Error("电力范围无效 / Invalid power range");
    return row;
  }
  function snapshot(doc, library) {
    var win=doc.defaultView, res=library==="residential", data=res?win.RES:win.FDATA;
    if (!data) throw new Error("资料还在加载，请稍候 / Listings are still loading");
    function value(id) { var e=doc.getElementById(id);return e?e.value:""; }
    function picked(id) { var e=doc.getElementById(id);return e?Array.prototype.map.call(e.querySelectorAll("button.on[data-v]"),function(b){return b.dataset.v;}).filter(Boolean):[]; }
    var sr=picked("sr")[0]||"", cat=picked("cat")[0]||"";
    var s={library:library,sr:sr,cat:cat,family:res?cat:"",q:value("q").trim(),kw:value("kw").trim(),types:res?(cat?picked(cat==="ld"?"chips-ld":"chips-hr"):[]):picked("types"),
      areas:res?picked("areas").map(function(i){return data.areas[+i];}):picked("areas"),groups:res?picked("groups").map(function(i){return data.groups[+i];}):picked("groups"),
      minP:value("minP"),maxP:value("maxP"),minBu:value(res?"bumin":"minBu"),maxBu:value(res?"bumax":"maxBu"),minLd:value(res?"landmin":"minLd"),maxLd:value(res?"landmax":"maxLd"),
      minAmp:res?"":value("minAmp"),maxAmp:res?"":value("maxAmp"),minCeil:res?"":value("minCeil"),minFl:res?"":value("minFl"),ind:res?[]:picked("inds"),ten:value("ten"),furn:value("furn"),bumi:value("bumi"),
      bedrooms:res&&picked("beds").length?Math.max.apply(null,picked("beds").map(Number)):null,lmc:res&&picked(cat==="ld"?"chips-ld":"chips-hr").indexOf("lmc")>=0};
    if(/^[LR]\d{4,}$/i.test(s.q))throw new Error("这是单一货源编号。请先改为客户的需求条件，再保存 Demand。 / Replace the listing ID with your client’s search criteria before saving.");
    if(!res&&s.q){var ph=s.q.toLowerCase().replace(/\s+/g," ");s.q_phrase=ph.indexOf(" ")>=0&&data.L.some(function(x){return (x.s||"").indexOf(ph)>=0;})?ph:"";}
    s.areaOptions=res?data.areas.slice():Array.from(new Set(data.areas.map(function(a){return a[1]||a[0];}))).filter(Boolean);
    return s;
  }
  // Multiple areas (CT 24 Dec): comma , ， 、 / ／ ; ； | or a new line separates areas; spaces never do ("Ulu Tiram" is one area).
  var AREA_SEP=/[\n\r,，、;；\/／|｜]/;
  function splitAreas(text){return String(text==null?"":text).split(AREA_SEP).map(function(x){return x.replace(/\s+/g," ").trim();}).filter(Boolean);}
  var api={normalise:normalise,snapshot:snapshot,splitAreas:splitAreas};
  if(typeof module!=="undefined"&&module.exports){module.exports=api;return;}
  root.TPGFinderDemand=api;
  var TPG=root.TPG, sb=TPG&&TPG.sb;if(!TPG||!sb)return;
  var modal, active, saving=false, previousFocus;
  function zh(){return root.TPGSettings&&TPGSettings.lang?TPGSettings.lang()==="zh":document.documentElement.lang.indexOf("zh")===0;}
  function tr(a,b){return zh()?a:b;}
  function node(tag,text,cls){var e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
  function close(){if(saving)return;if(modal){modal.remove();modal=null;}if(previousFocus&&previousFocus.focus)previousFocus.focus();active=null;}
  function brief(row){
    var typeNames={D:"Detached",S:"Semi-D",C:"Cluster",T:"Terrace",W:"Warehouse",F:"Factory",L:"Land",P:"Shoplot",K:"Commercial Building",E:"Office",H:"Hostel",B:"Business Takeover",O:"Open Shed",X:"Data Centre"};
    var resNames={terrace:"Terrace",cluster:"Cluster",semi:"Semi-D",bung:"Bungalow",apt:"Apartment",townhouse:"Townhouse"};
    var typeText=row.snapshot.types.filter(function(t){return t!=="lmc";}).map(function(t){return (row.category==="industry"?typeNames:resNames)[t]||t;}).join(" / ");
    var bits=[row.kind+" · "+row.property_types.join(" / ")+(typeText?" · "+typeText:""),row.areas.join(" / ")];
    function range(a,b,u){function f(v){var n=Number(v).toLocaleString("en-US",{maximumFractionDigits:2});return u===" RM"?"RM "+n:n+(u||"");}return a==null&&b==null?null:a==null?"≤ "+f(b):b==null?"≥ "+f(a):f(a)+" - "+f(b);}
    [[tr("预算","Budget"),row.price_min,row.price_max," RM"],[tr("建坪","Built-up"),row.built_up_min,row.built_up_max," sqft"],[tr("土地","Land"),row.land_min,row.land_max," sqft"]].forEach(function(p){var v=range(p[1],p[2],p[3]);if(v)bits.push(p[0]+": "+v);});
    if(row.power_min!=null||row.snapshot.max_amp!=null)bits.push("Power: "+range(row.power_min,row.snapshot.max_amp," A"));
    if(row.ceiling_min_m!=null)bits.push("Ceiling ≥ "+row.ceiling_min_m+" m");if(row.floor_load_min!=null)bits.push("Loading ≥ "+row.floor_load_min+" kN/m²");
    if(row.tenure)bits.push(row.tenure);if(row.zonings.length)bits.push("Industry class: "+row.zonings.join(" / "));
    if(row.bedrooms_min!=null)bits.push("Bedrooms ≥ "+row.bedrooms_min);if(row.snapshot.furnishing)bits.push("Furnishing: "+row.snapshot.furnishing);if(row.lot_types.length)bits.push("Lot: "+row.lot_types.join(" / "));if(row.lmc)bits.push("Low Medium Cost");
    if(row.snapshot.q)bits.push("Search: "+row.snapshot.q);if(row.snapshot.kw)bits.push("Keywords: "+row.snapshot.kw);if(row.snapshot.groups.length)bits.push("Source groups: "+row.snapshot.groups.join(" / "));
    return bits.join("\n");
  }
  function goDemand(id){
    if(TPG.openMeetingListing)TPG.openMeetingListing("matches");
    if(root.TPGDemand&&TPGDemand.showDemand)TPGDemand.showDemand();
    if(TPG.loadMatches)TPG.loadMatches();
    if(id)sessionStorage.setItem("tpg-finder-demand-focus",id);
  }
  function open(snapshotData, editing){
    if(saving)return;close();previousFocus=document.activeElement;
    active={snapshot:snapshotData,editing:editing||null,requestId:crypto.randomUUID()};
    var shade=node("div",null,"fd-shade"),form=node("form",null,"fd-dialog");modal=shade;
    form.setAttribute("role","dialog");form.setAttribute("aria-modal","true");form.setAttribute("aria-labelledby","fd-title");
    var title=node("h2",editing?tr("编辑私人备注","Edit private note"):tr("保存为 Demand","Save as Demand"));title.id="fd-title";form.appendChild(title);
    form.appendChild(node("p",tr("客户名字／代号和私人备注仅自己可见，不会进入团队需求、WhatsApp 草稿或通知内容。","Your client label and private note stay private; they are excluded from shared demand, WhatsApp drafts and notifications."),"fd-hint"));
    var sr,area,family,summary=node("pre",null,"fd-summary");
    function field(label,input){var l=node("label",label);l.appendChild(input);form.appendChild(l);return input;}
    if(!editing){
      if(!snapshotData.sr){sr=node("select");[["","请选择 / Choose"],["s","WTB · 购买 / Buy"],["r","WTR · 租用 / Rent"]].forEach(function(x){var o=node("option",x[1]);o.value=x[0];sr.appendChild(o);});sr.required=true;field(tr("买租（Finder 未选择）","Deal type (not selected in Finder)"),sr);}
      if(snapshotData.library==="residential"&&!snapshotData.family){family=node("select");[["","请选择 / Choose"],["ld","Landed"],["hr","Highrise"]].forEach(function(x){var o=node("option",x[1]);o.value=x[0];family.appendChild(o);});family.required=true;field(tr("住宅类别","Residential group"),family);}
      if(!snapshotData.areas.length){area=node("input");area.placeholder=tr("输入地区，例如 Ulu Tiram","Type an area, e.g. Ulu Tiram");area.id="fd-area-input";area.autocomplete="off";area.setAttribute("autocapitalize","words");area.setAttribute("enterkeyhint","done");area.value=(snapshotData.areaOptions||[]).filter(function(a){return a.toLowerCase()===snapshotData.q.toLowerCase();}).join(" / ");field(tr("确认需求地区（Finder 未选择地区）","Confirm areas (none selected in Finder)"),area);}
      form.appendChild(summary);
    }
    var client=field(tr("客户名字／代号（选填，仅自己可见）","Client name / reference (optional, private)"),node("input"));client.maxLength=120;client.autocomplete="off";client.value=editing?editing.client_ref:"";
    var note=field(tr("私人备注（选填）","Private note (optional)"),node("textarea"));note.rows=3;note.maxLength=2000;note.value=editing?editing.private_note||"":"";
    var status=node("p",null,"fd-status");status.setAttribute("role","status");form.appendChild(status);
    form.appendChild(node("p",tr("有符合条件的新货源时，沿用现有提醒设置通知你。有效期30天，可在 Demand 续期。","New matching listings use your existing alert settings. Valid for 30 days; renew it in Demand."),"fd-hint"));
    var acts=node("div",null,"fd-actions"),cancel=node("button",tr("取消","Cancel")),save=node("button",editing?tr("保存私人备注","Save private note"):tr("保存并追踪","Save and track"),"fd-primary");cancel.type="button";cancel.addEventListener("click",close);save.type="submit";acts.append(cancel,save);form.appendChild(acts);shade.appendChild(form);document.body.appendChild(shade);
    // Multi-area chips: finished areas become removable chips; whatever is still typed in the box counts too.
    var picked=[],chips=null,sug=null,addBtn=null,composing=false;
    function hasArea(a){return picked.some(function(x){return x.toLowerCase()===a.toLowerCase();});}
    function addAreas(list){list.forEach(function(a){if(!hasArea(a))picked.push(a);});}
    function areasNow(){var all=picked.slice();splitAreas(area.value).forEach(function(a){if(!all.some(function(x){return x.toLowerCase()===a.toLowerCase();}))all.push(a);});return all;}
    function commitTyped(){if(!area)return;addAreas(splitAreas(area.value));area.value="";renderAreas();}
    function renderAreas(){
      if(!chips)return;
      chips.textContent="";
      picked.forEach(function(a,i){var c=node("span",null,"fd-chip");c.appendChild(node("span",a));var x=node("button","×","fd-chip-x");x.type="button";x.setAttribute("aria-label",tr("移除 ","Remove ")+a);x.dataset.i=String(i);c.appendChild(x);chips.appendChild(c);});
      chips.hidden=!picked.length;
      addBtn.hidden=!splitAreas(area.value).length;
      var typed=area.value.trim().toLowerCase(),opts=(snapshotData.areaOptions||[]).filter(function(a){return a&&a!=="?";});
      var list=opts.filter(function(a){return !hasArea(a)&&(!typed||a.toLowerCase().indexOf(typed)>=0);});
      sug.textContent="";
      list.slice(0,30).forEach(function(a){var b=node("button","+ "+a,"fd-sug");b.type="button";b.dataset.v=a;sug.appendChild(b);});
      sug.hidden=!list.length;
    }
    if(area){
      var label=area.parentNode;
      chips=node("div",null,"fd-chips");sug=node("div",null,"fd-sugs");addBtn=node("button",tr("＋ 加入地区","+ Add area"),"fd-add");addBtn.type="button";
      var hint=node("div",tr("可加多个地区：输入后按逗号或点「＋ 加入地区」，或直接点下面的地区。最后一个输入的地区不用按逗号，保存时也会算进去。","Add several areas: type one, then press comma or tap “+ Add area”, or tap an area below. The last area you typed is saved even without a comma."),"fd-area-hint");
      label.parentNode.insertBefore(chips,label);label.appendChild(addBtn);label.parentNode.insertBefore(hint,label.nextSibling);hint.parentNode.insertBefore(sug,hint.nextSibling);
      addAreas(splitAreas(area.value));area.value="";
      area.addEventListener("compositionstart",function(){composing=true;});
      area.addEventListener("compositionend",function(){composing=false;absorb();});
      function absorb(){if(composing)return;if(/^\s/.test(area.value))area.value=area.value.replace(/^\s+/,"");var v=area.value;if(AREA_SEP.test(v)){var ends=new RegExp(AREA_SEP.source+"\\s*$").test(v),parts=splitAreas(v);if(!ends){area.value=(parts.pop()||"").replace(/^\s+/,"");}else area.value="";addAreas(parts);}renderAreas();}
      area.addEventListener("input",absorb);
      area.addEventListener("keydown",function(e){if(e.key!=="Enter"||composing||e.isComposing)return;e.preventDefault();commitTyped();});
      addBtn.addEventListener("click",function(){commitTyped();area.focus();});
      chips.addEventListener("click",function(e){var b=e.target.closest("button.fd-chip-x");if(!b)return;picked.splice(+b.dataset.i,1);renderAreas();redraw();});
      sug.addEventListener("pointerdown",function(e){e.preventDefault();});
      sug.addEventListener("click",function(e){var b=e.target.closest("button.fd-sug");if(!b)return;commitTyped();addAreas([b.dataset.v]);renderAreas();redraw();});
      renderAreas();
    }
    function payload(){return normalise(snapshotData,{sr:sr?sr.value:snapshotData.sr,family:family?family.value:snapshotData.family,areas:area?areasNow():snapshotData.areas});}
    function redraw(){if(editing)return;try{summary.textContent=brief(payload());status.textContent="";}catch(e){summary.textContent=e.message;}}
    [sr,area,family].filter(Boolean).forEach(function(e){e.addEventListener("input",redraw);});redraw();
    shade.addEventListener("click",function(e){if(e.target===shade)close();});
    form.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();close();}if(e.key==="Tab"){var all=Array.prototype.filter.call(form.querySelectorAll("input,textarea,select,button"),function(x){return !x.disabled;}),first=all[0],last=all[all.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
    form.addEventListener("submit",function(e){
      e.preventDefault();if(saving)return;
      var data;try{data=editing?null:payload();}catch(err){status.textContent=err.message;return;}
      saving=true;save.disabled=true;cancel.disabled=true;status.textContent=tr("保存中…","Saving…");
      var call=editing?sb.rpc("set_finder_private_note",{p_requirement_id:editing.requirement_id,p_client_ref:client.value.trim(),p_private_note:note.value.trim()}):sb.rpc("create_finder_demand",{p_request_id:active.requestId,p_filters:data,p_client_ref:client.value.trim(),p_private_note:note.value.trim()});
      call.then(function(r){if(r.error)throw r.error;var saved=r.data&&r.data[0]||r.data;saving=false;var id=editing?editing.requirement_id:saved.id;close();goDemand(id);}).catch(function(err){saving=false;save.disabled=false;cancel.disabled=false;status.textContent=err.message||tr("保存未确认，请稍后重试；重复请求不会重复建档。","Save not confirmed. Retry safely; the same request will not create a duplicate.");});
    });
    (sr||family||area||client).focus();
  }
  api.editNote=function(note){open(null,note);};api.brief=brief;
  var extrasForm;
  api.editExtras=function(q){
    if(extrasForm)extrasForm.remove();extrasForm=null;
    var snap=q&&q.criteria&&q.criteria.finder_snapshot;if(!snap)return;
    var box=node("fieldset");box.id="finder-demand-extra";box.className="full";box.appendChild(node("legend",tr("从 Finder 带入的条件","Filters from Finder")));
    function input(label,key,value){var l=node("label",label),e=node("input");e.dataset.finderKey=key;e.value=value==null?"":value;e.maxLength=500;e.style.width="100%";l.appendChild(e);box.appendChild(l);return e;}
    input("Search","q",snap.q);input("Keywords","kw",snap.kw);
    if(q.category==="residential"&&q.kind==="WTB"){
      var fl=node("label",tr("Finder 装修条件","Finder furnishing filter")),fs=node("select");fs.dataset.finderFurnishing="1";
      [["",tr("不限","Any")],["F",tr("全家具","Fully furnished")],["P",tr("部分家具","Partly furnished")],["B",tr("空屋","Bare")]].forEach(function(x){var o=node("option",x[1]);o.value=x[0];fs.appendChild(o);});fs.value=snap.furnishing||"";fl.appendChild(fs);box.appendChild(fl);
    }
    if(q.category==="industry"){
      var amp=input(tr("最高电力（A，留空不限）","Max power (A, blank for any)"),"max_amp",snap.max_amp);amp.type="number";amp.min="0";
      var labels={D:"Detached",S:"Semi-D",C:"Cluster",T:"Terrace",W:"Warehouse",F:"Factory",L:"Land",P:"Shoplot",K:"Commercial Building",E:"Office",H:"Hostel",B:"Business Takeover",O:"Open Shed",X:"Data Centre"};
      var codes=(q.property_types||[]).indexOf("Land")>=0?["L"]:(q.property_types||[]).indexOf("Industry")>=0?["D","S","C","T","W","F","O","X"]:["P","K","E","H","B"];
      var types=node("div");types.appendChild(node("p",tr("类型（可多选，留空不限）","Types (multiple; leave empty for any)")));
      codes.forEach(function(k){var l=node("label"),c=node("input");c.type="checkbox";c.dataset.finderType=k;c.checked=(snap.types||[]).indexOf(k)>=0;l.append(c,document.createTextNode(" "+labels[k]+" "));types.appendChild(l);});box.appendChild(types);
      // This complete type selector includes Warehouse / Factory, which the older fine chips do not.
      var fine=document.querySelector("#r-fine .fine-row");if(fine)fine.hidden=true;
    }
    var groupTitle=node("p",tr("来源群组（取消全部即不限）","Source groups (clear all for any)"));box.appendChild(groupTitle);
    var groups=(snap.groups||[]).slice();
    ["industry","residential"].forEach(function(lib){try{var w=document.getElementById("fr-"+lib).contentWindow,d=q.category==="industry"?w.FDATA:w.RES,all=d&&(d.groups||d.meta&&d.meta.groups)||[];if(lib===q.category)groups=groups.concat(all);}catch(e){}});
    groups=Array.from(new Set(groups)).sort();
    var groupSelect=node("select");groupSelect.multiple=true;groupSelect.size=Math.min(5,Math.max(2,groups.length));groupSelect.dataset.finderGroups="1";groupSelect.style.width="100%";
    groups.forEach(function(g){var o=node("option",g);o.value=g;o.selected=(snap.groups||[]).indexOf(g)>=0;groupSelect.appendChild(o);});box.appendChild(groupSelect);
    var clear=node("button",tr("不限来源群组","Any source group"));clear.type="button";clear.className="btn sm grey";clear.addEventListener("click",function(){Array.prototype.forEach.call(groupSelect.options,function(o){o.selected=false;});});box.appendChild(clear);
    var note=document.getElementById("r-note");note.parentNode.parentNode.insertBefore(box,note.parentNode);extrasForm=box;
  };
  api.clearExtras=function(){if(extrasForm)extrasForm.remove();extrasForm=null;};
  api.applyExtras=function(q,row){
    var old=q&&q.criteria&&q.criteria.finder_snapshot;if(!old)return;
    var s=Object.assign({},old),same=row.category===q.category;
    if(!same){row.criteria=Object.assign({},q.criteria);delete row.criteria.finder_snapshot;return;}
    if(extrasForm){
      s.q=extrasForm.querySelector('[data-finder-key="q"]').value.trim();s.kw=extrasForm.querySelector('[data-finder-key="kw"]').value.trim();
      s.groups=Array.prototype.map.call(extrasForm.querySelector('[data-finder-groups]').selectedOptions,function(e){return e.value;});
      if(q.category==="industry"){
        s.max_amp=number(extrasForm.querySelector('[data-finder-key="max_amp"]').value);
        s.types=Array.prototype.map.call(extrasForm.querySelectorAll('[data-finder-type]:checked'),function(e){return e.dataset.finderType;});
        var industry=row.property_types.indexOf("Industry")>=0,land=row.property_types.indexOf("Land")>=0;
        s.types=s.types.filter(function(k){return (industry?["D","S","C","T","W","F","O","X"]:land?["L"]:["P","K","E","H","B"]).indexOf(k)>=0;});
        if(!industry&&!land&&s.types.length)row.property_types=Array.from(new Set(s.types.map(function(k){return k==="B"?"Business Takeover":"Commercial";})));
        s.cat=industry?"I":land?"L":"C";
        var fine={D:"detached",S:"semi-d",C:"cluster",T:"terrace",P:"shoplot",E:"office",B:"takeover"};
        row.fine_types=s.types.every(function(k){return !!fine[k];})?s.types.map(function(k){return fine[k];}):[];
      }
    }
    // A new phrase deliberately uses the normal word search until Finder chooses a phrase again.
    if(s.q!==old.q)s.q_phrase="";
    if(row.category==="residential"){
      var furnishing=extrasForm&&extrasForm.querySelector("[data-finder-furnishing]");
      s.furnishing=row.kind==="WTR"?(row.furnishings[0]||""):(furnishing?furnishing.value:q.kind==="WTR"?"":s.furnishing||"");
      s.family=row.property_types[0]==="Landed"?"ld":"hr";
    }
    if(s.max_amp!=null&&row.power_min!=null&&s.max_amp<row.power_min)throw new Error(tr("电力范围无效","Invalid power range"));
    row.criteria=Object.assign({},q.criteria,{finder_snapshot:s});row.client_note=null;
  };
  function mount(frame,library){
    try{var doc=frame.contentDocument;if(!doc||!doc.getElementById("info")||doc.getElementById("save-finder-demand"))return;
      var style=doc.createElement("style");style.textContent="#save-finder-demand{background:#E2B57E;color:#111;border:0;border-radius:9px;padding:10px 13px;font:600 14px/1.2 system-ui;cursor:pointer;margin:6px 0}#info{flex-wrap:wrap;gap:8px}";doc.head.appendChild(style);
      var button=doc.createElement("button");button.type="button";button.id="save-finder-demand";button.textContent=tr("保存为 Demand","Save as Demand");button.addEventListener("click",function(){try{open(snapshot(doc,library));}catch(e){alert(e.message);}});doc.getElementById("info").appendChild(button);
    }catch(e){}
  }
  ["industry","residential"].forEach(function(lib){var f=document.getElementById("fr-"+lib);if(!f)return;f.addEventListener("load",function(){mount(f,lib);});mount(f,lib);});
  document.addEventListener("tpg-langchange",function(){["industry","residential"].forEach(function(lib){try{var b=document.getElementById("fr-"+lib).contentDocument.getElementById("save-finder-demand");if(b)b.textContent=tr("保存为 Demand","Save as Demand");}catch(e){}});});
  var css=node("style");css.textContent=".fd-shade{position:fixed;inset:0;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px;z-index:1000}.fd-dialog{box-sizing:border-box;width:min(600px,100%);max-height:92vh;overflow:auto;border:1px solid var(--line,#705639);border-radius:16px;background:var(--card,#16130f);color:var(--ink,#f4ede3);padding:22px;font:16px/1.45 system-ui}.fd-dialog h2{margin:0 0 12px}.fd-dialog label{display:block;margin:14px 0;font-size:14px}.fd-dialog input,.fd-dialog select,.fd-dialog textarea{box-sizing:border-box;width:100%;margin-top:6px;padding:10px;font:16px system-ui;color:inherit;background:var(--input,#12100c);border:1px solid var(--line,#705639);border-radius:8px}.fd-hint{font-size:14px;color:var(--muted,#c4b8a4);margin:10px 0}.fd-summary{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.6 system-ui;padding:12px;border:1px solid var(--line,#705639);border-radius:8px}.fd-status{font-size:14px;color:var(--danger,#ff9a90)}.fd-actions{display:flex;gap:10px;justify-content:flex-end}.fd-actions button{padding:11px 15px;border-radius:9px;border:1px solid var(--line,#705639);background:var(--input,#12100c);color:inherit;font:600 15px system-ui;cursor:pointer}.fd-actions .fd-primary{background:var(--gold,#E2B57E);color:#111}.fd-actions button:disabled{opacity:.6;cursor:wait}.fd-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}.fd-chips[hidden],.fd-sugs[hidden],.fd-add[hidden]{display:none}.fd-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 6px 4px 11px;border-radius:999px;background:var(--gold,#E2B57E);color:#111;font:600 14px/1.3 system-ui;max-width:100%}.fd-chip span{overflow-wrap:anywhere}.fd-chip .fd-chip-x{border:0;background:transparent;color:#111;font:700 18px/1 system-ui;padding:2px 6px;cursor:pointer}.fd-dialog label .fd-add{display:inline-block;width:auto;margin:8px 0 0;padding:7px 12px;border-radius:8px;border:1px solid var(--gold,#E2B57E);background:transparent;color:var(--gold,#E2B57E);font:600 14px system-ui;cursor:pointer}.fd-area-hint{font-size:13px;color:var(--muted,#c4b8a4);margin:6px 0 4px}.fd-sugs{display:flex;flex-wrap:wrap;gap:6px;max-height:132px;overflow:auto;margin:4px 0 8px;-webkit-overflow-scrolling:touch}.fd-sugs .fd-sug{padding:7px 11px;border-radius:999px;border:1px solid var(--line,#705639);background:var(--input,#12100c);color:inherit;font:14px/1.3 system-ui;cursor:pointer;touch-action:manipulation}.fd-saved-focus{outline:2px solid var(--gold,#E2B57E)}";document.head.appendChild(css);
})(typeof window!=="undefined"?window:this);
