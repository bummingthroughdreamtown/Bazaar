import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
const dir=process.argv[2],content=readFileSync(join(dir,'content.js'),'utf8'),background=readFileSync(join(dir,'background.js'),'utf8');
// Collection engine: no DOM, route or image requests needed to accumulate metadata.
const pure=vm.createContext({Date,Map,Set,hideShipping:true,isShipped:item=>Boolean(item.shipped),matchesCriteria:(text,c)=>c.query.toLowerCase().split(/\s+/).filter(Boolean).every(t=>text.toLowerCase().includes(t))&&(!c.tags.length||c.tags.some(t=>text.toLowerCase().includes(t.toLowerCase()))),rankCity:location=>/^[^,]+, [A-Z]{2}$/.test(location)?location:''});
const start=content.indexOf('  function mergeVisualItems('),end=content.indexOf('  function visualCall(',start);
assert(start>=0&&end>start);vm.runInContext(content.slice(start,end),pure);
const make=(i,extra={})=>({id:String(9000000+i),title:i%2?'Extension ladder':'Step ladder',price:40+i%40,location:['Clarksville, TN','Spring Hill, TN','Glen Allen, VA'][i%3],image:'https://scontent.example.fbcdn.net/'+i+'.jpg',...extra});
const pool=new Map();let step=0,progress=0;
const result=await pure.collectVisualBatches({pool,target:500,valid:()=>true,step:async()=>{
  const offset=step++*30;
  return {ok:true,observed:31,items:[...Array.from({length:30},(_,i)=>make(offset+i,{shipped:(offset+i)%10===0})),make(0,{shipped:true})]};
},progress:async()=>progress++});
assert.equal(result.reason,'target');assert(pure.visualEligible(pool).length>=500);assert.equal(step,progress);assert(pool.size<=570,'Stop after target; count unique non-shipped listings');
const match=pure.refineVisualItems(pool,{query:'ladder',tags:['extension'],maxPrice:50});
assert(match.length>0&&match.every(it=>!it.shipped&&it.title==='Extension ladder'&&it.price<=50));
assert(pure.groupVisualCities(match).size===3);
const cacheCount=pool.size;
assert.equal((await pure.collectVisualBatches({pool,target:500,valid:()=>true,step:()=>{throw Error('Complete cache must not load more');},progress:()=>{}})).attempts,0);
assert.equal(pool.size,cacheCount);
let valid=true;
assert.equal((await pure.collectVisualBatches({pool:new Map(),target:500,valid:()=>valid,step:async()=>{valid=false;return {ok:true,items:[make(1)],observed:1};},progress:()=>{}})).reason,'cancelled');
// Reproduce the reported two-card startup followed by delayed native hydration.
const recoveringPool=new Map();let startup=0;const retrySignals=[];
const recovered=await pure.collectVisualBatches({pool:recoveringPool,target:500,valid:()=>true,step:async()=>{
  ++startup;
  if(startup===1)return {ok:true,items:[make(1),make(2)],observed:2};
  if(startup<=3)return {ok:true,items:[],observed:0,exhausted:true};
  const offset=100+(startup-4)*50;
  return {ok:true,items:Array.from({length:50},(_,i)=>make(offset+i)),observed:50};
},progress:(_attempt,_response,stalls)=>retrySignals.push(stalls)});
assert.equal(recovered.reason,'target','Two empty batches after a two-card initialization must not end collection');
assert.equal(recoveringPool.size>=500,true);assert.deepEqual(retrySignals.slice(0,4),[0,1,2,0]);
const stalled=await pure.collectVisualBatches({pool:new Map(),target:500,valid:()=>true,step:async()=>({ok:true,items:[],observed:0,exhausted:true}),progress:()=>{}});
assert.equal(stalled.reason,'stalled');assert.equal(stalled.attempts,3);
const catchupPool=new Map([[make(1).id,make(1)]]);let catchup=0;
const catchupResult=await pure.collectVisualBatches({pool:catchupPool,target:2,valid:()=>true,step:async()=>++catchup<=4?{ok:true,items:[make(1)],observed:1}:{ok:true,items:[make(2)],observed:1},progress:()=>{}});
assert.equal(catchupResult.reason,'target');assert.equal(catchup,5,'Previously cached cards are native-feed progress');
assert.equal((await pure.collectVisualBatches({pool:new Map(),target:500,valid:()=>true,step:async()=>({ok:false,reason:'helper_paused'}),progress:()=>{}})).issue,'helper_paused');
assert.equal((await pure.collectVisualBatches({pool:new Map(),target:500,maxSteps:2,valid:()=>true,step:async()=>({ok:true,items:[make(1)],observed:1}),progress:()=>{}})).reason,'limit');
console.log('Visual collection fixture: 500+ unique eligible listings, duplicate/shipping exclusion, tag+word+price filters, groups, no repeat loading, cancellation, stalled startup recovery, cache catch-up and safety cap.');

