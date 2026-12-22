import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';

const dir=process.argv[2];
const content=readFileSync(join(dir,'content.js'),'utf8');
const navigation=readFileSync(join(dir,'navigation.js'),'utf8');
const background=readFileSync(join(dir,'background.js'),'utf8');

// Small DOM fixture supporting exactly the selectors the feature uses.
// No network or browser login is used by this test.
class Text {
  constructor(value){this.nodeValue=value;this.nodeType=3;this.parentNode=null;}
  get parentElement(){return this.parentNode;}
  get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null;}
  get textContent(){return this.nodeValue;}
}
class Element {
  constructor(tag,attrs={},...children){
    this.tagName=tag.toUpperCase();this.attrs={...attrs};this.children=[];this.parentNode=null;this.dataset={};this.className='';
    this.rect={left:0,top:0,width:100,height:40,bottom:40,right:100};this.style={setProperty(k,v){this[k]=v;},getPropertyValue(k){return this[k]||'';},removeProperty(k){delete this[k];}};
    this.classList={
      contains:(cls)=>this.className.split(/\s+/).includes(cls),
      add:(cls)=>{if(!this.classList.contains(cls))this.className=(this.className+' '+cls).trim();},
      remove:(cls)=>{this.className=this.className.split(/\s+/).filter(c=>c!==cls).join(' ');},
      toggle:(cls,force)=>force?this.classList.add(cls):this.classList.remove(cls),
    };
    this.append(...children);
  }
  get parentElement(){return this.parentNode;}
  get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null;}
  get isConnected(){return this===body||!!this.parentNode?.isConnected;}
  get textContent(){return this.children.map(c=>c.textContent).join('');}
  set textContent(value){this.children.forEach(c=>c.parentNode=null);this.children=[];this.append(String(value));}
  hasAttribute(k){return k in this.attrs;}
  removeAttribute(k){delete this.attrs[k];}
  getAttribute(k){return this.attrs[k]??null;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  contains(x){return x===this||this.children.some(c=>c===x||(c instanceof Element&&c.contains(x)));}
  append(...children){for(const child of children){const c=typeof child==='string'?new Text(child):child;this.children.push(c);c.parentNode=this;}}
  insertBefore(child,ref){if(child===ref)return;if(child.parentNode)child.remove();const i=ref?this.children.indexOf(ref):this.children.length;this.children.splice(i,0,child);child.parentNode=this;}
  replaceChildren(...children){this.children.forEach(c=>c.parentNode=null);this.children=[];this.append(...children);}
  remove(){if(this.parentNode){const p=this.parentNode;p.children=p.children.filter(c=>c!==this);this.parentNode=null;}}
  matches(selector){return selector.split(',').some(part=>{
    const s=part.trim();if(s.startsWith('.'))return this.classList.contains(s.slice(1));
    const match=/^([a-z][a-z0-9]*)?(?:\[([\w-]+)(?:(\*=|=)"([^"]*)")?\])?$/i.exec(s);
    if(!match)throw Error('Unsupported fixture selector: '+s);
    const [,tag,attr,op,value]=match;if(tag&&this.tagName!==tag.toUpperCase())return false;
    return !attr||(attr in this.attrs&&(!op||(op==='='?this.attrs[attr]===value:this.attrs[attr].includes(value))));
  });}
  closest(selector){for(let n=this;n;n=n.parentElement)if(n.matches(selector))return n;return null;}
  querySelectorAll(selector){const out=[];for(const child of this.children){if(!(child instanceof Element))continue;if(child.matches(selector))out.push(child);out.push(...child.querySelectorAll(selector));}return out;}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  getClientRects(){return [this.rect];}
  getBoundingClientRect(){return this.closest('.bazaar-hide-reels-nav-item')?{left:0,top:0,width:0,height:0,bottom:0}:this.rect;}
}
const E=(tag,attrs,...children)=>new Element(tag,attrs,...children);
const body=E('body',{}),panel=E('aside',{}),fab=E('button',{});
const location={origin:'https://www.facebook.com',pathname:'/saved/'};
const document={
  body,documentElement:body,querySelectorAll:s=>body.querySelectorAll(s),
  createTreeWalker(node){
    const texts=[];function walk(n){for(const c of n.children){if(c instanceof Text)texts.push(c);else walk(c);}}walk(node);
    let index=0;return {nextNode:()=>texts[index++]||null};
  },
};
function card(id,metadata){
  const link=E('a',{href:'/marketplace/item/'+id+'/'},'Listing');
  const host=E('span',{},...metadata);
  const row=E('div',{role:'listitem'},link,host);
  body.append(row);return host;
}
const a=card('101',['Product • $175.00 • Sarah Nelson']);
const b=card('102',['Product',E('span',{'aria-hidden':'true'},' • '),'$50.00 • ',E('a',{href:'/profile.php?id=19'},'Sarah Nelson')]);
const sold=card('103',['Product • $175.00 • Sarah Nelson • Sold']);
const pending=card('104',['Product • $200.00 • ',E('span',{},'Alex Smith'),' • Pending']);
const exact=card('105',['Product • Free • Joe Doe']);
const noId=E('span',{},'Product • $99 • Sam Doe');
body.append(E('div',{role:'listitem'},noId));
const ambiguous=E('span',{},'Product • $25 • Sam Doe');
body.append(E('div',{role:'listitem'},E('a',{href:'/marketplace/item/106/'},'One'),E('a',{href:'/marketplace/item/107/'},'Two'),ambiguous));
const wrongHome=card('108',['Product • $99 • Other Home']);
const stale=card('109',['Product • $99 • Old Record']);
const storage={};
const home={lat:43.1,lng:-89.2};
const key='43.10000,-89.20000';
function record(id,miles,extra={}) {
  storage['bazaar_saved_drive_v2:'+id]={homeKey:key,miles,approx:false,calculatedAt:Date.now(),...extra};
}
record('101',24.9,{minutes:31});record('102',25);record('103',4);record('104',50,{approx:true,minutes:78});record('105',75,{minutes:120});
record('108',8,{homeKey:'42.00000,-89.20000'});record('109',8,{calculatedAt:Date.now()-31*86400000});
const state={home};
const browser={storage:{local:{get:async(keys)=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,storage[k]])),set:async(obj)=>Object.assign(storage,obj)},onChanged:{addListener:()=>{}}},runtime:{onMessage:{addListener:()=>{}}}};
const ctx=vm.createContext({document,location,URL,NodeFilter:{SHOW_TEXT:4},state,panel,fab,extApi:browser,
  isValidCoord:(lat,lng)=>Number.isFinite(lat)&&Number.isFinite(lng),el:(tag,cls,text)=>{const n=E(tag,{});n.className=cls||'';if(text!==undefined)n.append(String(text));return n;}});
vm.runInContext(background.slice(background.indexOf('function normalizePlaceName('),background.indexOf('const NOMINATIM_URL')),ctx);
const section=content.slice(content.indexOf('  const SAVED_DISTANCE_PREFIX ='),content.indexOf('  function parseAgeMs('));
vm.runInContext(content.slice(content.indexOf('  function formatDriveDuration('),content.indexOf('  function getActiveItemId('))+'\n'+section+'\nthis.testApi={renderSavedDistances,getSavedRows,savedMetadata,distanceBand,savedDistances,homeDistanceKey,loadSavedIndex,observeSavedMembership,savedListingIds,savedControlStatus,observedSavedStatus,refreshSavedOutlines,recordSavedObservations,savedDetailObservation,applySavedOutline};',ctx);
const helpers=ctx.testApi;
assert.equal(helpers.homeDistanceKey({...home,locationSchema:0}),'','Legacy origin is blocked while ZIP is being verified');
assert.equal(helpers.homeDistanceKey({...home,locationSchema:2}),key);
assert.deepEqual(Array.from([0,24.99,25,49.99,50,74.99,75,150],helpers.distanceBand),['green','green','yellow','yellow','orange','orange','red','red']);
assert.equal(helpers.savedMetadata('Product • $175.00 • Sarah Nelson • Sold').sold,true);
await helpers.renderSavedDistances();
const badge=(host)=>host.querySelector('.mkp-ext-saved-distance');
const colored=host=>badge(host).querySelector('.mkp-ext-saved-mileage');
assert.equal(badge(a).textContent,' • 24.9 mi · 31 min');
assert.equal(colored(a).textContent,'24.9 mi');
assert(colored(a).classList.contains('mkp-ext-saved-distance-green'));
assert.equal(badge(a).className,'mkp-ext-saved-distance','Wrapper is not highlighted');
assert(colored(b).classList.contains('mkp-ext-saved-distance-yellow'));
assert.equal(badge(b).textContent,' • 25 mi','Keep legacy cached mileage when duration is unavailable');
assert.match(badge(b).title,/travel time not cached/);
assert(colored(pending).classList.contains('mkp-ext-saved-distance-orange'));
assert.equal(colored(pending).textContent,'50 mi','Exclude bullet and tilde from color');
assert.equal(pending.textContent,'Product • $200.00 • Alex Smith • ~50 mi · ~1h 18m • Pending');
assert(colored(exact).classList.contains('mkp-ext-saved-distance-red'));
assert.match(badge(exact).textContent,/2 hr$/);
helpers.savedDistances.set('102',{...storage['bazaar_saved_drive_v2:102'],minutes:32});
await helpers.renderSavedDistances();
assert.equal(badge(b).textContent,' • 25 mi · 32 min','Cross-tab route update adds travel time without duplicating row');
for(const host of [sold,noId,ambiguous,wrongHome,stale])assert(!badge(host));
await helpers.renderSavedDistances();
assert.equal(body.querySelectorAll('.mkp-ext-saved-distance').length,4,'Rescan must not duplicate badges');
// Simulate Facebook changing an item from available to sold without a new page.
a.append(' • Sold');
await helpers.renderSavedDistances();
assert(!badge(a),'Remove a badge when Facebook marks the item Sold');
state.home={lat:43.2,lng:-89.2};
await helpers.renderSavedDistances();
assert.equal(body.querySelectorAll('.mkp-ext-saved-distance').length,0,'Do not reuse mileage for a new home');
console.log('Saved fixture: row association, all mileage thresholds, sold removal, stale/home checks and duplicate prevention passed.');

