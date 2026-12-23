import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
const dir=process.argv[2], background=readFileSync(join(dir,'background.js'),'utf8'), content=readFileSync(join(dir,'content.js'),'utf8');
const page='https://www.facebook.com/marketplace/search/?query=ladders';
const original={id:11,windowId:1,url:page,active:true,hidden:false,status:'complete'};
const tabs=new Map([[original.id,original]]);
const session={},created=[],removed=[],messages=[];
let nextId=31,step=0,unavailable=0,wrongRole=false,noCards=false,partialStalls=0,omitOwnerUrl=false,blankNavigationFails=0;
let permission=false,hideFails=false,getFails=0,queryFails=false,closeOnStep=false,keepDiscarded=false,removeFails=false;
const hiddenIds=[],navigated=[];
const reloaded=[];
function event(){const listeners=[];return {clear:()=>listeners.splice(0),addListener:fn=>listeners.push(fn),fire:async(...args)=>Promise.all(listeners.map(fn=>fn(...args)))};}
const onRemoved=event(),onActivated=event(),onUpdated=event(),permissionRemoved=event();
const browser={
  storage:{local:{get:async()=>({}),set:async()=>{}},session:{
    get:async key=>({[key]:structuredClone(session[key])}),set:async data=>Object.assign(session,structuredClone(data)),
    remove:async key=>delete session[key]}},
  runtime:{onMessage: event()},
  permissions:{contains:async p=>{assert.deepEqual(Array.from(p.permissions),['tabHide']);return permission;},onRemoved:permissionRemoved},
  tabs:{onRemoved,onActivated,onUpdated,
    get:async id=>{if(id!==original.id&&getFails>0){getFails--;throw Error('Temporary Firefox tab lookup failure');}if(!tabs.has(id))throw Error('Closed');const tab={...tabs.get(id)};if(id===original.id&&omitOwnerUrl)delete tab.url;return tab;},
    query:async()=>{if(queryFails)throw Error('Temporary query failure');return [...tabs.values()].map(t=>({...t}));},
    create:async options=>{created.push(options);assert.equal(options.active,false);assert.equal(options.url,'about:blank','Never create a visible Facebook search');const tab={id:nextId++,url:options.url,active:false,hidden:false,windowId:1,status:'complete'};tabs.set(tab.id,tab);return {...tab};},
    hide:async id=>{assert(permission);assert.notEqual(id,original.id);assert.equal(tabs.get(id).active,false);if(hideFails)throw Error('Cannot hide');tabs.get(id).hidden=true;hiddenIds.push(id);await onUpdated.fire(id,{hidden:true});return [id];},
    update:async(id,options)=>{assert.notEqual(id,original.id);assert.notEqual(options.active,true);assert.equal(tabs.get(id).hidden,true,'Navigate only hidden tabs');if(blankNavigationFails>0&&tabs.get(id).url==='about:blank'){blankNavigationFails--;throw Error('Navigation rejected');}Object.assign(tabs.get(id),options);if(!keepDiscarded)tabs.get(id).discarded=false;navigated.push(id);return {...tabs.get(id)};},
    reload:async id=>{assert(tabs.get(id).hidden);reloaded.push(id);},
    sendMessage:async(id,msg,options)=>{
      assert.equal(options.frameId,0);messages.push({id,msg});
      if(msg.type==='MKP_LOADER_OWNER_CHECK')return {ok:true,pageUrl:original.url};
      if(msg.type==='MKP_LOADER_RELEASE_WORKER')return {ok:true};
      if(msg.type==='MKP_LOADER_NATIVE_HIDE_WORKER'){assert(tabs.get(id).hidden&&!tabs.get(id).active);return {ok:true,requested:true};}
      assert.equal(msg.type,'MKP_LOADER_STEP_WORKER');assert.equal(tabs.get(id).active,false);assert.equal(tabs.get(id).hidden,true);assert(!tabs.get(id).discarded);
      if(closeOnStep){closeOnStep=false;tabs.delete(id);await onRemoved.fire(id);throw Error('Closed while waiting');}
      if(unavailable>0){unavailable--;throw Error('No receiver');}
      if(wrongRole){wrongRole=false;return {ok:false,reason:'wrong_role'};}
      if(noCards){noCards=false;return {ok:true,observed:0,items:[],noCards:true,exhausted:true};}
      if(partialStalls>0){partialStalls--;return {ok:true,observed:0,items:[],noCards:false,exhausted:true};}
      return {ok:true,observed:1,items:[{id:String(8000+ ++step),title:'Ladder',price:40,location:'Clarksville, TN',image:'https://scontent.example.fbcdn.net/x.jpg'}, {id:'bad',title:'invalid'}]};
    },
    remove:async id=>{assert.notEqual(id,original.id);assert.equal(tabs.get(id)?.active,false);if(removeFails)throw Error('Removal failed');removed.push(id);tabs.delete(id);await onRemoved.fire(id);}
  }
};
const newBG=()=>{for(const ev of [onRemoved,onActivated,onUpdated,permissionRemoved])ev.clear();const ctx=vm.createContext({URL,AbortSignal,TextEncoder,TextDecoder,Blob,Response,btoa,atob,browser,setTimeout:(fn,ms)=>setTimeout(fn,[150,600].includes(ms)?0:ms),clearTimeout,fetch:()=>{throw Error('Loader must never request a private endpoint');}});vm.runInContext(background,ctx);return ctx;};
let bg=newBG();
const sender=()=>({tab:{...original},url:original.url,frameId:0});
const load=()=>bg.requestLoaderStep({type:'MKP_LOAD_MORE_STEP',pageUrl:original.url},sender());
assert(!await bg.loaderRole(sender()).then(x=>x.worker));
assert(!(await bg.requestLoaderStep({pageUrl:'https://example.com/'},sender())).ok);
assert(!(await bg.requestLoaderStep({pageUrl:page},{...sender(),frameId:1})).ok);
assert(!(await bg.requestLoaderStep({pageUrl:page},{...sender(),url:'https://example.com/'})).ok);
assert(!(await bg.requestLoaderStep({pageUrl:'https://www.facebook.com/marketplace/search/?query=chair'},sender())).ok);
assert.equal((await load()).reason,'helper_hide_permission');
assert.equal(created.length,0,'Do not create tabs until permission explicitly granted');
permission=true;
const hide=browser.tabs.hide;delete browser.tabs.hide;
assert.equal((await load()).reason,'helper_hide_unsupported');assert.equal(created.length,0);
browser.tabs.hide=hide;
unavailable=20;omitOwnerUrl=true;
const first=await bg.requestLoaderStep({pageUrl:page},{...sender(),url:"https://www.facebook.com/",tab:{id:original.id,windowId:1}});
omitOwnerUrl=false;
assert(first.ok);assert.equal(first.items.length,1);assert.equal(first.items[0].url,'https://www.facebook.com/marketplace/item/8001/');
assert.equal(created.length,1,'Slow startup (>20 polls) reuses just one inactive tab');
const worker=31;
assert.equal(tabs.get(worker).hidden,true);assert.deepEqual(hiddenIds,[worker]);
assert.equal(original.active,true);
assert.deepEqual(navigated,[worker]);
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
const nativeRequest={pageUrl:page,id:'8001'};
assert((await bg.requestLoaderNativeHide(nativeRequest,sender())).ok);
assert.equal(messages.at(-1).msg.type,'MKP_LOADER_NATIVE_HIDE_WORKER');
assert.equal(messages.at(-1).msg.id,'8001');
assert(!(await bg.requestLoaderNativeHide({...nativeRequest,id:'invalid'},sender())).ok);
assert(!(await bg.requestLoaderNativeHide(nativeRequest,{tab:{id:999},url:page,frameId:0})).ok);
assert.equal(created.length,1,'Native Hide never creates another helper');
assert((await bg.requestLoaderStep({pageUrl:page},{tab:{...tabs.get(worker)},url:page,frameId:0})).reason==='worker');
// Event-page suspension must not create duplicate background tabs.
bg=newBG();assert((await load()).ok);assert.equal(created.length,1);
original.url='https://www.facebook.com/marketplace/item/123/';await onUpdated.fire(original.id,{url:original.url});
assert(tabs.has(worker),'Keep helper during detail/back');
original.url=page;await onUpdated.fire(original.id,{url:page});assert((await load()).ok);assert.equal(created.length,1);
// If the user activates the helper, release it rather than closing or scrolling it.
tabs.get(worker).active=true;tabs.get(worker).hidden=false;
await onActivated.fire({tabId:worker});assert(tabs.has(worker));
assert(!bg.gatePhotoRequest(photo).cancel);assert(messages.some(x=>x.id===worker&&x.msg.type==='MKP_LOADER_RELEASE_WORKER'));
assert((await load()).ok);assert.equal(created.length,2);
const newWorker=32;
original.url='https://www.facebook.com/marketplace/search/?query=chairs';await onUpdated.fire(original.id,{url:original.url});
assert(!tabs.has(newWorker),'Close registered inactive helper for a changed search');
assert((await load()).ok);assert.equal(created.length,3);
await bg.requestLoaderRelease(sender());assert(!tabs.has(33));
blankNavigationFails=1;wrongRole=true;
assert((await load()).ok,'Retry a transient blank navigation failure in the same hidden tab');
assert.equal(created.at(-1).url,'about:blank');
assert.equal(tabs.get(nextId-1).url,original.url);
assert.equal(reloaded.length,1,'Wrong-role helper is reinitialized once');
blankNavigationFails=0;noCards=true;
assert((await load()).ok,'Retry once with photos if blocking prevents card rendering');
assert.equal(reloaded.length,2);
const lastWorker=nextId-1;
assert(!bg.gatePhotoRequest({...photo,tabId:lastWorker,documentUrl:original.url}).cancel);
await bg.requestLoaderRelease(sender());
const visualLoad=collected=>bg.requestLoaderStep({pageUrl:original.url,visual:true,collected},sender());
assert((await visualLoad(2)).ok);
const reloadBefore=reloaded.length;
partialStalls=2;
assert.equal((await visualLoad(2)).observed,0,'Retry a partially hydrated feed without immediately reloading');
assert.equal(reloaded.length,reloadBefore);
assert((await visualLoad(2)).observed>0,'Second early stall retries once with native photos');
assert.equal(reloaded.length,reloadBefore+1);
assert(!bg.gatePhotoRequest({...photo,tabId:nextId-1,documentUrl:original.url}).cancel);
await bg.requestLoaderRelease(sender());
assert((await visualLoad(600)).ok);
partialStalls=2;
assert.equal((await visualLoad(600)).observed,0);
assert.equal((await visualLoad(600)).observed,0);
assert.equal(reloaded.length,reloadBefore+1,'A mature visual feed is never restarted just because it pauses');

