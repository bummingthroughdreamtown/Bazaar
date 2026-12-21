import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const script=readFileSync(join(process.argv[2],'home-feed.js'),'utf8');
const popup=readFileSync(join(process.argv[2],'popup.js'),'utf8');
const CLASS='bazaar-home-feed-hidden';
class Node {
  constructor(tag,attrs={},...children){this.tagName=tag.toUpperCase();this.attrs={...attrs};this.children=[];this.text='';this.parentElement=null;this.classes=new Set();this.classList={add:name=>this.classes.add(name),remove:name=>this.classes.delete(name),contains:name=>this.classes.has(name)};this.append(...children);}
  append(...children){for(const c of children)if(typeof c==='string')this.text+=c;else{c.parentElement=this;this.children.push(c);}}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
  getAttribute(k){return this.attrs[k]??null;}
  hasAttribute(k){return k in this.attrs;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  contains(n){return this===n||this.children.some(c=>c.contains(n));}
  matches(sel){return sel.split(',').some(part=>{
    const s=part.trim();if(s.startsWith('.'))return this.classes.has(s.slice(1));if(s.startsWith('#'))return this.attrs.id===s.slice(1);
    const m=/^([a-z][a-z0-9]*)?(?:\[([\w-]+)(?:(\^=|\*=|=)"([^"]*)")?\])?$/i.exec(s);
    if(!m)throw Error('Unsupported selector '+s);
    const [,tag,attr,op,val]=m;
    if(tag&&this.tagName!==tag.toUpperCase())return false;
    return !attr||(attr in this.attrs&&(!op||(op==='='?this.attrs[attr]===val:op==='^='?this.attrs[attr].startsWith(val):this.attrs[attr].includes(val))));
  });}
  closest(sel){for(let n=this;n;n=n.parentElement)if(n.matches(sel))return n;return null;}
  querySelectorAll(sel){let results=[];for(const c of this.children){if(c.matches(sel))results.push(c);results.push(...c.querySelectorAll(sel));}return results;}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
}
const E=(...a)=>new Node(...a),label=t=>E('span',{},t);
const body=E('body'),main=E('main'),feed=E('div',{role:'feed'}),right=E('aside'),nav=E('nav');
main.append(feed);body.append(main,right,nav);
const bodyMessage=t=>E('div',{'data-ad-preview':'message'},label(t));
const author=()=>E('a',{href:'/local.business/'},'Local Business');
const sponsor=E('span',{},'S p o n s o r e d');
const ad=E('div',{role:'article'},E('div',{},author(),sponsor),bodyMessage('Sponsored running shoes'));
const adCell=E('div',{'data-pagelet':'FeedUnit_0'},ad);
const directAd=E('article',{},E('header',{},author(),E('a',{href:'/ads/about/'},'Sponsored')),bodyMessage('An advertisement'));
const simpleAd=E('article',{'aria-label':'Sponsored'},bodyMessage('Product catalogue'));
// The user screenshot shows the advertiser name above an "Ad · [globe]"
// badge, before the post/video and Shop now card, not the old Sponsored text.
const screenshotAd=E('article',{},E('div',{},
  E('div',{},E('a',{href:'/alienspacesaver/'},'Alien Space Saver')),
  E('div',{},E('span',{},'Ad'),E('span',{},' · '),E('span',{'aria-label':'Public'}))),
  bodyMessage('Sale Ending Soon! 20% OFF ALIEN SPACE SAVERS!'),
  E('video',{}),E('a',{href:'https://alienspacesaver.com/'},'Shop now'));
const accessibleAd=E('div',{role:'article'},E('div',{},E('h2',{},author())),
  E('div',{role:'link','aria-label':'Ad · Public'},E('span',{},'A'),E('span',{},'d')),
  bodyMessage('Sale today'),E('video',{}));
const metadataAd=E('article',{},E('div',{},author()),
  E('div',{'data-ad-rendering-role':'timestamp'},'Ad · Public'),bodyMessage('A product'));
const splitAd=E('article',{},E('div',{},author(),E('span',{},'A\u200Bd · ')),bodyMessage('A deal'));
const directNewAd=E('article',{},E('header',{},E('h2',{},author()),E('a',{href:'/ads/about/?id=5'},'Ad ·')),
  bodyMessage('This is an ad'));
const roleLinkAd=E('article',{},E('div',{},E('h2',{},E('span',{role:'link'},'Advertiser')),E('div',{role:'link','aria-label':'Ad · Public'})),bodyMessage('Video ad'));
const organicAdText=E('article',{},E('header',{},author()),bodyMessage('Ad'));
const organicAdPhrase=E('article',{},E('header',{},author()),bodyMessage('Ad · Public'));
const organicAdLoose=E('article',{},E('header',{},author()),label('Ad'));
const organicAdName=E('article',{},E('header',{},E('a',{href:'/ad/'},'Ad')),bodyMessage('A person named Ad'));
const organicRoleName=E('article',{},E('header',{},E('h2',{},E('span',{role:'link'},'Ad'))),bodyMessage('A person named Ad'));
const organicAdComment=E('article',{},E('header',{},author()),bodyMessage('A normal post'),E('div',{role:'comment'},label('Ad')));
const organicAdPhraseHeader=E('article',{},E('header',{},author(),label('Ad tips and news')),bodyMessage('A discussion'));
const organicAdShared=E('article',{},E('header',{},author()),bodyMessage('Discussing an ad'),E('article',{},E('header',{},E('a',{href:'/ads/about/'},'Ad'))));
const adVariants=[screenshotAd,accessibleAd,metadataAd,splitAd,directNewAd,roleLinkAd];
const ordinaryAdVariants=[organicAdText,organicAdPhrase,organicAdLoose,organicAdName,organicRoleName,organicAdComment,organicAdPhraseHeader,organicAdShared];

const ordinary=E('article',{},E('header',{},author()),bodyMessage('Sponsored'));
const ordinaryLoose=E('article',{},E('div',{},author()),label('Sponsored'));
const organicAuthor=E('article',{},E('header',{},E('a',{href:'/sponsored/'},label('Sponsored'))),bodyMessage('My ordinary post'));
const ordinaryLink=E('article',{},E('header',{},author()),E('div',{'data-ad-preview':'message'},E('a',{href:'/reel/200/'},'Reels')));
const sharedAd=E('article',{},E('header',{},author()),bodyMessage('Discussion'),E('article',{},E('header',{},E('a',{href:'/ads/about/'},'Sponsored'))));
const commentAd=E('article',{},E('header',{},author()),bodyMessage('Normal'),E('div',{role:'comment'},E('a',{href:'/ads/about/'},'Sponsored')));
const reel=E('article',{},E('header',{},author()),E('a',{href:'/reel/333/'},E('video',{})));
const reelModule=E('section',{},E('h2',{},'Reels and short videos'),E('div',{},E('a',{href:'/reel/123/'},E('img',{})),E('a',{href:'/reel/456/'},E('img',{}))));
const pymk=E('section',{},label('People you may know'),E('div',{},E('div',{},'Person One',E('button',{},'Add Friend')),E('div',{},'Person Two',E('button',{'aria-label':'Add Person Two as a friend'}))));
const ordinaryPeople=E('article',{},E('header',{},author()),bodyMessage('People you may know'),E('button',{},'Add friend'));
const splitCell=E('div',{},adCell,ordinary);
feed.append(splitCell,directAd,simpleAd,ordinaryLoose,organicAuthor,ordinaryLink,sharedAd,commentAd,reel,reelModule,pymk,ordinaryPeople);
feed.append(...adVariants,...ordinaryAdVariants);
const railAds=E('section',{},E('h3',{},'Sponsored'),E('a',{href:'https://example.com/product'},E('img',{}),'Product'));
const railContacts=E('section',{},E('h3',{},'Contacts'),E('a',{href:'/friend/'},'Friend'));
right.append(E('div',{},railAds,railContacts));
nav.append(E('a',{href:'/reels/'},'Reels'));
const dialogAd=E('article',{},E('header',{},E('a',{href:'/ads/about/'},'Sponsored')));
body.append(E('div',{role:'dialog'},dialogAd));
const location={origin:'https://www.facebook.com',pathname:'/'};
const storage={},listeners=[],windowEvents={},timers=[];
let observe,interval;
const browser={storage:{local:{get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,storage[k]])),set:async data=>Object.assign(storage,data)},onChanged:{addListener:fn=>listeners.push(fn)}}};
const document={documentElement:body,body,querySelectorAll:s=>body.querySelectorAll(s),getElementById:id=>body.querySelector('#'+id)};
const ctx=vm.createContext({browser,document,location,URL,window:{addEventListener:(name,fn)=>windowEvents[name]=fn},MutationObserver:class{constructor(fn){observe=fn;}observe(){}},setTimeout:fn=>{timers.push(fn);return timers.length;},setInterval:fn=>{interval=fn;return 1;}});
vm.runInContext(script,ctx);await Promise.resolve();await Promise.resolve();
const hidden=n=>n.classList.contains(CLASS);
const isConcealed=n=>Boolean(n.closest('.'+CLASS));
for(const node of [adCell,directAd,simpleAd,reel,reelModule,pymk,railAds,...adVariants])assert(isConcealed(node),'Expected matching post/module to be concealed: '+node.textContent);
assert(!hidden(splitCell),'Never hide a wrapper containing a normal post');
for(const node of [ordinary,ordinaryLoose,organicAuthor,ordinaryLink,sharedAd,commentAd,ordinaryPeople,railContacts,nav,dialogAd,feed,main,right,...ordinaryAdVariants])assert(!isConcealed(node),'Ordinary or unrelated content must remain visible: '+node.textContent);
const change=(key,value)=>listeners[0]({[key]:{newValue:value}},'local');
change('bazaar_hide_home_ads',false);
assert(!isConcealed(adCell)&&!isConcealed(simpleAd)&&!isConcealed(railAds));
for(const node of adVariants)assert(!isConcealed(node),'Ad variants restore independently');
assert(isConcealed(reel)&&isConcealed(pymk));
change('bazaar_hide_home_people',false);assert(!isConcealed(pymk));assert(isConcealed(reel));
change('bazaar_hide_home_reels',false);assert(!isConcealed(reel)&&!isConcealed(reelModule));
for(const key of ['bazaar_hide_home_ads','bazaar_hide_home_people','bazaar_hide_home_reels'])change(key,true);
// Incoming feed units are processed even when Facebook keeps mutating the DOM.
const fresh=E('article',{},E('header',{},author(),E('span',{},'Ad · ')));
feed.append(fresh);observe();observe();assert.equal(timers.length,1);timers.shift()();assert(isConcealed(fresh));
// Reused card loses label and is restored rather than remaining hidden.
fresh.children[0].children.splice(1,1);observe();timers.shift()();assert(!isConcealed(fresh));
// Same document navigating into Marketplace, profile or a listing: restore
// all hidden content and never touch articles on these other surfaces.
for(const path of ['/marketplace/','/profile.php','/groups/123/','/watch/','/saved/','/reel/1/']){
  location.pathname=path;interval();for(const node of [adCell,directAd,reel,reelModule,pymk,railAds,...adVariants])assert(!isConcealed(node),'Not home: '+path);
  location.pathname='/';interval();assert(isConcealed(adCell)&&isConcealed(pymk));
}
location.origin='https://m.facebook.com';location.pathname='/home.php';interval();
assert(isConcealed(adCell)&&isConcealed(pymk),'Mobile home.php route is eligible');
console.log('Home feed fixture: Ad badges, sponsored cards, author/body preservation, reel media and carousels, friend suggestions, right rail, independent toggles, mutation/recycled-card recovery, mobile home and SPA navigation passed.');