// Persistent visual archive is separate from normal matching search archives, and
// never depends on the active normal-tag cache preference. No network access.
const local={bazaar_search_archive_enabled_v1:false},session={};
const store=data=>({get:async keys=>structuredClone(Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,data[key]]))),set:async value=>Object.assign(data,structuredClone(value)),remove:async key=>delete data[key]});
let geo=0,route=0;
const browser={storage:{local:store(local),session:store(session)},runtime:{onMessage:{addListener(){}}}};
const context=()=>{const ctx=vm.createContext({URL,AbortSignal,Date,TextEncoder,TextDecoder,Blob,Response,btoa,atob,CompressionStream,DecompressionStream,browser,setTimeout:fn=>{fn();return 1;},clearTimeout,fetch:async url=>{
    if(String(url).includes('nominatim')){geo++;return {ok:true,json:async()=>[{lat:'36.53',lon:'-87.35',address:{city:'Clarksville',state:'Tennessee',country_code:'us'}}]};}
    route++;return {ok:true,json:async()=>({routes:[{duration:1500,distance:24140.16}]})};
  }});vm.runInContext(background,ctx);return ctx;};
let bg=context();
const page='https://www.facebook.com/marketplace/search/?query=ladders&radius=100';
const sender={url:page,tab:{id:11,url:page},frameId:0};
assert(bg.visualSearchPage('https://www.facebook.com/marketplace/123/search/?query=ladders'));
assert(!bg.visualSearchPage('https://www.facebook.com/marketplace/item/123/?query=ladders'));
assert(!bg.visualSearchPage('https://evil.example/marketplace/search/?query=ladders'));
const call=(type,extra={})=>bg.searchArchiveAction({type,scope:'visual',pageUrl:page,...extra},sender);
const records=Array.from({length:600},(_,i)=>make(i));
const save=await call('MKP_SEARCH_CACHE_SAVE',{items:records,criteria:{query:'extension',tags:['extension']}});
assert(save.ok&&save.summary.entries[0].count===600,'Visual archive stores pre-filter metadata');
assert(!local.bazaar_search_archive_v1);
assert(local.bazaar_visual_search_archive_v1[0].bytes<180000);
assert.equal((await call('MKP_VISUAL_FILTER_SAVE',{filter:{query:'ladder',tags:['extension'],maxPrice:70}})).ok,true);
const stamp=local.bazaar_visual_search_archive_v1[0].savedAt;
// Event page restart preserves both launch instruction and search.
assert((await bg.visualLaunchAction({type:'MKP_VISUAL_LAUNCH',pageUrl:page,target:1000},sender)).ok);
bg=context();
const launch=await bg.visualLaunchAction({type:'MKP_VISUAL_RESUME',pageUrl:page},sender);
assert.equal(launch.launch.target,1000);
assert.equal((await bg.visualLaunchAction({type:'MKP_VISUAL_RESUME',pageUrl:page},sender)).launch,null);
const cached=await call('MKP_SEARCH_CACHE_LOAD');
assert.equal(cached.search.items.length,600);
assert.equal(cached.search.filter.tags[0],'extension');assert.equal(cached.search.savedAt,stamp);
assert.equal(geo+route,0,'Cache collection and reopening make no provider requests');
const opts={city:'Clarksville, TN',homeLat:36.45,homeLng:-87.4,withCoordinates:true};
const drive=await bg.rankCityDistance(opts);
assert(drive.ok&&Number.isFinite(drive.lat)&&drive.minutes===25&&drive.miles===15);
assert.equal(geo,1);assert.equal(route,1);
const cachedCity=await bg.readVisualCityCache({...opts,cities:['Clarksville, TN','Near you']},sender);
assert(cachedCity.ok&&cachedCity.records.length===1&&cachedCity.records[0].complete);
assert.equal(cachedCity.records[0].minutes,25);
assert.equal(geo+route,2,'City cache hydrates without another provider request');
const plotOnly=await bg.rankCityDistance({city:'Clarksville, TN',plotOnly:true,withCoordinates:true});
assert(plotOnly.ok&&Number.isFinite(plotOnly.lat)&&plotOnly.minutes===undefined);
assert.equal(geo+route,2,'No home ZIP still permits cached city pin, not an invented time');
assert(!(await bg.readVisualCityCache({cities:['Clarksville, TN']},{...sender,url:'https://evil.example'})).ok);
assert((await bg.evictNativeHidden({pageUrl:page,id:records[0].id},sender)).ok);
assert.equal((await call('MKP_SEARCH_CACHE_LOAD')).search.items.length,599);
assert((await call('MKP_SEARCH_CACHE_CLEAR')).ok);
assert.equal(local.bazaar_search_archive_enabled_v1,false);
console.log('Visual archive fixture: compact 600-record cache, separate scope, persisted tag refinement, restart/one-shot launch, shared city+time cache, no extra provider requests, native Hide eviction and clear.');