// Test background persistence independently of page navigation.
let recorded;
const bg=vm.createContext({browser:{storage:{local:{set:async(value)=>{recorded=value;}}},runtime:{onMessage:{addListener:()=>{}}}},
  URL,AbortSignal,FileReader:class{},setTimeout,clearTimeout,fetch:async()=>({ok:true,json:async()=>({routes:[{duration:1800,distance:40233.6}]})})});
vm.runInContext(background,bg);
await bg.calculateAndRememberDrive({listingId:'123456',homeLat:43.1,homeLng:-89.2,destLat:43.2,destLng:-89.3});
assert.equal(recorded['bazaar_saved_drive_v2:123456'].miles,25);
assert.equal(recorded['bazaar_saved_drive_v2:123456'].minutes,30);
assert.equal(recorded['bazaar_saved_drive_v2:123456'].homeKey,key);
assert(!('seller' in recorded['bazaar_saved_drive_v2:123456']));
console.log('Background route persistence passed.');

// Top navigation must hide the full list item, not a Reel in the feed.
const navBanner=E('div',{role:'banner'});
const homeNav=E('a',{href:'/'},'Home');
const reelsNav=E('a',{href:'/reels/','aria-label':'Reels'},'Reels');
const marketNav=E('a',{href:'/marketplace/'},'Marketplace');
homeNav.rect.left=100;reelsNav.rect.left=240;marketNav.rect.left=380;
const reelsTab=E('li',{},reelsNav);
navBanner.append(E('ul',{},E('li',{},homeNav),reelsTab,E('li',{},marketNav)));
body.append(navBanner);
const feedReel=E('a',{href:'/reels/'},'Reels');
body.append(E('article',{},feedReel));
const sideReel=E('a',{href:'/reels/'},'Reels');
body.append(E('nav',{},E('a',{href:'/marketplace/'},'Marketplace'),sideReel));
let handleStorageChange;
const navBrowser={storage:{local:{get:async()=>({})},onChanged:{addListener:cb=>{handleStorageChange=cb;}}}};
const navCtx=vm.createContext({document,location,URL,browser:navBrowser,window:{addEventListener(){}},MutationObserver:class{observe(){}},setTimeout,clearTimeout});
vm.runInContext(navigation,navCtx);
await Promise.resolve();
assert(reelsTab.classList.contains('bazaar-hide-reels-nav-item'));
assert(!reelsNav.classList.contains('bazaar-hide-reels-nav-item'),'Whole list item should be hidden');
assert(!feedReel.classList.contains('bazaar-hide-reels-nav-item'));
assert(!sideReel.classList.contains('bazaar-hide-reels-nav-item'));
handleStorageChange({bazaar_hide_reels:{newValue:false}},'local');
assert(!reelsTab.classList.contains('bazaar-hide-reels-nav-item'));
handleStorageChange({bazaar_hide_reels:{newValue:true}},'local');
assert(reelsTab.classList.contains('bazaar-hide-reels-nav-item'));
console.log('Navigation fixture: hide whole top Reels tab, keep feed/sidebar links, restore toggle passed.');


// Shipping filter: native result cells and overlay IDs, exact phrase only,
// restored on toggle and never hide an active listing detail page.
location.pathname='/marketplace/search/';
const shippingGrid=E('div',{role:'grid'});
const local=E('div',{role:'listitem'},E('a',{href:'/marketplace/item/501/'},'Book',E('span',{},'Clarksville, TN')));
const ship=E('div',{role:'listitem'},E('a',{href:'/marketplace/item/502/'},'Lamp',E('span',{},'Ships to you')));
const shipSibling=E('div',{role:'listitem'},E('a',{href:'/marketplace/item/503/'},'Chair'),E('span',{},' SHIPS TO YOU '));
const notShip=E('div',{role:'listitem'},E('a',{href:'/marketplace/item/504/'},'Does not ship to you'));
shippingGrid.append(local,ship,shipSibling,notShip);body.append(shippingGrid);
const shipSection=content.slice(content.indexOf('  // Learn only from the opened listing'),content.indexOf('  function scrapeListings()'));
vm.runInContext('let hideShipping=true; function getActiveItemId(){return location.pathname.includes("/item/")?"502":null;}\n'+shipSection+'\nthis.shipTest={syncShippingFilter, setEnabled:(v)=>{hideShipping=v;},applyNativeImageFilter, matchesCriteria,renderFilterLabel,FILTER_IMAGE,FILTER_PLACEHOLDER,rememberRankResults,sortedRankResults,rankDistanceKey,rankDistances,rankCity,renderRankedResults,rankSeen,rankBadge,loadMoreRankResults,loadMoreHere,fallbackAllowed:()=>rankFallbackAvailable,pumpRankDistances,prepareRankPage,leaveRankPage,saveRankFeedNow,rankFeedSnapshot,rankCacheChecked,mergeRestoredRankFeed,restoreRankScroll,rankFreshIds,syncSearchArchive,flushSearchArchive,findNativeHideControl,hideRankedItem,loadShipOnlyIndex,knownShipOnly,isShipped,classifyDetailShipping,detailShippingEvidence};',ctx);
let hidden=ctx.shipTest.syncShippingFilter();
assert(hidden.has('502')&&hidden.has('503'));
assert(!hidden.has('501')&&!hidden.has('504'));
assert(ship.classList.contains('mkp-ext-shipping-hidden'));
assert(shipSibling.classList.contains('mkp-ext-shipping-hidden'));
assert(!local.classList.contains('mkp-ext-shipping-hidden'));
assert(!notShip.classList.contains('mkp-ext-shipping-hidden'));
ctx.shipTest.setEnabled(false);
assert.equal(ctx.shipTest.syncShippingFilter().size,0);
assert(!ship.classList.contains('mkp-ext-shipping-hidden'));
ctx.shipTest.setEnabled(true);
location.pathname='/marketplace/item/502/';
ctx.shipTest.syncShippingFilter();
assert(!ship.classList.contains('mkp-ext-shipping-hidden'),'Opening a listing must not hide its detail view');
location.pathname='/saved/';
ctx.shipTest.syncShippingFilter();
assert(!shipSibling.classList.contains('mkp-ext-shipping-hidden'),'Do not hide general Saved rows');
console.log('Shipping fixture: exact badge and sibling detection, card filtering, toggle and detail safety passed.');
// A city on the feed card is not evidence of pickup. Require the detail
// shipping and arrival labels together, and reject pickup/mixed fulfillment.
const shipLines=['Travertine lamp','$50','Ships for $14.03','Estimated arrival Dec 28 - Dec 31','Message','Details','Condition','New'];
assert.equal(ctx.shipTest.classifyDetailShipping(shipLines),'ship');
assert.equal(ctx.shipTest.classifyDetailShipping(['Lamp','$50','Glen Allen, VA','Details','Condition']),'');
assert.equal(ctx.shipTest.classifyDetailShipping(shipLines.filter(line=>!line.startsWith('Estimated'))),'');
assert.equal(ctx.shipTest.classifyDetailShipping([...shipLines,'Glen Allen, VA · Location is approximate']),'pickup');
assert.equal(ctx.shipTest.classifyDetailShipping(['Lamp','Door pickup',...shipLines]),'pickup');
assert.equal(ctx.shipTest.classifyDetailShipping(['Lamp','Details','Ships for $14.03','Estimated arrival Friday']),'');
const shipDetail=E('div',{role:'dialog'},E('h1',{},'Travertine lamp'));
shipDetail.innerText=shipLines.join('\n');body.append(shipDetail);
location.pathname='/marketplace/item/502/';
assert.equal(ctx.shipTest.detailShippingEvidence('502').kind,'ship');
assert.equal(ctx.shipTest.detailShippingEvidence('wrong'),null);
shipDetail.remove();location.pathname='/marketplace/search/';
ctx.shipTest.loadShipOnlyIndex({'501':Date.now(),'504':Date.now()-91*86400000});
assert(ctx.shipTest.knownShipOnly('501'));assert(!ctx.shipTest.knownShipOnly('504'));
assert(ctx.shipTest.syncShippingFilter().has('501'),'Learned ship-only IDs hide cards with city labels');
assert(local.classList.contains('mkp-ext-shipping-hidden'));
ctx.shipTest.setEnabled(false);ctx.shipTest.syncShippingFilter();
assert(!local.classList.contains('mkp-ext-shipping-hidden'),'Shipping toggle restores learned cards');
ctx.shipTest.setEnabled(true);ctx.shipTest.loadShipOnlyIndex({});ctx.shipTest.syncShippingFilter();
console.log('Shipping detail fixture: explicit fulfillment, pickup safety, exact ID, expiry, card collapse and toggle passed.');


