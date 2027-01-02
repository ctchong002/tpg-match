
(function(){
"use strict";
window.TPG_TEST=true;
var today=new Date(), iso=today.toISOString();
var ymd=iso.slice(2,10).split("-").join("");
var day=iso.slice(0,10);
var areas=[["Senai","Senai",1.6,320],["Kulai","Kulai",1.4,280],["Kempas","Johor Bahru",1.9,380],["Pasir Gudang","Pasir Gudang",1.7,350]];
var industry=[],residential=[];
for(var ai=0;ai<areas.length;ai++){
 for(var j=0;j<7;j++){
  var n=industry.length+1,a=areas[ai],land=j>=3&&j<6;
  var bu=land?0:5000+j*500+ai*200;
  if(ai===0&&j===0)bu=6250;
  var rent=land?0:Math.round(bu*(a[2]+j*.1));
  var sale=land?1000000+ai*150000+j*100000:Math.round(bu*(a[3]+j*20));
  if(ai===0&&j===0)rent=10000;
  if(ai===0&&j===1)sale=3000000;
  var sr=land?"s":j===0?"r":j===1?"s":"b";
  var t=land?"L":["D","S","C"][j];
  var id="L"+String(90001+n-1);
  var rec={id:id,a:[a[0],a[1]],t:t,sr:sr,bu:bu,ld:land?10000:bu+2000,amp:land?0:150+j*50+ai*50,cm:land?0:7.5,cf:land?0:24.6,fl:land?0:10,ind:"L",ten:j%2?"L":"F",rent:sr==="s"?0:rent,sale:sr==="r"?0:sale,psf:0,last:ymd,kf:"",loc:"",ag:[],kw:"测试样本 sample"};
  industry.push({id:n,rec:rec,original_text:"测试样本 / Sample listing "+id+" · "+a[0],updated_at:iso});
 }
}
for(var ri=0;ri<2;ri++){
 var rid="R"+String(990001+ri);
 var rr=[rid,"S","terrace",2,"","intermediate",1600+ri*200,3000,4,"4",3,"B","FH","N",ri?0:800000,ri?2500:0,0,"Impian Emas","Impian Emas",["测试经纪人",""],0,"测试样本",[],0,0,"测试样本 / Sample residential listing"];
 rr[27]=["Impian Emas"];
 residential.push({id:100+ri,rec:rr,original_text:"测试样本 / Sample residential listing "+rid,updated_at:iso});
}
var data={
 industry:{lookups:{meta:{from:day,to:day,built:iso,count:industry.length,groups:[],groupNames:{}},areas:[]},rows:industry},
 residential:{lookups:{meta:{updated:day,since:day,first:day,last:day,n:2},types:[],groups:[],areas:[],lmc:[]},rows:residential}
};
function read(k,fallback){try{var v=localStorage.getItem("tpg-demo:"+k);return v===null?fallback:JSON.parse(v);}catch(e){return fallback;}}
function write(k,v){try{localStorage.setItem("tpg-demo:"+k,JSON.stringify(v));}catch(e){}}
var initial=industry.slice(0,4).map(function(r,i){
 var x=r.rec;
 return {category:"industry",src_id:x.id,created_at:new Date(today.getTime()-i*1000).toISOString(),snapshot:{t:x.a[0]+" · 测试样本",y:"Sample",p:x.rent?"RM "+x.rent.toLocaleString("en-MY")+"/mo":"RM "+x.sale.toLocaleString("en-MY")}};
});
var favs=read("favorites",initial);
var profile=read("profile",{email:"test-agent@example.com",locale:"zh",wa_signature:["测试经纪人 Amy","REN 00000"].join(String.fromCharCode(10)),wa_draft_mode:"suggested",wa_draft_template:"",sort:"new",font:"std",appearance:"dark"});
var me={email:"test-agent@example.com",role:"agent",status:"active",full_name:"测试经纪人 Amy",phone:"",ren:"REN 00000"};
var testRole=new URLSearchParams(location.search).get("agents-test");
if(testRole==="owner"||testRole==="admin"){me.role=testRole;}
function ok(v){return {data:v,error:null,count:Array.isArray(v)?v.length:null};}
function chain(fn){
 var p=null;
 var obj={};
 var get=function(){if(!p)p=Promise.resolve().then(function(){try{return fn();}catch(e){console.error(e);return {data:null,error:{message:String(e)}};}});return p;};
 obj.then=function(a,b){return get().then(a,b);};
 obj.catch=function(b){return get().catch(b);};
 obj.finally=function(b){return get().finally(b);};
 return obj;
}
function query(table){
 var op="select",payload=null,filters=[],one=false;
 function run(){
  if(table==="announcements"){
   var annList=read("announce-format",null);
   if(!annList)annList=[
    {id:101,title:"First meeting / 第一次早会",body:"*📢 TPG AI SYSTEM 正式开放试用！*\n\n*来临星期二 5th Jan 2027*\n*我们第一个早会10am 见 💯*",audience:"all",kind:"broadcast",created_at:iso},
    {id:102,title:"*Formatting* example",body:"Intro _italic_ and ~old~\n\n- First item\n* *Bold item*\n\n1. One\n2. Two\n\n> Quoted message\n\nEnd"+String.fromCharCode(10)+String.fromCharCode(96)+"inline"+String.fromCharCode(96)+" "+String.fromCharCode(96).repeat(3)+"monospace"+String.fromCharCode(96).repeat(3),audience:"all",kind:"broadcast",created_at:iso}
   ];
   if(op==="select" && !read("announce-format",null))write("announce-format",annList);
   var annMatch=function(r){return filters.every(function(f){return String(r[f[0]])===String(f[1]);});};
   if(op==="insert"){
    [].concat(payload).forEach(function(r){annList.unshift(Object.assign({id:Date.now(),created_at:new Date().toISOString()},r));});
   }else if(op==="update"){
    annList.forEach(function(r){if(annMatch(r))Object.assign(r,payload);});
   }else if(op==="delete")annList=annList.filter(function(r){return !annMatch(r);});
   if(op!=="select")write("announce-format",annList);
   var annResult=JSON.parse(JSON.stringify(annList.filter(annMatch)));
   return ok(one?(annResult[0]||null):annResult);
  }

  (window.TPG_TEST_TABLES=window.TPG_TEST_TABLES||[]).push(table);
  if(table==="allowlist"){
   var list=demoAgents();
   var matchA=function(r){return filters.every(function(f){return r[f[0]]===f[1];});};
   var cp=function(x){return JSON.parse(JSON.stringify(x));};
   if(op==="insert"){
    var rows=[].concat(payload);
    for(var i=0;i<rows.length;i++){
     if(list.some(function(r){return r.email===rows[i].email;}))return {data:null,error:{message:"duplicate key value"}};
    }
    rows.forEach(function(r){list.push(Object.assign({ren:null,pea:null,status:"active",created_at:new Date().toISOString()},r));});
   }else if(op==="update"){
    list.forEach(function(r){if(matchA(r))Object.assign(r,payload);});
   }
   if(op!=="select")write("ren-agents",list);
   var result=list.filter(matchA);
   if(testRole!=="owner"&&testRole!=="admin")result=result.filter(function(r){return r.email===me.email;});
   return ok(one?(result.length?cp(result[0]):null):cp(result));
  }
  if(table==="listing_catalogs"){
   var f=filters.find(function(x){return x[0]==="category";});
   var cat=f?f[1]:"industry";
   return ok({lookups:data[cat].lookups,version:1,updated_at:iso});
  }
  if(table==="favorites"){
   var match=function(r){return filters.every(function(f){return r[f[0]]===f[1];});};
   if(op==="insert"||op==="upsert"){
    [].concat(payload).forEach(function(r){
     favs=favs.filter(function(x){return !(x.category===r.category&&x.src_id===r.src_id);});
     favs.unshift(Object.assign({created_at:new Date().toISOString()},r));
    });
   }else if(op==="delete")favs=favs.filter(function(r){return !match(r);});
   write("favorites",favs);
   return ok(favs.filter(match));
  }
  if(table==="name_cards"){
   var who=read("agent","A");
   var all=read("name_cards",[]);
   var match=function(r){return r.owner_id===who&&filters.every(function(f){return r[f[0]]===f[1];});};
   var out;
   if(op==="insert"){
    out=[].concat(payload).map(function(r){var x=Object.assign({id:crypto.randomUUID(),created_at:new Date().toISOString(),updated_at:new Date().toISOString()},r,{owner_id:who});all.unshift(x);return x;});
    write("name_cards",all);
   }else if(op==="update"){
    out=[];all.forEach(function(r){if(match(r)){Object.assign(r,Array.isArray(payload)?payload[0]:payload,{updated_at:new Date().toISOString()});out.push(r);}});write("name_cards",all);
   }else if(op==="delete"){
    out=all.filter(match);all=all.filter(function(r){return !match(r);});write("name_cards",all);
   }else out=all.filter(match);
   return ok(out);
  }
  if(table==="profiles"){
   if(op!=="select"){Object.assign(profile,Array.isArray(payload)?payload[0]:payload);write("profile",profile);}
   return ok(one?Object.assign({},profile):[Object.assign({},profile)]);
  }
  return ok(one?null:[]);
 }
 var q=chain(run);
 var proxy=new Proxy(q,{get:function(target,key){
  if(key in target)return target[key];
  if(typeof key!=="string")return undefined;
  return function(a,b){
   if(key==="eq")filters.push([a,b]);
   if(["insert","update","upsert","delete"].indexOf(key)>=0){op=key;payload=a;}
   if(key==="single"||key==="maybeSingle")one=true;
   return proxy;
  };
 }});
 return proxy;
}
function demoAgents(){
 var initialAgents=read("ren-agents",null);
 if(initialAgents)return initialAgents;
 return [
 {email:"test-agent@example.com",full_name:"测试经纪人 Amy",phone:"",note:"",ren:"REN 00000",pea:null,role:me.role,status:"active",created_at:"2027-01-01T00:00:00Z"},
 {email:"pea-test@example.com",full_name:"示例 PEA",phone:"",note:"",ren:null,pea:"PEA 1234",role:"agent",status:"active",created_at:"2027-01-01T00:00:01Z"},
 {email:"empty-test@example.com",full_name:"示例成员",phone:"",note:"",ren:null,pea:null,role:"agent",status:"active",created_at:"2027-01-01T00:00:02Z"}
 ];
}
function queryLists(){
 var list=read("announce-format",[]);
 var out=list.map(function(a){return {id:"a:"+a.id,source:"announcement",kind:"broadcast",title:a.title,body:a.body,created_at:a.created_at,read_at:null};});
 out.push({id:"n:1",source:"notification",kind:"system",title:"System",body:"*unchanged system text* file_name_here",created_at:iso,read_at:iso});
 return out;
}
var rowsBy=function(n,a){
 a=a||{};
 if(n==="my_inbox")return queryLists();
 a=a||{};
 if(n==="admin_import_agents"){
  if(testRole!=="owner"&&testRole!=="admin")throw new Error("not authorised");
  var list=demoAgents(),d={added:0,updated:0,skipped:0};
  a.p_rows.forEach(function(r){
   var old=list.find(function(x){return x.email===r.email;});
   if(!old){list.push(Object.assign({ren:null,pea:null,role:"agent",status:"active",created_at:new Date().toISOString()},r));d.added++;}
   else if(r.ren&&r.ren!==(old.ren||old.pea)){old.ren=r.ren;old.pea=null;d.updated++;}
   else d.skipped++;
  });
  write("ren-agents",list);return d;
 }
 if(n==="admin_set_agent_email"){
  var all=demoAgents();all.forEach(function(r){if(r.email===a.p_old)r.email=a.p_new;});write("ren-agents",all);return a.p_new;
 }
 if(n==="my_access")return [me];
 if(n==="listing_sync")return (data[a.p_category]||{rows:[]}).rows.filter(function(r){return !a.p_since;});
 if(n==="my_inbox_unread")return 0;
 if(n==="match_options")return {types:[],areas:[]};
 if(n==="match_to_demand_enabled")return false;
 if(n==="featured_my_credit")return null;
 return [];
};
var user={id:read("agent","A"),email:me.email,user_metadata:{}};
var session={access_token:"demo",refresh_token:"demo",user:user};
var client={
 from:query,
 schema:function(){return client;},
 rpc:function(n,a){var q=chain(function(){var d=rowsBy(n,a);if(n==="listing_sync")console.debug("demo",n,d.length);return ok(d);});["range","order","limit","select","single","abortSignal"].forEach(function(k){q[k]=function(){return q;};});return q;},
 auth:{
  getSession:function(){return Promise.resolve(ok({session:session}));},
  getUser:function(){return Promise.resolve(ok({user:user}));},
  onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}};},
  signOut:function(){return Promise.resolve(ok(null));},
  signInWithOtp:function(){return Promise.resolve(ok(null));},
  verifyOtp:function(){return Promise.resolve(ok(null));}
 },
 storage:{from:function(bucket){
  if(bucket==="name-cards")return {
   createSignedUrl:function(){return Promise.resolve(ok({signedUrl:""}));},
   upload:function(path,blob){
    return new Promise(function(resolve,reject){
     var fr=new FileReader();fr.onload=function(){var all=read("name_card_photos",{});all[path]=fr.result;write("name_card_photos",all);resolve(ok(null));};fr.onerror=reject;fr.readAsDataURL(blob);
    });
   },
   download:function(path){
    var who=read("agent","A"),all=read("name_card_photos",{});
    if(path.split("/")[0]!==who||!all[path])return Promise.resolve({data:null,error:{message:"not found"}});
    return fetch(all[path]).then(function(r){return r.blob();}).then(ok);
   },
   remove:function(){return Promise.resolve(ok(null));}
  };
  return {
  getPublicUrl:function(){return {data:{publicUrl:""}};},
  createSignedUrl:function(){return Promise.resolve(ok({signedUrl:""}));},
  createSignedUrls:function(){return Promise.resolve(ok([]));},
  upload:function(){return Promise.resolve(ok(null));},
  remove:function(){return Promise.resolve(ok(null));},
  list:function(){return Promise.resolve(ok([]));}
 };}},
 channel:function(){var c={on:function(){return c;},subscribe:function(){return c;},unsubscribe:function(){}};return c;},
 removeChannel:function(){return Promise.resolve();}
};
window.supabase={createClient:function(){return client;}};
document.addEventListener("DOMContentLoaded",function(){
 var bar=document.createElement("div");bar.id="tpg-test-banner";
 bar.style.cssText="position:fixed;bottom:8px;left:8px;z-index:2147483000;background:#382b19;color:#fff3dc;border:1px solid #c9a06a;border-radius:10px;padding:6px 10px;font:12px/1.4 Arial,sans-serif;box-shadow:0 2px 10px #0005;max-width:calc(100vw - 16px)";
 bar.innerHTML='测试网站 · 全部为示例资料 · <button type="button" style="background:none;border:0;color:#f3d5a5;text-decoration:underline;cursor:pointer;font:inherit;padding:0">重设测试收藏</button> <button type="button" aria-label="隐藏提示" style="background:none;border:0;color:#fff3dc;cursor:pointer;font:inherit">×</button>';
 var bs=bar.querySelectorAll("button");
 bs[0].onclick=function(){write("favorites",initial);location.reload();};
 bs[1].onclick=function(){bar.hidden=true;};
 document.body.appendChild(bar);
});
})();