const controls=new Map();
const popupDoc={getElementById(id){if(!controls.has(id))controls.set(id,{checked:true});return controls.get(id);}};
storage.bazaar_hide_home_people=false;
vm.runInNewContext(popup,{browser,document:popupDoc,URL});await Promise.resolve();await Promise.resolve();
assert.equal(controls.get('hide-home-people').checked,false);
assert.equal(controls.get('hide-home-reels').checked,true);
controls.get('hide-home-reels').checked=false;await controls.get('hide-home-reels').onchange();
assert.equal(storage.bazaar_hide_home_reels,false);
assert.equal(storage.bazaar_hide_home_people,false);
console.log('Home feed popup fixture: saved preferences load and individual toggles persist.');

// Test the optional permission flow in the real popup script, separately
// from the background loader. No prompt occurs until the user clicks.
let granted=false,allow=false,requests=0;
browser.tabs={hide:async()=>{}};
browser.runtime={getPlatformInfo:async()=>({os:'win'})};
browser.permissions={
  contains:async p=>{assert.deepEqual(Array.from(p.permissions),['tabHide']);return granted;},
  request:async p=>{requests++;assert.deepEqual(Array.from(p.permissions),['tabHide']);granted=allow;return granted;}
};
controls.clear();
vm.runInNewContext(popup,{browser,document:popupDoc,URL});
await new Promise(resolve=>setImmediate(resolve));
const enable=controls.get('enable-hidden-loader'),status=controls.get('hidden-loader-status');
assert.equal(requests,0);assert.equal(enable.disabled,false);
await enable.onclick();assert.equal(requests,1);assert.match(status.textContent,/not granted/i);
allow=true;await enable.onclick();assert.equal(requests,2);assert.equal(enable.disabled,true);assert.match(enable.textContent,/enabled/i);
browser.runtime.getPlatformInfo=async()=>({os:'android'});
controls.clear();vm.runInNewContext(popup,{browser,document:popupDoc,URL});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(controls.get('enable-hidden-loader').disabled,true);assert.match(controls.get('hidden-loader-status').textContent,/not supported/i);
assert.equal(requests,2,'Android must not prompt for hidden tab permission');
console.log('Hidden loading popup fixture: optional permission, explicit click, denial, approval and unsupported Android passed.');