// Toolbar anchor: match Facebook's accessible menu label instead of layout classes.
location.pathname='/marketplace/item/502/';
const cornerMenu=E('button',{'aria-label':'Facebook menu'},'');
cornerMenu.rect={left:1020,right:1060,top:8,bottom:48,width:40,height:40};
const generic=E('div',{role:'button','aria-label':'Menu'},'');
generic.rect={left:950,right:990,top:8,bottom:48,width:40,height:40};
navBanner.append(cornerMenu,generic);
const inPost=E('button',{'aria-label':'Menu'},'');
inPost.rect={left:1100,right:1140,top:8,bottom:48,width:40,height:40};
body.append(E('article',{},inPost));
body.append(fab,panel);
const oldSelector=document.querySelectorAll;
document.querySelectorAll=s=>s.includes('[aria-label*="menu" i]')?[inPost,generic,cornerMenu]:oldSelector(s);
const fabBadge=E('span',{});fab.append(fabBadge);
ctx.window={innerWidth:1200};
ctx.fabBadge=fabBadge;
ctx.filterBar=E('button',{});ctx.filterBar.hidden=true;ctx.filterToggle=E('input',{});ctx.resultsBar=E('div',{});ctx.resultsBar.hidden=true;
const format=content.slice(content.indexOf('  function formatDriveDuration('),content.indexOf('  function getActiveItemId('));
const toolbar=content.slice(content.indexOf('  const TOPBAR_HEIGHT ='),content.indexOf('  function updateView()'));
vm.runInContext(format+'\n'+toolbar+'\nthis.toolbarTest={findFacebookMenu,toolbarPlacement,alignToolbar,renderToolbarDrive};',ctx);
const toolbarTest=ctx.toolbarTest;
assert.equal(toolbarTest.findFacebookMenu().button,cornerMenu);
toolbarTest.alignToolbar();
assert.equal(fab.style.right,'188px');
assert.equal(fab.style.top,'8px');
assert.equal(panel.style.top,'56px');
toolbarTest.renderToolbarDrive(null);
assert(fabBadge.hidden);
for(const [miles,band] of [[24,'green'],[25,'yellow'],[50,'orange'],[75,'red']]){
  toolbarTest.renderToolbarDrive({status:'ready',drive:{minutes:24,miles,approx:false}});
  assert(!fabBadge.hidden);
  assert(fabBadge.classList.contains('mkp-ext-distance-'+band));
  assert.equal(fab.style.right,'188px','Route label expands left from a stable right edge');
  assert.match(fabBadge.textContent,new RegExp(miles+' mi'));
}
toolbarTest.renderToolbarDrive({status:'need_home'});
assert(fabBadge.hidden);
const fallback=toolbarTest.toolbarPlacement(1200,null);
assert.equal(fallback.right,16);
assert.equal(fallback.top,62);
cornerMenu.rect.left=960;cornerMenu.rect.right=1000;
toolbarTest.alignToolbar();
assert.equal(fab.style.right,'248px','Follow menu when Facebook layout changes');
console.log('Toolbar fixture: menu detection, stable right anchor, fallback, distance thresholds and no-route collapse passed.');
// Phone mode places controls at the lower edge and clears stale desktop offsets.
ctx.window.innerWidth=360;
ctx.window.navigator={userAgent:'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'};
ctx.filterBar.hidden=false;
toolbarTest.alignToolbar();
for(const node of [fab,ctx.filterBar,ctx.resultsBar,panel]){
  assert(node.classList.contains('mkp-ext-compact'));
  assert.equal(node.style.top,'');
  assert.equal(node.style.right,'');
  assert.equal(node.style.maxWidth||'','');
}
assert(ctx.resultsBar.classList.contains('mkp-ext-filter-above'));
ctx.filterBar.hidden=true;toolbarTest.alignToolbar();
assert(!ctx.resultsBar.classList.contains('mkp-ext-filter-above'));
// Android desktop site may use a desktop UA. A coarse pointer remains a fallback.
ctx.window.navigator={userAgent:'Mozilla/5.0 (X11; Linux x86_64)'};
ctx.window.matchMedia=()=>({matches:true});toolbarTest.alignToolbar();
assert(fab.classList.contains('mkp-ext-compact'));
ctx.window.matchMedia=()=>({matches:false});
location.origin='https://m.facebook.com';toolbarTest.alignToolbar();
assert(fab.classList.contains('mkp-ext-compact'));
location.origin='https://www.facebook.com';ctx.window.innerWidth=1200;
toolbarTest.alignToolbar();
assert(!fab.classList.contains('mkp-ext-compact'));
assert.equal(fab.style.right,'248px');assert.equal(fab.style.top,'8px');
console.log('Android toolbar fixture: touch/UA/mobile host detection, stacked controls, and clean desktop restoration passed.');



const driveSlot=E('div',{});body.append(driveSlot);
ctx.driveSlot=driveSlot;
ctx.manualOverrideOpen=false;
ctx.createRouteSvg=()=>E('svg',{});
ctx.currentListing=null;
const driveCard=content.slice(content.indexOf('  function renderDriveCard('),content.indexOf('  function renderTagsAndFavs('));
vm.runInContext(driveCard,ctx);
for(const [miles,band] of [[12,'green'],[25,'yellow'],[50,'orange'],[75,'red']]){
  ctx.currentListing={status:'ready',lat:43.2,lng:-89.3,locationText:'Town',drive:{minutes:32,miles,approx:false}};
  ctx.renderDriveCard(true);
  assert(driveSlot.querySelector('.mkp-ext-drive-card').classList.contains('mkp-ext-distance-'+band));
  assert.equal(driveSlot.querySelector('.mkp-ext-drive-mileage').textContent,miles+' mi');
}
ctx.currentListing={status:'resolving'};
ctx.renderDriveCard(true);
assert(!driveSlot.querySelector('.mkp-ext-drive-card').className.includes('mkp-ext-distance-'));
console.log('Popout drive-card fixture: all four distance colors and neutral calculating state passed.');

// Reflow the outer width-bearing wrappers, and compact a verified grid of rows.
location.pathname='/marketplace/search/';
location.href='https://www.facebook.com/marketplace/search/';
const wrapped=(id,title)=>E('div',{},E('div',{role:'listitem'},E('a',{href:'/marketplace/item/'+id+'/'},title)));
const w1=wrapped('601','Local desk'),w2=wrapped('602','Ships to you'),w3=wrapped('603','Local chair'),w4=wrapped('604','Local table');
const row1=E('div',{role:'row'},w1,w2),row2=E('div',{role:'row'},w3,w4);
const explicitGrid=E('div',{role:'grid'},row1,row2);body.append(explicitGrid);
ctx.shipTest.setEnabled(true);
ctx.shipTest.syncShippingFilter();
assert(w2.classList.contains('mkp-ext-shipping-hidden'),'Hide the entire grid cell, not just its inner card');
assert(!w1.classList.contains('mkp-ext-shipping-hidden'));
assert(explicitGrid.classList.contains('mkp-ext-shipping-grid'));
assert(row1.classList.contains('mkp-ext-shipping-row')&&row2.classList.contains('mkp-ext-shipping-row'));
assert.equal(explicitGrid.style['--bazaar-shipping-columns'],'2');
ctx.shipTest.syncShippingFilter();
assert(explicitGrid.classList.contains('mkp-ext-shipping-grid'),'Reflow must remain stable on rescan');
ctx.shipTest.setEnabled(false);ctx.shipTest.syncShippingFilter();
assert(!w2.classList.contains('mkp-ext-shipping-hidden'));
assert(!row1.classList.contains('mkp-ext-shipping-row'));
assert(!explicitGrid.classList.contains('mkp-ext-shipping-grid'));
console.log('Shipping reflow fixture: outer cells, row flattening, stable rescans, restore passed.');