// Small view fixture exercising the actual generated controller and UI.
// It checks the crucial boundary: images and city requests begin after Apply.
class Node {
  constructor(tag,cls='',value=''){this.tagName=tag.toUpperCase();this.className=cls;this.textContent=value;this.children=[];this.dataset={};this.style={};this.attrs={};this.value='';this.hidden=false;this.clientWidth=700;this.clientHeight=340;
    this.classList={contains:c=>this.className.split(/\s+/).includes(c),add:c=>{if(!this.classList.contains(c))this.className+=' '+c;},remove:c=>this.className=this.className.split(/\s+/).filter(v=>v!==c).join(' '),toggle:(c,flag)=>flag?this.classList.add(c):this.classList.remove(c)};}
  append(...nodes){for(const n of nodes){this.children.push(n);if(n instanceof Node)n.parentNode=this;}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(key,value){this.attrs[key]=value;}
  querySelectorAll(selector){const result=[];for(const child of this.children)if(child instanceof Node){if(selector.startsWith('.')?child.classList.contains(selector.slice(1)):child.tagName===selector.toUpperCase())result.push(child);result.push(...child.querySelectorAll(selector));}return result;}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this);}
  focus(){}
}
const makeNode=(tag,cls,text)=>new Node(tag,cls,text),messages=[];
const fakeRecords=[make(1),make(4,{location:'Spring Hill, TN'}),make(2),make(5,{location:'Unknown'})];
const view=vm.createContext({URL,Date,Map,Set,location:{href:page,origin:'https://www.facebook.com',assign:()=>{throw Error('Reopening cache should not navigate');}},state:{open:true,home:{lat:36.45,lng:-87.4},tags:['extension'],favorites:[]},rankSeen:new Map(),rankPageKey:'',items:[],hideShipping:true,isShipped:item=>Boolean(item.shipped),matchesCriteria:pure.matchesCriteria,rankCity:pure.rankCity,visualSearchPage:bg.visualSearchPage,sameLoaderPage:(a,b)=>a===b,homeDistanceKey:home=>home?'home':'',isValidCoord:(a,b)=>Number.isFinite(a)&&Number.isFinite(b),formatDriveDuration:n=>n+' min',distanceBand:m=>m<25?'green':m<50?'yellow':m<75?'orange':'red',gatePhotoUrl:u=>u||'',applySavedOutline:()=>{},el:makeNode,document:{createTextNode:t=>t},extApi:null,prepareRankPage:()=>{},queueNativeImageFilter:()=>{},renderRankedResults:()=>{},scrapeListings:()=>{},updateView:()=>{},requestAnimationFrame:fn=>fn(),panelBody:makeNode('div'),panel:makeNode('aside'),controls:makeNode('div'),driveSlot:makeNode('div'),listEl:makeNode('div'),copyBtn:makeNode('button'),mapBtn:makeNode('button'),
  sendBg:async msg=>{messages.push(msg);if(msg.type==='MKP_SEARCH_CACHE_LOAD')return {ok:true,search:{savedAt:Date.now(),items:fakeRecords}};if(msg.type==='MKP_SEARCH_CACHE_LIST')return {ok:true,entries:[]};if(msg.type==='MKP_VISUAL_CITY_CACHE')return {ok:true,records:[]};if(msg.type==='MKP_RANK_CITY_DISTANCE')return {ok:true,lat:36.1,lng:-86.8,miles:42,minutes:50};return {ok:true};}});