await bg.requestLoaderRelease(sender());
assert(tabs.has(original.id));assert(tabs.has(worker));
// Failed hiding never navigates a visible Facebook tab and cleans the blank.
const priorNavigations=navigated.length;
hideFails=true;assert.equal((await load()).reason,'helper_hide_failed');hideFails=false;
assert.equal(navigated.length,priorNavigations);assert(!tabs.has(nextId-1));
blankNavigationFails=2;assert.equal((await load()).reason,'tab_navigation_failed');assert(!tabs.has(nextId-1));
assert((await load()).ok);
let hiddenWorker=nextId-1;
let priorCreates=created.length;
getFails=20;
assert((await load()).ok,'An open helper can still be found via query after get() failures');
assert.equal(created.length,priorCreates);
getFails=10;queryFails=true;
assert.equal((await load()).reason,'helper_check_failed');
assert(tabs.has(hiddenWorker));assert.equal(created.length,priorCreates,'Unknown tab status must not spawn a duplicate');
getFails=0;queryFails=false;
assert((await load()).ok);
tabs.get(hiddenWorker).discarded=true;
assert((await load()).ok,'Restore a genuinely discarded hidden tab in place');
assert.equal(created.length,priorCreates);assert.equal(tabs.get(hiddenWorker).discarded,false);
tabs.get(hiddenWorker).discarded=true;keepDiscarded=true;
assert((await load()).ok,'Replace one confirmed suspended helper if it will not resume');
keepDiscarded=false;assert(!tabs.has(hiddenWorker));assert.equal(created.length,priorCreates+1);
hiddenWorker=nextId-1;priorCreates=created.length;
closeOnStep=true;assert((await load()).ok,'Replace a genuinely closed helper during its pending reply');
assert(!tabs.has(hiddenWorker));assert.equal(created.length,priorCreates+1);
hiddenWorker=nextId-1;priorCreates=created.length;
tabs.get(hiddenWorker).hidden=false;await onUpdated.fire(hiddenWorker,{hidden:false});
assert(tabs.has(hiddenWorker),'Never close a helper that the user manually showed');
assert((await load()).ok);assert.equal(created.length,priorCreates+1);
const current=nextId-1;
removeFails=true;await bg.requestLoaderRelease(sender());assert(tabs.has(current));
original.url='https://www.facebook.com/marketplace/search/?query=table';
priorCreates=created.length;
assert.equal((await load()).reason,'helper_check_failed');assert.equal(created.length,priorCreates,'A failed cleanup must not create a duplicate');
removeFails=false;
assert((await load()).ok);assert(!tabs.has(current));
const permissionWorker=nextId-1;permission=false;await permissionRemoved.fire({permissions:['tabHide']});
assert(!tabs.has(permissionWorker));assert.equal((await load()).reason,'helper_hide_permission');
assert.equal(original.active,true);
assert.equal([...tabs.values()].filter(t=>t.hidden).length,0,'No orphan hidden workers');
console.log('Background tab fixture: permission gating, hidden-before-navigation, retries, discarded/closed recovery, persistent reuse, photo isolation, Back navigation, manual-show/activation, revocation and failed cleanup passed.');