// Use actual parser and image filtering functions from the packaged script.
ctx.parsePrice=s=>/^free$/i.test(s)?0:Number(s.replace(/[^0-9.]/g,''));
const filterSnapshots=[];
ctx.sendBg=async msg=>{filterSnapshots.push(msg);return {ok:true};};
const photo=(id,title)=>{
  const url='https://scontent.example.fbcdn.net/'+id+'.jpg';
  const img=E('img',{src:url,srcset:url+' 1x, '+url+'?large=1 2x',alt:title});img.rect={width:220,height:220};
  const source=E('source',{srcset:url+'?webp=1 1x'});
  const link=E('a',{href:'/marketplace/item/'+id+'/'},E('picture',{},source,img),'$50\n'+title+'\nClarksville, TN');
  const cell=E('div',{role:'listitem'},link);
  return {img,source,cell,url};
};
body.replaceChildren(panel,fab,ctx.filterBar);
const bike=photo('701','Vintage bike'),lamp=photo('702','Desk lamp');
body.append(E('div',{role:'grid'},bike.cell,lamp.cell));
const avatar=E('img',{src:'https://scontent.example.fbcdn.net/avatar.jpg'});body.append(avatar);
state.filterMode=true;state.query='';state.tags=['bike'];
ctx.shipTest.renderFilterLabel();
assert.equal(ctx.filterBar.textContent,'Tags: bike');
assert.equal(ctx.filterBar.getAttribute('aria-pressed'),'true');
const filter=ctx.shipTest;
await filter.applyNativeImageFilter();
assert.equal(bike.img.getAttribute('src'),bike.url);
assert.equal(lamp.img.getAttribute('src'),filter.FILTER_IMAGE);
assert.equal(lamp.img.getAttribute('alt'),'Does not meet current tag filter criteria');
assert(!lamp.img.hasAttribute('srcset')&&!lamp.source.hasAttribute('srcset'));
assert(!lamp.cell.classList.contains('mkp-ext-shipping-hidden'));
assert(filterSnapshots.at(-1).block.includes(lamp.url));
assert(filterSnapshots.at(-1).allow.includes(bike.url));
assert(filterSnapshots.at(-1).allow.includes(avatar.getAttribute('src')));
assert(decodeURIComponent(filter.FILTER_IMAGE).includes('Does not meet current'));
assert(decodeURIComponent(filter.FILTER_IMAGE).includes('tag filter criteria'));
assert(decodeURIComponent(filter.FILTER_IMAGE).includes('fill="#000000"'));
assert(decodeURIComponent(filter.FILTER_IMAGE).includes('fill="#ffffff"'));
// Newly inserted cards and late source replacement must also respect active filter.
const sofa=photo('703','Sofa');body.querySelector('[role="grid"]').append(sofa.cell);
await filter.applyNativeImageFilter();
assert.equal(sofa.img.getAttribute('src'),filter.FILTER_IMAGE);
const replacement=sofa.url+'?updated=1';
sofa.img.setAttribute('src',replacement);
await filter.applyNativeImageFilter();
assert.equal(sofa.img.getAttribute('src'),filter.FILTER_IMAGE);
assert(filterSnapshots.at(-1).block.includes(replacement));
// Toggle tag then disable completely, restoring responsive sources and alt.
state.tags=['lamp'];
await filter.applyNativeImageFilter();
assert.equal(bike.img.getAttribute('src'),filter.FILTER_IMAGE);
assert.equal(lamp.img.getAttribute('src'),lamp.url);
assert(lamp.img.hasAttribute('srcset')&&lamp.source.hasAttribute('srcset'));
assert.equal(lamp.img.getAttribute('alt'),'Desk lamp');
state.filterMode=false;
await filter.applyNativeImageFilter();
assert.equal(bike.img.getAttribute('src'),bike.url);
assert.equal(sofa.img.getAttribute('src'),replacement);
assert(!filterSnapshots.at(-1).enabled);
assert.equal(avatar.getAttribute('src'),'https://scontent.example.fbcdn.net/avatar.jpg');
assert(filter.matchesCriteria('Vintage bike Clarksville',{query:'vintage clarksville',tags:['chair','bike']}));
assert(!filter.matchesCriteria('Vintage bike Clarksville',{query:'sofa',tags:['bike']}));
console.log('Native image fixture: active tags, placeholders, newly inserted and replaced images, responsive sources, toggle restore and unrelated images passed.');

// Request gate tests (mocked Firefox API, no remote requests).
const sender={tab:{id:27,url:location.href},frameId:0,url:location.href};
const config=(enabled,allow=[],block=[])=>bg.configureImageGate({enabled,pageUrl:location.href,allow,block},sender);
const req=(url,extra={})=>bg.gatePhotoRequest({type:'image',frameId:0,tabId:27,documentUrl:location.href,url,...extra});
assert(config(true,[bike.url],[lamp.url]).ok);
assert(!req(bike.url).cancel);
assert.equal(req(lamp.url).cancel,true);
assert(!req(lamp.url,{tabId:28}).cancel);
assert(!req(lamp.url,{documentUrl:'https://www.facebook.com/marketplace/item/703/'}).cancel);
const pendingPhoto=req(sofa.url);
assert(config(true,[bike.url],[lamp.url,sofa.url]).ok);
assert.equal((await pendingPhoto).cancel,true);
assert(!(await req('https://scontent.example.fbcdn.net/unknown.jpg')).cancel,'Unknown photos fail open');
const released=req('https://scontent.example.fbcdn.net/new.jpg');config(false);
assert(!(await released).cancel);
assert(!req(lamp.url).cancel);
console.log('Network gate fixture: per-tab/feed scope, allow/block, pending-classification, fail-open, disable passed.');
const mobilePage='https://m.facebook.com/marketplace/search/?query=ladder';
const mobileSender={tab:{id:102,url:mobilePage},frameId:0,url:mobilePage};
assert(bg.marketplaceFeedUrl(mobilePage));
assert(!bg.marketplaceFeedUrl('https://m.facebook.com/marketplace/item/123/'));
assert(!bg.marketplaceFeedUrl('https://m.facebook.com.evil.example/marketplace/'));
assert(!bg.marketplaceFeedUrl('http://m.facebook.com/marketplace/'));
assert(bg.configureImageGate({enabled:true,pageUrl:mobilePage,allow:[],block:[lamp.url]},mobileSender).ok);
assert.equal(bg.gatePhotoRequest({type:'image',frameId:0,tabId:102,documentUrl:mobilePage,url:lamp.url}).cancel,true);
assert(!bg.configureImageGate({enabled:true,pageUrl:mobilePage,allow:[],block:[lamp.url]},{...mobileSender,url:'https://m.facebook.com.evil.example/marketplace/'}).ok);
assert(bg.rankFeedSender({pageUrl:mobilePage},mobileSender));
assert(!bg.rankFeedSender({pageUrl:'https://www.facebook.com/marketplace/'},mobileSender));
assert(!bg.rankFeedSender({pageUrl:mobilePage},{...mobileSender,frameId:2}));
assert(bg.archiveSender(mobileSender));

console.log('Mobile hostname fixture: image gate, session cache, archive and Saved index accept only trusted top-frame hosts.');


