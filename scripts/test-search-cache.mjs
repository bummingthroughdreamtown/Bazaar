import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir=process.argv[2],background=readFileSync(join(dir,'background.js'),'utf8');
const data={};
const browser={storage:{local:{
  get:async keys=>structuredClone(Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,data[key]]))),
  set:async values=>Object.assign(data,structuredClone(values)),
  remove:async key=>delete data[key],
}},runtime:{onMessage:{addListener(){}}}};
const makeContext=(compressed=true)=>{
  const context=vm.createContext({URL,AbortSignal,FileReader:class{},browser,setTimeout,clearTimeout,TextEncoder,TextDecoder,Blob,Response,btoa,atob,
    ...(compressed?{CompressionStream,DecompressionStream}:{}),fetch:()=>{throw Error('Archive must not fetch any listing, image, or map');}});
  vm.runInContext(background,context);return context;
};
const bg=makeContext(),sender={tab:{id:2,url:'https://www.facebook.com/marketplace/search/'},frameId:0,url:'https://www.facebook.com/marketplace/search/'};
const pageUrl='https://www.facebook.com/marketplace/search/?query=ladders&ref=bookmarks&minPrice=20';
const criteria={query:'',tags:['ladder']};
const now=Date.now();
const items=Array.from({length:600},(_,i)=>{
  const sha=createHash('sha256').update('synthetic-'+i).digest('hex');
  return {id:String(10000000000+i),title:['Little Giant ladder','Extension ladder','Step ladder','Fiberglass ladder'][i%4]+' '+i,
    price:20+(i%250),location:['Clarksville, TN','Nashville, TN','Spring Hill, TN','Columbia, TN'][i%4],
    image:'https://scontent-atl3-1.xx.fbcdn.net/v/t45.5328-4/'+(10000000000+i)+'_'+sha.slice(0,12)+'_n.jpg?_nc_cat=100&ccb=1-7&_nc_sid=247b10&_nc_ohc='+sha+'&_nc_ht=scontent-atl3-1.xx&oh='+sha.slice(0,40)+'&oe=6574DF45',
    url:'https://www.facebook.com/marketplace/item/'+(10000000000+i)+'/',age:'2 days ago',postedAt:now-172800000,shipped:false,sequence:i};
});
const call=(context,type,extra={})=>context.searchArchiveAction({type,pageUrl,criteria,...extra},sender);
const save=await call(bg,'MKP_SEARCH_CACHE_SAVE',{items});
assert(save.ok);
assert.equal(save.summary.entries[0].count,600);
assert(save.summary.bytes<200000,'600 should consume considerably under 200 KB with these synthetic URLs');
const entries=data.bazaar_search_archive_v1;
assert.equal(entries[0].payload.codec,'gzip');
const originalSize=Buffer.byteLength(JSON.stringify(items));
console.log('600-listing compact cache:',save.summary.bytes,'bytes vs',originalSize,'bytes of uncompressed full records.');
assert(!JSON.stringify(entries).includes('data:image'),'No photo bytes stored');
const cold=makeContext(); // new event page, same disk storage, no network
const loaded=await call(cold,'MKP_SEARCH_CACHE_LOAD',{pageUrl:'https://www.facebook.com/marketplace/search/?minPrice=20&query=ladders'});
assert.equal(loaded.search.items.length,600);
assert.equal(loaded.search.items[599].image,items[599].image);
assert.equal(loaded.search.items[0].url,items[0].url);
assert.equal(loaded.search.items[20].location,items[20].location);
assert.equal((await call(cold,'MKP_SEARCH_CACHE_LOAD',{criteria:{query:'',tags:['sofa']}})).search,null);
assert.equal((await call(cold,'MKP_SEARCH_CACHE_LOAD',{pageUrl:'https://www.facebook.com/marketplace/search/?query=ladders&minPrice=50'})).search,null);
assert(bg.searchArchiveIdentity(pageUrl,{query:'',tags:[]}), 'Native Facebook search can be cached even without an additional tag');
const mobilePage='https://m.facebook.com/marketplace/search/?query=ladders';
const mobileSender={...sender,url:mobilePage,tab:{...sender.tab,url:mobilePage}};
const mobileSearch=await cold.searchArchiveAction({type:'MKP_SEARCH_CACHE_SAVE',pageUrl:mobilePage,criteria,items:items.slice(0,3)},mobileSender);
assert(mobileSearch.ok);
const mobileRestore=await cold.searchArchiveAction({type:'MKP_SEARCH_CACHE_LOAD',pageUrl:mobilePage,criteria},mobileSender);
assert.equal(mobileRestore.search.items.length,3);
assert.equal((await call(cold,'MKP_SEARCH_CACHE_LOAD')).search.items.length,600,'Desktop and mobile feed URLs remain distinct');
assert(!cold.searchArchiveIdentity('https://m.facebook.com.evil.example/marketplace/search/?query=ladders',criteria));
assert(!(await cold.searchArchiveAction({type:'MKP_SEARCH_CACHE_LIST'},{...mobileSender,url:'https://m.facebook.com.evil.example/marketplace/'})).ok);
console.log('Mobile search archive: same-device mobile searches save and restore independently of desktop URL.');
// Remove mobile test search before testing remaining archive counts.
assert((await cold.searchArchiveAction({type:'MKP_SEARCH_CACHE_REMOVE',key:mobileRestore.search.key},mobileSender)).ok);

