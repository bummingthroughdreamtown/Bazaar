import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
const dir=process.argv[2], background=readFileSync(join(dir,'background.js'),'utf8'), content=readFileSync(join(dir,'content.js'),'utf8');
const page='https://www.facebook.com/marketplace/search/?query=ladders';
const original={id:11,windowId:1,url:page,active:true,status:'complete'};
const tabs=new Map([[original.id,original]]);
const session={},created=[],removed=[],messages=[];
let nextId=31,step=0,unavailable=0,wrongRole=false,noCards=false,omitOwnerUrl=false,blankNavigationFails=false;
const reloaded=[];
function event(){const listeners=[];return {addListener:fn=>listeners.push(fn),fire:async(...args)=>Promise.all(listeners.map(fn=>fn(...args)))};}
const onRemoved=event(),onActivated=event(),onUpdated=event();
const browser={
  storage:{local:{get:async()=>({}),set:async()=>{}},session:{
    get:async key=>({[key]:structuredClone(session[key])}),set:async data=>Object.assign(session,structuredClone(data)),
    remove:async key=>delete session[key]}},
  runtime:{onMessage: event()},
  tabs:{onRemoved,onActivated,onUpdated,
    get:async id=>{if(!tabs.has(id))throw Error('Closed');const tab={...tabs.get(id)};if(id===original.id&&omitOwnerUrl)delete tab.url;return tab;},
    create:async options=>{created.push(options);assert.equal(options.active,false);const tab={id:nextId++,url:options.url,active:false,windowId:1,status:'complete'};tabs.set(tab.id,tab);return {...tab};},
    update:async(id,options)=>{assert.notEqual(id,original.id);assert.notEqual(options.active,true);if(blankNavigationFails&&tabs.get(id).url==='about:blank')throw Error('Navigation rejected');Object.assign(tabs.get(id),options);return {...tabs.get(id)};},
    reload:async id=>{reloaded.push(id);},
    sendMessage:async(id,msg,options)=>{
      assert.equal(options.frameId,0);messages.push({id,msg});
      if(msg.type==='MKP_LOADER_OWNER_CHECK')return {ok:true,pageUrl:original.url};
      if(msg.type==='MKP_LOADER_RELEASE_WORKER')return {ok:true};
      assert.equal(msg.type,'MKP_LOADER_STEP_WORKER');assert.equal(tabs.get(id).active,false);
      if(unavailable>0){unavailable--;throw Error('No receiver');}
      if(wrongRole){wrongRole=false;return {ok:false,reason:'wrong_role'};}
      if(noCards){noCards=false;return {ok:true,observed:0,items:[],noCards:true,exhausted:true};}
      return {ok:true,observed:1,items:[{id:String(8000+ ++step),title:'Ladder',price:40,location:'Clarksville, TN',image:'https://scontent.example.fbcdn.net/x.jpg'}, {id:'bad',title:'invalid'}]};
    },
    remove:async id=>{assert.notEqual(id,original.id);assert.equal(tabs.get(id)?.active,false);removed.push(id);tabs.delete(id);await onRemoved.fire(id);}
  }
};
const newBG=()=>{const ctx=vm.createContext({URL,AbortSignal,TextEncoder,TextDecoder,Blob,Response,btoa,atob,browser,setTimeout:(fn,ms)=>setTimeout(fn,ms===600?0:ms),clearTimeout,fetch:()=>{throw Error('Loader must never request a private endpoint');}});vm.runInContext(background,ctx);return ctx;};
let bg=newBG();
const sender=()=>({tab:{...original},url:original.url,frameId:0});
const load=()=>bg.requestLoaderStep({type:'MKP_LOAD_MORE_STEP',pageUrl:original.url},sender());
assert(!await bg.loaderRole(sender()).then(x=>x.worker));
assert(!(await bg.requestLoaderStep({pageUrl:'https://example.com/'},sender())).ok);
assert(!(await bg.requestLoaderStep({pageUrl:page},{...sender(),frameId:1})).ok);
assert(!(await bg.requestLoaderStep({pageUrl:page},{...sender(),url:'https://example.com/'})).ok);
assert(!(await bg.requestLoaderStep({pageUrl:'https://www.facebook.com/marketplace/search/?query=chair'},sender())).ok);
unavailable=20;omitOwnerUrl=true;
const first=await bg.requestLoaderStep({pageUrl:page},{...sender(),url:"https://www.facebook.com/",tab:{id:original.id,windowId:1}});
omitOwnerUrl=false;
assert(first.ok);assert.equal(first.items.length,1);assert.equal(first.items[0].url,'https://www.facebook.com/marketplace/item/8001/');
assert.equal(created.length,1,'Slow startup (>20 polls) reuses just one inactive tab');
const worker=31;
assert((await bg.loaderRole({tab:{id:worker,active:false},url:'https://www.facebook.com/'},{pageUrl:page})).worker,'Trust live location on SPA navigation even if sender URL is stale');
assert((await bg.loaderRole({tab:{...tabs.get(worker)},url:page,frameId:0})).worker);
const photo={type:'image',frameId:0,tabId:worker,documentUrl:page,url:'https://scontent.example.fbcdn.net/x.jpg'};
assert.equal(bg.gatePhotoRequest(photo).cancel,true);
assert(!bg.gatePhotoRequest({...photo,tabId:original.id}).cancel);
assert(!bg.gatePhotoRequest({...photo,documentUrl:'https://www.facebook.com/marketplace/item/1/'}).cancel);
assert(!bg.gatePhotoRequest({...photo,documentUrl:'https://www.facebook.com/marketplace/search/?query=sofa'}).cancel);
assert(!bg.gatePhotoRequest({...photo,frameId:1}).cancel);
assert(!bg.gatePhotoRequest({...photo,url:'https://example.com/x.jpg'}).cancel);
assert((await load()).ok);assert.equal(created.length,1,'Reuse helper for repeated batches');
tabs.get(worker).url='https://m.facebook.com/marketplace/search?query=ladders';
assert((await bg.loaderRole({tab:{...tabs.get(worker)},url:tabs.get(worker).url,frameId:0})).worker,'Accept mobile redirect of identical native search');
assert((await load()).ok);assert.equal(created.length,1);
assert.equal(bg.gatePhotoRequest({...photo,documentUrl:tabs.get(worker).url}).cancel,true);
tabs.get(worker).url=page;
assert((await bg.requestLoaderStep({pageUrl:page},{tab:{...tabs.get(worker)},url:page,frameId:0})).reason==='worker');
// Event-page suspension must not create duplicate background tabs.
bg=newBG();assert((await load()).ok);assert.equal(created.length,1);
original.url='https://www.facebook.com/marketplace/item/123/';await onUpdated.fire(original.id,{url:original.url});
assert(tabs.has(worker),'Keep helper during detail/back');
original.url=page;await onUpdated.fire(original.id,{url:page});assert((await load()).ok);assert.equal(created.length,1);
// If the user activates the helper, release it rather than closing or scrolling it.
tabs.get(worker).active=true;
await onActivated.fire({tabId:worker});assert(tabs.has(worker));
assert(!bg.gatePhotoRequest(photo).cancel);assert(messages.some(x=>x.id===worker&&x.msg.type==='MKP_LOADER_RELEASE_WORKER'));
assert((await load()).ok);assert.equal(created.length,2);
const newWorker=32;
original.url='https://www.facebook.com/marketplace/search/?query=chairs';await onUpdated.fire(original.id,{url:original.url});
assert(!tabs.has(newWorker),'Close registered inactive helper for a changed search');
assert((await load()).ok);assert.equal(created.length,3);
await bg.requestLoaderRelease(sender());assert(!tabs.has(33));
blankNavigationFails=true;wrongRole=true;
assert((await load()).ok,'Direct inactive search creation recovers from blank navigation failure');
assert.equal(created.at(-1).url,original.url);
assert.equal(reloaded.length,1,'Wrong-role helper is reinitialized once');
blankNavigationFails=false;noCards=true;
assert((await load()).ok,'Retry once with photos if blocking prevents card rendering');
assert.equal(reloaded.length,2);
const lastWorker=nextId-1;
assert(!bg.gatePhotoRequest({...photo,tabId:lastWorker,documentUrl:original.url}).cancel);
await bg.requestLoaderRelease(sender());
assert(tabs.has(original.id));assert(tabs.has(worker));
console.log('Background tab fixture: trusted same-search sender, inactive creation, metadata sanitation, isolated photos, persistent reuse, Back navigation, activation handoff and cleanup passed.');