// Rank native-loaded results into the injected Marketplace section. Distances
// are mocked city-center route estimates, not listing-page requests.
body.replaceChildren(panel,fab,ctx.filterBar,ctx.resultsBar);
ctx.resultsCount=E('span',{});ctx.loadMoreBtn=E('button',{});
ctx.resultsBar.append(ctx.resultsCount,ctx.loadMoreBtn);
ctx.rankedSection=E('section',{});ctx.rankedSection.className='mkp-ext-ranked-results';
ctx.rankedMessage=E('div',{});ctx.rankedGrid=E('div',{});ctx.rankedSection.append(ctx.rankedMessage,ctx.rankedGrid);
ctx.isSafeHttps=url=>/^https:/.test(url);
ctx.setTimeout=()=>1;ctx.clearTimeout=()=>{};ctx.requestAnimationFrame=fn=>{fn();return 1;};
ctx.getComputedStyle=()=>({overflowY:'visible'});document.scrollingElement=body;body.scrollTop=0;
const main=E('main',{}),nativeGrid=E('div',{role:'grid'});
const near=photo('801','Blue bike'),far=photo('802','Vintage bike'),unknown=photo('803','Mountain bike'),other=photo('804','Desk lamp'),same=photo('805','Road bike');
nativeGrid.append(far.cell,other.cell,near.cell,unknown.cell,same.cell);main.append(nativeGrid);body.append(main);
const records=[
  {id:'802',title:'Vintage bike',price:45,location:'Murfreesboro, TN',url:'https://www.facebook.com/marketplace/item/802/',image:far.url},
  {id:'804',title:'Desk lamp',price:22,location:'Clarksville, TN',url:'https://www.facebook.com/marketplace/item/804/',image:other.url},
  {id:'801',title:'Blue bike',price:60,location:'Clarksville, TN',url:'https://www.facebook.com/marketplace/item/801/',image:near.url},
  {id:'803',title:'Mountain bike',price:70,location:'Near you',url:'https://www.facebook.com/marketplace/item/803/',image:unknown.url},
  {id:'805',title:'Road bike',price:80,location:'Clarksville, TN',url:'https://www.facebook.com/marketplace/item/805/',image:same.url},
];
const cells=new Map([['802',far.cell],['804',other.cell],['801',near.cell],['803',unknown.cell],['805',same.cell]]);
state.home=home;state.filterMode=true;state.query='';state.tags=['bike'];
filter.rememberRankResults(records,cells);
assert.equal(filter.rankCity('Clarksville, TN · 3 mi'),'Clarksville, TN');
assert.equal(filter.rankCity('123 Main St, TN'),'');
assert.equal(filter.rankCity('Near you'),'');
const nearKey=filter.rankDistanceKey(records[2]),farKey=filter.rankDistanceKey(records[0]);
assert.equal(nearKey,filter.rankDistanceKey(records[4]),'Listings in one city share distance');
filter.rankDistances.set(farKey,{miles:75});
filter.rankDistances.set(nearKey,{miles:12});
assert.deepEqual(Array.from(filter.sortedRankResults(),it=>it.id),['801','805','802','803']);
filter.renderRankedResults();
assert.equal(main.children[0],ctx.rankedSection,'Ranked section at top of native results');
assert.equal(ctx.resultsCount.textContent,'4 Results');
assert.equal(ctx.loadMoreBtn.textContent,'Load More');
assert(near.cell.classList.contains('mkp-ext-ranked-native-hidden'));
assert(!other.cell.classList.contains('mkp-ext-ranked-native-hidden'));
assert.equal(ctx.rankedGrid.children.length,4);
assert.match(ctx.rankedGrid.children[0].textContent,/Clarksville, TN~12 mi/);
assert(ctx.rankedGrid.children[0].querySelector('.mkp-ext-distance-green'));
assert(ctx.rankedGrid.children[2].querySelector('.mkp-ext-distance-red'));
assert.match(ctx.rankedGrid.children[3].textContent,/Distance unavailable/);
const unchangedPhoto=ctx.rankedGrid.children[0].querySelector('img');
filter.renderRankedResults();assert.equal(ctx.rankedGrid.children[0].querySelector('img'),unchangedPhoto);
assert(!ctx.testApi.getSavedRows().length);
// The Hide control is a sibling of the listing link, so it cannot navigate.
const rankedCard=ctx.rankedGrid.children[0];
assert(rankedCard.querySelector('.mkp-ext-ranked-hide'));
assert(!rankedCard.querySelector('a').querySelector('button'));
const nativeHide=E('button',{'aria-label':'Hide listing'});let nativeHideClicks=0;
const notice=E('span',{},'Listing hidden');
nativeHide.click=()=>{nativeHideClicks++;near.cell.append(notice);};
near.cell.append(nativeHide);
assert.equal(filter.findNativeHideControl('801'),nativeHide);
await filter.hideRankedItem(records[2]);
assert.equal(nativeHideClicks,1);
assert(!filter.sortedRankResults().some(it=>it.id==='801'));
assert(!near.cell.classList.contains('mkp-ext-ranked-native-hidden'),'Allow native feedback and Undo to be visible');
assert.match(ctx.resultsBar.title,/Facebook hid the listing/);
assert(filterSnapshots.some(msg=>msg.type==='MKP_NATIVE_HIDE_EVICT'&&msg.id==='801'));
notice.remove();nativeHide.remove();
filter.rememberRankResults([records[2]],cells);filter.rankSeen.get('801').sequence=2;filter.renderRankedResults();
assert(filter.sortedRankResults().some(it=>it.id==='801'),'A later native result is not blocked by a local blacklist');
assert(!filter.findNativeHideControl('802'));
const baseHideSend=ctx.sendBg;
ctx.sendBg=async msg=>msg.type==='MKP_LOADER_NATIVE_HIDE'?{ok:false,requested:false}:baseHideSend(msg);
await filter.hideRankedItem(records[0]);
assert(filter.sortedRankResults().some(it=>it.id==='802'),'Unavailable native control must not hide locally');
assert.match(ctx.resultsBar.title,/Native Facebook Hide is unavailable/);
ctx.sendBg=baseHideSend;
filter.setEnabled(true);filter.loadShipOnlyIndex({'802':Date.now()});filter.renderRankedResults();
assert(!filter.sortedRankResults().some(it=>it.id==='802'),'Verified ship-only ID filters restored or cached results');
filter.setEnabled(false);filter.renderRankedResults();
assert(filter.sortedRankResults().some(it=>it.id==='802'),'Shipping toggle restores verified listings');
filter.setEnabled(true);filter.loadShipOnlyIndex({});filter.renderRankedResults();
assert.equal(ctx.resultsCount.textContent,'4 Results');
console.log('Hide fixture: native confirmation, original feedback, cache eviction, no local fallback and shipping filter on ranked results passed.');

const newItem={id:'806',title:'New bike',price:90,location:'Clarksville, TN',url:'https://www.facebook.com/marketplace/item/806/'};
filter.rememberRankResults([newItem],cells);
filter.renderRankedResults();
assert.equal(ctx.resultsCount.textContent,'5 Results','Retain observed results when Facebook virtualizes');
assert.deepEqual(Array.from(filter.sortedRankResults(),it=>it.id),['801','805','806','802','803']);
state.home={lat:44,lng:-90};
assert.equal(filter.rankDistanceKey(records[2]).startsWith('44.00000,-90.00000:'),true);
assert.equal(filter.sortedRankResults()[0].id,'802','New Home ZIP invalidates prior ranking');
state.home=home;

// Load More uses a separate inactive helper; the primary feed never scrolls to the bottom.
document.scrollingElement=body;body.scrollTop=180;body.scrollHeight=2200;
ctx.getComputedStyle=()=>({overflowY:'visible'});
ctx.setTimeout=fn=>{fn();return 1;};
let mainScroll=180,mainScrollWrites=[],helperCalls=0;
Object.defineProperty(body,'scrollTop',{configurable:true,get:()=>mainScroll,set:value=>{mainScrollWrites.push(value);mainScroll=value;}});
const sendBeforeLoad=ctx.sendBg;
ctx.scrapeListings=()=>{throw Error('Foreground must not scroll or scrape to trigger more listings');};
ctx.sendBg=async msg=>{
  if(msg.type!=='MKP_LOAD_MORE_STEP')return sendBeforeLoad(msg);
  helperCalls++;
  if(helperCalls===1)return {ok:true,items:[records[0]],observed:1}; // duplicate catch-up
  if(helperCalls===2)return {ok:true,items:[{...newItem,id:'807',location:'Murfreesboro, TN',url:'https://www.facebook.com/marketplace/item/807/'}],observed:1};
  return {ok:true,items:[],observed:0,exhausted:true};
};
await filter.loadMoreRankResults();
assert.equal(helperCalls,3,'Skip known IDs and stop when the background feed is exhausted');
assert.deepEqual(mainScrollWrites,[],'Load More never moves the foreground scroll position to trigger loading');
assert.equal(filter.sortedRankResults()[0].id,'807','A freshly loaded far listing stays at the top');
assert.match(ctx.rankedGrid.children[0].textContent,/Murfreesboro, TN~75 mi/);
assert.equal(ctx.resultsCount.textContent,'6 Results');
assert.equal(body.scrollTop,180);
assert.match(ctx.resultsBar.title,/Additional listings loaded/);
assert.equal(ctx.rankedGrid.querySelectorAll('.mkp-ext-ranked-fresh-label').length,1);
assert.equal(ctx.rankedGrid.querySelector('.mkp-ext-ranked-fresh-label').textContent,'Freshly Loaded');
assert.equal(ctx.rankedGrid.querySelectorAll('.mkp-ext-ranked-fresh').length,1);