const sameDate=entries[0].savedAt;
await call(cold,'MKP_SEARCH_CACHE_SAVE',{items});
assert.equal(data.bazaar_search_archive_v1[0].savedAt,sameDate,'Unchanged archive should not renew retention');
// A partial load in a different tab may update metadata but must not erase old results.
const partial=await call(cold,'MKP_SEARCH_CACHE_SAVE',{items:[{...items[0],price:99},{...items[0],id:'90000000001',title:'Another ladder'}]});
assert.equal(partial.summary.entries[0].count,601);
assert.equal((await call(cold,'MKP_SEARCH_CACHE_LOAD')).search.items[0].price,99);
assert(!(await cold.searchArchiveAction({type:'MKP_SEARCH_CACHE_LIST'}, {...sender,url:'https://evil.example/'})).ok);
assert(!(await call(cold,'MKP_SEARCH_CACHE_SAVE',{pageUrl:'https://www.facebook.com/marketplace/item/123/',items})).ok);
// Only confirmed native actions evict stale metadata; no durable hide index.
const target=items[0].id;
assert((await cold.rankFeedAction({type:'MKP_RANK_FEED_SAVE',pageUrl,snapshot:{items:items.slice(0,2),freshIds:[target]}},sender)).ok);
assert(!(await cold.evictNativeHidden({pageUrl,id:target},{...sender,url:'https://evil.example/'})).ok);
assert((await cold.evictNativeHidden({pageUrl,id:target},sender)).ok);
const afterHide=(await call(cold,'MKP_SEARCH_CACHE_LOAD')).search.items;
assert.equal(afterHide.length,600);assert(!afterHide.some(item=>item.id===target));
const sessionAfterHide=(await cold.rankFeedAction({type:'MKP_RANK_FEED_LOAD',pageUrl},sender)).feed;
assert.equal(sessionAfterHide.items.length,1);assert.equal(sessionAfterHide.freshIds.length,0);
assert(!Object.hasOwn(data,'bazaar_rank_hidden_v1'));
await call(cold,'MKP_SEARCH_CACHE_SAVE',{items:items.slice(0,1)});
assert((await call(cold,'MKP_SEARCH_CACHE_LOAD')).search.items.some(item=>item.id===target),'A new actual native result may be saved again');
console.log('Native Hide cache fixture: exact confirmed ID removed from compressed and session caches, no durable blacklist.');
const unsupported=makeContext(false);
const plain=await call(unsupported,'MKP_SEARCH_CACHE_SAVE',{criteria:{query:'step',tags:['ladder']},items:items.slice(0,4)});
assert(plain.ok&&data.bazaar_search_archive_v1.some(entry=>entry.payload.codec==='json'));
// Cap total number of searches. Each has only metadata; no requests for photos.
for(let i=0;i<15;i++){
  await call(cold,'MKP_SEARCH_CACHE_SAVE',{pageUrl:'https://www.facebook.com/marketplace/search/?query=ladder'+i,items:items.slice(0,1)});
}
const list=await call(cold,'MKP_SEARCH_CACHE_LIST');
assert.equal(list.entries.length,12);
assert(list.bytes<=list.limit);
assert(!('payload' in list.entries[0]));
// Expire records on access and clear/remove explicitly.
data.bazaar_search_archive_v1[0].savedAt=now-31*86400000;
assert.equal((await call(cold,'MKP_SEARCH_CACHE_LIST')).entries.length,11);
assert.equal((await call(cold,'MKP_SEARCH_CACHE_REMOVE',{key:data.bazaar_search_archive_v1[0].key})).entries.length,10);
assert.equal((await call(cold,'MKP_SEARCH_CACHE_CLEAR')).entries.length,0);
assert.equal(data.bazaar_search_archive_v1,undefined);
await call(cold,'MKP_SEARCH_CACHE_SAVE',{items});
assert.equal(data.bazaar_search_archive_v1,undefined,'Clear and pause must prevent a different active tab from refilling cache');
console.log('Search archive fixture: gzip/fallback, 600-card restore across restarts, native criteria, dedup, partial-update merge, isolation, retention, limit, remove and clear passed.');