const uiStart=content.indexOf('  // Visual Map Search: collect a large'),uiEnd=content.indexOf('  async function verifyLegacyHome()',uiStart);
assert(uiStart>=0&&uiEnd>uiStart);
vm.runInContext(content.slice(uiStart,uiEnd)+'\nthis.ui={setMapOpen,visualFilterForm,visualLocal,visualTargets:visualTarget,visualTags,visualWords,visualPrice,visualApply,visualPopup,mapResults,mapTools,mapPoints,visualMapShell,visualFilterStatus,visualStatus,showVisualPin,visualRecords:()=>visualRecords,visualMatches:()=>visualMatches};',view);
await view.ui.setMapOpen(true);
assert.equal(view.ui.mapResults.children.length,0);assert(!messages.some(m=>m.type==='MKP_RANK_CITY_DISTANCE'||m.type==='MKP_MAP_TILE'||m.type==='MKP_LOAD_MORE_STEP'));
assert(!view.ui.visualFilterForm.classList.contains('mkp-ext-hidden'));
assert.equal(view.ui.visualLocal.hidden,false,'Current-page loading is available without waiting for a failure');
view.ui.visualTags.value='extension';view.ui.visualFilterForm.onsubmit({preventDefault(){}});
for(let i=0;i<20;i++)await Promise.resolve();
assert.equal(view.ui.visualMatches().length,2);assert.equal(view.ui.mapResults.children.length,2);
assert(messages.some(m=>m.type==='MKP_RANK_CITY_DISTANCE'));assert(!messages.some(m=>m.type==='MKP_LOAD_MORE_STEP'));
assert(view.ui.mapPoints().length>=2);assert(view.ui.mapResults.querySelectorAll('img').every(img=>img.loading==='lazy'));
view.ui.showVisualPin('spring hill, tn');
assert(!view.ui.visualPopup.classList.contains('mkp-ext-hidden'));assert(view.ui.visualPopup.querySelector('img'));assert(view.ui.visualPopup.querySelector('.mkp-ext-visual-popup-travel').textContent.includes('50 min'));
await view.ui.setMapOpen(false);
assert.equal(view.ui.mapResults.children.length,0);
console.log('Visual map UI fixture: reopen without loading or geocoding, explicit tag filter, lazy gallery, verified grouped pins, photo popup with time and closing cleanup.');