// Emulate browsing into a listing and coming Back with a new page/content-script
// context: clear the in-memory mileage cache and make native cards disappear.
const feedUrl=location.href;
let savedSnapshot=null;
const requests=[];
ctx.sendBg=async msg=>{
  requests.push(msg.type);
  if(msg.type==='MKP_RANK_FEED_SAVE'){savedSnapshot=structuredClone(msg.snapshot);return {ok:true};}
  if(msg.type==='MKP_RANK_FEED_LOAD')return {ok:true,feed:savedSnapshot};
  return {ok:true,records:[]};
};
body.scrollTop=525;
await filter.saveRankFeedNow();
assert.equal(savedSnapshot.items.length,7,'Previously loaded matching and nonmatching cards cached');
assert.equal(savedSnapshot.distances.length,2,'Store each city distance once');
assert.equal(savedSnapshot.scroll.top,525);
assert.deepEqual(savedSnapshot.freshIds,['807']);
location.pathname='/marketplace/item/801/';location.href='https://www.facebook.com/marketplace/item/801/';
filter.prepareRankPage();filter.renderRankedResults();
await Promise.resolve();
assert(!ctx.rankedSection.isConnected);
assert(ctx.resultsBar.hidden);
assert(!near.cell.classList.contains('mkp-ext-ranked-native-hidden'));
filter.rankDistances.clear();filter.rankCacheChecked.clear();nativeGrid.replaceChildren();
body.scrollTop=0;
location.pathname='/marketplace/search/';location.href=feedUrl;
filter.prepareRankPage();filter.renderRankedResults();
await Promise.resolve();await Promise.resolve();
assert.equal(ctx.resultsCount.textContent,'6 Results','Back restores accumulated count before native listings load');
assert(ctx.rankedSection.isConnected,'Restore results in Marketplace main while native grid reloads');
assert.equal(body.scrollTop,525,'Restore the cached scroll position');
assert.deepEqual(Array.from(filter.sortedRankResults(),it=>it.id),['807','801','805','806','802','803']);
assert.match(ctx.rankedGrid.children[0].textContent,/Murfreesboro, TN~75 mi/);
assert(!ctx.rankedGrid.children.some(node=>node.textContent.includes('Calculating…')));
assert(!requests.includes('MKP_RANK_CITY_DISTANCE'),'Restoring known distances must not queue routes');
assert.equal(ctx.rankedGrid.querySelectorAll('.mkp-ext-ranked-fresh-label').length,1,'Fresh badge survives Back');

// Simulate an older extension build: no snapshot mileage, but the persistent
// city cache is still present. All distinct missing cities are hydrated together.
filter.rankDistances.clear();filter.rankCacheChecked.clear();
const cacheReads=[];
ctx.sendBg=async msg=>{
  cacheReads.push(msg);
  if(msg.type==='MKP_RANK_CACHE_READ')return {ok:true,records:[
    {city:'Clarksville, TN',miles:12,at:Date.now()},{city:'Murfreesboro, TN',miles:75,at:Date.now()}
  ]};
  return {ok:true};
};
await filter.pumpRankDistances();
assert.equal(cacheReads.filter(msg=>msg.type==='MKP_RANK_CACHE_READ').length,1);
assert.equal(cacheReads.find(msg=>msg.type==='MKP_RANK_CACHE_READ').cities.length,2);
assert(!cacheReads.some(msg=>msg.type==='MKP_RANK_CITY_DISTANCE'));
assert.equal(filter.rankDistances.get(nearKey).miles,12);
assert.equal(filter.rankDistances.get(farKey).miles,75);
console.log('Back restoration fixture: cached results count, stable sort, photos/metadata, scroll, cached miles without route requests, and one batch hydration passed.');
let batches=0;
const sendBeforeFive=ctx.sendBg;
mainScrollWrites=[];
ctx.sendBg=async msg=>{
  if(msg.type!=='MKP_LOAD_MORE_STEP')return sendBeforeFive(msg);
  batches++;
  return {ok:true,items:[{...newItem,id:String(900+batches),location:batches%2?'Murfreesboro, TN':'Clarksville, TN',url:'https://www.facebook.com/marketplace/item/'+(900+batches)+'/'}],observed:1};
};
await filter.loadMoreRankResults();
assert.deepEqual(Array.from(filter.sortedRankResults(),it=>it.id),['902','904','901','903','905','801','805','806','802','807','803'],'Fresh group sorts closest first; equal distances retain discovery order and previous group merges into ordinary distance order');
assert.deepEqual(mainScrollWrites,[],'No foreground scrolling during the five background batches');
assert.equal(batches,5,'Exactly five normal batches when each produces new listings');
assert.equal(ctx.rankedGrid.querySelectorAll('.mkp-ext-ranked-fresh-label').length,5);
assert(!filter.rankFreshIds.has('807'),'Clear old badges when a new batch opens');
assert.equal(ctx.resultsCount.textContent,'11 Results');
assert.equal(body.scrollTop,525);
// Unknown fresh distances remain within the fresh group, after known distances.
// Simulate a later estimate, verify reordering, then restore the original fixture state.
const delayedFresh=filter.rankSeen.get('905');
const oldFreshLocation=delayedFresh.location;
delayedFresh.location='Huntsville, AL';
const delayedKey=filter.rankDistanceKey(delayedFresh);
assert.equal(filter.sortedRankResults()[4].id,'905','Unknown fresh distance follows known fresh results');
assert.equal(filter.sortedRankResults()[5].id,'801','Unknown fresh result still precedes old results');
filter.rankDistances.set(delayedKey,{miles:5,at:Date.now()});
filter.renderRankedResults();
assert.equal(filter.sortedRankResults()[0].id,'905','A newly resolved closer distance moves the fresh card to the front');
assert.match(ctx.rankedGrid.children[0].textContent,/Huntsville, AL~5 mi/);
assert.equal(ctx.rankedGrid.querySelectorAll('.mkp-ext-ranked-fresh-label').length,5);
delayedFresh.location=oldFreshLocation;filter.rankDistances.delete(delayedKey);
filter.renderRankedResults();
console.log('Fresh-load fixture: five background batches, distance order within fresh and old groups, stable ties, delayed distances, old badges cleared, no foreground loading scroll.');

ctx.sendBg=async msg=>msg.type==='MKP_LOAD_MORE_STEP'?{ok:false,reason:'helper_unavailable'}:sendBeforeFive(msg);
mainScrollWrites=[];await filter.loadMoreRankResults();
assert(!ctx.loadMoreBtn.disabled);
assert.match(ctx.resultsBar.title,/Background loading unavailable.*helper tab could not be connected/);
assert(filter.fallbackAllowed());
assert.deepEqual(mainScrollWrites,[]);
assert.equal(ctx.rankedGrid.querySelectorAll('.mkp-ext-ranked-fresh-label').length,0);
let fallbackBatches=0;
ctx.scrapeListings=()=>{if(fallbackBatches++===0)filter.rememberRankResults([{...newItem,id:'910',url:'https://www.facebook.com/marketplace/item/910/'}],new Map());};
await filter.loadMoreHere();
assert(filter.rankSeen.has('910'),'Opt-in foreground fallback collects a new result');
assert(mainScrollWrites.length>0,'Only explicit fallback scrolls the visible tab');
assert.equal(body.scrollTop,525,'Explicit fallback restores previous scroll');
state.filterMode=false;filter.rememberRankResults([],new Map());filter.renderRankedResults();
assert(!ctx.rankedSection.isConnected);
assert(!near.cell.classList.contains('mkp-ext-ranked-native-hidden'));
assert(ctx.resultsBar.hidden);
console.log('Ranked results fixture: city validation, shared distances, sorting, mileage bands, unknowns, virtualized cards, Load More and reversible native concealment passed.');

// Test that the background coalesces concurrent same-city/home requests,
// caches results across tabs and does not write an item-specific saved route.
let geoRequests=0,routeRequests=0;
const rankStorage={},rankSessionStorage={};
const mockRankBrowser={storage:{local:{get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,rankStorage[key]])),set:async data=>Object.assign(rankStorage,data)},session:{get:async key=>({[key]:rankSessionStorage[key]}),set:async data=>Object.assign(rankSessionStorage,data),remove:async key=>delete rankSessionStorage[key]}},runtime:{onMessage:{addListener:()=>{}}}};
const rankBg=vm.createContext({URL,AbortSignal,FileReader:class{},setTimeout:fn=>{fn();return 1;},clearTimeout,
  browser:mockRankBrowser,
  fetch:async url=>{
    if(String(url).includes('nominatim')){geoRequests++;return {ok:true,json:async()=>[{lat:'36.53',lon:'-87.35',address:{city:'Clarksville',state:'Tennessee',country_code:'us'}}]};}
    routeRequests++;return {ok:true,json:async()=>({routes:[{duration:1200,distance:19312.128}]})};
  }});
vm.runInContext(background,rankBg);
const message={city:'Clarksville, TN',homeLat:36.45,homeLng:-87.4};
const [r1,r2]=await Promise.all([rankBg.rankCityDistance(message),rankBg.rankCityDistance(message)]);
assert.equal(r1.miles,12);assert.equal(r2.miles,12);
assert.equal(geoRequests,1);assert.equal(routeRequests,1);
assert.equal((await rankBg.rankCityDistance(message)).miles,12);
assert.equal(routeRequests,1);
assert(!(await rankBg.rankCityDistance({...message,city:'Near you'})).ok);
await rankBg.rankCityDistance({...message,homeLat:36.46});
assert.equal(geoRequests,1,'City geocode persists across changes to home');assert.equal(routeRequests,2);
assert(!Object.keys(rankStorage).some(key=>key.startsWith('bazaar_saved_drive_v2:')));
console.log('Ranking service fixture: city validation, coalesced lookups, persistent city/route caching, Home ZIP isolation and no overwrite of saved listing distances passed.');

