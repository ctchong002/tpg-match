const assert=require('node:assert/strict');
const {normalise,snapshot,splitAreas}=require('./finder-demand.js');
let n=0;function test(name,fn){fn();n++;console.log('ok',name);}
const industry={library:'industry',sr:'s',cat:'I',areas:['Kempas','Senai'],types:['C','S'],groups:['TPG'],minP:'',maxP:'5000000',minBu:'10000',maxBu:'20000',minLd:'',maxLd:'',minAmp:'250',maxAmp:'',minCeil:'9',minFl:'15',ind:['M'],ten:'F',q:'Kempas',kw:'sprinkler'};
test('industrial conditions, multiple types and areas',()=>{const r=normalise(industry);assert.equal(r.kind,'WTB');assert.deepEqual(r.fine_types,['cluster','semi-d']);assert.deepEqual(r.areas,['Kempas','Senai']);assert.equal(r.built_up_min,10000);assert.equal(r.price_max,5000000);assert.equal(r.power_min,250);assert.equal(r.snapshot.max_amp,null);assert.equal(r.ceiling_min_m,9);assert.equal(r.floor_load_min,15);assert.equal(r.tenure,'freehold');assert.deepEqual(r.zonings,['M']);assert.equal(r.snapshot.q,'Kempas');assert.equal(r.snapshot.kw,'sprinkler');assert.deepEqual(r.snapshot.groups,['TPG']);});
test('mixed warehouse and detached stays OR',()=>{const r=normalise({...industry,types:['D','W'],maxAmp:'400'});assert.deepEqual(r.fine_types,[]);assert.deepEqual(r.snapshot.types,['D','W']);assert.equal(r.snapshot.max_amp,400);});
test('no private fields or title enter saved criteria',()=>{const r=normalise({...industry,client_ref:'SECRET',private_note:'SECRET',title:'SECRET'});assert(!JSON.stringify(r).includes('SECRET'));assert(!('title' in r));});
test('rent and sale are separate',()=>{assert.equal(normalise({...industry,sr:'r'}).kind,'WTR');assert.equal(normalise({...industry,sr:'S'}).kind,'WTB');});
test('takeover and commercial categories',()=>{assert.deepEqual(normalise({...industry,cat:'C',sr:'t',types:['B']}).property_types,['Business Takeover']);assert.deepEqual(normalise({...industry,cat:'C',types:['P']}).property_types,['Commercial']);});
test('land category',()=>assert.deepEqual(normalise({...industry,cat:'L',types:['L']}).property_types,['Land']));
const residential={library:'residential',sr:'R',family:'ld',areas:['Johor Jaya'],types:['terrace','semi','lmc'],minP:'',maxP:'3000',minBu:'1500',maxBu:'',minLd:'',maxLd:'',ten:'FH',bedrooms:4,furn:'F',bumi:'N',lmc:true};
test('residential filters and units',()=>{const r=normalise(residential);assert.equal(r.kind,'WTR');assert.deepEqual(r.property_types,['Landed']);assert.deepEqual(r.fine_types,['terrace','semi-d']);assert.equal(r.bedrooms_min,4);assert.deepEqual(r.furnishings,['F']);assert.deepEqual(r.lot_types,['N']);assert.equal(r.lmc,true);assert.equal(r.power_min,null);});
test('WTB furnishing remains in Finder extras',()=>{const r=normalise({...residential,sr:'S'});assert.deepEqual(r.furnishings,[]);assert.equal(r.snapshot.furnishing,'F');});
test('highrise group',()=>{const r=normalise({...residential,family:'hr',types:['apt','townhouse']});assert.deepEqual(r.property_types,['Highrise']);assert.deepEqual(r.fine_types,['apartment','townhouse']);});
test('incomplete essential filters must be clarified',()=>{for(const x of [{sr:''},{areas:[]},{minP:'-1'},{minBu:'30000',maxBu:'10000'},{minAmp:'500',maxAmp:'250'}])assert.throws(()=>normalise({...industry,...x}));assert.throws(()=>normalise({...residential,family:''}));});
function doc(data,values,selected){
  return {defaultView:data,getElementById(id){
    return {value:values[id]||'',querySelectorAll(){return(selected[id]||[]).map(v=>({dataset:{v}}));}};
  }};
}
test('capture industrial DOM uses current controls and phrases',()=>{const d=doc({FDATA:{areas:[['Kempas','Kempas']],L:[{s:'taman impian emas factory'}]}},{q:'Impian Emas',maxP:'4000000',minBu:'10000'},{sr:['s'],cat:['I'],areas:['Kempas'],types:['C','S'],groups:['JB'],inds:['M']});const r=snapshot(d,'industry');assert.equal(r.q_phrase,'impian emas');assert.deepEqual(r.types,['C','S']);assert.equal(r.maxP,'4000000');assert.deepEqual(r.areaOptions,['Kempas']);});
test('capture residential resolves indexed areas and groups',()=>{const d=doc({RES:{areas:['Kempas','Austin'],groups:['TPG','JB']}},{bumin:'1500',landmin:'1200'},{sr:['R'],cat:['ld'],areas:['1'],groups:['0'],beds:['2','4'],'chips-ld':['terrace','lmc']});const r=snapshot(d,'residential');assert.deepEqual(r.areas,['Austin']);assert.deepEqual(r.groups,['TPG']);assert.equal(r.bedrooms,4);assert.equal(r.lmc,true);assert.equal(r.minBu,'1500');assert.equal(r.minLd,'1200');});
test('single listing ID is not silently saved as a demand',()=>{const d=doc({FDATA:{areas:[],L:[]}},{q:'L00007'},{sr:['s'],cat:['I']});assert.throws(()=>snapshot(d,'industry'),/单一货源编号/);});
test('multiple areas split on comma / slash / semicolon / ideographic comma, never on spaces',()=>{
  for(const v of ['Cemerlang , Ulu Tiram','Cemerlang, Ulu Tiram','Cemerlang / Ulu Tiram','Cemerlang，Ulu Tiram','Cemerlang、Ulu Tiram','Cemerlang; Ulu Tiram','Cemerlang\nUlu Tiram'])assert.deepEqual(splitAreas(v),['Cemerlang','Ulu Tiram'],v);
  assert.deepEqual(splitAreas('Cemerlang Ulu Tiram'),['Cemerlang Ulu Tiram']);
  assert.deepEqual(splitAreas(' , / ; '),[]);
});
console.log(n+' Finder capture tests passed');