// Exercise the helper content-script loop itself with native listing mutations.
const begin=content.indexOf('  function runLoaderWorker() {'),end=content.indexOf('  if(workerMode){runLoaderWorker();return;}',begin);
assert(begin>=0&&end>begin);
const code=content.slice(begin,end);
let liveListener=null,visibilityListener=null,observer=null,scrolled=[],released=false,n=0,delayed=false,delayedAdvance=0;
const row=id=>({id:String(id),closest:()=>null,querySelector:()=>({src:'https://scontent.example.fbcdn.net/'+id+'.jpg'})});
const rows=[row(501)];
const scroller={scrollHeight:2400,clientHeight:600,querySelectorAll:()=>[]};
Object.defineProperty(scroller,'scrollTop',{get:()=>n,set:v=>{scrolled.push(v);n=v;if(!delayed){rows.push(row(502));observer?.callback();}else if(++delayedAdvance>=2){rows.push(row(503));observer?.callback();}}});
const doc={visibilityState:'visible',body:{},querySelectorAll:()=>rows,
  addEventListener:(name,fn)=>{if(name==='visibilitychange')visibilityListener=fn;},
  removeEventListener:()=>{}};
const workerContext=vm.createContext({URL,location:{href:page},document:doc,window:{__mkpOverlayLoaded:true},setTimeout:(fn,ms)=>setTimeout(fn,ms===4000?20:ms),clearTimeout,
  sameLoaderPage:(a,b)=>a===b,marketplaceListingId:a=>a.id,listingCardRoot:a=>a,shippingLayoutCell:a=>a,
  readListingFields:()=>({known:true,title:'Ladder',price:80,location:'Nashville, TN',age:'2 days ago'}),
  parseAgeMs:()=>2*86400000,originalListingImage:i=>i.src,imageUrls:()=>[],hasShippingLabel:()=>false,clickNativeHide:async(id,cell,allowed)=>({ok:Boolean(cell&&cell.id===id&&allowed()),requested:Boolean(cell)}),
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
assert((await liveListener({type:'MKP_LOADER_NATIVE_HIDE_WORKER',pageUrl:page,id:'502'})).ok);
assert(!(await liveListener({type:'MKP_LOADER_NATIVE_HIDE_WORKER',pageUrl:page,id:'999'})).ok);
assert.equal(scrolled.length,1,'Hide does not cause helper scrolling');
delayed=true;n=0;
const delayedBatch=await liveListener({type:'MKP_LOADER_STEP_WORKER',pageUrl:page,visual:true});
assert.deepEqual(Array.from(delayedBatch.items,i=>i.id),['503'],'A delayed Facebook load responds to another scroll trigger');
assert(delayedAdvance>=2);
const totalScrolls=scrolled.length;

doc.visibilityState='visible';visibilityListener();
assert(released);assert.equal(liveListener,null);assert.equal(scrolled.length,totalScrolls);
console.log('Helper content fixture: initial rendered cards, native background scroll, mutation-based incremental capture, and user activation release passed.');