// Only extension storage is read by the new batch; no external request.
const batch=await rankBg.readRankMileageBatch({cities:['Clarksville, TN','Clarksville, TN','Unknown','Murfreesboro, TN'],homeLat:36.45,homeLng:-87.4});
assert.equal(batch.records.length,1);assert.equal(batch.records[0].miles,12);
assert.equal(geoRequests,1);assert.equal(routeRequests,2);
assert.equal((await rankBg.readRankMileageBatch({cities:['Clarksville, TN'],homeLat:0,homeLng:0})).records.length,0);
// A background event-page restart must not lose the feed snapshot.
const cacheSender={tab:{id:33,url:feedUrl},frameId:0,url:feedUrl};
const saveMsg={type:'MKP_RANK_FEED_SAVE',pageUrl:feedUrl,snapshot:savedSnapshot};
assert((await rankBg.rankFeedAction(saveMsg,cacheSender)).ok);
const restarted=vm.createContext({URL,AbortSignal,FileReader:class{},setTimeout,clearTimeout,browser:mockRankBrowser,fetch:()=>{throw Error('Session restore must not fetch');}});
vm.runInContext(background,restarted);
const loadMsg={type:'MKP_RANK_FEED_LOAD',pageUrl:feedUrl};
const restored=await restarted.rankFeedAction(loadMsg,cacheSender);
assert.equal(restored.feed.items.length,7);
assert.equal(restored.feed.scroll.top,525);
assert.equal(restored.feed.distances.length,2);
assert.equal(restored.feed.items.find(it=>it.id==='801').image,near.url);
assert.equal((await restarted.rankFeedAction(loadMsg,{...cacheSender,tab:{id:34,url:feedUrl}})).feed,null);
assert.equal((await restarted.rankFeedAction({...loadMsg,pageUrl:feedUrl+'?query=other'},cacheSender)).feed,null);
assert(!(await restarted.rankFeedAction({...loadMsg,pageUrl:'https://www.facebook.com/marketplace/item/801/'},cacheSender)).ok);
assert(!(await restarted.rankFeedAction(loadMsg,{...cacheSender,url:'https://example.com/'})).ok);
assert((await restarted.rankFeedAction({...loadMsg,type:'MKP_RANK_FEED_DELETE'},cacheSender)).ok);
assert.equal((await restarted.rankFeedAction(loadMsg,cacheSender)).feed,null);
console.log('Background session cache fixture: persistent across event-page restart, per-tab/feed isolation, private sender validation, explicit clear, no mapping requests passed.');

// Listing detail regression: visible Spring Hill, TN wins over unrelated
// background cards, map previews, and nearby JSON coordinates.
const detail=content.slice(content.indexOf('  function visibleDetailCity('),content.indexOf('  function extractCurrentListingMeta('));
vm.runInContext(detail+'\nthis.detailTest={visibleDetailCity,extractApproxLocationFromPage};',ctx);
location.pathname='/marketplace/item/502/';location.href='https://www.facebook.com/marketplace/item/502/';
const misleading=E('div',{},E('h1',{},'Other item'),'Listed a day ago in Clarksville, TN\nClarksville, TN · Location is approximate');
const unrelatedScript=E('script',{type:'application/json'},'{"id":"502","location":{"latitude":36.53,"longitude":-87.35}}');
const unrelatedMap=E('img',{src:'https://www.facebook.com/static_map?center=36.53,-87.35'});
const listingHeading=E('h1',{},'Wingspan accessory');
const detailPane=E('div',{role:'dialog'},E('div',{},listingHeading,'\nListed 12 weeks ago in Spring Hill, TN'),E('div',{},'Details\nLocated in Maury Co., south of Spring Hill.\nSpring Hill, TN · Location is approximate'));
body.replaceChildren(panel,fab,misleading,unrelatedMap,unrelatedScript,detailPane);
let found=ctx.detailTest.extractApproxLocationFromPage('502');
assert.equal(found.locationText,'Spring Hill, TN');assert.equal(found.lat,null);assert.equal(found.lng,null);
assert.equal(found.coordSource,'Verified listing city');
assert.equal(ctx.detailTest.visibleDetailCity(E('div',{},'Spring Hill, Tennessee\nLocation is approximate')).label,'Spring Hill, TN');
assert.equal(ctx.detailTest.visibleDetailCity(E('div',{},'Listed yesterday in Spring Hill, TN\nMemphis, TN · Location is approximate')).ambiguous,true);
detailPane.replaceChildren(E('h1',{},'No location'),'Description only');
found=ctx.detailTest.extractApproxLocationFromPage('502');
assert.equal(found.locationText,'','Do not guess from unrelated city or JSON');
console.log('Listing detail location fixture: Spring Hill explicit city, wrong map/JSON ignored, full state names, conflicts and missing location passed.');

// A mixed Nominatim response includes a wrong state, same-state wrong city,
// a same-named neighborhood, and the actual Spring Hill incorporated city.
const citySearches=[];
const settlement=(name,state,lat,lon,type='city',addrName=name)=>({name,lat:String(lat),lon:String(lon),addresstype:type,address:{[type]:addrName,state,country_code:'us'}});
let mode='city';
const geoBg=vm.createContext({URL,AbortSignal,FileReader:class{},setTimeout:fn=>{fn();return 1;},clearTimeout,
  browser:mockRankBrowser,
  fetch:async raw=>{
    const url=new URL(raw);citySearches.push(url);
    if(url.hostname.includes('nominatim'))return {ok:true,json:async()=>mode==='city'?[
      settlement('Spring Hill','Florida',28.46,-82.55),
      settlement('Nashville','Tennessee',36.16,-86.78),
      settlement('Spring Hill','Tennessee',36.53,-87.35,'suburb'),
      settlement('Spring Hill','Tennessee',35.75,-86.93),
    ]:mode==='wrong-city'?[settlement('Memphis','Tennessee',35.15,-90.05)]:mode==='ambiguous'?[
      settlement('Twin Town','Tennessee',35.75,-86.93),
      settlement('Twin Town','Tennessee',36.53,-87.35)
    ]:[{name:'37064',lat:35.91,lon:-86.87,addresstype:'postcode',address:{postcode:'37064',country_code:'us',state:'Tennessee'}}]};
    return {ok:true,json:async()=>({routes:[{duration:660,distance:10138.8672}]})};
  }});
vm.runInContext(background,geoBg);
const spring=await geoBg.queuedGeocode('Spring Hill, TN');
assert(spring.ok);assert.equal(spring.place.lat,35.75);assert.equal(spring.place.lng,-86.93);
assert.equal(citySearches[0].searchParams.get('city'),'Spring Hill');assert.equal(citySearches[0].searchParams.get('state'),'Tennessee');assert.equal(citySearches[0].searchParams.get('countrycodes'),'us');
mode='wrong-city';assert(!(await geoBg.queuedGeocode('Columbia, Tennessee')).ok,'Wrong city in correct state rejected');
mode='ambiguous';assert(!(await geoBg.queuedGeocode('Twin Town, TN')).ok,'Equal-ranked distant same-name cities rejected');
mode='zip';assert((await geoBg.queuedGeocode('37064')).ok);assert(!(await geoBg.queuedGeocode('37065')).ok,'ZIP match must be exact');
assert(!(await geoBg.queuedGeocode('Spring Hill, XX')).ok);
const impossible=await geoBg.calcDriveRoute(36.53,-87.35,35.75,-86.93);
assert(impossible.ok&&impossible.route.approx);assert(impossible.route.miles>50,'6.3-mile route cannot connect these Tennessee points');
console.log('Geography fixture: exact city/region/country, same-name neighborhood ranking, ambiguity/ZIP handling, and impossible routing distance fallback passed.');

// Reopening a saved search on a fresh tab should restore matching cards
// without waiting for the native results grid to render or load more.
state.filterMode=true;state.searchCacheEnabled=true;state.query='';state.tags=['bike'];state.home=home;state.open=false;
location.pathname='/marketplace/search/';location.href='https://www.facebook.com/marketplace/search/?query=bike';
const archiveMain=E('main',{});body.replaceChildren(panel,fab,ctx.filterBar,ctx.resultsBar,archiveMain);
filter.rankDistances.clear();filter.rankCacheChecked.clear();
const archiveMessages=[];
ctx.sendBg=async msg=>{
  archiveMessages.push(msg.type);
  if(msg.type==='MKP_RANK_FEED_LOAD')return {ok:true,feed:null};
  if(msg.type==='MKP_SEARCH_CACHE_LOAD')return {ok:true,search:{savedAt:Date.now()-86400000,items:records.filter(item=>item.title.includes('bike'))}};
  if(msg.type==='MKP_RANK_CACHE_READ')return {ok:true,records:[{city:'Clarksville, TN',miles:12,at:Date.now()},{city:'Murfreesboro, TN',miles:75,at:Date.now()}]};
  return {ok:true};
};
filter.prepareRankPage();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(ctx.resultsCount.textContent,'4 Results');
assert(ctx.rankedSection.isConnected);
assert.equal(ctx.rankedGrid.children.length,4);
assert.match(ctx.rankedMessage.textContent,/Cached search/);
assert.equal(archiveMessages.filter(type=>type==='MKP_SEARCH_CACHE_LOAD').length,1);
assert(!archiveMessages.includes('MKP_RANK_CITY_DISTANCE'));
assert(!archiveMessages.includes('MKP_SEARCH_CACHE_SAVE'),'Merely reopening an unchanged cache should not renew its age');
assert.match(ctx.rankedGrid.children[0].textContent,/~12 mi/);
console.log('Persistent search UI fixture: fresh tab restores cards before native grid, cached-city ordering, stale-results status, no listing or route request passed.');