// Exercise the helper content-script loop itself with native listing mutations.
const begin=content.indexOf('  function runLoaderWorker() {'),end=content.indexOf('  if(workerMode){runLoaderWorker();return;}',begin);
assert(begin>=0&&end>begin);
const code=content.slice(begin,end);
let liveListener=null,visibilityListener=null,observer=null,scrolled=[],released=false,n=0;
const row=id=>({id:String(id),closest:()=>null,querySelector:()=>({src:'https://scontent.example.fbcdn.net/'+id+'.jpg'})});
const rows=[row(501)];
const scroller={scrollHeight:2400,clientHeight:600,querySelectorAll:()=>[]};
Object.defineProperty(scroller,'scrollTop',{get:()=>n,set:v=>{scrolled.push(v);n=v;rows.push(row(502));observer?.callback();}});
const doc={visibilityState:'visible',body:{},querySelectorAll:()=>rows,
  addEventListener:(name,fn)=>{if(name==='visibilitychange')visibilityListener=fn;},
  removeEventListener:()=>{}};
const workerContext=vm.createContext({URL,location:{href:page},document:doc,window:{__mkpOverlayLoaded:true},setTimeout,clearTimeout,
  sameLoaderPage:(a,b)=>a===b,marketplaceListingId:a=>a.id,listingCardRoot:a=>a,shippingLayoutCell:a=>a,
  readListingFields:()=>({known:true,title:'Ladder',price:80,location:'Nashville, TN',age:'2 days ago'}),
  parseAgeMs:()=>2*86400000,originalListingImage:i=>i.src,imageUrls:()=>[],hasShippingLabel:()=>false,
  rankScrollContainer:()=>scroller,YARD_SALE_RE:/garage sale/i,TWO_WEEKS_MS:14*86400000,
  MutationObserver:class{constructor(callback){this.callback=callback;observer=this;}observe(){}disconnect(){observer=null;}},
  extApi:{runtime:{onMessage:{addListener:fn=>{liveListener=fn;},removeListener:()=>{liveListener=null;}}}},
  startBazaar:mode=>{assert.equal(mode,false);released=true;}});
vm.runInContext(code+'\nrunLoaderWorker();',workerContext);
const workerStep=()=>liveListener({type:'MKP_LOADER_STEP_WORKER',pageUrl:page});
assert.equal((await workerStep()).reason,'helper_visibility_pending','Initially visible document waits for hidden state without scrolling');
assert.equal(scrolled.length,0);doc.visibilityState='hidden';visibilityListener();
const batch1=await workerStep();assert.deepEqual(Array.from(batch1.items,i=>i.id),['501']);
assert.deepEqual(scrolled,[],'Harvest already rendered cards without scrolling');
const batch2=await workerStep();assert.deepEqual(Array.from(batch2.items,i=>i.id),['502']);
assert(scrolled.length===1,'Scroll only the background helper, notice incoming DOM mutations');
assert.equal(batch2.items[0].image,'https://scontent.example.fbcdn.net/502.jpg');
doc.visibilityState='visible';visibilityListener();
assert(released);assert.equal(liveListener,null);assert.equal(scrolled.length,1);
console.log('Helper content fixture: initial rendered cards, native background scroll, mutation-based incremental capture, and user activation release passed.');