// Saved membership is independent of mileage and persists by numeric item ID.
const learned=[];
ctx.sendBg=async message=>{if(message.type==='MKP_SAVED_INDEX_UPDATE')learned.push(...message.changes);return {ok:true};};
helpers.loadSavedIndex({});
body.replaceChildren(panel,fab);
location.pathname='/saved/';location.href='https://www.facebook.com/saved/';
card('9011',['Product • $20.00 • Same Seller']);
card('9014',['Product • $20.00 • Same Seller • Sold']);
helpers.observeSavedMembership(new Map());
await new Promise(resolve=>setImmediate(resolve));
assert(helpers.savedListingIds.has('9011'));
assert(helpers.savedListingIds.has('9014'),'Saved membership includes a visible sold item, but never adds its mileage badge');
assert(!helpers.savedListingIds.has('9012'));
assert.deepEqual(learned.map(entry=>entry.id).sort(),['9011','9014']);

location.pathname='/marketplace/search/';location.href='https://www.facebook.com/marketplace/search/?query=bike&sort=newest';
body.replaceChildren(panel,fab,ctx.filterBar,ctx.resultsBar);
const savedMain=E('main',{}),savedGrid=E('div',{role:'grid'});
const savedBike=photo('9011','Bike'),otherBike=photo('9012','Bike'),liveBike=photo('9013','Bike');
const bookmark=E('button',{'aria-label':'Unsave listing','aria-pressed':'true'});
liveBike.cell.append(bookmark);
savedGrid.append(savedBike.cell,otherBike.cell,liveBike.cell);savedMain.append(savedGrid);body.append(savedMain);
const savedCells=new Map([['9011',savedBike.cell],['9012',otherBike.cell],['9013',liveBike.cell]]);
helpers.observeSavedMembership(savedCells);await new Promise(resolve=>setImmediate(resolve));
assert(savedBike.cell.classList.contains('mkp-ext-saved-outline'),'Previously indexed same listing ID receives golden outline');
assert(!otherBike.cell.classList.contains('mkp-ext-saved-outline'),'Identical title not enough');
assert(liveBike.cell.classList.contains('mkp-ext-saved-outline'),'Visible unsave button means already saved');
assert(helpers.savedListingIds.has('9013'));
bookmark.setAttribute('aria-label','Save listing');bookmark.setAttribute('aria-pressed','false');
helpers.observeSavedMembership(savedCells);await new Promise(resolve=>setImmediate(resolve));
assert(!liveBike.cell.classList.contains('mkp-ext-saved-outline'));
assert(!helpers.savedListingIds.has('9013'));
assert(learned.some(entry=>entry.id==='9013'&&entry.saved===false));
assert.equal(helpers.savedControlStatus(E('button',{'aria-label':'Save search'})),null);
assert.equal(helpers.savedControlStatus(E('button',{'aria-label':'Save'})),null,'A generic inaccessible state is not proof of unsaving');
assert.equal(helpers.savedControlStatus(E('button',{'aria-label':'Remove from saved items'})),true);

// Cached/ranked listings get the same outline; a storage sync updates the
// existing card without reloading its image, and preserves fresh highlighting.
state.searchCacheEnabled=false;state.filterMode=true;state.query='';state.tags=['bike'];state.home=home;
const asRecord=(id,photo)=>({id,title:'Bike',price:20,location:'Clarksville, TN',url:'https://www.facebook.com/marketplace/item/'+id+'/',image:photo.url});
filter.rememberRankResults([asRecord('9011',savedBike),asRecord('9012',otherBike),asRecord('9013',liveBike)],savedCells);
filter.rankFreshIds.add('9011');
filter.renderRankedResults();
const rankedGolden=ctx.rankedGrid.children.find(node=>node.dataset.bazaarSavedId==='9011');
const rankedPlain=ctx.rankedGrid.children.find(node=>node.dataset.bazaarSavedId==='9012');
assert(rankedGolden.classList.contains('mkp-ext-saved-outline'));
assert(rankedGolden.classList.contains('mkp-ext-ranked-fresh'));
assert(!rankedPlain.classList.contains('mkp-ext-saved-outline'));
const originalPhoto=rankedGolden.querySelector('img');
helpers.loadSavedIndex({'9012':Date.now()});
helpers.refreshSavedOutlines();
assert(!rankedGolden.classList.contains('mkp-ext-saved-outline'));
assert(rankedPlain.classList.contains('mkp-ext-saved-outline'));
assert.equal(rankedGolden.querySelector('img'),originalPhoto);

// Listing detail bookmark is scoped to its own visible modal,
// not a recommendation or unrelated Saved control behind it.
location.pathname='/marketplace/item/502/';location.href='https://www.facebook.com/marketplace/item/502/';
const detailSave=E('button',{'aria-label':'Unsave listing'});
const renderedDetail=E('div',{role:'dialog'},E('h1',{},'Bike'),detailSave);
const wrongDetail=E('div',{},E('h1',{},'Other bike'),E('button',{'aria-label':'Save listing'}));
body.replaceChildren(panel,fab,wrongDetail,renderedDetail);
assert.equal(helpers.savedDetailObservation('502'),true);
helpers.observeSavedMembership(new Map());await new Promise(resolve=>setImmediate(resolve));
assert(helpers.savedListingIds.has('502'));
detailSave.setAttribute('aria-label','Save listing');
helpers.observeSavedMembership(new Map());await new Promise(resolve=>setImmediate(resolve));
assert(!helpers.savedListingIds.has('502'));
console.log('Saved outline fixture: general Saved page including sold, exact IDs, native save/unsave, cached and fresh cards, cross-tab state, stable image and scoped detail passed.');

// Durable minimal index and serialized concurrent tabs, unrelated sender rejected.
const savedSender={tab:{id:88,url:'https://www.facebook.com/saved/'},frameId:0,url:'https://www.facebook.com/saved/'};
const searchSender={tab:{id:89,url:'https://www.facebook.com/marketplace/search/'},frameId:0,url:'https://www.facebook.com/marketplace/search/'};
await Promise.all([
  rankBg.updateSavedIndex({changes:[{id:'9011',saved:true},{id:'9012',saved:true}]},savedSender),
  rankBg.updateSavedIndex({changes:[{id:'9012',saved:false},{id:'9013',saved:true},{id:'fake',saved:true}]},searchSender),
]);
const savedStorage=rankStorage.bazaar_saved_item_index_v1;
assert.deepEqual(Object.keys(savedStorage).sort(),['9011','9013']);
assert(Object.values(savedStorage).every(Number.isFinite));
assert(!(await rankBg.updateSavedIndex({changes:[{id:'99',saved:true}]},{...savedSender,url:'https://example.com/'})).ok);
assert(!(await rankBg.updateSavedIndex({changes:[{id:'99',saved:true}]},{...savedSender,url:'https://www.facebook.com/reels/'})).ok);
console.log('Saved index persistence fixture: serialized concurrent updates, unsave, numeric IDs only, unrelated sender rejected.');
assert((await rankBg.updateSavedIndex({changes:[{id:'123456789012345',saved:true}]},mobileSender)).ok);
assert((await rankBg.updateSavedIndex({changes:[{id:'123456789012345',saved:false}]},mobileSender)).ok);
console.log('Mobile Saved index updates persist and remove IDs.');

const opened=(id)=>({type:'MKP_SHIP_ONLY_UPDATE',id,shipOnly:true,pageUrl:'https://www.facebook.com/marketplace/item/'+id+'/'});
const shipReplies=await Promise.all([
  rankBg.updateShipOnly(opened('9011'),searchSender),
  rankBg.updateShipOnly(opened('9012'),searchSender),
]);
assert(shipReplies.every(x=>x.ok));
assert.deepEqual(Object.keys(rankStorage.bazaar_ship_only_v1).sort(),['9011','9012']);
assert(!(await rankBg.updateShipOnly(opened('bad'),searchSender)).ok);
assert(!(await rankBg.updateShipOnly(opened('9013'),{...searchSender,url:'https://example.com/'})).ok);
assert(!(await rankBg.updateShipOnly({...opened('9013'),pageUrl:opened('9011').pageUrl},searchSender)).ok);
assert((await rankBg.updateShipOnly({...opened('9011'),shipOnly:false},searchSender)).ok);
assert.deepEqual(Object.keys(rankStorage.bazaar_ship_only_v1),['9012']);
console.log('Verified shipping index fixture: serialized updates, trusted sender, same listing ID, pickup correction passed.');
