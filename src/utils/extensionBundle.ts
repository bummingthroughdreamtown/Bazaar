// Zero-dependency generator for the Bazaar Firefox Overlay Extension (.zip)
// Manifest V3 compatible with Firefox 140+ (uses background.scripts event page).
// Runs locally inside facebook.com/marketplace/* with ZERO Facebook API keys.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createStoredZipBytes(
  files: Array<{name: string; content: string}>,
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // method: store
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // method: store
    cv.setUint16(12, 0, true); // mod time
    cv.setUint16(14, 0x5421, true); // mod date
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const parts = [...localParts, ...centralParts, eocd];
  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

function buildIconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0866ff"/>
  <path d="M32 13c-8.28 0-15 6.45-15 14.4 0 10.65 15 23.6 15 23.6s15-12.95 15-23.6C47 19.45 40.28 13 32 13zm0 20.2a5.8 5.8 0 1 1 0-11.6 5.8 5.8 0 0 1 0 11.6z" fill="#ffffff"/>
</svg>
`;
}

function buildManifestJson(): string {
  return JSON.stringify(
    {
      manifest_version: 3,
      name: 'Bazaar for Firefox',
      version: '1.5.1',
      description:
        'Firefox overlay for Facebook Marketplace with approximate drive times, pickup maps, favorite filters and local listing tools.',
      permissions: ['storage', 'activeTab', 'webRequest', 'webRequestBlocking'],
      optional_permissions: ['tabHide'],
      host_permissions: [
        'https://www.facebook.com/*',
        'https://m.facebook.com/*',
        'https://*.fbcdn.net/*',
        'https://nominatim.openstreetmap.org/*',
        'https://router.project-osrm.org/*',
        'https://server.arcgisonline.com/*',
        'https://*.basemaps.cartocdn.com/*',
      ],
      icons: {
        '48': 'icon.svg',
        '96': 'icon.svg',
      },
      browser_specific_settings: {
        gecko: {
          id: '{12eb1a83-55e9-45af-a13c-1f879e6b951c}',
          update_url: 'https://raw.githubusercontent.com/bummingthroughdreamtown/Bazaar/main/updates.json',
          strict_min_version: '140.0',
          data_collection_permissions: {
            required: ['locationInfo', 'searchTerms'],
          },
        },
        gecko_android: {
          strict_min_version: '140.0',
        },
      },
      background: {
        scripts: ['background.js'],
      },
      action: {
        default_title: 'Bazaar',
        default_icon: 'icon.svg',
        default_popup: 'popup.html',
      },
      content_scripts: [
        {
          matches: ['https://www.facebook.com/*', 'https://m.facebook.com/*'],
          js: ['content.js'],
          css: ['overlay.css'],
          run_at: 'document_idle',
        },
        {
          matches: ['https://www.facebook.com/*', 'https://m.facebook.com/*'],
          js: ['navigation.js', 'home-feed.js'],
          css: ['navigation.css', 'home-feed.css'],
          run_at: 'document_idle',
        },
      ],
    },
    null,
    2,
  );
}

function buildCityToolsJs(): string {
  return `// Shared city parser for listing details, city cards, and geocoding.
function normalizePlaceName(value) {
  return String(value||'').normalize('NFD').replace(/\\p{M}/gu,'').toLowerCase().replace(/[.’']/g,'').replace(/[-\\s]+/g,' ').trim()
    .replace(/^st /,'saint ').replace(/^ft /,'fort ').replace(/^mt /,'mount ');
}
function normalizeRankCity(raw) {
  const parts=String(raw||'').trim().split(',').map(p=>p.trim());
  if(parts.length<2||parts.length>3||!/^\\p{L}[\\p{L}\\s.'’-]{0,64}$/u.test(parts[0]))return null;
  const us='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
  const ca='AB BC MB NB NL NS NT NU ON PE QC SK YT'.split(' ');
  const names='Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming'.split('|');
  const caNames='Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon'.split('|');
  const regionText=normalizePlaceName(parts[1]);
  const idx=(codes,regions)=>codes.findIndex((code,i)=>code.toLowerCase()===regionText||normalizePlaceName(regions[i])===regionText);
  const u=idx(us,names),c=idx(ca,caNames);
  const country=u>=0?'US':c>=0?'CA':'';
  if(!country)return null;
  if(parts.length===3&&!((country==='US'&&/^(us|usa|united states(?: of america)?)$/i.test(parts[2]))||(country==='CA'&&/^(ca|canada)$/i.test(parts[2]))))return null;
  const region=country==='US'?us[u]:ca[c],regionName=country==='US'?names[u]:caNames[c];
  return {label:parts[0]+', '+region,city:parts[0],region,regionName,country};
}
`;
}

function buildArchiveIdentityJs(): string {
  return `// Keep URL filters and Bazaar criteria in the archive identity. Ignore only
// known navigation-tracking parameters, not Marketplace radius/price filters.
function isFacebookPageOrigin(origin) {
  return origin==='https://www.facebook.com'||origin==='https://m.facebook.com';
}
function loaderPage(raw) {
  try{
    const url=new URL(raw);
    if(!isFacebookPageOrigin(url.origin)||!/^\\/marketplace(?:\\/|$)/.test(url.pathname)||/^\\/marketplace\\/(?:item|you|create)(?:\\/|$)/.test(url.pathname))return '';
    url.hash='';
    url.pathname=url.pathname.replace(/\\/+$/,'')+'/';
    for(const tracking of ['ref','referral_code','referral_story_type','__tn__','__cft__'])url.searchParams.delete(tracking);
    url.searchParams.sort();
    return url.href.length<=4096?url.href:'';
  }catch(_){return '';}
}
function sameLoaderPage(a,b) {
  const first=loaderPage(a),second=loaderPage(b);
  if(!first||!second)return false;
  const x=new URL(first),y=new URL(second);
  return x.pathname===y.pathname&&x.search===y.search;
}
function visualSearchPage(raw) {
  try{
    const page=loaderPage(raw),url=new URL(page);
    return /^\\/marketplace\\/(?:[^/]+\\/)?search\\/$/.test(url.pathname)&&String(url.searchParams.get('query')||'').trim()?page:'';
  }catch(_){return '';}
}
function searchArchiveIdentity(page,criteria) {
  try {
    const url=new URL(page);
    if(!isFacebookPageOrigin(url.origin)||!/^\\/marketplace(?:\\/|$)/.test(url.pathname)||/^\\/marketplace\\/item(?:\\/|$)/.test(url.pathname))return null;
    url.hash='';
    for(const tracking of ['ref','referral_code','referral_story_type','__tn__','__cft__'])url.searchParams.delete(tracking);
    url.searchParams.sort();
    if(url.href.length>4096)return null;
    const query=String(criteria?.query||'').trim().slice(0,300);
    const tags=Array.from(new Map((Array.isArray(criteria?.tags)?criteria.tags:[]).slice(0,40).map(t=>String(t).trim().slice(0,120)).filter(Boolean).map(t=>[t.toLowerCase(),t])).values());
    if(!query&&!tags.length&&!String(url.searchParams.get('query')||'').trim())return null;
    const key=JSON.stringify([url.href,query.toLowerCase().replace(/\\s+/g,' '),tags.map(t=>t.toLowerCase()).sort()]);
    return {key,page:url.href,query,tags};
  }catch(_){return null;}
}
`;
}

function buildBackgroundJs(): string {
  return `// Bazaar Firefox Background Script
// Performs geocoding (OpenStreetMap Nominatim) and driving route calculation (OSRM)
// outside Facebook's page CSP; services can still be unavailable.

${buildCityToolsJs()}
${buildArchiveIdentityJs()}
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';

const geoCache = new Map();
const routeCache = new Map();
const pendingGeo = new Map();
let geoQueue = Promise.resolve();
let lastGeoRequest = 0;
async function requestGeo(url) {
  const wait = Math.max(0, 1100 - (Date.now() - lastGeoRequest));
  await new Promise((resolve) => setTimeout(resolve, wait));
  lastGeoRequest = Date.now();
  return fetch(url, {signal:AbortSignal.timeout(12000),headers: {Accept: 'application/json', 'Accept-Language': 'en'}});
}
function queuedGeocode(query) {
  const key = String(query || '').trim().toLowerCase();
  if (geoCache.has(key)) return Promise.resolve({ok: true, place: geoCache.get(key)});
  if (pendingGeo.has(key)) return pendingGeo.get(key);
  const task = geoQueue.then(() => geocodeQuery(query));
  geoQueue = task.catch(() => {});
  pendingGeo.set(key, task);
  task.finally(() => pendingGeo.delete(key)).catch(() => {});
  return task;
}

function haversineMiles(lat1, lng1, lat2, lng2) {
  const R = 3958.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const bounded=Math.min(1,Math.max(0,a));
  return R * 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
}

function formatPlace(item) {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180 || (lat===0&&lng===0)) return null;
  const addr = item.address || {};
  const city =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.hamlet ||
    addr.suburb ||
    addr.county ||
    item.name ||
    '';
  const state = addr.state || '';
  const postcode = addr.postcode || '';
  const country = (addr.country_code || '').toUpperCase();
  const label = [city, state].filter(Boolean).join(', ') || item.display_name || 'Location';
  return {
    lat,
    lng,
    name: label,
    city: city || label,
    state,
    postcode,
    countryCode: country,
    displayName: item.display_name || label,
  };
}

function selectVerifiedCity(list,city) {
  const target=normalizePlaceName(city.city);
  const weighted={city:100,town:98,municipality:95,village:80,hamlet:65,locality:55,suburb:40,borough:40,neighbourhood:35,neighborhood:35};
  const candidates=[];
  for(const item of Array.isArray(list)?list:[]){
    const place=formatPlace(item),addr=item.address||{};
    if(!place||place.countryCode!==city.country)continue;
    const state=normalizePlaceName(addr.state||addr.province);
    if(state!==normalizePlaceName(city.regionName)&&state!==city.region.toLowerCase()&&String(addr['ISO3166-2-lvl4']||'').toUpperCase()!==city.country+'-'+city.region)continue;
    const type=String(item.addresstype||item.type||'').toLowerCase();
    const name=normalizePlaceName(item.name||addr[type]||'');
    const matchesSettlement=['city','town','municipality','village','hamlet','locality','suburb','borough','neighbourhood','neighborhood'].filter(k=>normalizePlaceName(addr[k])===target);
    // Do not accept a shop, street, county, or a different Tennessee town
    // merely because its address contains a similarly named place.
    if(type&&!(type in weighted))continue;
    if(name&&name!==target)continue;
    if(name!==target&&!matchesSettlement.length)continue;
    const score=weighted[type]||Math.max(0,...matchesSettlement.map(k=>weighted[k]||0));
    if(!score)continue;
    candidates.push({score,place:{...place,city:city.city,state:city.regionName,name:city.label,verifiedCity:city.label}});
  }
  candidates.sort((a,b)=>b.score-a.score);
  if(!candidates.length)return null;
  const best=candidates[0];
  // Equal-ranking, distant settlements with the same name in the same
  // state are ambiguous. Prefer no estimate over an arbitrarily wrong town.
  if(candidates.some(other=>other!==best&&other.score>=best.score-2&&haversineMiles(best.place.lat,best.place.lng,other.place.lat,other.place.lng)>12))return null;
  return best.place;
}
function selectVerifiedZip(list,zip) {
  for(const item of Array.isArray(list)?list:[]){
    const place=formatPlace(item);
    if(!place||place.countryCode!=='US')continue;
    const postcode=String(place.postcode||'').split('-')[0];
    const type=String(item.addresstype||item.type||'').toLowerCase();
    if((type==='postcode'||!type)&&(postcode===zip||String(item.name||'')===zip))return {...place,postcode:zip};
  }
  return null;
}

async function geocodeQuery(rawQuery) {
  const q = String(rawQuery || '').trim();
  if (q.length < 2) return {ok: false, error: 'Enter a valid ZIP code or city.'};
  const key = q.toLowerCase();
  if (geoCache.has(key)) return {ok: true, place: geoCache.get(key)};

  const isUsZip = /^\\d{5}(?:-\\d{4})?$/.test(q);
  const city=normalizeRankCity(q),zip=isUsZip?q.slice(0,5):'';
  const attempts=[];
  const base=NOMINATIM_URL+'?format=jsonv2&addressdetails=1&limit=8';
  if(city){
    const country=city.country.toLowerCase();
    attempts.push(base+'&countrycodes='+country+'&city='+encodeURIComponent(city.city)+'&state='+encodeURIComponent(city.regionName));
    attempts.push(base+'&countrycodes='+country+'&q='+encodeURIComponent(city.city+', '+city.regionName+', '+(city.country==='US'?'United States':'Canada')));
  }else if(zip){
    attempts.push(base+'&countrycodes=us&postalcode='+zip);
    attempts.push(base+'&countrycodes=us&q='+encodeURIComponent(zip+', United States'));
  }else{
    // Do not silently guess a region after an explicit but unsupported city,
    // state query. Free-text guesses made the old estimates misleading.
    return {ok:false,error:'Enter a five-digit US ZIP or city and state/province (e.g. Spring Hill, TN).'};
  }
  for(const url of attempts){
    try{
      const resp=await requestGeo(url);if(!resp.ok)continue;
      const list=await resp.json();
      const place=city?selectVerifiedCity(list,city):selectVerifiedZip(list,zip);
      if(place){geoCache.set(key,place);return {ok:true,place};}
    }catch(_){}
  }
  return {ok: false, error: 'Could not find that ZIP code or location.'};
}

async function calcDriveRoute(homeLat, homeLng, destLat, destLng) {
  const hLat = Number(homeLat);
  const hLng = Number(homeLng);
  const dLat = Number(destLat);
  const dLng = Number(destLng);
  if (
    !Number.isFinite(hLat) ||
    !Number.isFinite(hLng) ||
    !Number.isFinite(dLat) ||
    !Number.isFinite(dLng) || Math.abs(hLat)>90 || Math.abs(dLat)>90 || Math.abs(hLng)>180 || Math.abs(dLng)>180
  ) {
    return {ok: false, error: 'Invalid coordinates'};
  }

  const straight=haversineMiles(hLat,hLng,dLat,dLng);
  const key = [hLat.toFixed(5), hLng.toFixed(5), dLat.toFixed(5), dLng.toFixed(5)].join(',');
  if (routeCache.has(key)) return {ok: true, route: routeCache.get(key)};

  const url =
    OSRM_URL +
    '/' +
    hLng.toFixed(5) +
    ',' +
    hLat.toFixed(5) +
    ';' +
    dLng.toFixed(5) +
    ',' +
    dLat.toFixed(5) +
    '?overview=false';

  try {
    const resp = await fetch(url, {signal:AbortSignal.timeout(12000),headers: {Accept: 'application/json'}});
    if (resp.ok) {
      const data = await resp.json();
      const first = data && Array.isArray(data.routes) && data.routes[0];
      const waypoints=Array.isArray(data.waypoints)?data.waypoints:[];
      const snappedTooFar=waypoints.length>=2&&[[hLat,hLng],[dLat,dLng]].some(([lat,lng],i)=>{const loc=waypoints[i]?.location;return Array.isArray(loc)&&Number.isFinite(loc[0])&&Number.isFinite(loc[1])&&haversineMiles(lat,lng,loc[1],loc[0])>3;});
      if (first && Number.isFinite(first.duration) && first.duration>=0 && Number.isFinite(first.distance) && first.distance>=0 && first.distance/1609.344+0.25>=straight && !snappedTooFar) {
        const route = {
          minutes: Math.max(1, Math.round(first.duration / 60)),
          miles: Number((first.distance / 1609.344).toFixed(1)),
          approx: false,
        };
        routeCache.set(key, route);
        return {ok: true, route};
      }
    }
  } catch (_e) {
    // Fall back to straight-line estimate
  }

  const estMiles = Number((straight * 1.25).toFixed(1));
  const estMinutes = Math.max(1, Math.round((estMiles / 32) * 60));
  const fallback = {minutes: estMinutes, miles: estMiles, approx: true};
  routeCache.set(key, fallback);
  return {ok: true, route: fallback};
}

// Tag-mode lookups are per city and Home ZIP, never per listing. Requests are
// serialized across tabs, persisted across restarts and limited to visible cities.
const RANK_CITY_PREFIX='bazaar_rank_city_v2:';
const RANK_DISTANCE_PREFIX='bazaar_rank_distance_v2:';
const RANK_CACHE_MS=14*86400000;
const rankPending=new Map();
let rankQueue=Promise.resolve(),lastRankRouteAt=0,lastRankGeoAt=0;
async function readRankCache(key,ttl=RANK_CACHE_MS) {
  try {
    const data=await browser.storage.local.get(key),record=data[key];
    return record&&Date.now()-record.at<ttl?record:null;
  }catch(_){return null;}
}
async function writeRankCache(key,value) {
  try{await browser.storage.local.set({[key]:{...value,at:Date.now()}});}catch(_){}
}
function rankCityDistance(msg) {
  const city=normalizeRankCity(msg.city);
  const hlat=Number(msg.homeLat),hlng=Number(msg.homeLng);
  const plotOnly=msg.plotOnly===true;
  if(!city||(!plotOnly&&(!Number.isFinite(hlat)||!Number.isFinite(hlng)||Math.abs(hlat)>90||Math.abs(hlng)>180)))return Promise.resolve({ok:false,reason:'invalid_city'});
  const cityKey=RANK_CITY_PREFIX+city.label.toLowerCase();
  const routeKey=plotOnly?cityKey: RANK_DISTANCE_PREFIX+hlat.toFixed(5)+','+hlng.toFixed(5)+':'+city.label.toLowerCase();
  const pendingKey=routeKey+(msg.withCoordinates?'|visual':'');
  if(rankPending.has(pendingKey))return rankPending.get(pendingKey);
  // Shared single queue limits provider calls. Only filtered map cities are requested.
  const task=rankQueue.then(async()=>{
    const cached=plotOnly?null:await readRankCache(routeKey);
    if(cached&&Number.isFinite(cached.miles)&&cached.miles>=0&&(!msg.withCoordinates||(Number.isFinite(cached.lat)&&Number.isFinite(cached.lng)&&Number.isFinite(cached.minutes))))return {ok:true,...cached};
    let placeRecord=await readRankCache(cityKey);
    if(placeRecord&&placeRecord.unavailable&&Date.now()-placeRecord.at>=15*60000)placeRecord=null;
    if(!placeRecord){
      const geoDelay=Math.max(0,3000-(Date.now()-lastRankGeoAt));
      if(geoDelay)await new Promise(resolve=>setTimeout(resolve,geoDelay));
      lastRankGeoAt=Date.now();
      const result=await queuedGeocode(city.label);
      const place=result&&result.ok&&result.place;
      if(!place||String(place.verifiedCity||'').toLowerCase()!==city.label.toLowerCase()||!Number.isFinite(place.lat)||!Number.isFinite(place.lng)){
        await writeRankCache(cityKey,{unavailable:true});
        return {ok:false,reason:'unknown_city'};
      }
      placeRecord={lat:place.lat,lng:place.lng};
      await writeRankCache(cityKey,placeRecord);
    }
    if(placeRecord.unavailable||!Number.isFinite(placeRecord.lat)||!Number.isFinite(placeRecord.lng))return {ok:false,reason:'unknown_city'};
    const coordinates={lat:placeRecord.lat,lng:placeRecord.lng};
    if(plotOnly)return {ok:true,...coordinates};
    const delay=Math.max(0,1500-(Date.now()-lastRankRouteAt));
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    lastRankRouteAt=Date.now();
    const result=await calcDriveRoute(hlat,hlng,placeRecord.lat,placeRecord.lng);
    if(!result||!result.ok||!result.route||!Number.isFinite(result.route.miles)||result.route.miles<0)return msg.withCoordinates?{ok:true,...coordinates}:{ok:false,reason:'route_unavailable'};
    // Routes are approximate even with OSRM, because the destination is the city center.
    const record={...coordinates,miles:result.route.miles,minutes:result.route.minutes,approx:Boolean(result.route.approx)};
    await writeRankCache(routeKey,record);
    return {ok:true,...record};
  }).catch(()=>({ok:false,reason:'unavailable'}));
  rankQueue=task;
  rankPending.set(pendingKey,task);
  task.finally(()=>rankPending.delete(pendingKey));
  return task;
}

// Fast cache-only batch: hydrate all city mileages in one storage read before
// the slower geocode/route queue is allowed to run. No provider calls here.
async function readRankMileageBatch(msg) {
  const lat=Number(msg.homeLat),lng=Number(msg.homeLng);
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return {ok:false};
  const home=lat.toFixed(5)+','+lng.toFixed(5);
  const cities=new Map();
  for(const raw of (Array.isArray(msg.cities)?msg.cities:[]).slice(0,1000)){
    const city=normalizeRankCity(raw);if(city)cities.set(city.label.toLowerCase(),city.label);
  }
  const keys=[];
  for(const city of cities.keys())keys.push(RANK_DISTANCE_PREFIX+home+':'+city,RANK_CITY_PREFIX+city);
  try {
    const data=await browser.storage.local.get(keys);
    const now=Date.now(),records=[];
    for(const [key,city] of cities){
      const route=data[RANK_DISTANCE_PREFIX+home+':'+key],place=data[RANK_CITY_PREFIX+key];
      if(route&&Number.isFinite(route.miles)&&route.miles>=0&&Number.isFinite(route.at)&&now-route.at<RANK_CACHE_MS)
        records.push({city,miles:route.miles,at:route.at});
      else if(place&&place.unavailable&&Number.isFinite(place.at)&&now-place.at<15*60000)records.push({city,failed:true,at:place.at});
    }
    return {ok:true,records};
  }catch(_){return {ok:false};}
}

async function readVisualCityCache(msg,sender) {
  if(!archiveSender(sender))return {ok:false};
  const cities=new Map();
  for(const raw of (Array.isArray(msg.cities)?msg.cities:[]).slice(0,1500)){
    const city=normalizeRankCity(raw);if(city)cities.set(city.label.toLowerCase(),city.label);
  }
  const hlat=Number(msg.homeLat),hlng=Number(msg.homeLng);
  const home=msg.plotOnly!==true&&Number.isFinite(hlat)&&Number.isFinite(hlng)&&Math.abs(hlat)<=90&&Math.abs(hlng)<=180?hlat.toFixed(5)+','+hlng.toFixed(5):'';
  const keys=[];
  for(const key of cities.keys()){keys.push(RANK_CITY_PREFIX+key);if(home)keys.push(RANK_DISTANCE_PREFIX+home+':'+key);}
  try{
    const stored=await browser.storage.local.get(keys),records=[],now=Date.now();
    const fresh=record=>record&&Number.isFinite(record.at)&&now-record.at<RANK_CACHE_MS;
    for(const [key,city] of cities){
      const place=stored[RANK_CITY_PREFIX+key],route=home?stored[RANK_DISTANCE_PREFIX+home+':'+key]:null;
      if(fresh(route)&&Number.isFinite(route.lat)&&Number.isFinite(route.lng)&&Number.isFinite(route.minutes)&&Number.isFinite(route.miles)){
        records.push({city,ok:true,lat:route.lat,lng:route.lng,minutes:route.minutes,miles:route.miles,approx:Boolean(route.approx),complete:true});
      }else if(fresh(place)&&Number.isFinite(place.lat)&&Number.isFinite(place.lng)){
        records.push({city,ok:true,lat:place.lat,lng:place.lng,complete:!home});
      }else if(fresh(place)&&place.unavailable&&now-place.at<15*60000)records.push({city,ok:false,complete:true});
    }
    return {ok:true,records};
  }catch(_){return {ok:false};}
}

// Keep feed history privately in extension-session storage. It survives
// document navigations and event-page suspension, but not browser exit.
const RANK_FEED_PREFIX='bazaar_rank_feed_session_v2:';
const RANK_FEED_TTL=2*60*60000;
const rankFeedMemory=new Map(),rankFeedWrites=new Map();
function rankFeedSender(msg,sender) {
  const tab=sender&&sender.tab&&sender.tab.id;
  if(!Number.isInteger(tab)||tab<0||(sender.frameId!==undefined&&sender.frameId!==0))return null;
  try{
    const senderOrigin=new URL(sender.url||sender.tab.url).origin;
    if(!isFacebookPageOrigin(senderOrigin))return null;
    const url=new URL(msg.pageUrl);
    if(url.origin!==senderOrigin)return null;
    if(!isFacebookPageOrigin(url.origin)||!marketplaceFeedUrl(url.href))return null;
    url.hash='';return {tab,page:url.href};
  }catch(_){return null;}
}
async function getRankFeeds(tab) {
  if(rankFeedMemory.has(tab))return rankFeedMemory.get(tab);
  try{
    if(browser.storage.session){
      const key=RANK_FEED_PREFIX+tab,data=await browser.storage.session.get(key);
      const feeds=Array.isArray(data[key])?data[key]:[];
      rankFeedMemory.set(tab,feeds);return feeds;
    }
  }catch(_){}
  return [];
}
async function setRankFeeds(tab,feeds) {
  rankFeedMemory.set(tab,feeds);
  try{if(browser.storage.session)await browser.storage.session.set({[RANK_FEED_PREFIX+tab]:feeds});}catch(_){}
}
function cleanRankFeed(raw,page,maxBytes=850000) {
  if(!raw||!Array.isArray(raw.items))return null;
  const string=(value,max)=>String(value||'').slice(0,max);
  const finite=(value)=>Number.isFinite(value)?value:null;
  const items=[],ids=new Set();
  let bytes=0;
  for(const item of raw.items.slice(0,1500)){
    if(!item||!/^\\d{1,30}$/.test(String(item.id))||ids.has(String(item.id)))continue;
    const id=String(item.id);
    const record={id,url:'https://www.facebook.com/marketplace/item/'+id+'/',title:string(item.title,400),
      price:finite(item.price)||0,originalPrice:finite(item.originalPrice),location:string(item.location,150),age:string(item.age,80),
      postedAt:finite(item.postedAt),ageMs:finite(item.ageMs),shipped:Boolean(item.shipped),sequence:finite(item.sequence)||0,
      image:photoUrl(string(item.image,4096))};
    bytes+=JSON.stringify(record).length;
    if(bytes>maxBytes)break;
    ids.add(id);items.push(record);
  }
  const homeKey=string(raw.homeKey,80),distances=[];
  for(const entry of (Array.isArray(raw.distances)?raw.distances:[]).slice(0,1500)){
    if(!entry||typeof entry.key!=='string'||!entry.key.startsWith(homeKey+':')||!homeKey||entry.key.length>160)continue;
    if(Number.isFinite(entry.miles)&&entry.miles>=0)distances.push({key:entry.key,miles:entry.miles,at:finite(entry.at)||Date.now()});
    else if(entry.failed===true)distances.push({key:entry.key,failed:true,at:finite(entry.at)||Date.now()});
  }
  const scroll=raw.scroll||{};
  return {page,at:Math.min(Date.now(),Number(raw.at)||Date.now()),items,homeKey,distances,freshIds:(Array.isArray(raw.freshIds)?raw.freshIds:[]).filter(id=>ids.has(String(id))).slice(0,1500).map(String),
    scroll:{top:Math.max(0,Math.min(1e8,finite(scroll.top)||0)),anchorId:ids.has(String(scroll.anchorId))?String(scroll.anchorId):'',offset:finite(scroll.offset)||0}};
}
function rankFeedAction(msg,sender) {
  const identity=rankFeedSender(msg,sender);
  if(!identity)return Promise.resolve({ok:false});
  const {tab,page}=identity;
  const previous=rankFeedWrites.get(tab)||Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
    let feeds=(await getRankFeeds(tab)).filter(feed=>feed&&Date.now()-feed.at<RANK_FEED_TTL);
    if(msg.type==='MKP_RANK_FEED_LOAD'){
      return {ok:true,feed:feeds.find(feed=>feed.page===page)||null};
    }
    if(msg.type==='MKP_RANK_FEED_DELETE'){
      await setRankFeeds(tab,feeds.filter(feed=>feed.page!==page));return {ok:true};
    }
    const snapshot=cleanRankFeed(msg.snapshot,page);
    if(!snapshot)return {ok:false};
    const old=feeds.find(feed=>feed.page===page);
    if(old&&old.at>snapshot.at)return {ok:true};
    feeds=[snapshot,...feeds.filter(feed=>feed.page!==page)].slice(0,2);
    await setRankFeeds(tab,feeds);return {ok:true};
  }).catch(()=>({ok:false}));
  rankFeedWrites.set(tab,task);
  task.finally(()=>{if(rankFeedWrites.get(tab)===task)rankFeedWrites.delete(tab);});
  return task;
}
if(typeof browser!=='undefined'&&browser.tabs&&browser.tabs.onRemoved)browser.tabs.onRemoved.addListener(tab=>{
  const pending=rankFeedWrites.get(tab)||Promise.resolve();
  pending.finally(async()=>{
    rankFeedMemory.delete(tab);rankFeedWrites.delete(tab);
    try{if(browser.storage.session)await browser.storage.session.remove(RANK_FEED_PREFIX+tab);}catch(_){}
  }).catch(()=>{});
});

// Unlike the two-hour tab snapshot, these are compact reusable searches.
// Only matching listing metadata and image URLs are stored (no image bytes).
const SEARCH_ARCHIVE_KEY='bazaar_search_archive_v1';
const VISUAL_ARCHIVE_KEY='bazaar_visual_search_archive_v1';
const SEARCH_ARCHIVE_PREF='bazaar_search_archive_enabled_v1';
const SEARCH_ARCHIVE_TTL=30*86400000;
const SEARCH_ARCHIVE_MAX_BYTES=2*1024*1024;
const SEARCH_ARCHIVE_MAX_SEARCHES=12;
const SEARCH_ARCHIVE_MAX_ITEMS=1500;
let searchArchiveQueue=Promise.resolve();
const archiveBytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
function archiveSender(sender) {
  try{return Boolean(sender?.tab&&Number.isInteger(sender.tab.id)&&(sender.frameId===undefined||sender.frameId===0)&&isFacebookPageOrigin(new URL(sender.url||sender.tab.url).origin));}catch(_){return false;}
}
function archiveSummary(entries) {
  return {ok:true,bytes:archiveBytes(entries),limit:SEARCH_ARCHIVE_MAX_BYTES,entries:entries.map(({payload,...entry})=>entry)};
}
async function encodeArchiveRows(rows) {
  const json=JSON.stringify(rows);
  if(typeof CompressionStream==='function'&&typeof TextEncoder==='function'&&typeof Response==='function'&&typeof btoa==='function'){
    try {
      const stream=new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
      const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
      const data=btoa(binary);
      if(data.length<json.length)return {codec:'gzip',data};
    }catch(_){}
  }
  return {codec:'json',data:json};
}
async function decodeArchiveRows(payload) {
  if(!payload||typeof payload.data!=='string')return [];
  try {
    let json=payload.data;
    if(payload.codec==='gzip'){
      const raw=atob(payload.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      json=await new Response(stream).text();
    }
    const rows=JSON.parse(json);
    return Array.isArray(rows)?rows:[];
  }catch(_){return [];}
}
function archiveRow(item) {
  // The numeric listing ID recreates the canonical URL. A tuple avoids
  // repeating object keys; gzip compresses repeated CDN domains and cities.
  return [item.id,item.title,item.price,item.originalPrice,item.location,item.image,item.age,item.postedAt,item.shipped?1:0];
}
function unpackArchiveRows(rows) {
  return rows.slice(0,SEARCH_ARCHIVE_MAX_ITEMS).filter(row=>Array.isArray(row)&&/^\\d{1,30}$/.test(String(row[0]))).map((row,sequence)=>({
    id:String(row[0]),url:'https://www.facebook.com/marketplace/item/'+row[0]+'/',title:String(row[1]||''),price:Number.isFinite(row[2])?row[2]:0,
    originalPrice:Number.isFinite(row[3])?row[3]:null,location:String(row[4]||''),image:photoUrl(row[5]),age:String(row[6]||''),
    postedAt:Number.isFinite(row[7])?row[7]:null,ageMs:Number.isFinite(row[7])?Math.max(0,Date.now()-row[7]):null,shipped:Boolean(row[8]),sequence,
  }));
}
async function searchArchiveAction(msg,sender) {
  if(!archiveSender(sender))return {ok:false};
  const visual=msg.scope==='visual',storageKey=visual?VISUAL_ARCHIVE_KEY:SEARCH_ARCHIVE_KEY;
  // A shared queue prevents two tabs from overwriting each other's archives.
  const task=searchArchiveQueue.catch(()=>{}).then(async()=>{
    const stored=await browser.storage.local.get([storageKey,SEARCH_ARCHIVE_PREF]);
    const previous=Array.isArray(stored[storageKey])?stored[storageKey]:[];
    let entries=previous.filter(entry=>entry&&typeof entry.key==='string'&&Date.now()-entry.savedAt<SEARCH_ARCHIVE_TTL);
    let changed=entries.length!==previous.length;
    const write=async()=>{if(changed)await browser.storage.local.set({[storageKey]:entries});};
    if(msg.type==='MKP_SEARCH_CACHE_LIST'){await write();return archiveSummary(entries);}
    if(msg.type==='MKP_SEARCH_CACHE_CLEAR'){
      if(!visual)await browser.storage.local.set({[SEARCH_ARCHIVE_PREF]:false});
      await browser.storage.local.remove(storageKey);return archiveSummary([]);
    }
    if(msg.type==='MKP_SEARCH_CACHE_REMOVE'){
      entries=entries.filter(entry=>entry.key!==msg.key);changed=true;await write();return archiveSummary(entries);
    }
    const identity=searchArchiveIdentity(msg.pageUrl,visual?{query:'',tags:[]}:msg.criteria);
    if(visual&&!visualSearchPage(msg.pageUrl))return {ok:false};
    if(!identity)return {ok:false};
    if(!visual&&stored[SEARCH_ARCHIVE_PREF]===false)return {ok:true,paused:true,search:null};
    const existing=entries.find(entry=>entry.key===identity.key);
    if(msg.type==='MKP_SEARCH_CACHE_LOAD'){
      if(!existing){await write();return {ok:true,search:null};}
      const rows=await decodeArchiveRows(existing.payload);
      if(!rows.length&&existing.count){entries=entries.filter(entry=>entry.key!==existing.key);changed=true;await write();return {ok:true,search:null};}
      if(Date.now()-existing.lastUsed>60000){existing.lastUsed=Date.now();changed=true;await write();}
      return {ok:true,search:{...identity,savedAt:existing.savedAt,items:unpackArchiveRows(rows),...(visual?{filter:existing.filter||null}:{})}};
    }
    if(visual&&msg.type==='MKP_VISUAL_FILTER_SAVE'){
      if(!existing)return {ok:false};
      const filter=msg.filter||{};
      existing.filter={query:String(filter.query||'').slice(0,300),tags:(Array.isArray(filter.tags)?filter.tags:[]).slice(0,40).map(tag=>String(tag).slice(0,120)),maxPrice:Number.isFinite(filter.maxPrice)&&filter.maxPrice>=0?filter.maxPrice:null};
      changed=true;await write();return {ok:true};
    }
    if(msg.type!=='MKP_SEARCH_CACHE_SAVE')return {ok:false};
    const tokens=identity.query.toLowerCase().split(/\\s+/).filter(Boolean),tags=identity.tags.map(t=>t.toLowerCase());
    const matching=(Array.isArray(msg.items)?msg.items:[]).filter(item=>{const hay=(String(item?.title||'')+' '+String(item?.location||'')).toLowerCase();return tokens.every(token=>hay.includes(token))&&(!tags.length||tags.some(tag=>hay.includes(tag)));});
    const clean=cleanRankFeed({items:matching,at:Date.now()},identity.page,visual?3000000:850000);
    if(!clean||!clean.items.length)return {ok:true,summary:archiveSummary(entries)};
    const prior=existing?await decodeArchiveRows(existing.payload):[];
    const byId=new Map();
    for(const row of prior)if(Array.isArray(row)&&row[0])byId.set(String(row[0]),row);
    // Current scraped data replaces earlier cached metadata for the same ID.
    for(const item of clean.items)byId.set(item.id,archiveRow(item));
    let rows=Array.from(byId.values()).slice(-SEARCH_ARCHIVE_MAX_ITEMS);
    // Do not extend retention merely by reopening unchanged archived results.
    if(existing&&JSON.stringify(prior)===JSON.stringify(rows)){await write();return {ok:true,summary:archiveSummary(entries)};}
    let payload=await encodeArchiveRows(rows);
    const entry={...identity,savedAt:Date.now(),lastUsed:Date.now(),count:rows.length,bytes:0,payload,...(visual&&existing?.filter?{filter:existing.filter}:{})};
    entry.bytes=archiveBytes(payload);
    while(archiveBytes([entry])>SEARCH_ARCHIVE_MAX_BYTES&&rows.length>1){
      rows=rows.slice(Math.ceil(rows.length/5));payload=await encodeArchiveRows(rows);
      entry.payload=payload;entry.count=rows.length;entry.bytes=archiveBytes(payload);
    }
    if(archiveBytes([entry])>SEARCH_ARCHIVE_MAX_BYTES)return {ok:false,reason:'too_large'};
    entries=[entry,...entries.filter(other=>other.key!==identity.key)].sort((a,b)=>b.lastUsed-a.lastUsed).slice(0,SEARCH_ARCHIVE_MAX_SEARCHES);
    while(archiveBytes(entries)>SEARCH_ARCHIVE_MAX_BYTES&&entries.length>1)entries.pop();
    changed=true;await write();return {ok:true,summary:archiveSummary(entries)};
  }).catch(()=>({ok:false,reason:'storage_unavailable'}));
  searchArchiveQueue=task;
  return task;
}

const visualLaunchMemory=new Map(),VISUAL_LAUNCH_PREFIX='bazaar_visual_launch:';
async function visualLaunchAction(msg,sender) {
  if(!archiveSender(sender))return {ok:false};
  const tab=sender.tab.id,key=VISUAL_LAUNCH_PREFIX+tab;
  try{
    const origin=new URL(sender.url||sender.tab.url).origin,page=visualSearchPage(msg.pageUrl);
    if(msg.type==='MKP_VISUAL_LAUNCH'){
      if(!page||new URL(page).origin!==origin)return {ok:false};
      const record={page,target:[500,1000,1500].includes(Number(msg.target))?Number(msg.target):500,at:Date.now()};
      visualLaunchMemory.set(tab,record);
      try{await browser.storage.session?.set({[key]:record});}catch(_){}
      return {ok:true};
    }
    const stored=visualLaunchMemory.get(tab)||(await browser.storage.session?.get(key))?.[key];
    if(!stored||Date.now()-stored.at>120000||!page||!sameLoaderPage(stored.page,page))return {ok:true,launch:null};
    visualLaunchMemory.delete(tab);
    try{await browser.storage.session?.remove(key);}catch(_){}
    return {ok:true,launch:stored};
  }catch(_){return {ok:false};}
}
if(typeof browser!=='undefined'&&browser.tabs?.onRemoved)browser.tabs.onRemoved.addListener(tab=>{
  visualLaunchMemory.delete(tab);
  try{browser.storage.session?.remove(VISUAL_LAUNCH_PREFIX+tab).catch(()=>{});}catch(_){}
});

// A Saved marker is only an observed Facebook Marketplace listing ID.
// This index is independent of mileage and compressed search metadata.
const SAVED_INDEX_KEY='bazaar_saved_item_index_v1';
const SAVED_INDEX_MAX=10000;
let savedIndexQueue=Promise.resolve();
function updateSavedIndex(msg,sender) {
  if(!archiveSender(sender))return Promise.resolve({ok:false});
  try{if(!/^\\/(?:marketplace|saved)(?:\\/|$)/.test(new URL(sender.url||sender.tab.url).pathname))return Promise.resolve({ok:false});}catch(_){return Promise.resolve({ok:false});}
  const changes=Array.isArray(msg.changes)?msg.changes.slice(0,SAVED_INDEX_MAX):[];
  const task=savedIndexQueue.catch(()=>{}).then(async()=>{
    const data=await browser.storage.local.get(SAVED_INDEX_KEY);
    const raw=data[SAVED_INDEX_KEY]||{};
    const index=Object.fromEntries(Object.entries(raw).filter(([id,time])=>/^\\d{1,30}$/.test(id)&&Number.isFinite(time)));
    const now=Date.now();
    let changed=false;
    for(const entry of changes){
      const id=String(entry?.id||'');
      if(!/^\\d{1,30}$/.test(id)||typeof entry.saved!=='boolean')continue;
      if(entry.saved){
        if(!Object.prototype.hasOwnProperty.call(index,id)||now-index[id]>86400000){index[id]=now;changed=true;}
      }else if(Object.prototype.hasOwnProperty.call(index,id)){delete index[id];changed=true;}
    }
    const ids=Object.keys(index);
    if(ids.length>SAVED_INDEX_MAX){
      ids.sort((a,b)=>index[b]-index[a]);
      for(const id of ids.slice(SAVED_INDEX_MAX))delete index[id];
      changed=true;
    }
    if(changed)await browser.storage.local.set({[SAVED_INDEX_KEY]:index});
    return {ok:true};
  }).catch(()=>({ok:false}));
  savedIndexQueue=task;
  return task;
}

// Store only the ID and timestamp of an opened, verified shipping-only item.
const SHIP_ONLY_KEY='bazaar_ship_only_v1';
let shipOnlyQueue=Promise.resolve();
function updateShipOnly(msg,sender) {
  const id=String(msg.id||'');
  if(!archiveSender(sender)||!/^\\d{1,30}$/.test(id)||typeof msg.shipOnly!=='boolean')return Promise.resolve({ok:false});
  try{
    const page=new URL(msg.pageUrl),origin=new URL(sender.url||sender.tab.url).origin;
    if(page.origin!==origin||!new RegExp('^/marketplace/item/'+id+'(?:/|$)').test(page.pathname))return Promise.resolve({ok:false});
  }catch(_){return Promise.resolve({ok:false});}
  const task=shipOnlyQueue.catch(()=>{}).then(async()=>{
    const data=await browser.storage.local.get(SHIP_ONLY_KEY);
    const index=Object.fromEntries(Object.entries(data[SHIP_ONLY_KEY]||{}).filter(([key,at])=>/^\\d{1,30}$/.test(key)&&Number.isFinite(at)&&Date.now()-at<90*86400000));
    if(msg.shipOnly)index[id]=Date.now();else delete index[id];
    for(const key of Object.keys(index).sort((a,b)=>index[b]-index[a]).slice(10000))delete index[key];
    await browser.storage.local.set({[SHIP_ONLY_KEY]:index});return {ok:true,index};
  }).catch(()=>({ok:false}));
  shipOnlyQueue=task;return task;
}

// Refresh cached metadata after an observed Facebook Hide, not a blacklist.
async function evictNativeHidden(msg,sender) {
  const identity=rankFeedSender(msg,sender),id=String(msg.id||'');
  if(!identity||!/^\\d{1,30}$/.test(id))return {ok:false};
  const tab=identity.tab,previous=rankFeedWrites.get(tab)||Promise.resolve();
  const sessionTask=previous.catch(()=>{}).then(async()=>{
    const feeds=await getRankFeeds(tab);
    await setRankFeeds(tab,feeds.map(feed=>({...feed,items:feed.items.filter(item=>item.id!==id),freshIds:(feed.freshIds||[]).filter(value=>value!==id),
      scroll:feed.scroll?.anchorId===id?{...feed.scroll,anchorId:''}:feed.scroll})));
  });
  rankFeedWrites.set(tab,sessionTask);
  sessionTask.finally(()=>{if(rankFeedWrites.get(tab)===sessionTask)rankFeedWrites.delete(tab);}).catch(()=>{});
  const archiveTask=searchArchiveQueue.catch(()=>{}).then(async()=>{
    const stored=await browser.storage.local.get([SEARCH_ARCHIVE_KEY,VISUAL_ARCHIVE_KEY]);
    for(const storageKey of [SEARCH_ARCHIVE_KEY,VISUAL_ARCHIVE_KEY]){
    const entries=Array.isArray(stored[storageKey])?stored[storageKey]:[];
    const next=[];let changed=false;
    for(const entry of entries){
      const rows=await decodeArchiveRows(entry.payload),kept=rows.filter(row=>String(row[0])!==id);
      if(kept.length===rows.length){next.push(entry);continue;}
      changed=true;
      if(kept.length){const payload=await encodeArchiveRows(kept);next.push({...entry,count:kept.length,payload,bytes:archiveBytes(payload)});}
    }
    if(changed)await browser.storage.local.set({[storageKey]:next});
    }
  });
  searchArchiveQueue=archiveTask;
  try{await Promise.all([sessionTask,archiveTask]);return {ok:true};}catch(_){return {ok:false};}
}

const CARTO_KEY_STORAGE = 'bazaar_carto_api_key';
async function getMapTile(msg) {
  const z = Number(msg.z), x = Number(msg.x), y = Number(msg.y);
  if (![z,x,y].every(Number.isInteger) || z < 2 || z > 16 || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return {ok:false,reason:'invalid_tile'};
  const path = z + '/' + x + '/' + y + '.png';
  const isSatellite = msg.style === 'satellite';
  try {
    let url;
    if (isSatellite) {
      url = new URL('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x);
    } else {
      const data = await browser.storage.local.get(CARTO_KEY_STORAGE);
      const key = typeof data[CARTO_KEY_STORAGE] === 'string' ? data[CARTO_KEY_STORAGE].trim() : '';
      if (!key) return {ok:false,reason:'carto_key_required'};
      const layer = msg.style === 'light' ? 'light_all' : 'rastertiles/voyager';
      const subdomain = ['a','b','c','d'][(x+y)%4];
      url = new URL('https://' + subdomain + '.basemaps.cartocdn.com/' + layer + '/' + path);
      url.searchParams.set('key', key);
    }
    // Only the background page receives the key or authenticated URL.
    // Do not send credentials or provider response text back into Facebook.
    const response = await fetch(url.toString(), {
      credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
      signal: AbortSignal.timeout(12000), headers:{Accept:'image/png,image/*;q=0.9'},
    });
    if (!response.ok) {
      if (!isSatellite && [401,403].includes(response.status)) return {ok:false,reason:'carto_key_rejected'};
      if (response.status === 429) return {ok:false,reason:'tile_rate_limited'};
      return {ok:false,reason:'tile_unavailable'};
    }
    if (!/^image\\//.test(response.headers.get('content-type') || '')) return {ok:false,reason:'tile_unavailable'};
    const blob = await response.blob();
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return {ok:true, data};
  } catch (_) { return {ok:false,reason:'tile_unavailable'}; }
}

async function calculateAndRememberDrive(msg) {
  const result = await calcDriveRoute(msg.homeLat, msg.homeLng, msg.destLat, msg.destLng);
  const id = String(msg.listingId || '');
  const lat = Number(msg.homeLat), lng = Number(msg.homeLng);
  if (result.ok && result.route && Number.isFinite(result.route.miles) && result.route.miles >= 0 &&
      /^\\d{1,30}$/.test(id) && Number.isFinite(lat) && Number.isFinite(lng) &&
      Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    try {
      await browser.storage.local.set({['bazaar_saved_drive_v2:'+id]:{
        homeKey:lat.toFixed(5)+','+lng.toFixed(5),
        miles:result.route.miles, minutes:Number.isFinite(result.route.minutes)&&result.route.minutes>=0?Math.round(result.route.minutes):null,
        approx:Boolean(msg.approximateDestination||result.route.approx), calculatedAt:Date.now(),
      }});
    } catch (_) { /* Keep route results usable even if local storage fails. */ }
  }
  return result;
}

// Firefox-only image gate. Hold unknown photo requests briefly, then fail open.
// The content script classifies listing photos from DOM text, not Facebook APIs.
const imageGates = new Map();
const IMAGE_GATE_WAIT_MS = 450;
const IMAGE_GATE_TTL_MS = 25000;
function marketplaceFeedUrl(raw) {
  try {
    const url = new URL(raw);
    return isFacebookPageOrigin(url.origin) &&
      /^\\/marketplace(?:\\/|$)/.test(url.pathname) &&
      !/^\\/marketplace\\/item(?:\\/|$)/.test(url.pathname);
  } catch (_) { return false; }
}
function photoUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && /(?:^|\\.)fbcdn\\.net$/i.test(url.hostname) ? url.href : '';
  } catch (_) { return ''; }
}
function gateVerdict(gate, url) {
  if (gate.allow.has(url)) return {};
  if (gate.block.has(url)) return {cancel:true};
  return null;
}
function releaseGate(gate) {
  if (!gate) return;
  for (const entry of gate.pending) {
    clearTimeout(entry.timer);
    entry.resolve({});
  }
  gate.pending.clear();
}
function configureImageGate(msg, sender) {
  const id = sender && sender.tab && sender.tab.id;
  if (!Number.isInteger(id) || (sender.frameId !== undefined && sender.frameId !== 0)) return {ok:false};
  try {
    if (!isFacebookPageOrigin(new URL(sender.url || sender.tab.url).origin)) return {ok:false};
  } catch (_) { return {ok:false}; }
  if (!msg.enabled || !marketplaceFeedUrl(msg.pageUrl)) {
    releaseGate(imageGates.get(id));
    imageGates.delete(id);
    return {ok:true};
  }
  let gate = imageGates.get(id);
  if (!gate) { gate={allow:new Set(),block:new Set(),pending:new Set(),at:0};imageGates.set(id,gate); }
  const clean = (value) => new Set((Array.isArray(value)?value:[]).slice(0,2000).map(photoUrl).filter(Boolean));
  gate.allow = clean(msg.allow);
  gate.block = clean(msg.block);
  gate.at = Date.now();
  for (const entry of Array.from(gate.pending)) {
    const verdict = gateVerdict(gate,entry.url);
    if (verdict === null) continue;
    clearTimeout(entry.timer);gate.pending.delete(entry);entry.resolve(verdict);
  }
  return {ok:true};
}
function gatePhotoRequest(details) {
  if (details.type !== 'image' || details.frameId !== 0 || !marketplaceFeedUrl(details.documentUrl || details.originUrl || '')) return {};
  if(loaderRecord?.worker===details.tabId&&loaderRecord.hidden===true&&loaderRecord.blockPhotos!==false&&sameLoaderPage(details.documentUrl||details.originUrl,loaderRecord.page)&&photoUrl(details.url))return {cancel:true};
  const gate = imageGates.get(details.tabId);
  if (!gate || Date.now()-gate.at>IMAGE_GATE_TTL_MS) return {};
  const url = photoUrl(details.url);
  if (!url) return {};
  const verdict=gateVerdict(gate,url);
  if (verdict!==null) return verdict;
  if (gate.pending.size>=128) return {};
  // Unknown images might be avatars or page chrome: never cancel them blindly.
  return new Promise(resolve=>{
    const entry={url,resolve,timer:null};
    entry.timer=setTimeout(()=>{gate.pending.delete(entry);resolve({});},IMAGE_GATE_WAIT_MS);
    gate.pending.add(entry);
  });
}
if (typeof browser !== 'undefined' && browser.webRequest && browser.webRequest.onBeforeRequest) {
  browser.webRequest.onBeforeRequest.addListener(gatePhotoRequest,{
    urls:['https://*.fbcdn.net/*'],types:['image'],
  },['blocking']);
  if (browser.tabs && browser.tabs.onRemoved) browser.tabs.onRemoved.addListener(id=>{
    releaseGate(imageGates.get(id));imageGates.delete(id);
  });
}

// One reusable, hidden Marketplace helper tab (desktop Firefox). It loads the normal Facebook
// UI, never a private endpoint. Persist only tab IDs/page in session storage.
const LOADER_SESSION_KEY='bazaar_marketplace_loader_v1';
let loaderRecord=null,loaderInit=null,loaderQueue=Promise.resolve(),loaderWrite=Promise.resolve();
const loaderEpoch=new Map();
const loaderDelay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const loaderPermission={permissions:['tabHide']};
async function hiddenLoaderStatus(){
  try{
    if(!browser.permissions?.contains)return 'helper_hide_unsupported';
    if(browser.runtime?.getPlatformInfo&&(await browser.runtime.getPlatformInfo()).os==='android')return 'helper_hide_unsupported';
    if(!await browser.permissions.contains(loaderPermission))return 'helper_hide_permission';
    return typeof browser.tabs?.hide==='function'?'':'helper_hide_unsupported';
  }catch(_){return 'helper_hide_unsupported';}
}
// A get() rejection alone does not mean a tab was closed. Retry, then
// corroborate absence with the tab list before replacing a registered ID.
async function readHelperTab(id){
  for(let i=0;i<3;i++){
    try{const tab=await browser.tabs.get(id);if(tab?.id===id)return {tab};}catch(_){}
    if(i<2)await loaderDelay(150);
  }
  try{
    const tabs=await browser.tabs.query({});
    const tab=tabs.find(t=>t.id===id);
    return tab?{tab}:{missing:true};
  }catch(_){return {unavailable:true};}
}
async function hideHelper(record){
  const first=await readHelperTab(record.worker);
  if(!first.tab||first.tab.active||loaderRecord!==record)return false;
  try{
    if(first.tab.hidden!==true){
      if(record.hidden===true)return false; // a manually shown helper is no longer ours
      await browser.tabs.hide(record.worker);
    }
    const current=await readHelperTab(record.worker);
    if(!current.tab||current.tab.active||current.tab.hidden!==true||loaderRecord!==record)return false;
    record.hidden=true;await persistLoader(record);return true;
  }catch(_){return false;}
}
async function initLoader() {
  if(loaderInit)return loaderInit;
  loaderInit=(async()=>{
    try{
      const stored=await browser.storage.session?.get(LOADER_SESSION_KEY);
      const item=stored?.[LOADER_SESSION_KEY];
      if(Number.isInteger(item?.owner)&&Number.isInteger(item?.worker)&&loaderPage(item?.page)===item.page){
        // Keep validated session registration while Firefox is waking up;
        // the next load rechecks the actual tab instead of assuming closure.
        loaderRecord=item;
      }
    }catch(_){}
    return loaderRecord;
  })();
  return loaderInit;
}
async function persistLoader(record) {
  loaderRecord=record;
  const write=loaderWrite.catch(()=>{}).then(async()=>{
    try{
      if(browser.storage.session){
        if(record)await browser.storage.session.set({[LOADER_SESSION_KEY]:record});
        else await browser.storage.session.remove(LOADER_SESSION_KEY);
      }
    }catch(_){}
  });
  loaderWrite=write;await write;
}
async function releaseLoader(record,close=true) {
  if(!record||loaderRecord!==record)return true;
  const found=await readHelperTab(record.worker);
  if(loaderRecord!==record)return true;
  if(found.missing){await persistLoader(null);return true;}
  const worker=found.tab;
  if(!worker){
    // Do not unregister an unidentified helper and create a duplicate.
    if(close)return false;
    await persistLoader(null);return true;
  }
  try {
    // A manually unhidden or activated helper belongs to the user now.
    // A newly created unused blank is safe to remove if hiding failed.
    const ownedBlank=!record.hidden&&worker.url==='about:blank';
    const ownedHidden=worker.hidden===true&&(!worker.url||worker.url==='about:blank'||isFacebookPageOrigin(new URL(worker.url).origin));
    if(close&&!worker.active&&(ownedBlank||ownedHidden)){
      // Keep registration until removal succeeds or onRemoved confirms it.
      await browser.tabs.remove(record.worker);
      if(loaderRecord===record)await persistLoader(null);
    }else{
      await persistLoader(null);
      await loaderTabMessage(record.worker,{type:'MKP_LOADER_RELEASE_WORKER'});
    }
    return true;
  }catch(_){return loaderRecord!==record;}
}
// Validate the requested search against the *current* top-frame content
// script, not a MessageSender URL captured before Facebook's SPA navigation.
async function loaderTabMessage(id,msg,timeoutMs=4000) {
  let timer;
  try{
    return await Promise.race([
      browser.tabs.sendMessage(id,msg,{frameId:0}),
      new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,reason:'message_timeout'}),timeoutMs);}),
    ]);
  }catch(_){return {ok:false,reason:'no_receiver'};}
  finally{clearTimeout(timer);}
}
async function verifyLoaderOwner(info) {
  try{
    const owner=await browser.tabs.get(info.owner);
    if(sameLoaderPage(owner.url,info.page))return true;
    // Firefox may omit Tab.url when permission/context changes, or report
    // the old document URL during history navigation. Ask the live script.
    const response=await loaderTabMessage(info.owner,{type:'MKP_LOADER_OWNER_CHECK'});
    return response?.ok===true&&sameLoaderPage(response.pageUrl,info.page);
  }catch(_){return false;}
}
async function loaderRole(sender,msg={}) {
  await initLoader();
  const tab=sender?.tab;
  const current=msg.pageUrl||tab?.url||sender.url;
  let trusted=false;
  try{trusted=isFacebookPageOrigin(new URL(sender.url||tab.url||current).origin);}catch(_){}
  return {ok:true,worker:Boolean(trusted&&tab&&(sender.frameId===undefined||sender.frameId===0)&&!tab.active&&loaderRecord?.worker===tab.id&&loaderRecord.hidden===true&&tab.hidden!==false&&sameLoaderPage(current,loaderRecord.page))};
}
function loaderOwner(msg,sender) {
  const tab=sender?.tab;
  if(!Number.isInteger(tab?.id)||(sender.frameId!==undefined&&sender.frameId!==0))return null;
  const page=loaderPage(msg.pageUrl);
  try{
    const actual=new URL(sender.url||tab.url);
    if(!page||!isFacebookPageOrigin(actual.origin))return null;
    const launch=new URL(msg.pageUrl);launch.hash='';
    return {owner:tab.id,page,launchUrl:launch.href,windowId:tab.windowId};
  }catch(_){return null;}
}
async function requestLoaderNativeHide(msg,sender) {
  const info=loaderOwner(msg,sender),id=String(msg.id||'');
  if(!info||!/^\\d{1,30}$/.test(id))return {ok:false,requested:false};
  await initLoader();
  const record=loaderRecord;
  if(!record||record.owner!==info.owner||!sameLoaderPage(record.page,info.page)||!await verifyLoaderOwner(info))return {ok:false,requested:false};
  const {tab}=await readHelperTab(record.worker);
  if(loaderRecord!==record||!tab||tab.active||tab.hidden!==true||tab.discarded||!sameLoaderPage(tab.url,record.page))return {ok:false,requested:false};
  const reply=await loaderTabMessage(record.worker,{type:'MKP_LOADER_NATIVE_HIDE_WORKER',id,pageUrl:record.page},5000);
  // No retry after a request may have reached Facebook.
  return {...reply,requested:reply?.requested===true||reply?.reason==='message_timeout'};
}
function loaderRedirectReason(url) {
  try {
    const path=new URL(url).pathname;
    return /^\\/((?:login|checkpoint|recover|consent|two_factor)(?:\\/|\\.php|$))/.test(path)?'facebook_signin':'different_search';
  }catch(_){return 'different_search';}
}
function requestLoaderStep(msg,sender) {
  const info=loaderOwner(msg,sender);
  if(!info)return Promise.resolve({ok:false,reason:'invalid_page'});
  const visual=msg.visual===true;
  const epoch=loaderEpoch.get(info.owner)||0;
  const requested=()=>epoch===(loaderEpoch.get(info.owner)||0);
  const task=loaderQueue.catch(()=>{}).then(async()=>{
    await initLoader();
    if(!requested())return {ok:false,reason:'cancelled'};
    if(loaderRecord?.worker===info.owner){
      if(sender.tab?.active===true||sender.tab?.hidden===false)await releaseLoader(loaderRecord,false);
      else return {ok:false,reason:'worker'};
    }
    if(!browser.tabs?.create||!browser.tabs?.sendMessage)return {ok:false,reason:'tabs_unavailable'};
    let stage='owner_check';
    try{
      if(!await verifyLoaderOwner(info))return {ok:false,reason:'owner_search_changed'};
      const permissionIssue=await hiddenLoaderStatus();
      if(permissionIssue)return {ok:false,reason:permissionIssue};
      if(loaderRecord&&(loaderRecord.owner!==info.owner||!sameLoaderPage(loaderRecord.page,info.page)))
        if(!await releaseLoader(loaderRecord))return {ok:false,reason:'helper_check_failed'};
      if(loaderRecord){
        const existing=loaderRecord;
        const found=await readHelperTab(existing.worker);
        if(!requested())return {ok:false,reason:'cancelled'};
        if(loaderRecord!==existing){
          if(!found.missing||loaderRecord)return {ok:false,reason:'helper_released'};
        }else if(found.missing)await persistLoader(null);
        else if(!found.tab)return {ok:false,reason:'helper_check_failed'};
        else if(found.tab.active||found.tab.hidden===false&&existing.hidden)await releaseLoader(existing,false);
        else if(found.tab.url&&found.tab.url!=='about:blank'&&!sameLoaderPage(found.tab.url,info.page)&&found.tab.status==='complete'){
          if(!await releaseLoader(existing))return {ok:false,reason:'helper_check_failed'};
        }else if(!await hideHelper(existing))return {ok:false,reason:'helper_hide_failed'};
      }
      async function navigateHiddenHelper(record){
        stage='tab_navigation_failed';
        for(let attempt=0;attempt<2;attempt++){
          if(!requested()||loaderRecord!==record)return 'cancelled';
          const current=await readHelperTab(record.worker);
          if(!current.tab||current.tab.active||current.tab.hidden!==true)return 'helper_released';
          try{await browser.tabs.update(record.worker,{url:record.launchUrl||record.page});return '';}catch(_){}
        }
        return 'tab_navigation_failed';
      }
      async function createHiddenHelper(){
        if(!requested()||!await verifyLoaderOwner(info))return {reason:'cancelled'};
        const issue=await hiddenLoaderStatus();
        if(issue)return {reason:issue};
        stage='tab_create_failed';
        const options={url:'about:blank',active:false};
        if(Number.isInteger(info.windowId)&&info.windowId>=0)options.windowId=info.windowId;
        let tab;
        try{tab=await browser.tabs.create(options);}catch(error){
          if(!('windowId' in options))throw error;
          delete options.windowId;tab=await browser.tabs.create(options);
        }
        if(tab.active){
          // Firefox unexpectedly focused the new blank: don't navigate it.
          return {reason:'helper_active'};
        }
        const record={owner:info.owner,worker:tab.id,page:info.page,launchUrl:info.launchUrl,blockPhotos:true,hidden:false};
        await persistLoader(record);
        stage='helper_hide_failed';
        if(!requested()){await releaseLoader(record);return {reason:'cancelled'};}
        if(!await hideHelper(record)){await releaseLoader(record);return {reason:'helper_hide_failed'};}
        if(!requested()||!await verifyLoaderOwner(info)){await releaseLoader(record);return {reason:'cancelled'};}
        // Navigate only after Firefox confirms the blank helper is hidden.
        const reason=await navigateHiddenHelper(record);
        if(reason){await releaseLoader(record);return {reason};}
        return {record};
      }
      if(!loaderRecord){
        const result=await createHiddenHelper();
        if(!result.record)return {ok:false,reason:result.reason};
      }
      let record=loaderRecord;
      let recreated=false,revived=0;
      const started=Date.now();
      let lastReason='helper_start_timeout',reloaded=false;
      // Heavy Facebook documents and mobile deferred tabs take longer than six
      // seconds. Poll a bounded time and keep a slow helper for the next click.
      for(let attempt=0;attempt<75&&Date.now()-started<45000;attempt++){
        if(!requested())return {ok:false,reason:'cancelled'};
        if(!record)return {ok:false,reason:'helper_released'};
        stage='helper_check_failed';
        const found=await readHelperTab(record.worker);
        if(!requested())return {ok:false,reason:'cancelled'};
        if(found.missing&&(!loaderRecord||loaderRecord===record)&&!recreated){
          if(loaderRecord===record)await persistLoader(null);
          recreated=true;
          const result=await createHiddenHelper();
          if(!result.record)return {ok:false,reason:result.reason};
          record=result.record;revived=0;continue;
        }
        if(found.missing){
          if(loaderRecord===record)await persistLoader(null);
          return {ok:false,reason:'helper_closed'};
        }
        if(loaderRecord!==record)return {ok:false,reason:'helper_released'};
        const current=found.tab;
        if(!current)return {ok:false,reason:'helper_check_failed'};
        if(current.active){await releaseLoader(record,false);return {ok:false,reason:'helper_active'};}
        if(current.hidden!==true){await releaseLoader(record,false);return {ok:false,reason:'helper_released'};}
        if(current.discarded===true){
          if(revived===0){
            revived=1;
            // Request a restore without focusing or unhiding the helper.
            await navigateHiddenHelper(record);
          }else if(++revived>4){
            // A genuinely suspended tab can be replaced once; never keep
            // opening duplicates if Firefox is unable to restore it.
            if(recreated||!await releaseLoader(record))return {ok:false,reason:'helper_discarded'};
            recreated=true;
            const result=await createHiddenHelper();
            if(!result.record)return {ok:false,reason:result.reason};
            record=result.record;revived=0;
          }
          await loaderDelay(600);continue;
        }
        revived=0;
        if(current.url==='about:blank'&&current.status==='complete'){
          const reason=await navigateHiddenHelper(record);
          if(reason)return {ok:false,reason};
          await loaderDelay(600);continue;
        }
        if(current.url&&current.url!=='about:blank'&&!sameLoaderPage(current.url,record.page)){
          if(current.status==='complete'&&Date.now()-started>2500){
            const reason=loaderRedirectReason(current.url);await releaseLoader(record);return {ok:false,reason};
          }
        }else if(current.url!=='about:blank'||current.status==='complete'){
          stage='helper_connection';
          const reply=await loaderTabMessage(record.worker,{type:'MKP_LOADER_STEP_WORKER',pageUrl:record.page,visual},visual?32000:24000);
          if(!requested())return {ok:false,reason:'cancelled'};
          if(loaderRecord!==record){
            // A real closure while waiting for a reply can be repaired in the
            // next poll. Activation/unhiding instead ends this load safely.
            continue;
          }
          if(reply?.ok){
            // On some Facebook layouts blocked images prevent initial card
            // rendering. Retry once with normal photos, not a private API.
            // A partially hydrated visual feed can stall with just 1–2 cards,
            // even though noCards is false. Allow native thumbnails on one
            // early recovery reload after two empty replies. Don't restart a
            // mature collection and lose its native scroll position.
            record.visualStalls=visual&&!reply.observed?(record.visualStalls||0)+1:0;
            const earlyVisualStall=visual&&record.visualStalls>=2&&Number(msg.collected)<50;
            if(reply.observed===0&&(reply.noCards===true||earlyVisualStall)&&record.blockPhotos!==false&&!reloaded){
              reloaded=true;record.visualStalls=0;record.blockPhotos=false;await persistLoader(record);
              try{if(browser.tabs.reload)await browser.tabs.reload(record.worker);else await browser.tabs.update(record.worker,{url:record.launchUrl||record.page});}catch(_){}
              continue;
            }
            const clean=cleanRankFeed({items:reply.items,at:Date.now()},record.page);
            return {ok:true,items:clean?.items||[],observed:Math.max(0,Math.min(1500,Number(reply.observed)||0)),exhausted:Boolean(reply.exhausted),noCards:Boolean(reply.noCards)};
          }
          const reason=reply?.reason||'no_receiver';
          if(reason==='helper_active'){await releaseLoader(record,false);return {ok:false,reason};}
          if(reason==='search_changed'){await releaseLoader(record);return {ok:false,reason:'different_search'};}
          if(reason==='wrong_role'&&!reloaded){
            reloaded=true;
            try{if(browser.tabs.reload)await browser.tabs.reload(record.worker);else await browser.tabs.update(record.worker,{url:record.launchUrl||record.page});}catch(_){}
          }else if(reason==='worker_error')return {ok:false,reason};
          else if(reason==='message_timeout')return {ok:false,reason:'helper_paused'};
          else if(reason==='helper_visibility_pending')lastReason='helper_paused';
          else if(reason==='wrong_role')lastReason='helper_role_failed';
        }
        await loaderDelay(600);
      }
      return {ok:false,reason:lastReason};
    }catch(_){
      if(loaderRecord?.owner===info.owner&&['tab_create_failed','tab_navigation_failed','helper_hide_failed'].includes(stage))await releaseLoader(loaderRecord);
      return {ok:false,reason:stage};
    }
  });
  loaderQueue=task;
  return task;
}
async function requestLoaderRelease(sender) {
  await initLoader();
  try{if((sender.frameId!==undefined&&sender.frameId!==0)||!Number.isInteger(sender.tab?.id)||!isFacebookPageOrigin(new URL(sender.url||sender.tab.url).origin))return {ok:false};}catch(_){return {ok:false};}
  loaderEpoch.set(sender.tab.id,(loaderEpoch.get(sender.tab.id)||0)+1);
  if(loaderRecord?.owner===sender.tab.id)await releaseLoader(loaderRecord);
  return {ok:true};
}
if(typeof browser!=='undefined'&&browser.tabs){
  browser.tabs.onRemoved?.addListener(async id=>{
    await initLoader();
    loaderEpoch.set(id,(loaderEpoch.get(id)||0)+1);
    if(loaderRecord?.worker===id)await persistLoader(null);
    else if(loaderRecord?.owner===id)await releaseLoader(loaderRecord);
  });
  browser.tabs.onActivated?.addListener(async ({tabId})=>{
    await initLoader();
    const record=loaderRecord;
    if(record?.worker===tabId){
      const {tab}=await readHelperTab(tabId);
      if(tab&&(tab.active||tab.hidden===false))await releaseLoader(record,false);
    }
  });
  browser.tabs.onUpdated?.addListener(async (id,change)=>{
    if(!change.url&&change.hidden!==false)return;
    await initLoader();
    const record=loaderRecord;
    if(!record)return;
    if(record.worker===id&&record.hidden&&change.hidden===false){
      const {tab}=await readHelperTab(id);
      if(tab&&tab.hidden===false)await releaseLoader(record,false);
      return;
    }
    if(record.owner!==id||!change.url)return;
    // Keep the helper through listing detail/back, but not unrelated searches.
    try{
      const url=new URL(change.url);
      if(sameLoaderPage(url.href,record.page)||(isFacebookPageOrigin(url.origin)&&/^\\/marketplace\\/item(?:\\/|$)/.test(url.pathname)))return;
    }catch(_){}
    loaderEpoch.set(id,(loaderEpoch.get(id)||0)+1);
    await releaseLoader(record);
  });
}

if(typeof browser!=='undefined'&&browser.permissions?.onRemoved){
  browser.permissions.onRemoved.addListener(async change=>{
    if(!change.permissions?.includes('tabHide'))return;
    await initLoader();
    if(loaderRecord){loaderEpoch.set(loaderRecord.owner,(loaderEpoch.get(loaderRecord.owner)||0)+1);await releaseLoader(loaderRecord);}
  });
}
const runtimeApi = typeof browser !== 'undefined' && browser.runtime ? browser.runtime : chrome.runtime;
runtimeApi.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if(msg.type==='MKP_LOADER_ROLE'){loaderRole(_sender,msg).then(sendResponse);return true;}
  if(msg.type==='MKP_LOAD_MORE_STEP'){requestLoaderStep(msg,_sender).then(sendResponse);return true;}
  if(msg.type==='MKP_LOADER_RELEASE'){requestLoaderRelease(_sender).then(sendResponse);return true;}
  if(msg.type==='MKP_LOADER_NATIVE_HIDE'){requestLoaderNativeHide(msg,_sender).catch(()=>({ok:false,requested:false})).then(sendResponse);return true;}
  if (msg.type === 'MKP_IMAGE_FILTER_STATE') {
    sendResponse(configureImageGate(msg,_sender));
    return false;
  }

  if(msg.type==='MKP_VISUAL_CITY_CACHE'){readVisualCityCache(msg,_sender).then(sendResponse);return true;}
  if (msg.type === 'MKP_RANK_CACHE_READ') {
    readRankMileageBatch(msg).then(sendResponse);return true;
  }
  if (['MKP_RANK_FEED_SAVE','MKP_RANK_FEED_LOAD','MKP_RANK_FEED_DELETE'].includes(msg.type)) {
    rankFeedAction(msg,_sender).then(sendResponse);return true;
  }

  if (['MKP_SEARCH_CACHE_LIST','MKP_SEARCH_CACHE_LOAD','MKP_SEARCH_CACHE_SAVE','MKP_SEARCH_CACHE_REMOVE','MKP_SEARCH_CACHE_CLEAR','MKP_VISUAL_FILTER_SAVE'].includes(msg.type)) {
    searchArchiveAction(msg,_sender).then(sendResponse);return true;
  }

  if(msg.type==='MKP_VISUAL_LAUNCH'||msg.type==='MKP_VISUAL_RESUME'){visualLaunchAction(msg,_sender).then(sendResponse);return true;}
  if(msg.type==='MKP_SHIP_ONLY_UPDATE'){updateShipOnly(msg,_sender).then(sendResponse);return true;}
  if(msg.type==='MKP_NATIVE_HIDE_EVICT'){evictNativeHidden(msg,_sender).then(sendResponse);return true;}
  if(msg.type==='MKP_SAVED_INDEX_UPDATE'){updateSavedIndex(msg,_sender).then(sendResponse);return true;}

  if (msg.type === 'MKP_RANK_CITY_DISTANCE') {
    rankCityDistance(msg).then(sendResponse);
    return true;
  }

  if (msg.type === 'MKP_MAP_TILE') {
    getMapTile(msg).then(sendResponse);
    return true;
  }

  if (msg.type === 'MKP_GEOCODE') {
    queuedGeocode(msg.query).then(sendResponse);
    return true;
  }

  if (msg.type === 'MKP_DRIVE_ROUTE') {
    calculateAndRememberDrive(msg).then(sendResponse);
    return true;
  }

  return false;
});
`;
}

function buildOverlayCss(): string {
  return `/* Bazaar Overlay — strictly scoped under .mkp-ext-* */
.mkp-ext-fab {
  position: fixed;
  right: 16px;
  top: 62px;
  z-index: 2147483640;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  min-width: 0;
  box-sizing: border-box;
  white-space: nowrap;
  padding: 0 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: #0866ff;
  color: #ffffff;
  font: 600 13px/1 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.19);
  cursor: pointer;
  transition: background 0.15s ease;
}
.mkp-ext-fab:hover {
  background: #0052d6;
}
.mkp-ext-fab > span:first-child { flex:0 0 auto; }
.mkp-ext-fab-badge[hidden] { display:none !important; }
.mkp-ext-fab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 23px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--mkp-distance-bg, rgba(255, 255, 255, 0.22));
  color: var(--mkp-distance-ink, #ffffff) !important;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.mkp-ext-filter-bar {
  position:fixed; z-index:2147483640; top:105px; right:16px;
  max-width:260px; min-height:23px; padding:3px 9px;
  border:1px solid #dbe3ed; border-radius:8px; background:#ffffff; color:#475569;
  font:600 11px/17px system-ui,sans-serif; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
}
.mkp-ext-filter-bar[hidden] { display:none !important; }
.mkp-ext-filter-enabled { background:#e7f3ff; border-color:#93c5fd; color:#164e9e; }
.mkp-ext-filter-toggle { display:flex; align-items:center; gap:7px; font-size:12px; color:#334155; font-weight:600; }
.mkp-ext-filter-toggle input { margin:0; accent-color:#0866ff; }
.mkp-ext-filter-image { background:#000000 !important; object-fit:contain !important; color:#ffffff !important; }
.mkp-ext-panel {
  position: fixed;
  top: 68px;
  right: 16px;
  bottom: 12px;
  width: min(404px, calc(100vw - 24px));
  z-index: 2147483641;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #0f172a;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  box-shadow: 0 22px 60px rgba(15, 23, 42, 0.22);
  overflow: hidden;
}
.mkp-ext-hidden {
  display: none !important;
}
.mkp-ext-panel-body { display: contents; }

/* Android/touch layout: no dependency on the desktop Facebook menu. */
.mkp-ext-fab.mkp-ext-compact, .mkp-ext-filter-bar.mkp-ext-compact, .mkp-ext-results-bar.mkp-ext-compact {
  top:auto;right:calc(12px + env(safe-area-inset-right, 0px));max-width:calc(100vw - 24px);
  min-height:44px;box-sizing:border-box;
}
.mkp-ext-fab.mkp-ext-compact { bottom:calc(12px + env(safe-area-inset-bottom,0px));height:44px; }
.mkp-ext-filter-bar.mkp-ext-compact { bottom:calc(64px + env(safe-area-inset-bottom,0px));font-size:12px; }
.mkp-ext-results-bar.mkp-ext-compact { bottom:calc(64px + env(safe-area-inset-bottom,0px));height:44px; }
.mkp-ext-results-bar.mkp-ext-compact.mkp-ext-filter-above { bottom:calc(116px + env(safe-area-inset-bottom,0px)); }
.mkp-ext-compact .mkp-ext-load-more { min-height:36px; }
.mkp-ext-panel.mkp-ext-compact {
  top:calc(6px + env(safe-area-inset-top,0px));right:calc(6px + env(safe-area-inset-right,0px));
  bottom:calc(6px + env(safe-area-inset-bottom,0px));left:calc(6px + env(safe-area-inset-left,0px));
  width:auto;max-width:none;max-height:calc(100dvh - 12px);box-sizing:border-box;
}
.mkp-ext-panel.mkp-ext-compact .mkp-ext-panel-body {
  display:block;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;
}
.mkp-ext-panel.mkp-ext-compact .mkp-ext-header,.mkp-ext-panel.mkp-ext-compact .mkp-ext-footer { flex-shrink:0; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-header { padding:8px 10px; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-footer { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:8px; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-list,.mkp-ext-panel.mkp-ext-compact .mkp-ext-map-pane { flex:none;overflow:visible; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-row,.mkp-ext-panel.mkp-ext-compact .mkp-ext-drive-actions { flex-wrap:wrap; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-input,.mkp-ext-panel.mkp-ext-compact .mkp-ext-select {
  min-height:44px;font-size:16px;max-width:100%;min-width:0;
}
.mkp-ext-panel.mkp-ext-compact .mkp-ext-input.mkp-ext-grow { flex-basis:120px; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-icon-btn,.mkp-ext-panel.mkp-ext-compact .mkp-ext-btn-primary,.mkp-ext-panel.mkp-ext-compact .mkp-ext-btn-secondary {
  min-height:44px;height:auto;box-sizing:border-box;
}
.mkp-ext-panel.mkp-ext-compact .mkp-ext-icon-btn { min-width:44px; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-chip { min-height:36px;max-width:100%;overflow-wrap:anywhere; }
.mkp-ext-panel.mkp-ext-compact .mkp-ext-chip button { min-width:32px;min-height:32px; }
@media (max-height:480px) {
  .mkp-ext-panel.mkp-ext-compact .mkp-ext-footer { grid-template-columns:repeat(4,minmax(0,1fr));padding:4px; }
  .mkp-ext-panel.mkp-ext-compact .mkp-ext-footer>* { padding:0 2px;white-space:normal; }
}

.mkp-ext-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 14px;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
}
.mkp-ext-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.mkp-ext-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: #0866ff;
  flex-shrink: 0;
}
.mkp-ext-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
  letter-spacing: -0.01em;
}
.mkp-ext-subtitle {
  font-size: 11px;
  color: #64748b;
}
.mkp-ext-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #334155;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.mkp-ext-icon-btn:hover {
  background: #f8fafc;
  color: #0f172a;
}

/* Home ZIP bar */
.mkp-ext-home-bar {
  padding: 8px 12px;
  border-bottom: 1px solid #e2e8f0;
  background: #eff6ff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mkp-ext-home-label {
  font-size: 11px;
  font-weight: 600;
  color: #1e3a8a;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.mkp-ext-home-msg {
  font-size: 11px;
  color: #b91c1c;
}
.mkp-ext-link-btn {
  border: 0;
  background: transparent;
  color: #0866ff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
  text-decoration: underline;
}

/* Drive Time Card (shown on open Marketplace listings) */
.mkp-ext-drive-card {
  margin: 10px 12px 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid #bfdbfe;
  background: #f8fbff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mkp-ext-drive-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.mkp-ext-drive-time {
  font-size: 20px;
  font-weight: 800;
  color: #0f172a;
  letter-spacing: -0.02em;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.mkp-ext-drive-sub {
  font-size: 11px;
  color: #475569;
  margin-top: 2px;
  line-height: 1.35;
}
.mkp-ext-drive-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 7px;
  border-radius: 6px;
  background: #0866ff;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.mkp-ext-route-svg {
  width: 100%;
  height: 54px;
  display: block;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #dbeafe;
}
.mkp-ext-drive-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.mkp-ext-dir-link {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  background: #0866ff;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}
.mkp-ext-dir-link:hover {
  background: #0052d6;
}

.mkp-ext-controls {
  padding: 10px 12px;
  border-bottom: 1px solid #f1f5f9;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mkp-ext-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.mkp-ext-input,
.mkp-ext-select {
  height: 33px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 12px;
  outline: none;
  box-sizing: border-box;
}
.mkp-ext-input:focus,
.mkp-ext-select:focus {
  border-color: #0866ff;
}
.mkp-ext-grow {
  flex: 1;
  min-width: 0;
}

.mkp-ext-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.mkp-ext-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 11px;
  font-weight: 500;
}
.mkp-ext-chip-active {
  background: #0866ff;
  border-color: #0866ff;
  color: #ffffff;
}
.mkp-ext-chip button {
  border: 0;
  background: transparent;
  color: inherit;
  opacity: 0.7;
  cursor: pointer;
  padding: 0 1px;
  font-size: 12px;
  line-height: 1;
}
.mkp-ext-chip button:hover {
  opacity: 1;
}

.mkp-ext-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #ffffff;
}
.mkp-ext-card {
  display: flex;
  gap: 10px;
  padding: 8px;
  border-radius: 11px;
  border: 1px solid #e2e8f0;
  text-decoration: none;
  color: inherit;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.mkp-ext-card:hover {
  border-color: #93c5fd;
  background: #f8fafc;
}
.mkp-ext-thumb {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  object-fit: cover;
  background: #e2e8f0;
  flex-shrink: 0;
}
.mkp-ext-card-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.mkp-ext-price-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.mkp-ext-price {
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.mkp-ext-orig {
  font-size: 11px;
  color: #94a3b8;
  text-decoration: line-through;
}
.mkp-ext-drop {
  font-size: 10px;
  font-weight: 700;
  color: #047857;
  background: #ecfdf5;
  padding: 1px 5px;
  border-radius: 4px;
}
.mkp-ext-card-title {
  font-size: 12px;
  font-weight: 600;
  color: #1e293b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mkp-ext-card-meta {
  font-size: 11px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mkp-ext-footer {
  padding: 10px 12px;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
  display: flex;
  align-items: center;
  gap: 6px;
}
.mkp-ext-btn-primary {
  flex: 1;
  height: 36px;
  border: 0;
  border-radius: 9px;
  background: #0866ff;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.mkp-ext-btn-primary:hover {
  background: #0052d6;
}
.mkp-ext-btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
}
.mkp-ext-btn-secondary:hover {
  background: #f1f5f9;
}
.mkp-ext-map-pane {
  flex: 1; min-height: 0; overflow: auto; padding: 8px 12px;
  display: flex; flex-direction: column; gap: 6px;
}
.mkp-ext-viewport {
  position: relative; overflow: hidden; height: 235px; flex: 0 0 235px;
  border: 1px solid #cbd5e1; border-radius: 10px; background: #e2e8f0;
  cursor: grab; touch-action: none; user-select: none;
}
.mkp-ext-tile { position: absolute; width: 256px; height: 256px; max-width: none; pointer-events: none; }
.mkp-ext-map-pin {
  position: absolute; transform: translate(-50%, -100%); z-index: 2;
  border: 2px solid white; border-radius: 12px; padding: 4px 7px;
  background: #0866ff; color: white; font: 600 11px system-ui;
  text-decoration: none; cursor: pointer; white-space: nowrap;
}
.mkp-ext-map-home { background: #047857; }
.mkp-ext-map-credit, .mkp-ext-map-status { font-size: 11px; color: #475569; }
.mkp-ext-map-credit a { color: #334155; }
.mkp-ext-map-results { display: flex; flex-direction: column; gap: 5px; }
.mkp-ext-map-result { font-size: 12px; color: #0757c2; text-decoration: none; padding: 5px; border-bottom: 1px solid #e2e8f0; }
.mkp-ext-map-error { position: absolute; bottom: 8px; left: 8px; right: 8px; background: white; padding: 6px; font-size: 11px; z-index: 3; }
.mkp-ext-panel.mkp-ext-visual-mode:not(.mkp-ext-compact) { width:min(1080px,calc(100vw - 32px)); }
.mkp-ext-visual-mode .mkp-ext-map-pane { padding:12px; gap:10px; }
.mkp-ext-visual-mode .mkp-ext-viewport { height:clamp(235px,42vh,460px); flex:none; }
.mkp-ext-visual-mode .mkp-ext-home-bar { flex-shrink:0; }
.mkp-ext-visual-mode .mkp-ext-footer { flex-shrink:0; }
.mkp-ext-visual-form { display:flex; flex-direction:column; gap:8px; flex-shrink:0; }
.mkp-ext-visual-form .mkp-ext-row { flex-wrap:wrap; }
.mkp-ext-visual-form input,.mkp-ext-visual-form select { min-width:100px; }
.mkp-ext-visual-label { color:#334155; font-size:13px; font-weight:650; }
.mkp-ext-visual-progress { width:100%; accent-color:#0866ff; height:12px; }
.mkp-ext-visual-status { font-size:12px; color:#334155; overflow-wrap:anywhere; }
.mkp-ext-visual-saved { font-size:12px; color:#334155; border:1px solid #e2e8f0; border-radius:9px; padding:6px 8px; }
.mkp-ext-visual-saved summary { cursor:pointer; font-weight:650; }
.mkp-ext-visual-saved-list { display:flex; flex-direction:column; gap:5px; padding-top:6px; max-height:210px; overflow:auto; }
.mkp-ext-visual-saved-row { display:flex; align-items:center; gap:6px; }
.mkp-ext-visual-saved-row button:first-child { flex:1; text-align:left; white-space:normal; }
.mkp-ext-visual-map-shell { position:relative; flex-shrink:0; }
.mkp-ext-visual-popup { position:absolute; z-index:5; left:10px; bottom:10px; width:min(290px,calc(100% - 20px)); max-height:calc(100% - 24px); overflow:auto; background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:8px; box-sizing:border-box; box-shadow:0 8px 25px #0f172a38; }
.mkp-ext-visual-popup img { width:100%; height:clamp(90px,19vh,170px); object-fit:contain; background:#eef2f6; border-radius:6px; }
.mkp-ext-visual-popup .mkp-ext-row { justify-content:space-between; }
.mkp-ext-visual-gallery { display:flex; flex-direction:row; gap:8px; align-items:stretch; overflow-x:auto; overscroll-behavior-x:contain; scroll-snap-type:x proximity; padding:3px 2px 9px; }
.mkp-ext-visual-card { flex:0 0 158px; width:158px; scroll-snap-align:start; display:flex; flex-direction:column; border:1px solid #e2e8f0; border-radius:9px; padding:6px; background:#fff; box-sizing:border-box; gap:4px; }
.mkp-ext-visual-card button { padding:0; text-align:left; border:0; background:none; cursor:pointer; color:#0f172a; font:inherit; }
.mkp-ext-visual-card img,.mkp-ext-visual-photo-empty { width:100%; height:105px; object-fit:cover; border-radius:6px; background:#eef2f6; }
.mkp-ext-visual-photo-empty { display:grid; place-items:center; color:#64748b; font-size:11px; }
.mkp-ext-visual-card-title { display:block; font-size:12px; font-weight:600; overflow-wrap:anywhere; }
.mkp-ext-visual-price { font-size:15px; font-weight:750; }
.mkp-ext-visual-meta { font-size:11px; color:#475569; overflow-wrap:anywhere; }
.mkp-ext-visual-link { font-size:12px; color:#0757c2; font-weight:600; text-decoration:none; }
.mkp-ext-visual-card .mkp-ext-visual-link { margin-top:auto; }
.mkp-ext-visual-selected { outline:2px solid #0866ff; outline-offset:-2px; }
.mkp-ext-visual-cluster { background:#0866ff; }
.mkp-ext-visual-map-shell .mkp-ext-map-pin { min-width:30px; }
@media (max-width:600px) { .mkp-ext-visual-card { flex-basis:142px; width:142px; } .mkp-ext-visual-popup { width:min(250px,calc(100% - 20px)); } }


.mkp-ext-distance-green, .mkp-ext-saved-distance-green {
  --mkp-distance-ink:#166534; --mkp-distance-bg:#dcfce7; --mkp-distance-border:#86efac;
}
.mkp-ext-distance-yellow, .mkp-ext-saved-distance-yellow {
  --mkp-distance-ink:#854d0e; --mkp-distance-bg:#fef9c3; --mkp-distance-border:#fde047;
}
.mkp-ext-distance-orange, .mkp-ext-saved-distance-orange {
  --mkp-distance-ink:#9a3412; --mkp-distance-bg:#ffedd5; --mkp-distance-border:#fdba74;
}
.mkp-ext-distance-red, .mkp-ext-saved-distance-red {
  --mkp-distance-ink:#991b1b; --mkp-distance-bg:#fee2e2; --mkp-distance-border:#fca5a5;
}
.mkp-ext-saved-distance { display:inline !important; font:inherit; }
.mkp-ext-saved-mileage {
  display:inline !important; font-weight:700 !important; white-space:nowrap;
  border-radius:4px; padding:0 3px; font-size:inherit;
  color:var(--mkp-distance-ink) !important; background:var(--mkp-distance-bg) !important;
}
.mkp-ext-drive-card[class*="mkp-ext-distance-"] {
  border-color:var(--mkp-distance-border); border-left-width:4px;
  background:var(--mkp-distance-bg);
}
.mkp-ext-drive-card[class*="mkp-ext-distance-"] .mkp-ext-drive-time {
  color:var(--mkp-distance-ink);
}
.mkp-ext-drive-mileage {
  display:inline-block; font-weight:800; font-size:14px; margin-top:4px;
  padding:2px 6px; border:1px solid var(--mkp-distance-border);
  background:white; color:var(--mkp-distance-ink); border-radius:6px;
}
.mkp-ext-route-summary-bg { fill:var(--mkp-distance-bg,#0f172a); }
.mkp-ext-route-summary-text { fill:var(--mkp-distance-ink,#ffffff); }
.mkp-ext-shipping-grid {
  display:grid !important;
  grid-template-columns:repeat(var(--bazaar-shipping-columns, 2),minmax(0,1fr)) !important;
  grid-auto-flow:row !important;
  align-items:start !important;
}
.mkp-ext-shipping-row { display:contents !important; }
.mkp-ext-shipping-cell { width:100% !important; max-width:100% !important; min-width:0 !important; }
.mkp-ext-shipping-hidden { display:none !important; }

.mkp-ext-results-bar { position:fixed;z-index:2147483640;display:flex;align-items:center;gap:7px;height:40px;box-sizing:border-box;padding:0 5px 0 10px;border:1px solid #dbe3ed;border-radius:12px;background:white;color:#1e293b;font:600 13px/1 system-ui,sans-serif;white-space:nowrap;overflow:hidden; }
.mkp-ext-results-bar[hidden] { display:none !important; }
.mkp-ext-results-count { overflow:hidden;text-overflow:ellipsis;min-width:0; }
.mkp-ext-load-more { flex-shrink:0;border:0;border-radius:8px;padding:8px 10px;background:#e7f3ff;color:#1559b4;font:inherit;cursor:pointer; }
.mkp-ext-load-more:disabled {opacity:.6;cursor:wait;}
.mkp-ext-ranked-results { box-sizing:border-box;display:block !important;grid-column:1/-1;flex:1 0 100%;width:100%;min-width:0;margin:8px 0 18px;padding:12px;border:1px solid #dbe3ed;border-radius:12px;background:#fff;color:#152033;font:14px/1.4 system-ui,sans-serif; }
.mkp-ext-ranked-message { color:#64748b;font-size:12px;margin:0 0 10px; }
.mkp-ext-local-load { margin:0 0 10px;min-height:36px;padding:6px 10px;border:1px solid #93c5fd;border-radius:8px;background:#eff6ff;color:#1559b4;font:600 13px system-ui,sans-serif;cursor:pointer; }
.mkp-ext-local-load[hidden] { display:none !important; }
.mkp-ext-ranked-grid { display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,190px),1fr));gap:12px; }
.mkp-ext-ranked-card { position:relative;display:block;min-width:0;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;text-decoration:none !important;color:#1e293b !important;background:#fff; }
.mkp-ext-ranked-card:hover { border-color:#94b7e2; }
.mkp-ext-ranked-link { display:block;text-decoration:none !important;color:inherit !important; }
.mkp-ext-ranked-hide { position:absolute;top:8px;right:8px;z-index:3;width:34px;height:34px;display:grid;place-items:center;box-sizing:border-box;padding:0;border:1px solid rgba(255,255,255,.5);border-radius:50%;background:rgba(15,23,42,.8);color:#fff;font:600 23px/1 system-ui,sans-serif;cursor:pointer; }
.mkp-ext-ranked-hide:hover,.mkp-ext-ranked-hide:focus-visible { background:#172033;outline:2px solid #fff;outline-offset:1px; }
@media (pointer:coarse) { .mkp-ext-ranked-hide { width:44px;height:44px; } }
.mkp-ext-saved-outline { outline:2px solid #d2a528 !important;outline-offset:-2px !important; }
.mkp-ext-ranked-card.mkp-ext-saved-outline,.mkp-ext-card.mkp-ext-saved-outline { border-color:#d2a528 !important; }
.mkp-ext-ranked-photo-wrap { position:relative; }
.mkp-ext-ranked-fresh-label { position:absolute;bottom:8px;right:8px;padding:5px 8px;border-radius:7px;background:#dff5e7;color:#17633b;font:700 11px/1.2 system-ui,sans-serif; }
.mkp-ext-ranked-fresh .mkp-ext-ranked-card-body { background:#effaf1; }
.mkp-ext-archive-details { border-top:1px solid #e2e8f0;padding:7px 0;font:12px/1.4 system-ui,sans-serif;color:#334155; }
.mkp-ext-archive-details summary { font-weight:650;cursor:pointer; }
.mkp-ext-archive-details[open] summary { margin-bottom:7px; }
.mkp-ext-archive-details>*+* { margin-top:6px; }
.mkp-ext-archive-note { font-size:11px;color:#64748b; }
.mkp-ext-archive-list { max-height:180px;overflow:auto;display:grid;gap:4px; }
.mkp-ext-archive-row { display:flex;align-items:center;gap:5px;min-width:0; }
.mkp-ext-archive-open { flex:1;min-width:0;text-align:left;display:grid;gap:2px;border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc;color:#1e293b;padding:6px 8px;cursor:pointer; }
.mkp-ext-archive-open strong { white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
.mkp-ext-ranked-photo { display:block;width:100%;aspect-ratio:1/1;object-fit:cover;background:#eef2f6; }
.mkp-ext-ranked-no-photo { display:grid;place-items:center;color:#64748b;font-size:12px; }
.mkp-ext-ranked-card-body { display:grid;gap:4px;padding:9px; }
.mkp-ext-ranked-price { font-size:15px; }
.mkp-ext-ranked-title { overflow-wrap:anywhere; }
.mkp-ext-ranked-location { display:flex;flex-wrap:wrap;align-items:center;gap:4px 7px;color:#64748b;font-size:12px;min-width:0; }
.mkp-ext-rank-mileage { display:inline-flex;white-space:nowrap;padding:2px 6px;border-radius:8px;background:var(--mkp-distance-bg,#f1f5f9);color:var(--mkp-distance-ink,#475569);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums; }
.mkp-ext-ranked-native-hidden { display:none !important; }


.mkp-ext-empty {
  padding: 20px 14px;
  text-align: center;
  font-size: 12px;
  color: #64748b;
  line-height: 1.5;
}
`;
}

function buildContentJs(): string {
  return `(() => {
  // Load the overlay only for Marketplace or Saved, even when Facebook uses
  // client-side navigation from its home page.
  const supported = () => /^\\/(?:marketplace|saved)(?:\\/|$)/.test(location.pathname);
  async function startByRole() {
    let role;
    for(let attempt=0;attempt<3;attempt++){
      try{role=await browser.runtime.sendMessage({type:'MKP_LOADER_ROLE',pageUrl:location.href});if(role?.ok)break;}catch(_){}
      if(attempt<2)await new Promise(resolve=>setTimeout(resolve,250));
    }
    startBazaar(role?.worker===true);
  }
  if (supported()) startByRole();
  else {
    const waitForSupportedPage = setInterval(() => {
      if (supported()) { clearInterval(waitForSupportedPage); startByRole(); }
    }, 700);
  }
  function startBazaar(workerMode=false) {
  if (window.__mkpOverlayLoaded) return;
  window.__mkpOverlayLoaded = true;

  const STORAGE_KEY = 'mapketplace_overlay_state_v2';
  const SHIPPING_KEY = 'bazaar_hide_shipping';
  const SEARCH_ARCHIVE_PREF='bazaar_search_archive_enabled_v1';
  const SAVED_INDEX_KEY='bazaar_saved_item_index_v1';
  const SHIP_ONLY_KEY='bazaar_ship_only_v1';
  let hideShipping=true;
  let hiddenShippingCount=0;
  const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
  const YARD_SALE_RE = /\\b(yard\\s*sale|garage\\s*sale|estate\\s*sale|moving\\s*sale|tag\\s*sale|rummage\\s*sale|multi-family\\s*sale)\\b/i;
  ${buildCityToolsJs()}
${buildArchiveIdentityJs()}

  const extApi = (typeof browser !== 'undefined' && browser.storage)
    ? browser
    : (typeof chrome !== 'undefined' && chrome.storage ? chrome : null);

  let state = {
    open: false,
    filterMode: false,
    searchCacheEnabled: true,
    query: '',
    sort: 'default',
    tags: [],
    favorites: [],
    activeFavId: null,
    home: null, // { zip, name, lat, lng }
  };

  let items = [];
  let hiddenYardCount = 0;
  let editingHome = false;
  let homeError = '';
  let homeBusy = false;
  let lastItemsSig = '';

  // Currently opened listing detail state
  let currentListingKey = '';
  let currentListing = null; // { id, title, price, originalPrice, url, image, locationText, lat, lng, coordSource, drive: { minutes, miles, approx }, status, error }
  let manualOverrideOpen = false;

  function sendBg(payload) {
    return new Promise((resolve) => {
      try {
        if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage) {
          browser.runtime.sendMessage(payload).then(resolve).catch(() => resolve({ok: false, error: 'Background unavailable'}));
          return;
        }
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage(payload, (resp) => {
            resolve(resp || {ok: false, error: 'Background unavailable'});
          });
          return;
        }
      } catch (_e) {}
      resolve({ok: false, error: 'Extension messaging unavailable'});
    });
  }

  function loadState(cb) {
    if (!extApi) { cb(); return; }
    extApi.storage.local.get([STORAGE_KEY,SHIPPING_KEY,SEARCH_ARCHIVE_PREF,SAVED_INDEX_KEY,SHIP_ONLY_KEY]).then((data) => {
      hideShipping=data[SHIPPING_KEY]!==false;
      loadSavedIndex(data[SAVED_INDEX_KEY]);
      loadShipOnlyIndex(data[SHIP_ONLY_KEY]);
      if (data && data[STORAGE_KEY]) state = Object.assign({}, state, data[STORAGE_KEY]);
      if(data[SEARCH_ARCHIVE_PREF]!==undefined)state.searchCacheEnabled=data[SEARCH_ARCHIVE_PREF]===true;
      if(state.home&&state.home.locationSchema!==2)state.home={...state.home,locationSchema:0};
    }).catch(() => {}).finally(cb);
  }

  function saveState() {
    if (!extApi) return Promise.resolve();
    return extApi.storage.local.set({[STORAGE_KEY]: {
      open: state.open, filterMode:state.filterMode, searchCacheEnabled:state.searchCacheEnabled, query:state.query, tags: state.tags, favorites: state.favorites,
      activeFavId: state.activeFavId, sort: state.sort, home: state.home,
    }}).catch(() => {});
  }

  // Distances are written individually by the background page after a listing
  // route is computed. On Saved we associate by Marketplace ID, never seller name.
  const SAVED_DISTANCE_PREFIX = 'bazaar_saved_drive_v2:';
  const SAVED_DISTANCE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
  const savedDistances = new Map();
  let savedScanGeneration = 0;
  function savedPage() {
    return /^\\/saved(?:\\/|$)/.test(location.pathname) ||
      /^\\/marketplace\\/you\\/saved(?:\\/|$)/.test(location.pathname);
  }
  function overlayPage() {
    return /^\\/(?:marketplace|saved)(?:\\/|$)/.test(location.pathname);
  }
  function homeDistanceKey(home) {
    return home && home.locationSchema!==0 && isValidCoord(home.lat, home.lng)
      ? home.lat.toFixed(5) + ',' + home.lng.toFixed(5) : '';
  }
  function distanceBand(miles) {
    return miles < 25 ? 'green' : miles < 50 ? 'yellow' : miles < 75 ? 'orange' : 'red';
  }
  function savedMetadata(text) {
    const parts=String(text||'').replace(/\\s+/g,' ').trim().split(/[•·]/).map(part=>part.trim());
    if (parts.length < 3 || !/^product$/i.test(parts[0]) ||
        !/^(?:[$€£]\\s*[\\d,.]+|(?:USD|CAD|AUD)\\s*[\\d,.]+|free)$/i.test(parts[1]) ||
        !parts[2] || parts[2].length>100) return null;
    return {seller:parts[2], sold:parts.slice(3).some(part=>/^sold\\s*$/i.test(part)), extra:parts.length>3};
  }
  function savedText(node) {
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
    let result='', text;
    while ((text=walker.nextNode())) {
      if (!text.parentElement.closest('.mkp-ext-saved-distance, [hidden]')) result+=text.nodeValue;
    }
    return result;
  }
  function listingIdsIn(node) {
    const links=Array.from(node.querySelectorAll('a[href*="/marketplace/item/"]'));
    if (node.matches('a[href*="/marketplace/item/"]')) links.push(node);
    const ids=new Set();
    for (const link of links) {
      if(link.closest('.mkp-ext-ranked-results'))continue;
      try {
        const url=new URL(link.getAttribute('href'),location.origin);
        if (url.hostname!=='www.facebook.com' && url.hostname!=='facebook.com' && url.hostname!=='m.facebook.com') continue;
        const match=url.pathname.match(/^\\/marketplace\\/item\\/(\\d+)(?:\\/|$)/);
        if (match) ids.add(match[1]);
      } catch (_) {}
    }
    return ids;
  }
  function getSavedRows(includeSold=false) {
    const hosts=new Map();
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    let text;
    while ((text=walker.nextNode())) {
      if (!/\\bproduct\\b/i.test(text.nodeValue || '')) continue;
      let node=text.parentElement;
      for (let depth=0;node && node!==document.body && depth<8;depth++,node=node.parentElement) {
        if (panel.contains(node) || fab.contains(node) || node.closest('[hidden], [aria-hidden="true"]')) break;
        if ((node.textContent || '').length>320) break;
        const metadata=savedMetadata(savedText(node));
        if (metadata && node.getClientRects().length) {
          hosts.set(node,metadata);
          break;
        }
      }
    }
    const rows=[];
    for (const [host,metadata] of hosts) {
      if (metadata.sold&&!includeSold) continue;
      let card=host;
      for (let depth=0;card && card!==document.body && depth<8;depth++,card=card.parentElement) {
        // Never cross another saved product line to associate an ID.
        if (Array.from(hosts.keys()).some(other=>other!==host && card.contains(other))) break;
        const ids=listingIdsIn(card);
        if (ids.size>1) break;
        if (ids.size===1) { rows.push({host,metadata,id:ids.values().next().value}); break; }
        if (card.matches('[role="listitem"],article,[role="article"]')) break;
      }
    }
    return rows;
  }
  // Learn Saved membership from native, visible UI only. An absent card or
  // an absent bookmark control is not proof that a listing was unsaved.
  const savedListingIds=new Set(),savedObservations=new Map(),pendingSavedChanges=new Map(),bookmarkControlState=new WeakMap();
  let savedNativeCells=new Map();
  function loadSavedIndex(value) {
    savedListingIds.clear();
    for(const [id,at] of Object.entries(value||{}))if(/^\\d{1,30}$/.test(id)&&Number.isFinite(at))savedListingIds.add(id);
    for(const [id,saved] of pendingSavedChanges)saved?savedListingIds.add(id):savedListingIds.delete(id);
  }
  function savedControlStatus(node) {
    const label=String(node.getAttribute('aria-label')||node.getAttribute('title')||node.textContent||'').trim().toLowerCase().replace(/\\s+/g,' ');
    const pressed=node.getAttribute('aria-pressed');
    const remember=value=>{bookmarkControlState.set(node,value);return value;};
    if(/^(?:unsave(?: (?:this )?(?:item|listing|product))?|remove from (?:your )?saved(?: (?:items|listings|collection))?|remove (?:this )?(?:item|listing) from (?:your )?saved(?: (?:items|listings))?)$/.test(label))return remember(true);
    if(/^(?:saved(?: (?:item|listing))?|save(?: (?:this )?(?:item|listing|product))?|save (?:for later|to (?:your )?saved(?: items| listings)?))$/.test(label)){
      if(pressed==='true')return remember(true);
      if(pressed==='false')return remember(false);
      if(/^saved(?: (?:item|listing))?$/.test(label))return remember(true);
      // A bare Save label can remain unchanged on Facebook's bookmark icon.
      // Only infer an unsave from a specific action or an observed transition.
      if(label==='save'&&bookmarkControlState.get(node)!==true)return null;
      return remember(false);
    }
    return null;
  }
  function observedSavedStatus(root) {
    if(!root)return null;
    const candidates=[];
    if(root.matches('button,[role="button"],[aria-pressed]'))candidates.push(root);
    candidates.push(...root.querySelectorAll('button,[role="button"],[aria-pressed]'));
    const values=new Set();
    for(const node of candidates){
      if(node.closest('[hidden],[aria-hidden="true"],.mkp-ext-panel,.mkp-ext-ranked-results'))continue;
      const status=savedControlStatus(node);
      if(status!==null)values.add(status);
    }
    // Don't make a guess if a container includes conflicting save controls.
    return values.size===1?values.values().next().value:null;
  }
  function savedDetailObservation(id) {
    // Scope to the visible listing heading and nearby controls, never a
    // recommendation, page-wide navigation menu, or another open listing.
    const visible=node=>node&&node.getClientRects().length&&!node.closest('[hidden],[aria-hidden="true"],.mkp-ext-panel,.mkp-ext-ranked-results');
    const dialogs=Array.from(document.querySelectorAll('[role="dialog"]')).filter(visible);
    const headings=Array.from(document.querySelectorAll('h1,[role="heading"]')).filter(node=>visible(node)&&(node.tagName==='H1'||node.getAttribute('aria-level')==='1'));
    const statuses=new Set();
    for(const heading of headings){
      if(dialogs.length&&!dialogs.some(dialog=>dialog.contains(heading)))continue;
      for(let root=heading.parentElement,depth=0;root&&root!==document.body&&depth<12;root=root.parentElement,depth++){
        if(root.matches('nav,[role="navigation"],header,[role="banner"]'))break;
        if(Array.from(listingIdsIn(root)).some(other=>other!==id))break;
        const status=observedSavedStatus(root);
        if(status!==null){statuses.add(status);break;}
        if(root.matches('main,[role="main"],[role="dialog"]'))break;
      }
    }
    return statuses.size===1?statuses.values().next().value:null;
  }
  function savedResultPage() {
    return /^\\/marketplace(?:\\/|$)/.test(location.pathname)&&!getActiveItemId()&&!savedPage();
  }
  function applySavedOutline(node,id) {
    if(!node)return;
    const should=savedListingIds.has(String(id));
    if(should&&!node.classList.contains('mkp-ext-saved-outline'))node.classList.add('mkp-ext-saved-outline');
    else if(!should&&node.classList.contains('mkp-ext-saved-outline'))node.classList.remove('mkp-ext-saved-outline');
  }
  function refreshSavedOutlines() {
    const desired=new Set();
    if(savedResultPage())for(const [id,root] of savedNativeCells)if(root.isConnected&&savedListingIds.has(id))desired.add(root);
    for(const node of document.querySelectorAll('.mkp-ext-saved-outline')){
      // Recycled Facebook cells lose the old listing's border on the next scan.
      if(node.classList.contains('mkp-ext-ranked-card')||node.classList.contains('mkp-ext-card'))applySavedOutline(node,node.dataset.bazaarSavedId);
      else if(!desired.has(node))node.classList.remove('mkp-ext-saved-outline');
    }
    for(const root of desired)if(!root.classList.contains('mkp-ext-saved-outline'))root.classList.add('mkp-ext-saved-outline');
    // Existing cached Bazaar cards may not currently have an outline.
    for(const node of document.querySelectorAll('.mkp-ext-ranked-card,.mkp-ext-card'))if(node.dataset.bazaarSavedId)applySavedOutline(node,node.dataset.bazaarSavedId);
  }
  function recordSavedObservations(observations) {
    const updates=[];
    for(const [id,saved] of observations){
      if(typeof saved!=='boolean'||!/^\\d{1,30}$/.test(id)||savedObservations.get(id)===saved)continue;
      savedObservations.set(id,saved);
      if(savedListingIds.has(id)===saved)continue;
      pendingSavedChanges.set(id,saved);
      if(saved)savedListingIds.add(id);else savedListingIds.delete(id);
      updates.push({id,saved});
    }
    if(!updates.length)return;
    sendBg({type:'MKP_SAVED_INDEX_UPDATE',changes:updates}).then(reply=>{
      for(const {id,saved} of updates){
        if(pendingSavedChanges.get(id)===saved)pendingSavedChanges.delete(id);
        // Retry a failed write when this native status is seen again.
        if(!reply?.ok&&savedObservations.get(id)===saved){savedObservations.delete(id);if(saved)savedListingIds.delete(id);else savedListingIds.add(id);}
      }
      if(!reply?.ok)refreshSavedOutlines();
    });
  }
  function inRecommendationSection(root) {
    for(let node=root.parentElement,depth=0;node&&node!==document.body&&depth<7;node=node.parentElement,depth++){
      if(node.matches('main,[role="main"]'))break;
      if(/recommended|suggested|similar listings|more listings|you may also like/i.test(node.getAttribute('aria-label')||''))return true;
      for(const child of Array.from(node.children))if(child.matches('h2,h3,[role="heading"]')&&/recommended|suggested|similar listings|more listings|you may also like/i.test(child.textContent||''))return true;
    }
    return false;
  }
  function observeSavedMembership(cells) {
    const observations=new Map();
    savedNativeCells=new Map();
    const detailId=getActiveItemId();
    // The general Saved page has Product metadata rows with a uniquely
    // associated Marketplace item link. Include sold Saved items here;
    // their mileage badge still follows the original non-Sold rule.
    if(/^\\/saved(?:\\/|$)/.test(location.pathname))for(const row of getSavedRows(true))observations.set(row.id,true);
    const marketplaceSaved=/^\\/marketplace\\/you\\/saved(?:\\/|$)/.test(location.pathname);
    for(const [id,root] of cells){
      if(!root.isConnected||detailId)continue;
      const ids=listingIdsIn(root);
      if(ids.size!==1||!ids.has(id))continue;
      // A recognizable button provides stronger evidence than page membership.
      const status=observedSavedStatus(root);
      if(status!==null)observations.set(id,status);
      else if(marketplaceSaved&&root.getClientRects().length&&!inRecommendationSection(root))observations.set(id,true);
      if(savedResultPage())savedNativeCells.set(id,root);
    }
    if(detailId){
      const status=savedDetailObservation(detailId);
      if(status!==null)observations.set(detailId,status);
    }
    recordSavedObservations(observations);
    refreshSavedOutlines();
  }

  function savedBadgePosition(host,metadata,badge) {
    if (!metadata.extra) { host.append(badge); return true; }
    // When a separate non-Sold status exists, attach after the seller only if
    // Facebook has made their name independently addressable. Do not split its text.
    const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
    let text;
    while ((text=walker.nextNode())) {
      if (text.parentElement.closest('.mkp-ext-saved-distance')) continue;
      if (text.nodeValue.trim()===metadata.seller) {
        text.parentNode.insertBefore(badge,text.nextSibling);
        return true;
      }
    }
    return false;
  }
  function validSavedDistance(record,homeKey) {
    return record && homeKey && record.homeKey===homeKey &&
      Number.isFinite(record.miles) && record.miles>=0 &&
      Number.isFinite(record.calculatedAt) && Date.now()-record.calculatedAt<=SAVED_DISTANCE_MAX_AGE;
  }
  async function renderSavedDistances() {
    const generation=++savedScanGeneration;
    const existing=Array.from(document.querySelectorAll('.mkp-ext-saved-distance'));
    const homeKey=homeDistanceKey(state.home);
    if (!savedPage() || !homeKey || !extApi) { existing.forEach(node=>node.remove()); return; }
    const rows=getSavedRows();
    const missing=Array.from(new Set(rows.map(row=>row.id))).filter(id=>!savedDistances.has(id));
    if (missing.length) {
      try {
        const data=await extApi.storage.local.get(missing.map(id=>SAVED_DISTANCE_PREFIX+id));
        if (generation!==savedScanGeneration || !savedPage()) return;
        for (const id of missing) if (!savedDistances.has(id)) savedDistances.set(id,data[SAVED_DISTANCE_PREFIX+id]||null);
      } catch (_) { return; }
    }
    if (generation!==savedScanGeneration || homeKey!==homeDistanceKey(state.home)) return;
    const keep=new Set();
    for (const row of rows) {
      if (!row.host.isConnected) continue;
      const record=savedDistances.get(row.id);
      if (!validSavedDistance(record,homeKey)) continue;
      const band=distanceBand(record.miles);
      const approx=record.approx?'~':'',prefix=' • '+approx;
      const miles=Number(record.miles.toFixed(1))+' mi';
      const hasTime=Number.isFinite(record.minutes)&&record.minutes>=0;
      const time=hasTime?' · '+approx+formatDriveDuration(Math.round(record.minutes)):'';
      const old=row.host.querySelector('.mkp-ext-saved-distance');
      const badge=old || el('span','mkp-ext-saved-distance');
      const cls='mkp-ext-saved-mileage mkp-ext-saved-distance-'+band;
      if(badge.className!=='mkp-ext-saved-distance')badge.className='mkp-ext-saved-distance';
      const highlighted=badge.querySelector('.mkp-ext-saved-mileage');
      if(!highlighted||highlighted.className!==cls||badge.textContent!==prefix+miles+time){
        // Keep the bullet, approximation symbol and travel time native-colored.
        badge.replaceChildren(prefix,el('span',cls,miles),time);
      }
      badge.title=(record.approx?'Estimated drive from Home ZIP':'Calculated drive from Home ZIP')+
        (hasTime?' · excludes live traffic':' · travel time not cached; reopen listing to calculate');
      badge.dataset.listingId=row.id;
      if (old || savedBadgePosition(row.host,row.metadata,badge)) keep.add(badge);
    }
    for (const badge of existing) if (!keep.has(badge)) badge.remove();
  }

  function parseAgeMs(text) {
    if (!text) return null;
    const t = text.toLowerCase();
    if (t.includes('just now') || t.includes('a moment')) return 60 * 1000;
    const m = t.match(/(\\d+)\\s*(m|min|minute|h|hr|hour|d|day|w|wk|week|mo|month)s?\\s*ago/i);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    const unit = m[2].toLowerCase();
    if (unit.startsWith('m') && !unit.startsWith('mo')) return n * 60 * 1000;
    if (unit.startsWith('h')) return n * 60 * 60 * 1000;
    if (unit.startsWith('d')) return n * 24 * 60 * 60 * 1000;
    if (unit.startsWith('w')) return n * 7 * 24 * 60 * 60 * 1000;
    if (unit.startsWith('mo')) return n * 30 * 24 * 60 * 60 * 1000;
    return null;
  }

  function parsePrice(str) {
    if (!str) return null;
    if (/^free$/i.test(str.trim())) return 0;
    const m = str.match(/\\$\\s*([\\d,]+)(?:\\.\\d{1,2})?/);
    if (!m) return null;
    const val = parseInt(m[1].replace(/,/g, ''), 10);
    return Number.isFinite(val) ? val : null;
  }

  function isSafeHttps(url) {
    try {
      const u = new URL(url, location.href);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch (_e) {
      return false;
    }
  }

  function formatDriveDuration(mins) {
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? h + 'h ' + m + 'm' : h + ' hr';
    }
    return mins + ' min';
  }

  function getActiveItemId() {
    const m = location.pathname.match(/\\/marketplace\\/item\\/(\\d+)/);
    return m ? m[1] : null;
  }

  function isValidCoord(lat, lng) {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      !(Math.abs(lat) < 0.01 && Math.abs(lng) < 0.01)
    );
  }

  function visibleDetailCity(root) {
    const lines=String(root.innerText||root.textContent||'').split(/\\n+/).map(line=>line.trim()).filter(Boolean);
    const approx=new Map(),listed=new Map();
    const add=(map,text)=>{const city=normalizeRankCity(String(text||'').trim().replace(/[·•\\s]+$/,''));if(city)map.set(city.label.toLowerCase(),city.label);};
    for(let i=0;i<lines.length;i++){
      const line=lines[i];
      const location=line.match(/^(.*?)\\s*(?:[·•]\\s*)?location is approximate\\s*$/i);
      if(location){
        // Facebook may render the city and annotation on separate lines.
        add(approx,location[1]||lines[i-1]||'');
      }
      const listing=line.match(/^listed(?:\\s+(?:[^\\n]{1,75}?)\\s+)?\\s*in\\s+(.+)$/i);
      if(listing)add(listed,listing[1]);
    }
    if(approx.size>1||listed.size>1)return {ambiguous:true};
    const a=approx.values().next().value||'',l=listed.values().next().value||'';
    if(a&&l&&a.toLowerCase()!==l.toLowerCase())return {ambiguous:true};
    return {label:a||l,confidence:a?2:l?1:0};
  }
  function extractApproxLocationFromPage(itemId) {
    // Only an explicit city/state from the current visible detail area is
    // authoritative. Do not read arbitrary coordinates in Facebook's scripts,
    // recommendations, map images, or another listing behind the detail modal.
    const result={lat:null,lng:null,locationText:'',coordSource:'',locationKey:''};
    if(!itemId||getActiveItemId()!==itemId)return result;
    const eligible=node=>node&&node.getClientRects().length&&!node.closest('[hidden],[aria-hidden="true"],.mkp-ext-panel,.mkp-ext-ranked-results');
    const dialogs=Array.from(document.querySelectorAll('[role="dialog"]')).filter(eligible);
    const headings=Array.from(document.querySelectorAll('h1,[role="heading"]')).filter(node=>eligible(node)&&(node.tagName==='H1'||node.getAttribute('aria-level')==='1'));
    const candidates=[];
    for(const heading of headings){
      if(dialogs.length&&!dialogs.some(dialog=>dialog.contains(heading)))continue;
      let best=null;
      for(let root=heading.parentElement,depth=0;root&&root!==document.body&&depth<12;root=root.parentElement,depth++){
        if(root.matches('nav,[role="navigation"],header,[role="banner"]'))break;
        const city=visibleDetailCity(root);
        if(city.ambiguous)break;
        if(city.label){
          best={...city,dialog:Boolean(root.closest('[role="dialog"]')),depth};
          if(city.confidence===2)break;
        }
        if(root.matches('main,[role="main"],[role="dialog"]'))break;
      }
      if(best)candidates.push(best);
    }
    // A few layouts lack a semantic H1. A visible detail dialog with
    // explicit listing text and location is still a safe scoped fallback.
    if(!candidates.length)for(const dialog of dialogs){
      const city=visibleDetailCity(dialog);
      if(city.label&&!city.ambiguous)candidates.push({...city,dialog:true,depth:12});
    }
    candidates.sort((a,b)=>Number(b.dialog)-Number(a.dialog)||b.confidence-a.confidence||a.depth-b.depth);
    if(!candidates.length)return result;
    const chosen=candidates[0];
    if(candidates.some(candidate=>candidate.dialog===chosen.dialog&&candidate.confidence===chosen.confidence&&candidate.label.toLowerCase()!==chosen.label.toLowerCase()))return result;
    return {...result,locationText:chosen.label,coordSource:'Verified listing city',locationKey:chosen.label.toLowerCase()};
  }

  function extractCurrentListingMeta(itemId) {
    const h1 = document.querySelector('h1');
    const title = (h1 && h1.innerText ? h1.innerText.trim() : '') ||
      document.title.replace(/\\s*[-|]\\s*Facebook.*$/i, '').trim() ||
      'Marketplace listing';
    let price = 0;
    const priceCandidates = document.querySelectorAll('span');
    for (const sp of priceCandidates) {
      if (panel.contains(sp) || fab.contains(sp)) continue;
      const txt = (sp.textContent || '').trim();
      if (/^free$/i.test(txt) || /^\\$\\s*[\\d,]{1,9}$/.test(txt)) {
        const p = parsePrice(txt);
        if (p !== null) { price = p; break; }
      }
    }
    const ogImg = document.querySelector('meta[property="og:image"]');
    const imgUrl = ogImg && isSafeHttps(ogImg.content) ? ogImg.content : '';
    return {
      id: itemId,
      title,
      price,
      url: location.href.split('?')[0],
      image: imgUrl,
    };
  }

  async function resolveCurrentListingDrive(forceLocationText,extractedLocation) {
    const itemId = getActiveItemId();
    if (!itemId) {
      currentListingKey = '';
      currentListing = null;
      updateView();
      return;
    }

    const meta = extractCurrentListingMeta(itemId);
    let loc;
    if (forceLocationText) {
      loc = {lat: null, lng: null, locationText: forceLocationText.trim(), coordSource: 'Manual city / ZIP',manualLocation:true,manualQuery:forceLocationText.trim(),locationKey:'manual'};
    } else {
      loc = extractedLocation||extractApproxLocationFromPage(itemId);
    }

    currentListing = Object.assign({}, meta, loc, {
      drive: null,
      status: 'resolving',
      error: '',
    });
    const listing = currentListing;
    if(!forceLocationText&&knownShipOnly(itemId)){
      currentListing.status='ship_only';
      currentListing.error='Bazaar confirmed shipping-only delivery. This listing will be excluded when the shipping filter is enabled.';
      updateView();return;
    }
    updateView();

    if ((!Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) && loc.locationText) {
      const geoResp = await sendBg({type: 'MKP_GEOCODE', query: loc.locationText});
      if (currentListing !== listing || getActiveItemId() !== itemId) return;
      if (geoResp && geoResp.ok && geoResp.place) {
        currentListing.lat = geoResp.place.lat;
        currentListing.lng = geoResp.place.lng;
        currentListing.locationText = geoResp.place.name;
      } else {
        currentListing.status = 'no_location';
        currentListing.error = 'Could not locate "' + loc.locationText + '". Enter a nearby city or ZIP below.';
        updateView();
        return;
      }
    }

    if (!Number.isFinite(currentListing.lat) || !Number.isFinite(currentListing.lng)) {
      currentListing.status = 'no_location';
      currentListing.error = 'Facebook hid the pickup location on this view — enter the city or ZIP shown on the listing.';
      updateView();
      return;
    }

    if (!homeDistanceKey(state.home)) {
      currentListing.status = 'need_home';
      updateView();
      return;
    }

    const routeHome = homeDistanceKey(state.home);
    const routeResp = await sendBg({
      type: 'MKP_DRIVE_ROUTE',
      listingId: itemId,
      homeLat: state.home.lat,
      homeLng: state.home.lng,
      destLat: currentListing.lat,
      destLng: currentListing.lng,
      approximateDestination:true,
    });

    if (currentListing !== listing || getActiveItemId() !== itemId || routeHome !== homeDistanceKey(state.home)) return;
    if (routeResp && routeResp.ok && routeResp.route) {
      currentListing.drive = {...routeResp.route,approx:true};
      currentListing.status = 'ready';
    } else {
      currentListing.status = 'error';
      currentListing.error = (routeResp && routeResp.error) || 'Could not calculate drive time.';
    }
    updateView();
  }

  // Learn only from the opened listing, never its search-card city or seller description.
  const shipOnlyIds=new Map();
  let detailShippingTimer=null,detailShippingCandidate='',detailShippingLastId='',detailShippingLastTitle='';
  function loadShipOnlyIndex(index) {
    shipOnlyIds.clear();
    for(const [id,at] of Object.entries(index||{}))if(/^\\d{1,30}$/.test(id)&&Number.isFinite(at))shipOnlyIds.set(id,at);
  }
  function knownShipOnly(id) {const at=shipOnlyIds.get(id);return Number.isFinite(at)&&Date.now()-at<90*86400000;}
  function isShipped(item) {return Boolean(item.shipped||knownShipOnly(item.id));}
  function classifyDetailShipping(lines) {
    const normalized=lines.map(line=>String(line).replace(/\\s+/g,' ').trim()).filter(Boolean);
    const cutoff=normalized.findIndex(line=>/^(?:similar listings|you may also like|more from this seller|recommended for you)$/i.test(line));
    const relevant=cutoff<0?normalized:normalized.slice(0,cutoff);
    const details=relevant.findIndex(line=>/^details$/i.test(line));
    if(details<0)return '';
    const header=relevant.slice(0,details);
    // Only positive pickup signals override shipping. A city that's merely
    // listed on the search card, or the absence of a map, is not sufficient.
    if(relevant.some(line=>/^(?:meetup preferences|public meetup|door pickup|door drop[- ]?off|local pickup|pickup available|pick up in person|listed(?: [^\\n]{1,75})? in .+)$/i.test(line))||
      relevant.some(line=>/^(?:.*[·•]\\s*)?location is approximate$/i.test(line)))return 'pickup';
    const ships=header.some(line=>/^ships for\\s+\\$\\s*[\\d,.]+$|^(?:free shipping|ships to you|shipping only)$/i.test(line));
    const arrival=header.some(line=>/^estimated arrival\\b.+/i.test(line)||/^estimated delivery\\b.+/i.test(line));
    return ships&&arrival?'ship':'';
  }
  function detailShippingEvidence(id) {
    if(!id||getActiveItemId()!==id)return null;
    const visible=node=>node&&node.getClientRects().length&&!node.closest('[hidden],[aria-hidden="true"],.mkp-ext-panel,.mkp-ext-ranked-results');
    const dialogs=Array.from(document.querySelectorAll('[role="dialog"]')).filter(visible);
    const headings=Array.from(document.querySelectorAll('h1,[role="heading"]')).filter(node=>visible(node)&&(node.tagName==='H1'||node.getAttribute('aria-level')==='1')&&(!dialogs.length||dialogs.some(dialog=>dialog.contains(node))));
    if(headings.length!==1)return null;
    const heading=headings[0],title=String(heading.innerText||heading.textContent||'').trim();
    if(!title)return null;
    // Don't attribute a preceding listing's still-visible DOM to the new ID.
    if(detailShippingLastId&&id!==detailShippingLastId&&title===detailShippingLastTitle)return null;
    let evidence='';
    for(let root=heading.parentElement,depth=0;root&&root!==document.body&&depth<14;root=root.parentElement,depth++){
      if(root.matches('header,nav,[role="navigation"],[role="banner"]'))break;
      const lines=String(root.innerText||root.textContent||'').split(/\\n+/);
      const kind=classifyDetailShipping(lines);
      if(kind==='pickup'){evidence=kind;break;}
      if(kind==='ship')evidence=kind;
      if(root.matches('main,[role="main"],[role="dialog"]'))break;
    }
    detailShippingLastId=id;detailShippingLastTitle=title;
    return evidence?{id,title,kind:evidence}:null;
  }
  function observeDetailShipping() {
    const id=getActiveItemId(),evidence=detailShippingEvidence(id);
    const candidate=evidence?JSON.stringify(evidence):'';
    if(candidate===detailShippingCandidate)return;
    if(detailShippingTimer!==null)clearTimeout(detailShippingTimer);
    detailShippingTimer=null;detailShippingCandidate=candidate;
    if(!evidence||knownShipOnly(id)===(evidence.kind==='ship'))return;
    // React may initially render postage before its pickup section. Wait for
    // stable evidence and recheck the same ID, heading, and fulfillment state.
    detailShippingTimer=setTimeout(()=>{
      detailShippingTimer=null;
      if(getActiveItemId()!==id||JSON.stringify(detailShippingEvidence(id))!==candidate){detailShippingCandidate='';return;}
      const shipOnly=evidence.kind==='ship';
      if(shipOnly)shipOnlyIds.set(id,Date.now());else shipOnlyIds.delete(id);
      sendBg({type:'MKP_SHIP_ONLY_UPDATE',id,shipOnly,pageUrl:location.href}).then(reply=>{
        if(!reply?.ok)detailShippingCandidate='';
      });
      if(getActiveItemId()===id&&(!currentListing||!currentListing.manualLocation))resolveCurrentListingDrive();
    },1500);
  }

  // Hide cards with a shipping label or a verified shipping-only detail ID.
  // No requests to Facebook are made; this works on the rows already rendered.
  function marketplaceListingId(anchor) {
    try {
      const url=new URL(anchor.getAttribute('href'),location.origin);
      if (!['www.facebook.com','facebook.com','m.facebook.com'].includes(url.hostname)) return null;
      const match=url.pathname.match(/^\\/marketplace\\/item\\/(\\d+)(?:\\/|$)/);
      return match?match[1]:null;
    } catch (_) { return null; }
  }
  function shippingLabel(value) {
    return String(value||'').replace(/\\s+/g,' ').trim().toLowerCase()==='ships to you';
  }
  function hasShippingLabel(card) {
    if (shippingLabel(card.getAttribute('aria-label'))) return true;
    if (typeof card.innerText==='string' && card.innerText.split(/\\n+/).some(shippingLabel)) return true;
    // Also works when the previously filtered card is display:none and when
    // Facebook renders the phrase in nested spans.
    const nodes=card.querySelectorAll('span,div,p,[aria-label]');
    for (const node of nodes) {
      if (shippingLabel(node.getAttribute('aria-label'))) return true;
      if (shippingLabel(node.textContent)) return true;
    }
    const walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT);
    let text;
    while ((text=walker.nextNode())) if (shippingLabel(text.nodeValue)) return true;
    return false;
  }
  function listingCardRoot(anchor,id) {
    let root=anchor;
    for (let depth=0;depth<5;depth++) {
      const parent=root.parentElement;
      if (!parent || parent===document.body || parent.matches('main,[role="main"],[role="list"],[role="grid"],[role="row"],[role="feed"],[role="banner"],nav,[role="navigation"],[role="dialog"]')) break;
      if(parent.querySelector('.mkp-ext-ranked-results'))break;
      const ids=listingIdsIn(parent);
      if (ids.size!==1 || !ids.has(id)) break;
      // Do not hide a section containing independent navigation or search controls.
      if (parent.querySelector('form,h1,[role="search"],nav,[role="navigation"]')) break;
      if (Array.from(parent.querySelectorAll('a[href]')).some(link=>{
        const href=link.getAttribute('href')||'';
        return /\\/marketplace(?:\\/|$)/.test(href)&&!marketplaceListingId(link);
      })) break;
      root=parent;
      if (root.matches('article,[role="article"],li,[role="listitem"]')) break;
      // A sibling with another listing marks this as a grid cell.
      if (root.parentElement && Array.from(root.parentElement.children).some(sibling=>{
        if (sibling===root) return false;
        return Array.from(listingIdsIn(sibling)).some(other=>other!==id);
      })) break;
    }
    return root;
  }
  // Facebook may nest a listing inside one or more width-bearing grid cells.
  // Hide the outer single-listing cell so its siblings reflow naturally.
  function shippingLayoutCell(card,id) {
    let cell=card;
    for(let depth=0;depth<10;depth++) {
      const parent=cell.parentElement;
      if(!parent||parent===document.body||parent.matches('main,[role="main"],[role="grid"],[role="row"],[role="list"],[role="feed"],[role="banner"],nav,[role="navigation"],[role="dialog"]'))break;
      if(parent.querySelector('form,h1,h2,[role="search"],nav,[role="navigation"]'))break;
      if(parent.querySelector('.mkp-ext-ranked-results'))break;
      const ids=listingIdsIn(parent);
      if(ids.size!==1||!ids.has(id))break;
      if(Array.from(parent.querySelectorAll('a[href]')).some(link=>!marketplaceListingId(link)))break;
      // Do not swallow a large container around a sole result. A multi-item
      // sibling identifies a real layout cell; otherwise a one-child
      // wrapper is safe to ascend.
      if(Array.from(parent.children).some(child=>child!==cell&&listingIdsIn(child).size))break;
      cell=parent;
      if(cell.parentElement&&Array.from(cell.parentElement.children).some(sibling=>sibling!==cell&&Array.from(listingIdsIn(sibling)).some(other=>other!==id)))break;
    }
    return cell;
  }
  // Some Facebook grids use separate rows rather than one wrapping grid.
  // Flatten only verified groups composed entirely of listing rows, so a
  // later local card can fill an earlier shipped card's position.
  function syncShippingRows(cells,hidden) {
    const rows=new Map(),groups=new Map(),desiredRows=new Set(),desiredGroups=new Set(),desiredCells=new Set();
    for(const cell of cells) {
      const row=cell.parentElement;
      if(!row||row===document.body||!row.parentElement)continue;
      if(!rows.has(row))rows.set(row,new Set());
      rows.get(row).add(cell);
    }
    for(const [row,members] of rows) {
      if(!members.size||Array.from(row.children).some(child=>!rankedNode(child)&&!members.has(child)))continue;
      const parent=row.parentElement;
      if(!groups.has(parent))groups.set(parent,[]);
      groups.get(parent).push(row);
    }
    for(const [group,groupRows] of groups) {
      if(groupRows.length<2||Array.from(group.children).some(child=>!rankedNode(child)&&!groupRows.includes(child)))continue;
      if(!groupRows.some(row=>Array.from(rows.get(row)).some(cell=>hidden.has(cell))))continue;
      // Only flatten a positively identified rows-of-results layout. Avoid
      // altering unrelated feed sections, navigational controls or headings.
      const rowLike=groupRows.every(row=>row.getAttribute('role')==='row'||row.classList.contains('mkp-ext-shipping-row')||
        (typeof getComputedStyle==='function'&&getComputedStyle(row).display.includes('flex')&&getComputedStyle(row).flexDirection==='row'));
      if(!rowLike)continue;
      const columns=Math.max(...groupRows.map(row=>rows.get(row).size));
      if(columns<2||columns>12)continue;
      desiredGroups.add(group);
      if(group.style.getPropertyValue('--bazaar-shipping-columns')!==String(columns))group.style.setProperty('--bazaar-shipping-columns',String(columns));
      for(const row of groupRows) {
        desiredRows.add(row);
        for(const cell of rows.get(row))desiredCells.add(cell);
      }
    }
    const sync=(selector,desired)=>{
      for(const node of document.querySelectorAll('.'+selector))if(!desired.has(node)){
        node.classList.remove(selector);
        if(selector==='mkp-ext-shipping-grid')node.style.removeProperty('--bazaar-shipping-columns');
      }
      for(const node of desired)if(!node.classList.contains(selector))node.classList.add(selector);
    };
    sync('mkp-ext-shipping-grid',desiredGroups);
    sync('mkp-ext-shipping-row',desiredRows);
    sync('mkp-ext-shipping-cell',desiredCells);
  }
  function syncShippingFilter() {
    const existing=Array.from(document.querySelectorAll('.mkp-ext-shipping-hidden'));
    const desired=new Set(), ids=new Set(), cells=new Set();
    if (hideShipping && overlayPage()) {
      const nativeResults=/^\\/marketplace(?:\\/|$)/.test(location.pathname)&&!getActiveItemId();
      for (const anchor of document.querySelectorAll('a[href*="/marketplace/item/"]')) {
        if (panel.contains(anchor)||fab.contains(anchor)||rankedNode(anchor)) continue;
        const id=marketplaceListingId(anchor);
        if (!id) continue;
        const root=listingCardRoot(anchor,id);
        const cell=nativeResults?shippingLayoutCell(root,id):root;
        if(nativeResults)cells.add(cell);
        if (!knownShipOnly(id) && !hasShippingLabel(cell) && !hasShippingLabel(root) && !hasShippingLabel(anchor)) continue;
        ids.add(id);
        if (nativeResults) desired.add(cell);
      }
    }
    syncShippingRows(cells,desired);
    for (const root of existing) if (!desired.has(root)) root.classList.remove('mkp-ext-shipping-hidden');
    for (const root of desired) if (!root.classList.contains('mkp-ext-shipping-hidden')) root.classList.add('mkp-ext-shipping-hidden');
    return ids;
  }

  function readListingFields(anchor,root) {
    const parse=(node)=>{
      const lines=(node.innerText || node.textContent || '').split(/\\n+/).map(value=>value.trim()).filter(Boolean);
      const prices=[],rest=[];let ageText='';
      for(const line of lines) {
        if(shippingLabel(line))continue;
        if(/^free$/i.test(line)||/^\\$\\s*[\\d,]+/.test(line)) {
          const tokens=line.match(/Free|\\$\\s*[\\d,]+(?:\\.\\d{1,2})?/gi)||[line];
          for(const token of tokens){const value=parsePrice(token);if(value!==null)prices.push(value);}
        }else if(/\\b(just now|\\d+\\s*(?:m|min|h|hr|d|w|wk|mo)\\w*\\s*ago)\\b/i.test(line))ageText=line;
        else if(line!==FILTER_PLACEHOLDER)rest.push(line);
      }
      return {known:rest.length>0, title:rest[0]||'Marketplace listing', location:rest[1]||'', price:prices.length?prices[0]:0, originalPrice:prices.length>1&&prices[1]>prices[0]?prices[1]:undefined,age:ageText};
    };
    const fields=parse(anchor);
    if(!fields.known && root && root!==anchor)return parse(root);
    return fields;
  }

  // Native image filter uses the same query/tags as Bazaar's listing overlay.
  // Matching cards are prioritized separately; nonmatches retain placeholders.
  const FILTER_PLACEHOLDER='Does not meet current tag filter criteria';
  const FILTER_IMAGE='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360"><rect width="360" height="360" fill="#000000"/><g fill="#ffffff" font-family="Arial,sans-serif" font-size="18" font-weight="600" text-anchor="middle"><text x="180" y="174">Does not meet current</text><text x="180" y="198">tag filter criteria</text></g></svg>');
  const suppressedImages=new Map();
  let filterFrame=null,filterGeneration=0,lastGateSignature='',lastGateAt=0,lastGatePromise=Promise.resolve({ok:true});
  function activeCriteria() {
    return {
      query:String(state.query||'').trim(),
      tags:(Array.isArray(state.tags)?state.tags:[]).map(t=>String(t).trim()).filter(Boolean),
    };
  }
  function matchesCriteria(hay,criteria) {
    const text=String(hay||'').toLowerCase();
    const tokens=criteria.query.toLowerCase().split(/\\s+/).filter(Boolean);
    const tags=criteria.tags.map(t=>t.toLowerCase());
    return tokens.every(token=>text.includes(token)) && (!tags.length || tags.some(tag=>text.includes(tag)));
  }
  function imageFilterPage() {
    return /^\\/marketplace(?:\\/|$)/.test(location.pathname) && !getActiveItemId();
  }
  function nativeMarketplaceSearch(){
    try{return String(new URL(location.href).searchParams.get('query')||'').trim();}catch(_){return '';}
  }
  function imageFilterActive() {
    const criteria=activeCriteria();
    return (typeof mapOpen==='undefined'||!mapOpen) && state.filterMode===true && imageFilterPage() && Boolean(criteria.query||criteria.tags.length||nativeMarketplaceSearch());
  }
  function gatePhotoUrl(raw) {
    try {
      const url=new URL(raw,location.href);
      return url.protocol==='https:' && /(?:^|\\.)fbcdn\\.net$/i.test(url.hostname)?url.href:'';
    } catch (_) { return ''; }
  }
  function srcsetUrls(raw) {
    return (String(raw||'').match(/https?:\\/\\/[^\\s,]+/g)||[]).map(gatePhotoUrl).filter(Boolean);
  }
  function imageRecord(img,id) {
    let record=suppressedImages.get(img);
    if (record && record.id!==id) {
      // Facebook can recycle image nodes between cards. Never restore another
      // listing's old URL into the new listing.
      img.classList.remove('mkp-ext-filter-image');
      if (img.getAttribute('src')===FILTER_IMAGE) img.removeAttribute('src');
      if (img.getAttribute('alt')===FILTER_PLACEHOLDER) img.removeAttribute('alt');
      suppressedImages.delete(img);record=null;
    }
    return record;
  }
  function pictureSources(img) {
    const picture=img.closest('picture');
    return picture?Array.from(picture.querySelectorAll('source')):[];
  }
  function imageUrls(img,id) {
    const record=imageRecord(img,id);
    const urls=new Set();
    const add=(value)=>{const u=gatePhotoUrl(value);if(u)urls.add(u);};
    add(img.getAttribute('src'));add(img.currentSrc);
    for(const u of srcsetUrls(img.getAttribute('srcset'))) urls.add(u);
    for(const source of pictureSources(img)) for(const u of srcsetUrls(source.getAttribute('srcset'))) urls.add(u);
    if(record) {
      add(record.src);add(record.currentSrc);
      for(const u of srcsetUrls(record.srcset)) urls.add(u);
      for(const value of record.sources.values()) for(const u of srcsetUrls(value)) urls.add(u);
    }
    return urls;
  }
  function suppressListingImage(img,id) {
    let record=imageRecord(img,id);
    if(!record) {
      record={id,src:img.getAttribute('src'),srcset:img.getAttribute('srcset'),alt:img.getAttribute('alt'),currentSrc:img.currentSrc||'',sources:new Map()};
      suppressedImages.set(img,record);
    } else {
      // Capture any newer source that React assigns while suppression is active.
      if(img.getAttribute('src')&&img.getAttribute('src')!==FILTER_IMAGE) record.src=img.getAttribute('src');
      if(img.getAttribute('srcset')) record.srcset=img.getAttribute('srcset');
      if(img.getAttribute('alt')!==FILTER_PLACEHOLDER) record.alt=img.getAttribute('alt');
    }
    for(const source of pictureSources(img)) {
      const srcset=source.getAttribute('srcset');
      if(srcset!==null) record.sources.set(source,srcset);
      if(srcset!==null) source.removeAttribute('srcset');
    }
    if(img.hasAttribute('srcset')) img.removeAttribute('srcset');
    if(img.getAttribute('src')!==FILTER_IMAGE) img.setAttribute('src',FILTER_IMAGE);
    if(img.getAttribute('alt')!==FILTER_PLACEHOLDER) img.setAttribute('alt',FILTER_PLACEHOLDER);
    if(!img.classList.contains('mkp-ext-filter-image')) img.classList.add('mkp-ext-filter-image');
  }
  function restoreListingImage(img,record) {
    if(img.getAttribute('src')===FILTER_IMAGE) {
      if(record.src!==null) img.setAttribute('src',record.src);
      else if(record.currentSrc) img.setAttribute('src',record.currentSrc);
      else img.removeAttribute('src');
    }
    if(!img.hasAttribute('srcset') && record.srcset!==null) img.setAttribute('srcset',record.srcset);
    if(img.getAttribute('alt')===FILTER_PLACEHOLDER) {
      if(record.alt!==null) img.setAttribute('alt',record.alt);else img.removeAttribute('alt');
    }
    for(const [source,value] of record.sources) if(source.parentElement && !source.hasAttribute('srcset')) source.setAttribute('srcset',value);
    img.classList.remove('mkp-ext-filter-image');
    suppressedImages.delete(img);
  }
  function originalListingImage(img) {
    const record=suppressedImages.get(img);
    const raw=record?(record.src||record.currentSrc):img.getAttribute('src')||img.currentSrc;
    if(!raw)return '';
    try {const url=new URL(raw,location.href);return ['https:','http:'].includes(url.protocol)?url.href:'';} catch(_){return '';}
  }
  function listingPhotos(root,anchor) {
    return Array.from(root.querySelectorAll('img')).filter(img=>{
      if(panel.contains(img)||fab.contains(img)) return false;
      const rect=img.getBoundingClientRect();
      // Keep tiny avatars, icons and other decorative UI alone.
      if(rect.width>0&&rect.height>0&&(rect.width<65||rect.height<65)) return false;
      return anchor.contains(img)||Boolean(img.closest('a[href*="/marketplace/item/"]'))||
        (rect.width>=65&&rect.height>=65);
    });
  }
  function classifyListing(anchor,root,criteria) {
    // The existing scanned-item filter matches title and location. Use the
    // same parser for the original grid, including title outside the image link.
    const cached=anchor.closest('.mkp-ext-ranked-native-hidden')&&rankSeen.get(marketplaceListingId(anchor));
    const fields=cached||readListingFields(anchor,root);
    if(!cached&&!fields.known) return null;
    return matchesCriteria(fields.title+' '+fields.location,criteria);
  }
  function filterGateSnapshot(enabled,allow,block,force=false) {
    const data={type:'MKP_IMAGE_FILTER_STATE',enabled,pageUrl:location.href,allow:Array.from(allow),block:Array.from(block)};
    const sig=JSON.stringify(data);
    if(!force&&lastGateSignature===sig&&Date.now()-lastGateAt<10000)return lastGatePromise;
    lastGateSignature=sig;lastGateAt=Date.now();
    const request=sendBg(data).then(result=>{
      if((!result||!result.ok)&&lastGatePromise===request)lastGateSignature='';
      return result;
    });
    lastGatePromise=request;
    return request;
  }
  async function applyNativeImageFilter(force=false) {
    const generation=++filterGeneration;
    const enabled=imageFilterActive();
    const allow=new Set(),block=new Set(),desired=new Map(),known=new Set();
    if(enabled) {
      const criteria=activeCriteria();
      const seenRoots=new Set();
      for(const anchor of document.querySelectorAll('a[href*="/marketplace/item/"]')) {
        if(panel.contains(anchor)||fab.contains(anchor)||rankedNode(anchor))continue;
        const id=marketplaceListingId(anchor);
        if(!id)continue;
        const root=listingCardRoot(anchor,id);
        if(seenRoots.has(root))continue;
        seenRoots.add(root);
        const outcome=classifyListing(anchor,root,criteria);
        const photos=listingPhotos(root,anchor);
        for(const img of photos) {
          known.add(img);
          const urls=imageUrls(img,id);
          if(outcome===false){
            desired.set(img,id);for(const url of urls)block.add(url);
            suppressListingImage(img,id);
          }else{
            // Unknown card text fails open to avoid mislabeling genuine matches.
            for(const url of urls)allow.add(url);
          }
        }
      }
      // A CDN asset shared with a matching card or unrelated page image must
      // remain available, even when another listing is suppressed.
      for(const img of document.querySelectorAll('img')) if(!known.has(img)&&!suppressedImages.has(img)) {
        for(const url of imageUrls(img,''))allow.add(url);
      }
      for(const url of allow)block.delete(url);
    }
    // Restore matching images only after the gate has received the new allow
    // list or disable message; otherwise an old block verdict could cancel them.
    await filterGateSnapshot(enabled,allow,block,force);
    if(generation!==filterGeneration)return;
    rankGateBlocked=new Set(block);
    for(const [img,record] of Array.from(suppressedImages)) {
      if(!desired.has(img)||!img.isConnected)restoreListingImage(img,record);
    }
    if(typeof rankedSection!=='undefined')renderRankedResults();
  }
  function queueNativeImageFilter(force=false) {
    if(filterFrame!==null)return;
    filterFrame=requestAnimationFrame(()=>{
      filterFrame=null;
      applyNativeImageFilter(force).catch(()=>{});
    });
  }
  function filterCriteriaChanged() {
    rankLoadNote='';
    saveState();
    queueNativeImageFilter(true);
    scrapeListings();
    updateView();
  }
  function renderFilterLabel() {
    const criteria=activeCriteria();
    const label=[criteria.query?('Filter: '+criteria.query):'',criteria.tags.length?('Tags: '+criteria.tags.join(', ')):''].filter(Boolean).join(' · ')|| (nativeMarketplaceSearch()?'Search: '+nativeMarketplaceSearch():'');
    filterBar.hidden=!imageFilterPage()||(typeof mapOpen!=='undefined'&&mapOpen);
    const text=state.filterMode?(label||'Choose tags'):'Image filter off';
    if(filterBar.textContent!==text)filterBar.textContent=text;
    filterBar.classList.toggle('mkp-ext-filter-enabled',state.filterMode===true);
    filterBar.setAttribute('aria-pressed',String(state.filterMode===true));
    filterBar.title=state.filterMode?(label?'Image filter enabled — click to turn off: '+label:'Set search or tags in Bazaar'):'Enable image filtering using Bazaar’s search and tags';
    filterToggle.checked=state.filterMode===true;
  }
  function setImageFilterMode(value) {
    if(!value){if(rankPageKey)leaveRankPage(true);else sendBg({type:'MKP_LOADER_RELEASE'});}
    state.filterMode=Boolean(value);
    if(state.filterMode&&!activeCriteria().query&&!activeCriteria().tags.length&&!nativeMarketplaceSearch()) {
      state.open=true;
      filterCriteriaChanged();
      searchInput.focus();
      return;
    }
    filterCriteriaChanged();
  }

  // Ranked tag results are an in-page section, separate from React's managed
  // cards. Native cards are only concealed after the ranked section is mounted.
  const rankSeen=new Map(),rankDistances=new Map(),rankCards=new Map(),rankFreshIds=new Set();
  let rankGateBlocked=new Set();
  let rankPageKey='',rankRenderSig='',rankWorker=false,rankLoadToken=0,rankLoading=false,rankLoadNote='',rankLoadCycle=0;
  let rankFallbackAvailable=false,rankFallbackLoading=false;
  let rankNativeCells=new Map();
  // A session snapshot belongs to one tab and one Marketplace feed URL.
  // Keep listing metadata, not React DOM or Facebook application state.
  const rankCacheChecked=new Set();
  let rankRestorePending=false,rankRestoreSerial=0,rankSaveTimer=null,rankScrollTimer=null;
  let rankLastScroll={top:0,anchorId:'',offset:0},rankPendingScroll=null,rankScrollFrame=false;
  // Persistent cache is keyed by the native Marketplace search URL plus
  // Bazaar search/tag criteria, not by tab. Never save photos themselves.
  let archiveIdentity=null,archiveHydrating=false,archiveToken=0,archiveDirty=false,archiveTimer=null,archiveSavedAt=0,archiveSuppressedKey='';
  let archiveListBusy=false,archiveListAt=0,archiveStartedAt=0;
  function archiveMatches(identity) {
    return Array.from(rankSeen.values()).filter(it=>
      (!hideShipping||!isShipped(it))&&matchesCriteria(it.title+' '+it.location,identity));
  }
  function archiveLabel(identity) {
    const native=new URL(identity.page).searchParams.get('query');
    return [native,identity.query,identity.tags.join(', ')].filter(Boolean).filter((value,i,a)=>a.indexOf(value)===i).join(' · ')||'Marketplace';
  }
  function flushSearchArchive(force=false) {
    if(archiveTimer!==null){clearTimeout(archiveTimer);archiveTimer=null;}
    if(!archiveIdentity||!archiveDirty||archiveHydrating||state.searchCacheEnabled!==true||archiveSuppressedKey===archiveIdentity.key)return Promise.resolve({ok:false});
    if(!force&&Date.now()-archiveStartedAt<1000)return Promise.resolve({ok:false});
    const identity=archiveIdentity,items=archiveMatches(identity);
    if(!items.length)return Promise.resolve({ok:false});
    archiveDirty=false;
    return sendBg({type:'MKP_SEARCH_CACHE_SAVE',pageUrl:identity.page,criteria:identity,items}).then(reply=>{
      if(!reply?.ok&&archiveIdentity?.key===identity.key)archiveDirty=true;
      if(reply?.summary&&typeof archiveDetails!=='undefined'&&archiveDetails.open)renderSearchCacheList(reply.summary);
      return reply;
    });
  }
  function queueSearchArchiveSave() {
    if(!archiveIdentity||archiveHydrating||state.searchCacheEnabled!==true||archiveTimer!==null||!archiveDirty||archiveSuppressedKey===archiveIdentity.key)return;
    archiveTimer=setTimeout(()=>{archiveTimer=null;flushSearchArchive();},1200);
  }
  function stopSearchArchive() {
    flushSearchArchive();archiveToken++;archiveIdentity=null;archiveHydrating=false;archiveDirty=false;archiveSavedAt=0;archiveSuppressedKey='';
    if(archiveTimer!==null){clearTimeout(archiveTimer);archiveTimer=null;}
  }
  function syncSearchArchive() {
    // The tab snapshot is applied first; then add any older persistent cards
    // that are absent from the currently rendered feed, without overriding
    // newly observed price or location data.
    if(rankRestorePending)return;
    const identity=imageFilterActive()&&state.searchCacheEnabled===true?searchArchiveIdentity(currentRankPage(),activeCriteria()):null;
    if(identity?.key===archiveIdentity?.key)return;
    stopSearchArchive();
    if(!identity)return;
    archiveIdentity=identity;archiveHydrating=true;archiveStartedAt=Date.now();
    const token=++archiveToken;
    sendBg({type:'MKP_SEARCH_CACHE_LOAD',pageUrl:identity.page,criteria:identity}).then(reply=>{
      if(token!==archiveToken||archiveIdentity?.key!==identity.key||!imageFilterActive())return;
      archiveHydrating=false;
      const saved=reply?.ok&&reply.search;
      if(saved&&Array.isArray(saved.items)){
        const known=new Map(saved.items.map(item=>[item.id,item]));
        for(const it of saved.items)if(!rankSeen.has(it.id)){
          rankSeen.set(it.id,{...it,sequence:rankSeen.size});
        }
        archiveSavedAt=saved.savedAt;
        archiveDirty=archiveMatches(identity).some(it=>{
          const old=known.get(it.id);
          return !old||it.title!==old.title||it.price!==old.price||it.location!==old.location||it.image!==old.image||!!it.shipped!==!!old.shipped;
        });
      }else archiveDirty=archiveMatches(identity).length>0;
      renderRankedResults();pumpRankDistances();if(state.open)updateView();
      queueSearchArchiveSave();
    }).catch(()=>{
      if(token!==archiveToken)return;
      archiveHydrating=false;archiveDirty=archiveMatches(identity).length>0;renderRankedResults();pumpRankDistances();queueSearchArchiveSave();
    });
  }
  function renderSearchCacheList(reply) {
    if(!reply?.ok)return;
    const kb=Math.ceil(reply.bytes/1024);
    archiveSummaryLabel.textContent='Cached searches ('+reply.entries.length+' · '+kb+' KB / 2 MB)';
    archiveUsage.textContent=kb+' KB stored · no image files · up to 30 days';
    archiveList.replaceChildren();
    if(!reply.entries.length){archiveList.append(el('div','mkp-ext-archive-note','No cached searches yet.'));return;}
    for(const entry of reply.entries){
      const row=el('div','mkp-ext-archive-row');
      const open=el('button','mkp-ext-archive-open');
      open.type='button';open.append(el('strong','',archiveLabel(entry)),el('span','mkp-ext-archive-note',entry.count+' results · '+new Date(entry.savedAt).toLocaleDateString()));
      open.onclick=()=>openCachedSearch(entry);
      const remove=el('button','mkp-ext-icon-btn','×');remove.type='button';
      remove.title='Remove this cached search';remove.setAttribute('aria-label','Remove '+archiveLabel(entry));
      remove.onclick=async()=>{
        if(archiveIdentity?.key===entry.key){archiveSuppressedKey=entry.key;archiveDirty=false;if(archiveTimer!==null){clearTimeout(archiveTimer);archiveTimer=null;}}
        const result=await sendBg({type:'MKP_SEARCH_CACHE_REMOVE',key:entry.key});renderSearchCacheList(result);
      };
      row.append(open,remove);archiveList.append(row);
    }
  }
  async function refreshSearchCacheList(force=false) {
    if(archiveListBusy||(!force&&Date.now()-archiveListAt<3000))return;
    archiveListBusy=true;
    const response=await sendBg({type:'MKP_SEARCH_CACHE_LIST'});
    archiveListBusy=false;archiveListAt=Date.now();
    if(response?.ok)renderSearchCacheList(response);
    else archiveUsage.textContent='Search cache unavailable';
  }
  async function openCachedSearch(entry) {
    const identity=searchArchiveIdentity(entry.page,entry);
    if(!identity)return;
    await flushSearchArchive(true);
    state.searchCacheEnabled=true;
    if(extApi)await extApi.storage.local.set({[SEARCH_ARCHIVE_PREF]:true}).catch(()=>{});state.filterMode=true;state.query=identity.query;state.tags=identity.tags;state.activeFavId=null;
    archiveSuppressedKey='';
    await saveState();
    if(currentRankPage()===identity.page){stopSearchArchive();filterCriteriaChanged();}
    else location.assign(identity.page);
  }
  function setSearchArchiveEnabled(value) {
    state.searchCacheEnabled=Boolean(value);
    if(extApi)extApi.storage.local.set({[SEARCH_ARCHIVE_PREF]:state.searchCacheEnabled}).catch(()=>{});
    if(!value){archiveDirty=false;stopSearchArchive();}
    else{archiveSuppressedKey='';syncSearchArchive();}
    saveState();refreshSearchCacheList(true);
  }
  function currentRankPage(){return location.href.split('#')[0];}
  function captureRankScroll() {
    if(rankLoading||rankRestorePending||rankPendingScroll||rankPageKey!==currentRankPage())return rankLastScroll;
    const first=Array.from(rankNativeCells.values()).find(cell=>cell.isConnected)||rankedSection;
    const scroller=rankScrollContainer(first);
    let anchorId='',offset=0;
    // Select the first visible result in distance order, so the same card
    // remains in view even if Facebook changes the feed's scroll height.
    for(const [id,entry] of rankCards){
      if(!entry.node.isConnected)continue;
      const rect=entry.node.getBoundingClientRect();
      if(rect.bottom>72&&rect.top<(window.innerHeight||800)){
        if(!anchorId||rect.top<offset){anchorId=id;offset=rect.top;}
      }
    }
    rankLastScroll={top:Number(scroller&&scroller.scrollTop)||0,anchorId,offset};
    return rankLastScroll;
  }
  function rankFeedSnapshot() {
    const homeKey=homeDistanceKey(state.home),distances=[];
    const all=Array.from(rankSeen.values());
    const criteria=activeCriteria();
    // Preserve matching cards first if a particularly large feed must be capped.
    const priority=all.filter(it=>(!hideShipping||!isShipped(it))&&matchesCriteria(it.title+' '+it.location,criteria));
    const matched=new Set(priority.map(it=>it.id));
    const cachedItems=[...priority.filter(it=>rankFreshIds.has(it.id)),...priority.filter(it=>!rankFreshIds.has(it.id)),...all.filter(it=>!matched.has(it.id))].slice(0,1500);
    const keys=new Set(cachedItems.map(rankDistanceKey).filter(Boolean));
    for(const key of keys){
      const value=rankDistances.get(key);
      if(value&&(Number.isFinite(value.miles)||value.failed))distances.push({key,...value,at:value.at||Date.now()});
    }
    return {at:Date.now(),items:cachedItems,homeKey,distances,freshIds:Array.from(rankFreshIds),scroll:rankLastScroll};
  }
  function saveRankFeedNow(capture=true) {
    if(rankSaveTimer!==null){clearTimeout(rankSaveTimer);rankSaveTimer=null;}
    if(!rankPageKey||rankRestorePending||!rankSeen.size)return Promise.resolve({ok:false});
    if(capture)captureRankScroll();
    const pending=sendBg({type:'MKP_RANK_FEED_SAVE',pageUrl:rankPageKey,snapshot:rankFeedSnapshot()});
    return capture?Promise.all([pending,flushSearchArchive(true)]).then(([session])=>session):pending;
  }
  function queueRankFeedSave() {
    if(!rankPageKey||rankRestorePending||rankSaveTimer!==null)return;
    rankSaveTimer=setTimeout(()=>{rankSaveTimer=null;saveRankFeedNow(false);},300);
  }
  function queueRankScrollSave() {
    if(!imageFilterActive()||!rankPageKey||rankLoading||rankRestorePending||rankPendingScroll)return;
    if(rankScrollTimer!==null)clearTimeout(rankScrollTimer);
    rankScrollTimer=setTimeout(()=>{rankScrollTimer=null;captureRankScroll();queueRankFeedSave();},180);
  }
  function leaveRankPage(discard=false) {
    if(!rankPageKey)return;
    if(discard){
      sendBg({type:'MKP_LOADER_RELEASE'});
      flushSearchArchive(true);
      if(rankSaveTimer!==null)clearTimeout(rankSaveTimer);
      rankSaveTimer=null;
      sendBg({type:'MKP_RANK_FEED_DELETE',pageUrl:rankPageKey});
    }else {saveRankFeedNow(rankPageKey===currentRankPage());flushSearchArchive(true);}
    if(rankScrollTimer!==null){clearTimeout(rankScrollTimer);rankScrollTimer=null;}
    stopSearchArchive();
    rankRestoreSerial++;rankRestorePending=false;rankPendingScroll=null;rankScrollFrame=false;
    applyRankedConcealment([],false);resetRankFeed();rankPageKey='';
  }
  function mergeRestoredRankFeed(feed) {
    if(!feed||!Array.isArray(feed.items))return;
    const fresh=new Map(rankSeen);
    rankSeen.clear();rankFreshIds.clear();
    for(const id of (feed.freshIds||[]))rankFreshIds.add(String(id));
    const cached=feed.items.slice().sort((a,b)=>a.sequence-b.sequence);
    for(const item of cached)if(item&&item.id)rankSeen.set(item.id,item);
    // Freshly rendered native text is authoritative if Facebook updated a listing.
    for(const [id,item] of fresh){
      const old=rankSeen.get(id);rankSeen.set(id,{...item,sequence:old?old.sequence:rankSeen.size});
    }
    const home=homeDistanceKey(state.home);
    if(home&&feed.homeKey===home){
      for(const rec of (feed.distances||[])){
        if(!rec.key||!rec.key.startsWith(home+':'))continue;
        const old=rankDistances.get(rec.key);
        if(old&&Number.isFinite(old.miles))continue;
        if(Number.isFinite(rec.miles)&&rec.miles>=0&&Date.now()-rec.at<14*86400000){
          rankDistances.set(rec.key,{miles:rec.miles,at:rec.at});rankCacheChecked.add(rec.key);
        }else if(rec.failed&&Date.now()-rec.at<15*60000){
          rankDistances.set(rec.key,{failed:true,at:rec.at});rankCacheChecked.add(rec.key);
        }
      }
    }
    if(feed.scroll){rankLastScroll=feed.scroll;rankPendingScroll=feed.scroll;}
  }
  function prepareRankPage() {
    const page=currentRankPage();
    if(!imageFilterActive()){if(rankPageKey&&!getActiveItemId())sendBg({type:'MKP_LOADER_RELEASE'});leaveRankPage();return;}
    if(rankPageKey===page)return;
    leaveRankPage();
    rankPageKey=page;rankLastScroll={top:0,anchorId:'',offset:0};
    const token=++rankRestoreSerial;
    rankRestorePending=true;
    // The feed may be restored from a different document or background event
    // page. Do not start routing or overwrite it with an empty scan.
    sendBg({type:'MKP_RANK_FEED_LOAD',pageUrl:page}).then(reply=>{
      if(token!==rankRestoreSerial||rankPageKey!==page||page!==currentRankPage()||!imageFilterActive())return;
      if(reply&&reply.ok&&reply.feed)mergeRestoredRankFeed(reply.feed);
      rankRestorePending=false;
      syncSearchArchive();renderRankedResults();pumpRankDistances();
      if(state.open)updateView();
      queueRankFeedSave();
    }).catch(()=>{
      if(token!==rankRestoreSerial)return;
      rankRestorePending=false;syncSearchArchive();renderRankedResults();pumpRankDistances();
    });
  }
  function restoreRankScroll() {
    if(!rankPendingScroll||rankScrollFrame||!rankedSection.isConnected)return;
    rankScrollFrame=true;
    const page=rankPageKey,token=rankRestoreSerial;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      rankScrollFrame=false;
      if(page!==rankPageKey||token!==rankRestoreSerial||!imageFilterActive()||!rankPendingScroll)return;
      if(!rankedSection.isConnected)return;
      const target=rankPendingScroll,first=Array.from(rankNativeCells.values()).find(cell=>cell.isConnected)||rankedSection;
      const scroll=rankScrollContainer(first);
      const entry=rankCards.get(target.anchorId);
      if(entry&&entry.node.isConnected){
        const rect=entry.node.getBoundingClientRect();
        scroll.scrollTop=Math.max(0,scroll.scrollTop+rect.top-target.offset);
      }else scroll.scrollTop=target.top;
      rankPendingScroll=null;
      captureRankScroll();queueRankFeedSave();
    }));
  }
  function saveBeforeRankNavigation(event) {
    if(!imageFilterActive()||!rankPageKey||rankRestorePending)return;
    const node=event.target&&event.target.closest&&event.target.closest('a[href*="/marketplace/item/"]');
    if(node&&marketplaceListingId(node))saveRankFeedNow();
  }

  function rankedNode(node) {
    return Boolean(node&&node.closest&&node.closest('.mkp-ext-ranked-results'));
  }
  function rankCity(locationText) {
    const value=String(locationText||'').trim().split(/[·•]/)[0].trim();
    const city=normalizeRankCity(value);
    return city?city.label:'';
  }
  function rankDistanceKey(item) {
    const city=rankCity(item.location),home=homeDistanceKey(state.home);
    return city&&home?home+':'+city.toLowerCase():'';
  }
  function rankMiles(item) {
    const record=rankDistances.get(rankDistanceKey(item));
    return record&&Number.isFinite(record.miles)&&record.miles>=0?record.miles:null;
  }
  function findNativeHideControl(id,cell=rankNativeCells.get(id)) {
    if(!cell?.isConnected)return null;
    const ids=listingIdsIn(cell);
    if(ids.size!==1||!ids.has(id))return null;
    const candidates=Array.from(cell.querySelectorAll('button,[role="button"]')).filter(node=>{
      if(node.disabled||node.getAttribute('aria-disabled')==='true'||node.closest('[hidden],[aria-hidden="true"],[role="dialog"],[role="menu"]'))return false;
      return [node.getAttribute('aria-label'),node.getAttribute('title'),node.textContent].some(label=>/^(?:hide|hide (?:this )?(?:listing|item|product))$/i.test(String(label||'').trim().replace(/\\s+/g,' ')));
    });
    // A single unambiguous, native listing action is safe to delegate to.
    return candidates.length===1?candidates[0]:null;
  }
  function nativeHiddenNotice(cell) {
    return Boolean(cell&&Array.from(cell.querySelectorAll('span,div,p')).some(node=>/^(?:listing hidden|item hidden|you hid this listing|you have hidden this listing)$/i.test(String(node.textContent||'').trim())));
  }
  async function clickNativeHide(id,cell,allowed=()=>true) {
    const native=findNativeHideControl(id,cell);
    if(!native||!allowed())return {ok:false,requested:false};
    try{native.click();}catch(_){return {ok:false,requested:false};}
    // The click alone is not confirmation. Wait for native removal or the
    // native hidden notice, preserving Facebook's own feedback/Undo.
    for(let i=0;i<10;i++){
      if(!allowed())return {ok:false,requested:true};
      if(!cell.isConnected||!listingIdsIn(cell).has(id)||nativeHiddenNotice(cell))return {ok:true,requested:true};
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    return {ok:false,requested:true};
  }
  const nativeHidePending=new Set();
  async function hideRankedItem(item) {
    if(!imageFilterActive()||nativeHidePending.has(item.id))return;
    const page=rankPageKey,cell=rankNativeCells.get(item.id),id=item.id;
    nativeHidePending.add(id);
    try{
      let result=await clickNativeHide(id,cell,()=>rankPageKey===page&&imageFilterActive());
      if(!result.requested&&rankPageKey===page&&imageFilterActive())result=await sendBg({type:'MKP_LOADER_NATIVE_HIDE',id,pageUrl:page})||{};
      if(result.ok&&result.requested){
        if(rankPageKey===page){
          rankSeen.delete(id);rankFreshIds.delete(id);
          rankLoadNote='Facebook hid the listing.';
          renderRankedResults();if(state.open)updateView();
        }
        await sendBg({type:'MKP_NATIVE_HIDE_EVICT',id,pageUrl:page});
      }else if(rankPageKey===page){
        rankLoadNote=result.requested?'Facebook Hide was requested, but confirmation was not observed.':'Native Facebook Hide is unavailable for this cached result. Turn off tag mode and use the original listing if it is still loaded.';
        renderRankedResults();if(state.open)updateView();
      }
    }finally{nativeHidePending.delete(id);}
  }
  function sortedRankResults() {
    const criteria=activeCriteria();
    return Array.from(rankSeen.values()).filter(it=>
      (!hideShipping||!isShipped(it))&&matchesCriteria(it.title+' '+it.location,criteria)
    ).sort((a,b)=>{
      const af=rankFreshIds.has(a.id),bf=rankFreshIds.has(b.id);
      if(af!==bf)return af?-1:1;
      // Sort each group by driving distance; retain discovery order for ties or unknown distances.
      const am=rankMiles(a),bm=rankMiles(b);
      return (am===null?Infinity:am)-(bm===null?Infinity:bm)||a.sequence-b.sequence;
    });
  }
  function resetRankFeed() {
    rankSeen.clear();rankNativeCells.clear();rankFreshIds.clear();rankLoadCycle=0;
    for(const entry of rankCards.values())entry.node.remove();
    rankCards.clear();rankRenderSig='';
    rankLoadToken++;rankLoading=false;rankLoadNote='';rankFallbackAvailable=false;rankFallbackLoading=false;
  }
  function rememberRankResults(collected,cells) {
    if(!imageFilterActive()) {resetRankFeed();rankPageKey='';return;}
    // Strip only the fragment: a change to Facebook's search/category is a new feed.
    const pageKey=location.href.split('#')[0];
    if(rankPageKey!==pageKey){resetRankFeed();rankPageKey=pageKey;}
    rankNativeCells=cells;
    let changed=false;
    for(const it of collected){
      const old=rankSeen.get(it.id);
      if(rankLoading&&!old)rankFreshIds.add(it.id);
      const next={...it,sequence:old?old.sequence:rankSeen.size};
      if(old&&old.age===it.age&&Number.isFinite(old.postedAt))next.postedAt=old.postedAt;
      if(!old||[it.title,it.location,it.price,it.originalPrice,it.image,it.shipped,it.age].some((value,i)=>value!==[old.title,old.location,old.price,old.originalPrice,old.image,old.shipped,old.age][i])){
        changed=true;
        if(archiveIdentity&&!archiveHydrating&&matchesCriteria(it.title+' '+it.location,archiveIdentity))archiveDirty=true;
      }
      rankSeen.set(it.id,next);
    }
    if(changed){queueRankFeedSave();queueSearchArchiveSave();}
    // Keep previously observed cards through virtualization and history navigation.
  }
  function rankedMount() {
    const first=Array.from(rankNativeCells.values()).find(cell=>cell.isConnected&&!cell.closest('[role="dialog"]'));
    if(!first){
      if(rankedSection.isConnected)return {parent:rankedSection.parentElement,before:rankedSection};
      if(!rankSeen.size)return null;
      const main=Array.from(document.querySelectorAll('main,[role="main"]')).find(node=>!node.closest('[role="dialog"],nav')&&node.getClientRects().length);
      return main?{parent:main,before:main.children[0]||null}:null;
    }
    let group=first,parent=first.parentElement;
    // Prefer mounting before the entire first results container when it is
    // a recognizable grid/row, not inside a Facebook link or card.
    for(let depth=0;parent&&parent!==document.body&&depth<8;depth++){
      if(parent.matches('main,[role="main"],[role="feed"]'))break;
      if(parent.matches('nav,[role="navigation"],header,[role="banner"],[role="dialog"],a,button'))return null;
      if(listingIdsIn(parent).size>1){group=parent;parent=parent.parentElement;break;}
      group=parent;parent=parent.parentElement;
    }
    if(!parent||!group.isConnected||(parent===document.body&&!group.matches('[role="grid"],[role="feed"],main,[role="main"]'))||parent.closest('a,button,nav,[role="navigation"],[role="dialog"]'))return null;
    return {parent,before:group};
  }
  function applyRankedConcealment(results,mounted) {
    const ids=new Set(results.map(it=>it.id)),desired=new Set();
    if(mounted)for(const [id,cell] of rankNativeCells)if(ids.has(id)&&cell.isConnected){desired.add(cell);cell.dataset.bazaarRankId=id;}
    for(const node of document.querySelectorAll('.mkp-ext-ranked-native-hidden'))if(!desired.has(node))node.classList.remove('mkp-ext-ranked-native-hidden');
    for(const node of desired)if(!node.classList.contains('mkp-ext-ranked-native-hidden'))node.classList.add('mkp-ext-ranked-native-hidden');
    if(mounted){const hidden=new Set([...desired,...document.querySelectorAll('.mkp-ext-shipping-hidden')]);syncShippingRows(new Set(rankNativeCells.values()),hidden);}
  }
  function rankBadge(item) {
    const miles=rankMiles(item),key=rankDistanceKey(item);
    if(miles!==null){
      const badge=el('span','mkp-ext-rank-mileage mkp-ext-distance-'+distanceBand(miles),'~'+Number(miles.toFixed(1))+' mi');
      badge.title='Approximate driving distance from Home ZIP to '+rankCity(item.location)+' city center';
      return badge;
    }
    const label=!homeDistanceKey(state.home)?'Verify Home ZIP':!key||rankDistances.get(key)?.failed?'Distance unavailable':!rankCacheChecked.has(key)?'Checking cache…':'Calculating…';
    return el('span','mkp-ext-rank-mileage mkp-ext-rank-unknown',label);
  }
  function buildRankCard(item) {
    const card=el('div','mkp-ext-ranked-card');
    card.dataset.bazaarSavedId=item.id;applySavedOutline(card,item.id);
    const link=el('a','mkp-ext-ranked-link');
    link.href=item.url;
    link.onclick=(event)=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      if(!imageFilterActive()||!rankPageKey)return;
      event.preventDefault();
      const destination=link.href;
      Promise.race([saveRankFeedNow(),new Promise(resolve=>setTimeout(resolve,220))]).then(()=>location.assign(destination));
    };
    const isFresh=rankFreshIds.has(item.id),photoWrap=el('div','mkp-ext-ranked-photo-wrap');
    if(isFresh)card.classList.add('mkp-ext-ranked-fresh');
    if(item.image&&isSafeHttps(item.image)&&!rankGateBlocked.has(item.image)){
      const img=el('img','mkp-ext-ranked-photo');
      img.src=item.image;img.alt=item.title;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
      img.onerror=()=>{if(img.isConnected)img.replaceWith(el('div','mkp-ext-ranked-photo mkp-ext-ranked-no-photo','Photo unavailable — open listing'));};photoWrap.append(img);
    }else photoWrap.append(el('div','mkp-ext-ranked-photo mkp-ext-ranked-no-photo',rankGateBlocked.has(item.image)?'Loading image…':'Image unavailable'));
    if(isFresh)photoWrap.append(el('span','mkp-ext-ranked-fresh-label','Freshly Loaded'));
    link.append(photoWrap);
    const body=el('div','mkp-ext-ranked-card-body');
    body.append(el('strong','mkp-ext-ranked-price',item.price===0?'Free':'$'+item.price.toLocaleString()));
    body.append(el('div','mkp-ext-ranked-title',item.title));
    const locationRow=el('div','mkp-ext-ranked-location');
    locationRow.append(el('span','',item.location||'Location unavailable'),rankBadge(item));body.append(locationRow);
    link.append(body);
    const hide=el('button','mkp-ext-ranked-hide','×');
    hide.type='button';hide.setAttribute('aria-label','Hide listing');
    hide.title='Hide listing on Facebook';
    hide.onclick=event=>{event.preventDefault();event.stopPropagation();hideRankedItem(item);};
    card.append(link,hide);return card;
  }
  function captureLoadViewport() {
    if(!rankedSection.isConnected)return null;
    const scroll=rankScrollContainer(rankedSection),top=Number(scroll.scrollTop)||0;
    const sectionTop=rankedSection.getBoundingClientRect().top;
    // At the beginning of the grid, show the newly inserted cards. Further
    // down, retain the first visible listing at its current screen offset.
    let anchorId='',offset=0;
    if(top>24&&sectionTop< -64){
      for(const [id,entry] of rankCards){
        if(!entry.node.isConnected)continue;
        const rect=entry.node.getBoundingClientRect();
        if(rect.bottom>72&&rect.top<(window.innerHeight||800)&&(!anchorId||rect.top<offset)){
          anchorId=id;offset=rect.top;
        }
      }
    }
    return {scroll,top,anchorId,offset};
  }
  function preserveLoadViewport(target) {
    if(!target||rankPendingScroll)return;
    const entry=rankCards.get(target.anchorId);
    const top=entry?.node.isConnected?Math.max(0,target.scroll.scrollTop+entry.node.getBoundingClientRect().top-target.offset):target.top;
    if(Math.abs((Number(target.scroll.scrollTop)||0)-top)>1)target.scroll.scrollTop=top;
  }
  function renderRankedResults() {
    const active=imageFilterActive();
    if(typeof rankedFallbackBtn!=='undefined')rankedFallbackBtn.hidden=!active||!rankFallbackAvailable||rankLoading;
    resultsBar.hidden=!active;
    if(!active){
      applyRankedConcealment([],false);
      if(rankedSection.isConnected)rankedSection.remove();
      rankRenderSig='';return;
    }
    if(rankRestorePending){if(resultsCount.textContent!=='Restoring…')resultsCount.textContent='Restoring…';loadMoreBtn.disabled=true;return;}
    const viewport=!rankFallbackLoading&&(rankLoading||rankFreshIds.size)?captureLoadViewport():null;
    const results=sortedRankResults(),mount=rankedMount();
    const label=results.length+' '+(results.length===1?'Result':'Results');
    if(resultsCount.textContent!==label)resultsCount.textContent=label;
    const buttonLabel=rankLoading?'Loading '+rankLoadCycle+'/5…':'Load More';
    if(loadMoreBtn.textContent!==buttonLabel)loadMoreBtn.textContent=buttonLabel;
    loadMoreBtn.disabled=rankLoading;
    loadMoreBtn.title=rankLoadNote||'Load up to five batches in a hidden Marketplace tab';
    resultsBar.title=rankLoadNote||'Matching loaded Marketplace listings';
    if(mount&&rankedSection!==mount.before&&
      (rankedSection.parentElement!==mount.parent||rankedSection.nextSibling!==mount.before))mount.parent.insertBefore(rankedSection,mount.before);
    if(!mount&&rankedSection.isConnected)rankedSection.remove();
    const mounted=rankedSection.isConnected;
    applyRankedConcealment(results,mounted);
    if(!mounted)return;
    const status=rankLoadNote||(archiveHydrating?'Checking cached search…':archiveSavedAt?'Cached search from '+new Date(archiveSavedAt).toLocaleDateString()+' · prices and availability may have changed.':null)||(!homeDistanceKey(state.home)?'Set or verify your Home ZIP in Bazaar to estimate distances.':results.length?'Approximate driving miles to visible listing cities.':'No matching listings loaded yet.');
    const keyFor=it=>JSON.stringify([it.id,it.title,it.price,it.location,it.image,rankDistanceKey(it),rankMiles(it),rankDistances.get(rankDistanceKey(it))?.failed,rankCacheChecked.has(rankDistanceKey(it)),rankGateBlocked.has(it.image),rankFreshIds.has(it.id)]);
    const sig=JSON.stringify([status,...results.map(keyFor)]);
    if(sig===rankRenderSig){preserveLoadViewport(viewport);restoreRankScroll();return;}
    rankRenderSig=sig;
    rankedMessage.textContent=status;
    const desired=new Set(results.map(it=>it.id));
    for(const [id,entry] of rankCards)if(!desired.has(id)){entry.node.remove();rankCards.delete(id);}
    // Reuse unchanged cards as mileage estimates arrive. This preserves the
    // decoded photo and avoids reloading every result on each route response.
    for(let index=0;index<results.length;index++){
      const it=results[index],key=keyFor(it);
      let entry=rankCards.get(it.id);
      if(!entry||entry.key!==key){
        if(entry)entry.node.remove();
        entry={key,node:buildRankCard(it)};rankCards.set(it.id,entry);
      }
      const before=rankedGrid.children[index]||null;
      if(before!==entry.node)rankedGrid.insertBefore(entry.node,before);
    }
    preserveLoadViewport(viewport);restoreRankScroll();
  }
  async function pumpRankDistances() {
    if(rankWorker||rankRestorePending||archiveHydrating||!imageFilterActive()||!homeDistanceKey(state.home)||document.visibilityState==='hidden')return;
    const results=sortedRankResults(),home=state.home,homeKey=homeDistanceKey(home);
    const missing=new Map();
    for(const it of results){
      const key=rankDistanceKey(it),record=rankDistances.get(key);
      if(record&&record.at&&Date.now()-record.at>=(record.failed?15*60000:14*86400000)){rankDistances.delete(key);rankCacheChecked.delete(key);}
      if(key&&!rankDistances.has(key)&&!rankCacheChecked.has(key))missing.set(key,rankCity(it.location));
    }
    // One batch storage read before the route queue, even on a fresh document
    // or when the user upgrades from a build which had no feed snapshot.
    if(missing.size){
      const batch=Array.from(missing).slice(0,1000);
      rankWorker=true;
      const reply=await sendBg({type:'MKP_RANK_CACHE_READ',cities:batch.map(entry=>entry[1]),homeLat:home.lat,homeLng:home.lng});
      for(const [key] of batch)rankCacheChecked.add(key);
      if(reply&&reply.ok)for(const record of (reply.records||[])){
        const city=rankCity(record.city),key=homeKey+':'+city.toLowerCase();
        if(!missing.has(key))continue;
        if(Number.isFinite(record.miles)&&record.miles>=0)rankDistances.set(key,{miles:record.miles,at:record.at||Date.now()});
        else if(record.failed)rankDistances.set(key,{failed:true,at:record.at||Date.now()});
      }
      rankWorker=false;
      if(imageFilterActive()){renderRankedResults();queueRankFeedSave();if(state.open)updateView();setTimeout(pumpRankDistances,50);}
      return;
    }
    const next=results.find(it=>{const key=rankDistanceKey(it);return key&&!rankDistances.has(key);});
    if(!next)return;
    const key=rankDistanceKey(next),city=rankCity(next.location);
    rankWorker=true;rankDistances.set(key,{pending:true});
    const reply=await sendBg({type:'MKP_RANK_CITY_DISTANCE',city,homeLat:home.lat,homeLng:home.lng});
    rankDistances.set(key,reply&&reply.ok&&Number.isFinite(reply.miles)?{miles:reply.miles,at:Date.now()}:{failed:true,at:Date.now()});
    rankWorker=false;
    if(imageFilterActive()){
      renderRankedResults();queueRankFeedSave();
      // Also keep the existing Bazaar popout's distance ordering current.
      if(state.open)updateView();
      setTimeout(pumpRankDistances,50);
    }
  }
  function rankScrollContainer(cell) {
    for(let node=cell&&cell.parentElement;node&&node!==document.body;node=node.parentElement){
      const style=getComputedStyle(node);
      if(/auto|scroll/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+10)return node;
    }
    return document.scrollingElement||document.documentElement;
  }
  function loaderIssueText(reason) {
    const descriptions={
      invalid_page:'The Marketplace search could not be verified.',
      owner_search_changed:'The current Marketplace search changed or Firefox withheld its URL.',
      tabs_unavailable:'Firefox did not make its background tab API available.',
      tab_create_failed:'Firefox could not open an inactive helper tab.',
      tab_navigation_failed:'Firefox could not navigate the helper tab.',
      helper_closed:'Firefox confirmed the hidden helper tab is no longer present. Click Load More to start it again.',
      helper_check_failed:'Firefox could not confirm the helper tab status; it may still be open. Click Load More to retry.',
      helper_released:'The helper was released or made visible. Click Load More to start a new hidden helper.',
      helper_discarded:'Firefox suspended the hidden helper and could not restore it. Click Load More to retry.',
      helper_hide_permission:'Enable hidden background loading in Bazaar’s Firefox toolbar menu, then click Load More again.',
      helper_hide_unsupported:'This Firefox version does not support hidden tabs. Use Load here if you want to load from the current page.',
      helper_hide_failed:'Firefox could not hide the helper tab. Bazaar will not start a visible helper search.',
      helper_active:'The helper tab became active. Return to your original search and click Load More.',
      helper_start_timeout:'Facebook is taking too long to initialize the background tab. Click Load More again to reuse it.',
      helper_role_failed:'The background tab did not initialize Bazaar. Refresh Marketplace and try again.',
      helper_paused:'Firefox or Facebook paused the inactive helper tab. Click Load More again or use the optional in-page loader.',
      facebook_signin:'Facebook requested sign-in or verification in the helper tab. Your normal search has not been changed.',
      different_search:'Facebook redirected the helper to a different search.',
      worker_error:'The helper could not read the rendered Marketplace cards.',
      cancelled:'The background load was cancelled.',
      background_unreachable:'The extension background could not be reached. Refresh Marketplace and try again.',
      helper_unavailable:'The helper tab could not be connected.'
    };
    return descriptions[reason]||'The background loader could not continue ('+reason+').';
  }
  async function loadMoreRankResults() {
    if(rankLoading||rankRestorePending||!imageFilterActive()||!loaderPage(rankPageKey))return;
    const token=++rankLoadToken,page=rankPageKey;
    captureRankScroll();
    if(archiveIdentity&&archiveSuppressedKey===archiveIdentity.key){archiveSuppressedKey='';archiveDirty=true;}
    rankFreshIds.clear();rankFallbackAvailable=false;rankLoading=true;rankLoadCycle=1;
    rankLoadNote='Loading more listings in a hidden background tab…';renderRankedResults();queueRankFeedSave();
    const valid=()=>token===rankLoadToken&&page===rankPageKey&&imageFilterActive();
    let completed=0,issue='',steps=0;
    const started=Date.now();
    // Reuse the invisible feed across clicks. Skip duplicate batches while
    // catching up from an archived search, but bound total work.
    while(completed<5&&steps<36&&Date.now()-started<90000){
      if(!valid())return;
      steps++;rankLoadCycle=completed+1;renderRankedResults();
      const reply=await sendBg({type:'MKP_LOAD_MORE_STEP',pageUrl:page});
      if(!valid())return;
      if(!reply?.ok){issue=reply?.reason||'background_unreachable';break;}
      if(reply.noCards&&reply.exhausted){issue='helper_paused';break;}
      const seen=new Set(rankSeen.keys());
      const incoming=(Array.isArray(reply.items)?reply.items:[]).filter(it=>it&&it.id&&!seen.has(it.id));
      if(incoming.length){
        rememberRankResults(incoming,rankNativeCells);
        completed++;
        rankLoadNote='Loading in background · '+completed+'/5 new batches…';
        renderRankedResults();pumpRankDistances();if(state.open)updateView();
      }else if(reply.observed){
        rankLoadNote='Catching up through already loaded listings…';renderRankedResults();
      }
      if(reply.exhausted||!reply.observed)break;
    }
    if(!valid())return;
    rankLoading=false;rankLoadCycle=0;rankFallbackAvailable=Boolean(issue)||completed===0;
    const count=sortedRankResults().filter(it=>rankFreshIds.has(it.id)).length;
    rankLoadNote=completed?'Additional listings loaded. '+count+' fresh matches.'+
      (issue?' '+loaderIssueText(issue):''):
      issue?'Background loading unavailable. '+loaderIssueText(issue)+' Your page has not been scrolled. Use Load here only if you want to temporarily scroll and then restore your view.':
      steps>=36||Date.now()-started>=90000?'Background tab is catching up. Click Load More again to continue.':'No additional listings appeared in the background. Try Load More again or choose Load here to temporarily scroll and restore your view.';
    renderRankedResults();pumpRankDistances();captureRankScroll();queueRankFeedSave();
    if(state.open)updateView();
  }

  async function loadMoreHere() {
    if(!rankFallbackAvailable||rankLoading||rankRestorePending||!imageFilterActive()||!loaderPage(rankPageKey))return;
    const token=++rankLoadToken,page=rankPageKey,view=captureLoadViewport();
    const last=Array.from(rankNativeCells.values()).filter(cell=>cell.isConnected).at(-1);
    const scroll=rankScrollContainer(last||rankedSection),original=Number(scroll.scrollTop)||0;
    captureRankScroll();
    rankFallbackLoading=true;rankLoading=true;rankFallbackAvailable=false;rankLoadCycle=1;
    rankLoadNote='Loading in this tab; Bazaar will restore your view…';renderRankedResults();
    const valid=()=>token===rankLoadToken&&page===rankPageKey&&imageFilterActive();
    let completed=0,failed=false;
    try{
      // If an inactive helper was paused, stop it before loading here.
      await sendBg({type:'MKP_LOADER_RELEASE'});
      for(let cycle=1;cycle<=5&&valid();cycle++){
        rankLoadCycle=cycle;renderRankedResults();
        const before=new Set(rankSeen.keys());
        const native=Array.from(scroll.querySelectorAll('button,[role="button"]')).find(node=>{
          if(resultsBar.contains(node)||panel.contains(node)||rankedNode(node)||node.closest('a[href*="/marketplace/item/"],[role="dialog"],nav'))return false;
          const label=String(node.getAttribute('aria-label')||node.textContent||'').trim().toLowerCase();
          return ['load more','load more listings','see more listings','see more results'].includes(label)&&node.getClientRects().length&&!node.disabled&&node.getAttribute('aria-disabled')!=='true';
        });
        if(native)native.click();
        else{
          if(cycle>1){scroll.scrollTop=Math.max(0,scroll.scrollTop-350);await new Promise(resolve=>setTimeout(resolve,150));if(!valid())break;}
          scroll.scrollTop=scroll.scrollHeight;
        }
        let loaded=false;
        for(let attempt=0;attempt<12&&valid();attempt++){
          await new Promise(resolve=>setTimeout(resolve,500));
          if(!valid())break;
          scrapeListings();
          if(Array.from(rankSeen.keys()).some(id=>!before.has(id))){loaded=true;break;}
        }
        if(!loaded)break;
        completed++;
      }
    }catch(_){failed=true;}
    finally{
      // Never restore a scroll position into a different search or page.
      if(valid()){
        rankFallbackLoading=false;rankLoading=false;rankLoadCycle=0;rankFallbackAvailable=true;
        const count=sortedRankResults().filter(it=>rankFreshIds.has(it.id)).length;
        rankLoadNote=completed?'Additional listings loaded. '+count+' fresh matches. Original view restored.':
          failed?'In-page loading stopped. Original view restored.':'No additional listings appeared. Original view restored.';
        renderRankedResults();
        if(!view||scroll!==view.scroll)scroll.scrollTop=original;
        preserveLoadViewport(view);
        pumpRankDistances();captureRankScroll();queueRankFeedSave();if(state.open)updateView();
      }
    }
  }

  function scrapeListings() {
    if(mapOpen&&visualRunning&&!sameLoaderPage(location.href,visualPage))pauseVisual('Search changed. Collection paused.');
    observeDetailShipping();
    prepareRankPage();
    syncSearchArchive();
    queueNativeImageFilter();
    const shippingIds=syncShippingFilter();
    hiddenShippingCount=shippingIds.size;
    if (!overlayPage()) {
      if(mapOpen){mapOpen=false;resetVisualMap();panel.classList.remove('mkp-ext-visual-mode');mapPane.classList.add('mkp-ext-hidden');for(const node of [controls,driveSlot,listEl,copyBtn])node.classList.remove('mkp-ext-hidden');mapBtn.textContent='Visual Map Search';}
      fab.classList.add('mkp-ext-hidden');
      filterBar.hidden=true;
      panel.classList.add('mkp-ext-hidden');
      currentListingKey = ''; currentListing = null; lastItemsSig = '';
      leaveRankPage();renderRankedResults();
      savedNativeCells.clear();refreshSavedOutlines();
      removeInlineDriveBadges();
      renderSavedDistances();
      return;
    }
    fab.classList.remove('mkp-ext-hidden');
    renderSavedDistances();
    const anchors = Array.from(document.querySelectorAll('a[href*="/marketplace/item/"]'));
    const seen = new Set();
    const collected = [],nativeCells=new Map();

    for (const a of anchors) {
      if (panel.contains(a) || fab.contains(a) || rankedNode(a)) continue;
      const key=marketplaceListingId(a);
      const url=key?'https://www.facebook.com/marketplace/item/'+key+'/':'';
      if (!key || !url || seen.has(key)) continue;
      const root=listingCardRoot(a,key),cell=shippingLayoutCell(root,key);
      if(nativeHiddenNotice(cell))continue;
      nativeCells.set(key,cell);
      if(cell.classList.contains('mkp-ext-ranked-native-hidden')&&cell.dataset.bazaarRankId!==key)cell.classList.remove('mkp-ext-ranked-native-hidden');
      const cached=cell.classList.contains('mkp-ext-ranked-native-hidden')&&rankSeen.get(key);
      const fields=cached||readListingFields(a,root);
      if(!cached&&!fields.known)continue;
      seen.add(key);
      const shipped=hasShippingLabel(cell)||hasShippingLabel(root)||hasShippingLabel(a);
      const {price,originalPrice,title,location:locationStr,age:ageText}=fields;
      const imgEl=a.querySelector('img')||root.querySelector('img');
      const image=(imgEl?originalListingImage(imgEl):'')||(cached&&cached.image)||'';
      const ageMs = parseAgeMs(ageText);

      collected.push({
        id: key,
        shipped,
        title,
        price,
        originalPrice,
        location: locationStr,
        age: ageText,
        ageMs,
        url,
        image,
      });
    }

    const now = Date.now();
    hiddenYardCount = 0;
    const eligible = collected.filter((it) => {
      if (YARD_SALE_RE.test(it.title) && it.ageMs !== null && it.ageMs > TWO_WEEKS_MS) {
        hiddenYardCount++;
        return false;
      }
      return true;
    }).map((it) => Object.assign({}, it, {
      postedAt: it.ageMs !== null ? now - it.ageMs : undefined,
    }));

    items=eligible.filter(it=>!hideShipping||!isShipped(it));
    if(mapOpen&&visualRunning&&sameLoaderPage(location.href,visualPage))mergeVisualItems(visualPool,eligible,VISUAL_LIMIT);
    observeSavedMembership(nativeCells);
    rememberRankResults(eligible,nativeCells);
    renderRankedResults();pumpRankDistances();

    const prevListingKey = currentListingKey;
    // Check if user opened a listing detail view
    const activeId = getActiveItemId();
    if (activeId) {
      if (activeId !== currentListingKey) {
        currentListingKey = activeId;
        currentListing = null;
        manualOverrideOpen = false;
        setTimeout(() => resolveCurrentListingDrive(), 450);
      } else if(currentListing&&!currentListing.manualLocation) {
        const visible=extractApproxLocationFromPage(activeId);
        if(visible.locationKey&&visible.locationKey!==currentListing.locationKey)resolveCurrentListingDrive(undefined,visible);
      }
    } else if (currentListingKey) {
      currentListingKey = '';
      currentListing = null;
    }

    const nextSig =
      location.pathname + ':' + hiddenYardCount + ':' + hiddenShippingCount +
      '|' +
      (activeId || '') +
      '|' +
      items.map((it) => [it.id,it.title,it.location,it.price,it.originalPrice,it.image].join(':')).join(',');
    if (nextSig !== lastItemsSig || prevListingKey !== currentListingKey) {
      lastItemsSig = nextSig;
      updateView();
    }
    return eligible;
  }

  function getFilteredItems() {
    if(imageFilterActive())return sortedRankResults();
    const criteria=activeCriteria();
    const out=items.filter(it=>matchesCriteria(it.title+' '+it.location,criteria));

    if (state.sort === 'price_asc') {
      out.sort((a, b) => a.price - b.price);
    } else if (state.sort === 'price_desc') {
      out.sort((a, b) => b.price - a.price);
    } else if (state.sort === 'drops') {
      out.sort((a, b) => ((b.originalPrice || b.price) - b.price) - ((a.originalPrice || a.price) - a.price));
    } else if (state.sort === 'newest') {
      out.sort((a, b) => (a.ageMs ?? 9e15) - (b.ageMs ?? 9e15));
    }
    return out;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function createRouteSvg(drive) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 320 54');
    svg.setAttribute('class', 'mkp-ext-route-svg');

    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', '36');
    line.setAttribute('y1', '28');
    line.setAttribute('x2', '264');
    line.setAttribute('y2', '28');
    line.setAttribute('stroke', '#93c5fd');
    line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-dasharray', '6 5');
    svg.appendChild(line);

    const approxCircle = document.createElementNS(NS, 'circle');
    approxCircle.setAttribute('cx', '264');
    approxCircle.setAttribute('cy', '28');
    approxCircle.setAttribute('r', '18');
    approxCircle.setAttribute('fill', 'rgba(8,102,255,0.12)');
    approxCircle.setAttribute('stroke', '#0866ff');
    approxCircle.setAttribute('stroke-width', '1.5');
    approxCircle.setAttribute('stroke-dasharray', '3 3');
    svg.appendChild(approxCircle);

    const homeDot = document.createElementNS(NS, 'circle');
    homeDot.setAttribute('cx', '36');
    homeDot.setAttribute('cy', '28');
    homeDot.setAttribute('r', '7');
    homeDot.setAttribute('fill', '#0f172a');
    svg.appendChild(homeDot);

    const destDot = document.createElementNS(NS, 'circle');
    destDot.setAttribute('cx', '264');
    destDot.setAttribute('cy', '28');
    destDot.setAttribute('r', '5');
    destDot.setAttribute('fill', '#0866ff');
    svg.appendChild(destDot);

    const homeLbl = document.createElementNS(NS, 'text');
    homeLbl.setAttribute('x', '36');
    homeLbl.setAttribute('y', '48');
    homeLbl.setAttribute('text-anchor', 'middle');
    homeLbl.setAttribute('font-size', '9');
    homeLbl.setAttribute('font-weight', '600');
    homeLbl.setAttribute('fill', '#334155');
    homeLbl.textContent = state.home ? state.home.zip : 'Home';
    svg.appendChild(homeLbl);

    const destLbl = document.createElementNS(NS, 'text');
    destLbl.setAttribute('x', '264');
    destLbl.setAttribute('y', '51');
    destLbl.setAttribute('text-anchor', 'middle');
    destLbl.setAttribute('font-size', '8.5');
    destLbl.setAttribute('font-weight', '600');
    destLbl.setAttribute('fill', '#0866ff');
    destLbl.textContent = 'Approx area';
    svg.appendChild(destLbl);

    if (drive) {
      const midBg = document.createElementNS(NS, 'rect');
      midBg.setAttribute('x', '87');
      midBg.setAttribute('y', '14');
      midBg.setAttribute('width', '132');
      midBg.setAttribute('height', '20');
      midBg.setAttribute('rx', '10');
      midBg.setAttribute('class', 'mkp-ext-route-summary-bg');
      svg.appendChild(midBg);

      const midTxt = document.createElementNS(NS, 'text');
      midTxt.setAttribute('x', '153');
      midTxt.setAttribute('y', '27.5');
      midTxt.setAttribute('text-anchor', 'middle');
      midTxt.setAttribute('font-size', '10');
      midTxt.setAttribute('font-weight', '700');
      midTxt.setAttribute('class', 'mkp-ext-route-summary-text');
      midTxt.textContent = formatDriveDuration(drive.minutes) + ' · ' + mileageText(drive);
      svg.appendChild(midTxt);
    }

    return svg;
  }

  function runLoaderWorker() {
    const seen=new Set();
    let busy=false,released=false,cancelWait=null,sawHidden=document.visibilityState!=='visible';
    const alive=page=>!released&&document.visibilityState!=='visible'&&sameLoaderPage(location.href,page);
    function collect(staged) {
      let observed=0,last=null;
      for(const anchor of document.querySelectorAll('a[href*="/marketplace/item/"]')){
        const id=marketplaceListingId(anchor);
        if(!id||anchor.closest('[role="dialog"],nav,[role="navigation"]'))continue;
        last=anchor;
        if(seen.has(id))continue;
        if(staged.has(id)){
          const item=staged.get(id),img=anchor.querySelector('img');
          if(item&&!item.image&&img)item.image=originalListingImage(img)||Array.from(imageUrls(img,id)).at(0)||'';
          continue;
        }
        const root=listingCardRoot(anchor,id),fields=readListingFields(anchor,root);
        if(!fields.known)continue;
        const ageMs=parseAgeMs(fields.age),cell=shippingLayoutCell(root,id),img=anchor.querySelector('img')||root.querySelector('img');
        const image=img?originalListingImage(img)||Array.from(imageUrls(img,id)).at(0)||'':'';
        const item={id,title:fields.title,price:fields.price,originalPrice:fields.originalPrice,
          location:fields.location,age:fields.age,ageMs,postedAt:ageMs===null?null:Date.now()-ageMs,
          shipped:hasShippingLabel(cell),image,url:'https://www.facebook.com/marketplace/item/'+id+'/'};
        // Count an observed listing even if the stale yard-sale rule discards it.
        staged.set(id,YARD_SALE_RE.test(item.title)&&ageMs!==null&&ageMs>TWO_WEEKS_MS?null:item);
        observed++;
      }
      return {observed,last};
    }
    async function nextBatch(page,visual=false) {
      const staged=new Map();
      const initial=collect(staged);
      let last=initial.last;
      const finish=()=>{
        for(const id of staged.keys())seen.add(id);
        return {ok:true,items:Array.from(staged.values()).filter(Boolean),observed:staged.size,exhausted:!staged.size,noCards:seen.size===0&&!last};
      };
      if(!alive(page))return {ok:false,reason:document.visibilityState==='visible'?'helper_active':'search_changed'};
      // Wait for actual card mutations, not a fixed delay on each scroll.
      return new Promise(resolve=>{
        let observer=null,deadline=null,quiet=null,scanTimer=null,retryTimer=null,nudgeTimer=null,finished=false,retries=0;
        const done=()=>{
          if(finished)return;
          finished=true;observer?.disconnect();clearTimeout(deadline);clearTimeout(quiet);clearTimeout(scanTimer);clearTimeout(retryTimer);clearTimeout(nudgeTimer);cancelWait=null;
          if(!alive(page))resolve({ok:false,reason:document.visibilityState==='visible'?'helper_active':'search_changed'});
          else resolve(finish());
        };
        const scan=()=>{
          if(!alive(page)){done();return;}
          const result=collect(staged);last=result.last||last;
          if(staged.size&&(!quiet||result.observed)){
            clearTimeout(quiet);quiet=setTimeout(done,visual?450:190);
          }
        };
        const schedule=()=>{
          if(scanTimer!==null)return;
          scanTimer=setTimeout(()=>{scanTimer=null;scan();},75);
        };
        cancelWait=done;
        observer=new MutationObserver(schedule);
        observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href','src','srcset','alt']});
        deadline=setTimeout(()=>{scan();done();},visual?(initial.last||seen.size?18000:22000):(initial.last||seen.size?8000:18000));
        if(staged.size){scan();return;}
        function advance(){
          if(finished||!alive(page)){done();return;}
          scan();
          if(staged.size)return;
          // The initial shell can have no cards or the wrong scroll container.
          // Re-resolve it after hydration/reflow, not only on the first attempt.
          const scroll=rankScrollContainer(last?.isConnected===false?null:last);
          const nextButton=Array.from(scroll.querySelectorAll('button,[role="button"]')).find(node=>{
            if(node.closest('a[href*="/marketplace/item/"],[role="dialog"],nav,[role="navigation"]'))return false;
            const label=String(node.getAttribute('aria-label')||node.textContent||'').trim().toLowerCase();
            return ['load more','load more listings','see more listings','see more results'].includes(label)&&node.getClientRects().length&&!node.disabled&&node.getAttribute('aria-disabled')!=='true';
          });
          if(nextButton)nextButton.click();
          else if(last){
            // Only the hidden helper scrolls. Re-trigger a native sentinel
            // if the first scroll landed before Facebook finished layout.
            const bottom=Math.max(0,scroll.scrollHeight-scroll.clientHeight);
            if(scroll.scrollTop>=bottom-10&&bottom>0){
              scroll.scrollTop=Math.max(0,bottom-280);
              nudgeTimer=setTimeout(()=>{if(!finished&&alive(page))scroll.scrollTop=scroll.scrollHeight;},180);
            }else scroll.scrollTop=scroll.scrollHeight;
          }
          scan();
          if(visual&&!staged.size&&++retries<4)retryTimer=setTimeout(advance,4000);
        }
        advance();
      });
    }
    const release=()=>{
      if(released)return;
      released=true;cancelWait?.();
      extApi.runtime.onMessage.removeListener(listener);
      document.removeEventListener('visibilitychange',onVisibility);
      // If the user deliberately opens the helper, it becomes a normal tab.
      window.__mkpOverlayLoaded=false;startBazaar(false);
    };
    const onVisibility=()=>{if(document.visibilityState!=='visible')sawHidden=true;else if(sawHidden)release();};
    const listener=msg=>{
      if(msg?.type==='MKP_LOADER_RELEASE_WORKER'){release();return Promise.resolve({ok:true});}
      if(msg?.type==='MKP_LOADER_NATIVE_HIDE_WORKER'){
        if(busy||!alive(msg.pageUrl))return Promise.resolve({ok:false,requested:false});
        const id=String(msg.id||'');
        const anchor=Array.from(document.querySelectorAll('a[href*="/marketplace/item/"]')).find(node=>marketplaceListingId(node)===id&&!node.closest('[role="dialog"],nav,[role="navigation"]'));
        const cell=anchor?shippingLayoutCell(listingCardRoot(anchor,id),id):null;
        busy=true;return clickNativeHide(id,cell,()=>alive(msg.pageUrl)).finally(()=>{busy=false;});
      }
      if(msg?.type!=='MKP_LOADER_STEP_WORKER')return;
      if(document.visibilityState==='visible')return Promise.resolve({ok:false,reason:sawHidden?'helper_active':'helper_visibility_pending'});
      if(!alive(msg.pageUrl))return Promise.resolve({ok:false,reason:'search_changed'});
      if(busy)return Promise.resolve({ok:false,reason:'busy'});
      busy=true;return nextBatch(msg.pageUrl,msg.visual===true).catch(()=>({ok:false,reason:'worker_error'})).finally(()=>{busy=false;});
    };
    extApi.runtime.onMessage.addListener(listener);
    document.addEventListener('visibilitychange',onVisibility);
    // A newly opened inactive tab can temporarily report visible; wait for
    // the hidden state instead of destroying its loader role at startup.
  }

  if(workerMode){runLoaderWorker();return;}

  // Build floating button & panel once
  const fab = el('button', 'mkp-ext-fab');
  fab.type = 'button';
  const fabLabel = el('span', '', 'Bazaar');
  const fabBadge = el('span', 'mkp-ext-fab-badge');
  fabBadge.hidden = true;
  fab.append(fabLabel, fabBadge);
  const filterBar=el('button','mkp-ext-filter-bar','Image filter off');
  filterBar.type='button'; filterBar.hidden=true;
  filterBar.onclick=()=>setImageFilterMode(!state.filterMode);

  const resultsBar=el('div','mkp-ext-results-bar');
  resultsBar.hidden=true;
  const resultsCount=el('span','mkp-ext-results-count','0 Results');
  resultsCount.setAttribute('aria-live','polite');
  const loadMoreBtn=el('button','mkp-ext-load-more','Load More');
  loadMoreBtn.type='button';loadMoreBtn.onclick=loadMoreRankResults;
  resultsBar.append(resultsCount,loadMoreBtn);
  const rankedSection=el('section','mkp-ext-ranked-results');
  rankedSection.setAttribute('aria-label','Bazaar matching results');
  const rankedMessage=el('div','mkp-ext-ranked-message');
  rankedMessage.setAttribute('aria-live','polite');
  const rankedGrid=el('div','mkp-ext-ranked-grid');
  const rankedFallbackBtn=el('button','mkp-ext-local-load','Load here (temporarily scrolls)');
  rankedFallbackBtn.type='button';rankedFallbackBtn.hidden=true;rankedFallbackBtn.title='Load up to five batches on this tab, then restore your scroll position';rankedFallbackBtn.onclick=loadMoreHere;
  rankedSection.append(rankedMessage,rankedFallbackBtn,rankedGrid);

  const panel = el('aside', 'mkp-ext-panel mkp-ext-hidden');
  panel.setAttribute('aria-label', 'Bazaar');
  panel.id = 'mkp-ext-bazaar-panel';
  fab.setAttribute('aria-controls',panel.id);

  // Header
  const header = el('div', 'mkp-ext-header');
  const brand = el('div', 'mkp-ext-brand');
  brand.append(el('span', 'mkp-ext-dot'));
  const titleWrap = el('div');
  titleWrap.append(el('h2', 'mkp-ext-title', 'Bazaar'));
  const subtitle = el('div', 'mkp-ext-subtitle', 'Live Facebook Marketplace view');
  titleWrap.append(subtitle);
  brand.append(titleWrap);

  const headerActions = el('div', 'mkp-ext-row');
  const rescanBtn = el('button', 'mkp-ext-icon-btn', 'Rescan');
  rescanBtn.type = 'button';
  const closeBtn = el('button', 'mkp-ext-icon-btn', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close overlay');
  headerActions.append(rescanBtn, closeBtn);
  header.append(brand, headerActions);

  // Home ZIP bar container
  const homeBar = el('div', 'mkp-ext-home-bar');

  // Drive time card slot (visible when viewing /marketplace/item/*)
  const driveSlot = el('div');

  // Controls
  const controls = el('div', 'mkp-ext-controls');
  const searchRow = el('div', 'mkp-ext-row');
  const searchInput = el('input', 'mkp-ext-input mkp-ext-grow');
  searchInput.type = 'text';
  searchInput.placeholder = 'Filter scanned items…';
  const sortSelect = el('select', 'mkp-ext-select');
  [
    ['default', 'Page order'],
    ['newest', 'Newest'],
    ['price_asc', 'Price ↑'],
    ['price_desc', 'Price ↓'],
    ['drops', 'Price drops'],
    ['distance','Distance: closest first'],
  ].forEach(([val, lbl]) => {
    const opt = document.createElement('option');
    opt.value = val;
    if(val==='distance'){opt.disabled=true;opt.hidden=true;}
    opt.textContent = lbl;
    sortSelect.append(opt);
  });
  searchRow.append(searchInput, sortSelect);

  const tagRow = el('div', 'mkp-ext-row');
  const tagInput = el('input', 'mkp-ext-input mkp-ext-grow');
  tagInput.type = 'text';
  tagInput.placeholder = 'Add tag (e.g. bike, walnut)';
  const addTagBtn = el('button', 'mkp-ext-icon-btn', '+ Tag');
  addTagBtn.type = 'button';
  const saveFavBtn = el('button', 'mkp-ext-icon-btn', 'Save');
  saveFavBtn.type = 'button';
  saveFavBtn.title = 'Save current tags as a favorite filter';
  tagRow.append(tagInput, addTagBtn, saveFavBtn);

  const favWrap = el('div', 'mkp-ext-tags');
  const tagsWrap = el('div', 'mkp-ext-tags');
  const filterToggle=el('input');
  filterToggle.type='checkbox';
  filterToggle.onchange=()=>setImageFilterMode(filterToggle.checked);
  const filterToggleLabel=el('label','mkp-ext-filter-toggle');
  filterToggleLabel.append(filterToggle,document.createTextNode('Filter Marketplace images'));
  const archiveDetails=el('details','mkp-ext-archive-details');
  const archiveSummaryLabel=el('summary','','Cached searches');
  const archiveCheck=el('input');archiveCheck.type='checkbox';
  archiveCheck.onchange=()=>setSearchArchiveEnabled(archiveCheck.checked);
  const archiveCheckLabel=el('label','mkp-ext-filter-toggle');archiveCheckLabel.append(archiveCheck,document.createTextNode('Remember matching searches'));
  const archiveUsage=el('div','mkp-ext-archive-note','No image files are stored.');
  const archiveList=el('div','mkp-ext-archive-list');
  const archiveClear=el('button','mkp-ext-icon-btn','Clear cache & pause');
  archiveClear.type='button';
  archiveClear.onclick=async()=>{
    setSearchArchiveEnabled(false);archiveCheck.checked=false;
    const reply=await sendBg({type:'MKP_SEARCH_CACHE_CLEAR'});renderSearchCacheList(reply);
  };
  archiveDetails.append(archiveSummaryLabel,archiveCheckLabel,archiveUsage,archiveList,archiveClear);
  archiveDetails.ontoggle=()=>{if(archiveDetails.open)refreshSearchCacheList(true);};
  controls.append(searchRow, tagRow, favWrap, tagsWrap,filterToggleLabel,archiveDetails);

  // List
  const listEl = el('div', 'mkp-ext-list');

  // Footer
  const footer = el('div', 'mkp-ext-footer');
  const copyBtn = el('button', 'mkp-ext-btn-primary', 'Copy JSON');
  copyBtn.type = 'button';
  const mapBtn = el('button', 'mkp-ext-btn-secondary', 'Visual Map Search');
  mapBtn.type = 'button';
  mapBtn.onclick = () => setMapOpen(!mapOpen);
  const savedLink=el('a','mkp-ext-btn-secondary','Saved');
  savedLink.href='https://www.facebook.com/saved/';savedLink.target='_blank';savedLink.rel='noopener noreferrer';savedLink.title='Open Saved items and scroll to learn their golden-outline markers';
  footer.append(copyBtn, savedLink, mapBtn);

  const panelBody=el('div','mkp-ext-panel-body');
  panelBody.append(homeBar,driveSlot,controls,listEl);
  panel.append(header,panelBody,footer);
  document.body.append(fab, resultsBar, filterBar, panel);

  // Visual Map Search: collect a large, deduplicated native search first,
  // then explicitly refine the cached metadata before any map-city lookups.
  let mapOpen=false,mapCenter=null,mapZoom=9,mapStyle='street',tileSeq=0;
  const tiles=new Map();
  const VISUAL_LIMIT=1500,VISUAL_MAP_BATCH=40;
  let visualPage='',visualPool=new Map(),visualEpoch=0,visualFilterEpoch=0,visualRunning=false,visualHydrating=false,visualFiltered=false;
  let visualSavedAt=0,visualRelease=Promise.resolve(),visualCriteria=null,visualMatches=[],visualGroups=new Map(),visualRecords=new Map();
  let visualPlotBusy=false,visualPlotCursor=0,visualCacheReady=false,visualGalleryCount=0,visualGalleryLabels=new Map(),visualSelected='',visualPopupItems=[],visualPopupIndex=0,visualHomeKey='',visualAutoFit=true;
  const mapPane=el('section','mkp-ext-map-pane mkp-ext-hidden');
  const visualForm=el('form','mkp-ext-visual-form'),visualSearchInput=el('input','mkp-ext-input mkp-ext-grow');
  visualSearchInput.type='search';visualSearchInput.maxLength=300;visualSearchInput.placeholder='Marketplace search term (e.g. ladders)';visualSearchInput.setAttribute('aria-label','Marketplace search term');
  const visualTarget=el('select','mkp-ext-select');visualTarget.setAttribute('aria-label','Number of listings to collect');
  for(const n of [500,1000,1500]){const option=el('option','',n.toLocaleString()+(n===1500?' max listings':'+ listings'));option.value=String(n);visualTarget.append(option);}
  visualTarget.value='500';
  const visualStart=el('button','mkp-ext-btn-primary','Collect listings');visualStart.type='submit';
  const visualPause=el('button','mkp-ext-icon-btn','Pause & save');visualPause.type='button';visualPause.hidden=true;
  const visualLocal=el('button','mkp-ext-icon-btn','Load here (temporarily scrolls)');visualLocal.type='button';visualLocal.hidden=true;
  const visualSearchRow=el('div','mkp-ext-row');visualSearchRow.append(visualSearchInput,visualTarget,visualStart,visualPause);
  const visualProgress=el('progress','mkp-ext-visual-progress');visualProgress.max=500;visualProgress.value=0;visualProgress.setAttribute('aria-label','Listings collected');
  const visualStatus=el('div','mkp-ext-visual-status','Choose a term and collect listings.');visualStatus.setAttribute('role','status');
  visualForm.append(el('div','mkp-ext-visual-label','Collect Marketplace listings'),visualSearchRow,visualProgress,visualStatus,visualLocal);
  const visualSaved=el('details','mkp-ext-visual-saved');visualSaved.append(el('summary','','Cached Visual Map Searches'));
  const visualSavedList=el('div','mkp-ext-visual-saved-list');visualSaved.append(visualSavedList);
  const visualFilterForm=el('form','mkp-ext-visual-form mkp-ext-hidden');
  const visualTags=el('input','mkp-ext-input mkp-ext-grow');visualTags.type='text';visualTags.maxLength=1500;visualTags.placeholder='Tags, comma separated (match any)';visualTags.setAttribute('aria-label','Filter by tags');
  const visualWords=el('input','mkp-ext-input mkp-ext-grow');visualWords.type='search';visualWords.maxLength=300;visualWords.placeholder='Additional words (match all)';visualWords.setAttribute('aria-label','Additional search words');
  const visualPrice=el('input','mkp-ext-input');visualPrice.type='number';visualPrice.min='0';visualPrice.step='any';visualPrice.placeholder='Max price ($)';visualPrice.setAttribute('aria-label','Maximum price');
  const visualPreset=el('select','mkp-ext-select');visualPreset.setAttribute('aria-label','Use saved tag preset');
  const visualApply=el('button','mkp-ext-btn-primary','Apply filter & plot');visualApply.type='submit';
  const visualTagRow=el('div','mkp-ext-row');visualTagRow.append(visualTags,visualPreset);
  const visualRefineRow=el('div','mkp-ext-row');visualRefineRow.append(visualWords,visualPrice,visualApply);
  const visualFilterStatus=el('div','mkp-ext-visual-status','');visualFilterStatus.setAttribute('role','status');
  visualFilterForm.append(el('div','mkp-ext-visual-label','Narrow the cached listings'),visualTagRow,visualRefineRow,visualFilterStatus);
  const mapTools=el('div','mkp-ext-row mkp-ext-hidden');
  const fitBtn=el('button','mkp-ext-icon-btn','Fit pins');fitBtn.type='button';
  const visualPlotMore=el('button','mkp-ext-icon-btn','Plot next areas');visualPlotMore.type='button';visualPlotMore.hidden=true;
  const visualMapCount=el('span','mkp-ext-visual-status');
  mapTools.append(fitBtn,visualMapCount,visualPlotMore);
  const nav = el('div', 'mkp-ext-row mkp-ext-hidden');
  const styleSelect = el('select', 'mkp-ext-select mkp-ext-grow');
  styleSelect.setAttribute('aria-label', 'Map style');
  for (const [value, text] of [['street','Street'],['light','Light'],['satellite','Satellite']]) {
    const option = el('option', '', text);
    option.value = value;
    styleSelect.append(option);
  }
  function navButton(text, label, action) {
    const button = el('button', 'mkp-ext-icon-btn', text);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.onclick = action;
    return button;
  }
  nav.append(styleSelect,
    navButton('−', 'Zoom out', () => { visualAutoFit=false;mapZoom = Math.max(2, mapZoom - 1); drawMap(); }),
    navButton('+', 'Zoom in', () => { visualAutoFit=false;mapZoom = Math.min(16, mapZoom + 1); drawMap(); }));
  const viewport = el('div', 'mkp-ext-viewport');
  viewport.tabIndex = 0;
  viewport.setAttribute('aria-label', 'Approximate listing map. Use arrow keys to pan.');
  const mapAttribution = el('div', 'mkp-ext-map-credit');
  const mapStatus = el('div', 'mkp-ext-map-status');
  mapStatus.setAttribute('role', 'status');
  const mapResults=el('div','mkp-ext-visual-gallery mkp-ext-hidden');mapResults.setAttribute('aria-label','Scroll through matching listing photos');
  const visualGalleryMore=el('button','mkp-ext-icon-btn mkp-ext-hidden','Show more photos');visualGalleryMore.type='button';
  const visualMapShell=el('div','mkp-ext-visual-map-shell mkp-ext-hidden');
  const visualPopup=el('div','mkp-ext-visual-popup mkp-ext-hidden');visualPopup.setAttribute('role','dialog');visualPopup.setAttribute('aria-label','Listings at selected map pin');
  visualMapShell.append(viewport,visualPopup);
  mapPane.append(visualForm,visualSaved,visualFilterForm,mapTools,nav,visualMapShell,mapAttribution,mapStatus,mapResults,visualGalleryMore);
  panelBody.append(mapPane);

  function project(lat, lng, zoom) {
    const size = 256 * 2 ** zoom;
    const rad = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
    return {x: (lng + 180) / 360 * size, y: (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * size};
  }
  function unproject(x, y, zoom) {
    const size = 256 * 2 ** zoom;
    x = ((x % size) + size) % size;
    y = Math.max(0, Math.min(size, y));
    return {lng: x / size * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI};
  }
  function mapPoints() {
    if(!visualFiltered)return [];
    const points=[];
    if(state.home&&homeDistanceKey(state.home))points.push({...state.home,label:'Home ZIP',home:true});
    for(const [key,group] of visualGroups){
      const rec=visualRecords.get(key);
      if(rec&&isValidCoord(rec.lat,rec.lng))points.push({lat:rec.lat,lng:rec.lng,key,label:group.city+' · '+group.items.length+' listings (approx. city center)',count:group.items.length});
    }
    return points;
  }
  function fitMap() {
    const points = mapPoints();
    if (!points.length) { mapCenter = null; drawMap(); return; }
    const w = viewport.clientWidth || 330;
    const h = viewport.clientHeight || 230;
    const base = points.map((p) => project(p.lat,p.lng,0));
    const xs = base.map(p=>p.x), ys = base.map(p=>p.y);
    const dx = Math.max(...xs)-Math.min(...xs), dy = Math.max(...ys)-Math.min(...ys);
    mapZoom = points.length === 1 ? 10 : Math.max(2, Math.min(14, Math.floor(Math.log2(Math.min((w-70)/Math.max(dx,0.0001), (h-70)/Math.max(dy,0.0001))))));
    mapCenter = unproject((Math.min(...xs)+Math.max(...xs))/2, (Math.min(...ys)+Math.max(...ys))/2, 0);
    drawMap();
  }
  function getTile(z, x, y) {
    const key = [mapStyle,z,x,y].join('/');
    if (!tiles.has(key)) {
      const request = sendBg({type:'MKP_MAP_TILE', style:mapStyle,z,x,y});
      tiles.set(key,request);
      request.then((r) => { if ((!r || !r.ok) && tiles.get(key) === request) tiles.delete(key); });
      if (tiles.size > 90) tiles.delete(tiles.keys().next().value);
    }
    return tiles.get(key);
  }
  function drawMap() {
    if (!mapOpen || !state.open || !visualFiltered) return;
    const seq = ++tileSeq;
    viewport.replaceChildren();
    mapAttribution.replaceChildren();
    const attribution = el('a', '', mapStyle === 'satellite' ? 'Tiles © Esri and contributors' : '© OpenStreetMap contributors');
    attribution.href = mapStyle === 'satellite' ? 'https://www.esri.com/' : 'https://www.openstreetmap.org/copyright';
    attribution.target = '_blank'; attribution.rel = 'noopener noreferrer';
    mapAttribution.append(attribution);
    if (mapStyle !== 'satellite') {
      const carto = el('a', '', '© CARTO');
      carto.href = 'https://carto.com/attributions';
      carto.target = '_blank'; carto.rel = 'noopener noreferrer';
      mapAttribution.append(document.createTextNode(' · '), carto);
    }
    if (!mapCenter) {
      viewport.append(el('div','mkp-ext-empty','No verified city locations to plot yet.'));
      return;
    }
    const size = 2 ** mapZoom;
    const w = viewport.clientWidth || 330, h = viewport.clientHeight || 230;
    const center = project(mapCenter.lat,mapCenter.lng,mapZoom);
    const left = center.x-w/2, top = center.y-h/2;
    let failures = 0, loaded = 0, errorReason = '';
    for (let y = Math.floor(top/256); y <= Math.floor((top+h)/256); y++) {
      if (y < 0 || y >= size) continue;
      for (let x = Math.floor(left/256); x <= Math.floor((left+w)/256); x++) {
        const tile = el('img','mkp-ext-tile');
        tile.alt = ''; tile.draggable = false;
        tile.style.left = (x*256-left)+'px'; tile.style.top=(y*256-top)+'px';
        viewport.append(tile);
        getTile(mapZoom, ((x%size)+size)%size,y).then((r) => {
          if (seq !== tileSeq) return;
          if (r && r.ok) { tile.src=r.data; loaded++; }
          else {
            failures++; tile.remove();
            const reason = r && r.reason;
            if (!errorReason || reason === 'carto_key_required' || reason === 'carto_key_rejected') errorReason = reason || 'tile_unavailable';
          }
          if (failures && !loaded) {
            const messages = {
              carto_key_required: 'Set your CARTO API key in the Bazaar Firefox toolbar menu.',
              carto_key_rejected: 'CARTO rejected the key. Check its tile permissions in the Bazaar toolbar menu.',
              tile_rate_limited: 'Map provider rate limit reached. Try again later.',
              tile_unavailable: 'Map tiles unavailable. Pins still show approximate positions.',
            };
            const notice = viewport.querySelector('.mkp-ext-map-error') || el('div','mkp-ext-map-error');
            notice.textContent = messages[errorReason] || messages.tile_unavailable;
            if (!notice.parentNode) viewport.append(notice);
          }
          if (loaded) viewport.querySelector('.mkp-ext-map-error')?.remove();
        });
      }
    }
    for (const point of mapPoints()) {
      const p = project(point.lat,point.lng,mapZoom);
      const dx = ((p.x-center.x+size*128)%(size*256)+size*256)%(size*256)-size*128;
      const pin=el('button','mkp-ext-map-pin'+(point.home?' mkp-ext-map-home':' mkp-ext-visual-cluster'),point.home?'Home':String(point.count));
      pin.style.left=(w/2+dx)+'px';pin.style.top=(p.y-top)+'px';
      pin.title=point.label;pin.setAttribute('aria-label',point.label);pin.type='button';
      pin.onclick=()=>{if(point.home)mapStatus.textContent='Home ZIP';else showVisualPin(point.key);};
      viewport.append(pin);
    }
  }
  function panMap(dx,dy) {
    if (!mapCenter) return;
    visualAutoFit=false;
    const p=project(mapCenter.lat,mapCenter.lng,mapZoom);
    mapCenter=unproject(p.x+dx,p.y+dy,mapZoom); drawMap();
  }
  viewport.onkeydown=(event)=>{
    const moves={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]};
    if (moves[event.key]) { event.preventDefault(); panMap(...moves[event.key]); }
  };
  let dragStart=null;
  viewport.onpointerdown=(event)=>{
    if (event.target.closest('a,button')) return;
    dragStart={x:event.clientX,y:event.clientY}; viewport.setPointerCapture(event.pointerId);
  };
  viewport.onpointerup=(event)=>{
    if (!dragStart) return;
    panMap(dragStart.x-event.clientX,dragStart.y-event.clientY); dragStart=null;
  };
  viewport.onpointercancel=()=>{dragStart=null;};
  styleSelect.onchange=()=>{mapStyle=styleSelect.value;drawMap();};
  // Refresh tiles when credentials change; never read the key into the page overlay.
  if (extApi && extApi.storage && extApi.storage.onChanged) {
    extApi.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if(Object.prototype.hasOwnProperty.call(changes,SHIP_ONLY_KEY)){loadShipOnlyIndex(changes[SHIP_ONLY_KEY].newValue);scrapeListings();if(mapOpen)refreshVisualShipping();}
      if(Object.prototype.hasOwnProperty.call(changes,SAVED_INDEX_KEY)){loadSavedIndex(changes[SAVED_INDEX_KEY].newValue);refreshSavedOutlines();}
      if(Object.prototype.hasOwnProperty.call(changes,SEARCH_ARCHIVE_PREF)){
        const enabled=changes[SEARCH_ARCHIVE_PREF].newValue!==false;
        if(state.searchCacheEnabled!==enabled){state.searchCacheEnabled=enabled;if(!enabled){archiveDirty=false;stopSearchArchive();}else syncSearchArchive();archiveCheck.checked=enabled;}
      }
      if (Object.prototype.hasOwnProperty.call(changes, SHIPPING_KEY)) {
        hideShipping=changes[SHIPPING_KEY].newValue!==false;
        scrapeListings();if(mapOpen)refreshVisualShipping();
      }
      if (Object.prototype.hasOwnProperty.call(changes, 'bazaar_carto_api_key')) {
        tiles.clear();
        if (mapOpen && state.open) drawMap();
      }
      let changedDistances=false;
      for (const [key,change] of Object.entries(changes)) {
        if (!key.startsWith(SAVED_DISTANCE_PREFIX)) continue;
        savedDistances.set(key.slice(SAVED_DISTANCE_PREFIX.length),change.newValue||null);
        changedDistances=true;
      }
      const home=changes[STORAGE_KEY] && changes[STORAGE_KEY].newValue && changes[STORAGE_KEY].newValue.home;
      if (changes[STORAGE_KEY] && homeDistanceKey(home)!==homeDistanceKey(state.home)) {
        state.home=home||null;
        changedDistances=true;
        if (getActiveItemId()) resolveCurrentListingDrive();
        else if (overlayPage()) updateView();
      }
      if (changedDistances) renderSavedDistances();
    });
  }
  fitBtn.onclick=()=>{visualAutoFit=true;fitMap();};

  // Pure metadata helpers are also exercised by the offline fixtures.
  function mergeVisualItems(pool,incoming,limit=1500) {
    let added=0;
    for(const item of Array.isArray(incoming)?incoming:[]){
      const id=String(item?.id||'');
      if(!/^\\d{1,30}$/.test(id)||!item.title)continue;
      const old=pool.get(id);
      if(!old&&pool.size>=limit)continue;
      if(!old)added++;
      pool.set(id,{...old,...item,id,url:'https://www.facebook.com/marketplace/item/'+id+'/',image:item.image||old?.image||'',sequence:old?.sequence??pool.size});
    }
    return added;
  }
  function visualEligible(pool) {return Array.from(pool.values()).filter(it=>!hideShipping||!isShipped(it));}
  function refineVisualItems(pool,criteria) {
    return visualEligible(pool).filter(it=>matchesCriteria(it.title+' '+it.location,criteria)&&
      (criteria.maxPrice===null||(Number.isFinite(it.price)&&it.price<=criteria.maxPrice)));
  }
  function groupVisualCities(matches) {
    const groups=new Map();
    for(const item of matches){
      const city=rankCity(item.location);
      if(!city)continue;
      const key=city.toLowerCase();
      if(!groups.has(key))groups.set(key,{city,items:[]});
      groups.get(key).items.push(item);
    }
    return groups;
  }
  async function collectVisualBatches({pool,target,step,valid,progress,maxSteps=220,maxMs=15*60000,limit=1500}) {
    const started=Date.now();let attempts=0,stalls=0;
    while(valid()&&visualEligible(pool).length<target&&pool.size<limit&&attempts<maxSteps&&Date.now()-started<maxMs){
      attempts++;
      const response=await step();
      if(!valid())return {reason:'cancelled',attempts};
      if(!response?.ok)return {reason:'issue',issue:response?.reason||'background_unreachable',attempts};
      const added=mergeVisualItems(pool,response.items,limit);
      // Duplicate-only batches still advance the native feed during cache
      // catch-up. One quiet batch is not evidence that Facebook ran out.
      stalls=added||response.observed?0:stalls+1;
      await progress(attempts,response,stalls);
      if(visualEligible(pool).length>=target)break;
      if(stalls>=3)return {reason:'stalled',attempts};
    }
    return {reason:!valid()?'cancelled':visualEligible(pool).length>=target?'target':pool.size>=limit?'capacity':'limit',attempts};
  }
  function visualCall(type,extra={}) {return sendBg({type,scope:'visual',...extra});}
  function visualTerm(page=visualPage) {try{return String(new URL(page).searchParams.get('query')||'');}catch(_){return '';}}
  function visualCount() {return visualEligible(visualPool).length;}
  function visualProgressText(message) {
    const n=visualCount(),target=Number(visualTarget.value)||500;
    visualProgress.max=target;visualProgress.value=Math.min(n,target);
    visualStatus.textContent=n.toLocaleString()+' / '+target.toLocaleString()+' eligible listings'+(message?' · '+message:'');
    visualFilterForm.classList.toggle('mkp-ext-hidden',visualRunning||visualHydrating||!n);
    visualStart.disabled=visualRunning||visualHydrating;visualPause.hidden=!visualRunning;
    visualLocal.hidden=visualRunning||visualHydrating||!visualSearchPage(location.href)||!sameLoaderPage(location.href,visualPage);
    visualLocal.disabled=n>=target;
    visualSearchInput.disabled=visualRunning;visualTarget.disabled=visualRunning;
    visualStart.textContent=n?'Collect / resume':'Collect listings';
  }
  async function saveVisualCache(page=visualPage,pool=visualPool) {
    if(!visualSearchPage(page)||!pool.size)return {ok:false};
    const response=await visualCall('MKP_SEARCH_CACHE_SAVE',{pageUrl:page,criteria:{query:'',tags:[]},items:Array.from(pool.values())});
    const entry=response?.summary?.entries?.find(entry=>visualSearchPage(entry.page)===visualSearchPage(page));
    if(response?.ok&&page===visualPage)visualSavedAt=entry?.savedAt||Date.now();
    return entry&&entry.count<pool.size?{...response,partial:true,savedCount:entry.count}:response;
  }
  async function refreshVisualCacheList() {
    const reply=await visualCall('MKP_SEARCH_CACHE_LIST');if(!mapOpen)return;
    visualSavedList.replaceChildren();
    if(!reply?.ok){visualSavedList.append(el('div','','Could not read cached searches.'));return;}
    if(!reply.entries.length){visualSavedList.append(el('div','','No cached Visual Map Searches yet.'));return;}
    for(const entry of reply.entries){
      if(!visualSearchPage(entry.page))continue;
      const row=el('div','mkp-ext-visual-saved-row');
      const open=el('button','mkp-ext-icon-btn',visualTerm(entry.page)+' · '+entry.count.toLocaleString()+' listings · '+new Date(entry.savedAt).toLocaleDateString());
      open.type='button';open.disabled=visualRunning||visualHydrating;open.onclick=()=>openVisualCache(entry.page,true);
      const remove=el('button','mkp-ext-icon-btn','Remove');remove.type='button';remove.disabled=visualRunning||visualHydrating;
      remove.onclick=async()=>{
        if(visualRunning||visualHydrating)return;
        const reply=await visualCall('MKP_SEARCH_CACHE_REMOVE',{key:entry.key});
        if(reply?.ok){if(visualPage===entry.page){visualSavedAt=0;visualPool.clear();resetVisualMap();visualProgressText('Cached search removed.');}refreshVisualCacheList();}
      };
      row.append(open,remove);visualSavedList.append(row);
    }
  }
  visualSaved.ontoggle=()=>{if(visualSaved.open)refreshVisualCacheList();};
  function resetVisualMap() {
    visualFilterEpoch++;visualFiltered=false;visualPlotBusy=false;visualPlotCursor=0;visualCacheReady=false;
    visualMatches=[];visualGroups=new Map();visualRecords=new Map();visualGalleryCount=0;visualGalleryLabels.clear();
    visualPopupItems=[];visualSelected='';visualPopup.classList.add('mkp-ext-hidden');
    for(const node of [mapTools,nav,visualMapShell,mapResults,visualGalleryMore])node.classList.add('mkp-ext-hidden');
    mapResults.replaceChildren();viewport.replaceChildren();mapAttribution.replaceChildren();mapStatus.textContent='';
    mapCenter=null;tileSeq++;
  }
  async function openVisualCache(page,announce=true,seed=[]) {
    page=visualSearchPage(page);if(!page||visualRunning)return false;
    const token=++visualEpoch;visualHydrating=true;visualPage=page;
    visualSearchInput.value=visualTerm(page);visualTags.value=(state.tags||[]).join(', ');visualWords.value='';visualPrice.value='';visualPool=new Map();visualSavedAt=0;resetVisualMap();
    visualProgressText('Checking local cache…');
    const reply=await visualCall('MKP_SEARCH_CACHE_LOAD',{pageUrl:page,criteria:{query:'',tags:[]}});
    if(!mapOpen||token!==visualEpoch)return false;
    if(reply?.ok&&reply.search){
      mergeVisualItems(visualPool,reply.search.items,VISUAL_LIMIT);visualSavedAt=reply.search.savedAt;
      const filter=reply.search.filter;
      if(filter){visualTags.value=(filter.tags||[]).join(', ');visualWords.value=filter.query||'';visualPrice.value=filter.maxPrice===null?'':String(filter.maxPrice);}
    }
    mergeVisualItems(visualPool,seed,VISUAL_LIMIT);
    visualHydrating=false;visualProgressText(visualSavedAt?'Cached search (prices/photos may be stale) · '+new Date(visualSavedAt).toLocaleDateString()+(announce?' · apply tags below or collect more.':''):visualCount()?'Current page loaded · collect more or apply tags.':'Ready to collect.');
    refreshVisualCacheList();return true;
  }
  function pauseVisual(message='Paused. Saving collected listings…') {
    if(!visualRunning)return;
    ++visualEpoch;visualRunning=false;visualRelease=sendBg({type:'MKP_LOADER_RELEASE'});
    visualProgressText(message);
    const page=visualPage,pool=visualPool;
    saveVisualCache(page,pool).then(reply=>{if(mapOpen&&!visualRunning&&page===visualPage){visualProgressText(reply?.ok?'Paused · saved locally.':'Paused · cache could not be written.');refreshVisualCacheList();}});
  }
  async function launchVisualSearch(page,target) {
    const reply=await sendBg({type:'MKP_VISUAL_LAUNCH',pageUrl:page,target});
    if(!reply?.ok){visualProgressText('Could not prepare new search. Use Marketplace’s search bar and reopen Visual Map Search.');return;}
    location.assign(page);
  }
  async function startVisualCollection(local=false) {
    if(!mapOpen||visualRunning||visualHydrating)return;
    const target=Number(visualTarget.value)||500,term=visualSearchInput.value.trim();
    if(!term){visualStatus.textContent='Enter a Marketplace search term.';visualSearchInput.focus();return;}
    // Search on Facebook's ordinary page; never call a private listing endpoint.
    let page=visualPage&&visualTerm(visualPage).toLowerCase()===term.toLowerCase()?visualPage:visualSearchPage(location.href);
    if(!page||visualTerm(page).toLowerCase()!==term.toLowerCase()){
      const url=page?new URL(page):new URL('/marketplace/search/',location.origin);
      url.searchParams.set('query',term);page=visualSearchPage(url.href);
    }
    if(!page){visualStatus.textContent='Invalid Marketplace search.';return;}
    if(!sameLoaderPage(page,location.href)){await launchVisualSearch(page,target);return;}
    if(page!==visualPage){if(!await openVisualCache(page,false))return;}
    if(!mapOpen)return;
    resetVisualMap();visualRunning=true;
    const token=++visualEpoch,valid=()=>mapOpen&&visualRunning&&token===visualEpoch&&sameLoaderPage(location.href,page);
    visualProgressText(local?'Collecting in this tab; original scroll will be restored…':'Collecting in a hidden Marketplace tab…');
    await visualRelease.catch(()=>{});
    if(!valid())return;
    scrapeListings();
    // Do not reopen or rescan a complete cached search when the target is met.
    if(visualCount()>=target){
      visualRunning=false;const saved=await saveVisualCache();visualProgressText(saved?.partial?'Target reached · '+saved.savedCount+' cached (storage limit). Apply tags below.':saved?.ok?'Target reached · saved locally. Apply tags below.':'Target reached · apply tags below; cache write failed.');refreshVisualCacheList();return;
    }
    const localScrolls=new Map(),localSeen=new Set();
    if(local)await sendBg({type:'MKP_LOADER_RELEASE'});
    function observeLocal(){
      let observed=0;
      for(const item of scrapeListings()||[])if(!localSeen.has(item.id)){localSeen.add(item.id);observed++;}
      return observed;
    }
    const step=local?async()=>{
      // A restored archive may already contain the native cards we encounter.
      // Count distinct native observations, not only additions to the archive.
      let observed=observeLocal();
      if(observed)return {ok:true,items:[],observed};
      for(let i=0;i<36&&valid();i++){
        if(i%8===0){
          const anchor=Array.from(document.querySelectorAll('a[href*="/marketplace/item/"]')).filter(node=>!panel.contains(node)&&!rankedNode(node)&&!node.closest('[role="dialog"],nav,[role="navigation"]')).at(-1);
          const scroller=rankScrollContainer(anchor);
          if(!localScrolls.has(scroller))localScrolls.set(scroller,scroller.scrollTop);
          const button=Array.from(scroller.querySelectorAll('button,[role="button"]')).find(node=>!panel.contains(node)&&!rankedNode(node)&&!node.closest('a[href*="/marketplace/item/"],[role="dialog"],nav,[role="navigation"]')&&
            ['load more','load more listings','see more listings','see more results'].includes(String(node.getAttribute('aria-label')||node.textContent||'').trim().toLowerCase())&&node.getClientRects().length&&!node.disabled&&node.getAttribute('aria-disabled')!=='true');
          if(button)button.click();
          else if(anchor){scroller.scrollTop=Math.max(0,scroller.scrollHeight-scroller.clientHeight-300);await new Promise(resolve=>setTimeout(resolve,180));if(valid())scroller.scrollTop=scroller.scrollHeight;}
        }
        await new Promise(resolve=>setTimeout(resolve,500));if(!valid())break;
        observed+=observeLocal();if(observed)break;
      }
      return {ok:true,items:[],observed,exhausted:!observed};
    }:()=>sendBg({type:'MKP_LOAD_MORE_STEP',pageUrl:page,visual:true,collected:visualPool.size});
    let result;
    try{
      result=await collectVisualBatches({pool:visualPool,target,step,valid,progress:async(attempt,response,stalls)=>{
        if(!valid())return;
        visualProgressText(stalls?'Marketplace is quiet; checking again ('+stalls+'/3)…':'Collecting unique listings…');
        if(attempt%8===0){await saveVisualCache(page,visualPool);}
      }});
    }catch(_){result={reason:'issue',issue:'background_unreachable'};}
    finally{if(local&&sameLoaderPage(location.href,page))for(const [scroller,top] of localScrolls)scroller.scrollTop=top;}
    if(!valid())return;
    visualRunning=false;visualRelease=sendBg({type:'MKP_LOADER_RELEASE'});
    const msg=result.reason==='target'?'Target reached.':result.reason==='stalled'?'No new listings after three attempts. Marketplace may be paused or out of results. '+(local?'Refresh Marketplace or resume.':'Try Load here or retry from a refreshed Marketplace page.'):result.reason==='capacity'?'Local collection limit reached.':result.reason==='limit'?'Collection time limit reached. Resume if you need more.':loaderIssueText(result.issue);
    const saved=await saveVisualCache(page,visualPool);
    if(!mapOpen||token!==visualEpoch)return;
    visualProgressText(msg+(saved?.partial?' · '+saved.savedCount+' cached (storage limit); apply tags below.':saved?.ok?' · Saved locally; apply tags below.':visualCount()?' · Cache not saved; you can still filter collected listings.':' · No eligible listings collected yet.'));
    refreshVisualCacheList();
  }
  visualForm.onsubmit=event=>{event.preventDefault();startVisualCollection();};
  visualPause.onclick=()=>pauseVisual();
  visualLocal.onclick=()=>startVisualCollection(true);
  visualTarget.onchange=()=>visualProgressText('Choose Collect / resume to load up to the target.');
  function visualTravel(item) {
    const key=rankCity(item.location).toLowerCase(),rec=visualRecords.get(key);
    if(!key)return 'Location unavailable';
    if(!rec)return 'Drive not calculated';
    if(!rec.ok)return 'Location unavailable';
    if(!Number.isFinite(rec.miles)||!Number.isFinite(rec.minutes))return 'Travel time unavailable';
    return '~'+formatDriveDuration(rec.minutes)+' · '+Number(rec.miles.toFixed(1))+' mi';
  }
  function visualPhoto(item) {
    const image=gatePhotoUrl(item.image);
    if(!image)return el('div','mkp-ext-visual-photo-empty','Photo unavailable');
    const img=el('img');img.loading='lazy';img.decoding='async';img.alt=item.title;img.referrerPolicy='no-referrer';img.src=image;
    img.onerror=()=>{if(img.isConnected)img.replaceWith(el('div','mkp-ext-visual-photo-empty','Photo unavailable'));};
    return img;
  }
  function visualPriceText(item){return item.price===0?'Free':'$'+Number(item.price).toLocaleString();}
  function visualListingLink(item) {
    const link=el('a','mkp-ext-visual-link','Open listing');link.href='https://www.facebook.com/marketplace/item/'+item.id+'/';link.target='_blank';link.rel='noopener noreferrer';return link;
  }
  function setVisualTravel(node,item) {
    node.textContent=visualTravel(item);
    for(const band of ['green','yellow','orange','red'])node.classList.remove('mkp-ext-distance-'+band);
    const record=visualRecords.get(rankCity(item.location).toLowerCase());
    if(record&&Number.isFinite(record.miles)&&record.miles>=0)node.classList.add('mkp-ext-distance-'+distanceBand(record.miles));
  }
  function updateVisualTravelLabels() {
    for(const [id,node] of visualGalleryLabels){const item=visualPool.get(id);if(item)setVisualTravel(node,item);}
    if(visualPopupItems.length){const item=visualPopupItems[visualPopupIndex];const label=visualPopup.querySelector('.mkp-ext-visual-popup-travel');if(item&&label)setVisualTravel(label,item);}
  }
  function renderVisualPopup() {
    const item=visualPopupItems[visualPopupIndex];if(!item){visualPopup.classList.add('mkp-ext-hidden');return;}
    visualPopup.classList.remove('mkp-ext-hidden');visualPopup.replaceChildren();
    const head=el('div','mkp-ext-row'),city=el('strong','mkp-ext-visual-label',rankCity(item.location)||item.location||'Location unavailable');
    const close=el('button','mkp-ext-icon-btn','×');close.type='button';close.setAttribute('aria-label','Close pin popup');close.onclick=()=>{visualPopup.classList.add('mkp-ext-hidden');};
    head.append(city,close);
    const title=el('div','mkp-ext-visual-card-title',item.title),price=el('div','mkp-ext-visual-price',visualPriceText(item));
    const travel=el('div','mkp-ext-visual-meta mkp-ext-visual-popup-travel');setVisualTravel(travel,item);
    const prev=el('button','mkp-ext-icon-btn','‹'),next=el('button','mkp-ext-icon-btn','›');prev.type=next.type='button';
    prev.setAttribute('aria-label','Previous listing photo');next.setAttribute('aria-label','Next listing photo');
    prev.disabled=visualPopupIndex===0;next.disabled=visualPopupIndex===visualPopupItems.length-1;
    prev.onclick=()=>{if(visualPopupIndex>0){visualPopupIndex--;renderVisualPopup();}};
    next.onclick=()=>{if(visualPopupIndex+1<visualPopupItems.length){visualPopupIndex++;renderVisualPopup();}};
    const pager=el('div','mkp-ext-row');pager.append(prev,el('span','mkp-ext-visual-meta',(visualPopupIndex+1)+' / '+visualPopupItems.length),next);
    visualPopup.append(head,visualPhoto(item),price,title,travel,pager,visualListingLink(item));
  }
  function showVisualPin(key,id='') {
    const group=visualGroups.get(key);
    visualPopupItems=group?.items||visualMatches.filter(item=>item.id===id);
    visualPopupIndex=Math.max(0,visualPopupItems.findIndex(item=>item.id===id));visualSelected=key;
    renderVisualPopup();
  }
  function appendVisualGallery() {
    const end=Math.min(visualMatches.length,visualGalleryCount+60);
    for(;visualGalleryCount<end;visualGalleryCount++){
      const item=visualMatches[visualGalleryCount],card=el('article','mkp-ext-visual-card');
      card.dataset.bazaarSavedId=item.id;applySavedOutline(card,item.id);
      const button=el('button');button.type='button';button.setAttribute('aria-label','Show '+item.title+' on map');
      button.append(visualPhoto(item),el('span','mkp-ext-visual-price',visualPriceText(item)),el('span','mkp-ext-visual-card-title',item.title));
      button.onclick=()=>{
        const key=rankCity(item.location).toLowerCase(),rec=visualRecords.get(key);
        if(rec&&isValidCoord(rec.lat,rec.lng)){mapCenter={lat:rec.lat,lng:rec.lng};visualAutoFit=false;drawMap();}
        showVisualPin(key,item.id);
      };
      const travel=el('div','mkp-ext-visual-meta');setVisualTravel(travel,item);visualGalleryLabels.set(item.id,travel);
      card.append(button,el('div','mkp-ext-visual-meta',item.location||'Location unavailable'),travel,visualListingLink(item));mapResults.append(card);
    }
    visualGalleryMore.classList.toggle('mkp-ext-hidden',visualGalleryCount>=visualMatches.length);
  }
  visualGalleryMore.onclick=appendVisualGallery;
  mapResults.onscroll=()=>{if(visualFiltered&&visualGalleryCount<visualMatches.length&&mapResults.scrollLeft+mapResults.clientWidth>=mapResults.scrollWidth-250)appendVisualGallery();};
  function updateVisualMapStatus() {
    const mapped=Array.from(visualGroups.keys()).filter(key=>{const rec=visualRecords.get(key);return rec&&isValidCoord(rec.lat,rec.lng);});
    const located=mapped.reduce((count,key)=>count+visualGroups.get(key).items.length,0);
    visualMapCount.textContent=located.toLocaleString()+' mapped · '+mapped.length+' city pins';
    visualPlotMore.hidden=visualPlotBusy||visualPlotCursor>=visualGroups.size;
    mapStatus.textContent=(visualPlotBusy?'Plotting verified cities… ':'')+visualMatches.length.toLocaleString()+' matches · '+(visualMatches.length-located)+' not mapped · pins mark approximate city centers, not pickup addresses.';
  }
  async function plotVisualCities() {
    if(!mapOpen||!visualFiltered||visualPlotBusy)return;
    const token=visualFilterEpoch,home=state.home,homeKey=homeDistanceKey(home),groups=Array.from(visualGroups.entries());
    visualPlotBusy=true;updateVisualMapStatus();
    if(!visualCacheReady){
      const cached=await sendBg({type:'MKP_VISUAL_CITY_CACHE',cities:groups.map(([,group])=>group.city),plotOnly:!homeKey,homeLat:home?.lat,homeLng:home?.lng});
      if(!mapOpen||!visualFiltered||token!==visualFilterEpoch||homeKey!==homeDistanceKey(state.home))return;
      for(const record of cached?.records||[]){const key=rankCity(record.city).toLowerCase();if(visualGroups.has(key))visualRecords.set(key,record);}
      visualCacheReady=true;updateVisualTravelLabels();updateVisualMapStatus();if(visualAutoFit)fitMap();else drawMap();
    }
    let attempts=0;
    for(;visualPlotCursor<groups.length;visualPlotCursor++){
      if(!mapOpen||!visualFiltered||token!==visualFilterEpoch||homeKey!==homeDistanceKey(state.home))return;
      const [key,group]=groups[visualPlotCursor];
      if(visualRecords.get(key)?.complete)continue;
      if(attempts>=VISUAL_MAP_BATCH)break;
      attempts++;
      const reply=await sendBg({type:'MKP_RANK_CITY_DISTANCE',city:group.city,withCoordinates:true,plotOnly:!homeKey,homeLat:home?.lat,homeLng:home?.lng});
      if(!mapOpen||!visualFiltered||token!==visualFilterEpoch||homeKey!==homeDistanceKey(state.home))return;
      visualRecords.set(key,reply?.ok?reply:{ok:false});updateVisualTravelLabels();updateVisualMapStatus();
      if(visualAutoFit)fitMap();else drawMap();
    }
    if(token===visualFilterEpoch){visualPlotBusy=false;updateVisualMapStatus();}
  }
  visualPlotMore.onclick=plotVisualCities;
  function populateVisualPresets() {
    visualPreset.replaceChildren();
    const blank=el('option','','Saved tag presets');blank.value='';visualPreset.append(blank);
    const current=el('option','','Use current Bazaar tags');current.value='current';visualPreset.append(current);
    for(const favorite of state.favorites||[]){const option=el('option','',favorite.name);option.value=favorite.id;visualPreset.append(option);}
  }
  visualPreset.onchange=()=>{
    const tags=visualPreset.value==='current'?state.tags:(state.favorites||[]).find(f=>f.id===visualPreset.value)?.tags;
    if(tags)visualTags.value=tags.join(', ');
  };
  function renderVisualFiltered(criteria) {
    resetVisualMap();visualCriteria=criteria;
    visualMatches=refineVisualItems(visualPool,criteria);
    visualGroups=groupVisualCities(visualMatches);
    visualFilterStatus.textContent=visualMatches.length.toLocaleString()+' matches from '+visualCount().toLocaleString()+' eligible listings.'+(visualMatches.length?' Select a pin or browse photos below.':' Try different tags.');
    if(!visualMatches.length)return;
    visualFiltered=true;visualHomeKey=homeDistanceKey(state.home);visualAutoFit=true;
    for(const node of [mapTools,nav,visualMapShell,mapResults])node.classList.remove('mkp-ext-hidden');
    appendVisualGallery();updateVisualMapStatus();requestAnimationFrame(fitMap);plotVisualCities();
  }
  visualFilterForm.onsubmit=event=>{
    event.preventDefault();if(visualRunning||visualHydrating)return;
    const criteria={query:visualWords.value.trim(),tags:visualTags.value.split(',').map(t=>t.trim()).filter(Boolean).slice(0,40),maxPrice:visualPrice.value===''?null:Number(visualPrice.value)};
    if(!criteria.query&&!criteria.tags.length&&criteria.maxPrice===null){visualFilterStatus.textContent='Add at least one tag, word or price limit before plotting.';return;}
    visualCall('MKP_VISUAL_FILTER_SAVE',{pageUrl:visualPage,filter:criteria});
    renderVisualFiltered(criteria);
  };
  function refreshVisualShipping() {
    visualProgressText('Shipping filter updated.');
    if(visualFiltered&&visualCriteria){resetVisualMap();visualFilterStatus.textContent='Shipping filter changed. Apply your filter again to refresh map results.';}
  }
  async function setMapOpen(open,launchTarget=null) {
    if(open===mapOpen)return;
    if(open){
      const current=visualSearchPage(location.href),seed=current&&sameLoaderPage(rankPageKey,current)?Array.from(rankSeen.values()):[];
      mapOpen=true;state.open=true;
      // Suspend the ordinary tag mode while collecting unfiltered metadata.
      const hadRank=Boolean(rankPageKey);prepareRankPage();
      if(hadRank)visualRelease=sendBg({type:'MKP_LOADER_RELEASE'});
      queueNativeImageFilter(true);renderRankedResults();
      panel.classList.add('mkp-ext-visual-mode');
      for(const node of [controls,driveSlot,listEl,copyBtn])node.classList.add('mkp-ext-hidden');
      mapPane.classList.remove('mkp-ext-hidden');mapBtn.textContent='Back to list';
      visualTags.value=(state.tags||[]).join(', ');populateVisualPresets();
      if(launchTarget)visualTarget.value=String(launchTarget);
      if(current){await openVisualCache(current,false,seed);}
      else{visualSaved.open=true;visualSearchInput.value=visualPool.size?visualTerm(visualPage):'';visualProgressText(visualPool.size?'Cached search ready; choose tags or select another cached search.':'Enter a search term or reopen a cached search.');refreshVisualCacheList();}
      if(launchTarget&&mapOpen)startVisualCollection();
    }else{
      pauseVisual();++visualEpoch;visualHydrating=false;resetVisualMap();
      mapOpen=false;panel.classList.remove('mkp-ext-visual-mode');
      mapPane.classList.add('mkp-ext-hidden');for(const node of [controls,driveSlot,listEl,copyBtn])node.classList.remove('mkp-ext-hidden');
      mapBtn.textContent='Visual Map Search';queueNativeImageFilter(true);scrapeListings();
    }
    updateView();
  }
  async function resumeVisualLaunch() {
    const page=visualSearchPage(location.href);if(!page)return;
    const response=await sendBg({type:'MKP_VISUAL_RESUME',pageUrl:page});
    if(response?.launch&&sameLoaderPage(location.href,response.launch.page))setMapOpen(true,response.launch.target);
  }


  async function verifyLegacyHome() {
    const original=state.home;
    if(!original||original.locationSchema!==0||homeBusy)return;
    homeBusy=true;renderHomeBar(true);
    const response=await sendBg({type:'MKP_GEOCODE',query:original.zip});
    homeBusy=false;
    if(state.home!==original){renderHomeBar(true);return;}
    const place=response&&response.ok&&response.place;
    if(place&&isValidCoord(place.lat,place.lng)){
      state.home={...original,lat:place.lat,lng:place.lng,name:place.name,locationSchema:2};
      editingHome=false;homeError='';saveState();renderSavedDistances();
      if(getActiveItemId())resolveCurrentListingDrive(currentListing?.manualLocation?currentListing.manualQuery:undefined);
      else updateView();
    }else{
      editingHome=true;homeError='Could not verify your saved Home ZIP or city. Please confirm it before estimating distances.';
      updateView();
    }
    renderHomeBar(true);
  }

  function renderHomeBar(force) {
    if (!force && homeBar.contains(document.activeElement)) return;
    homeBar.replaceChildren();
    if (!state.home || editingHome) {
      const lbl = el('div', 'mkp-ext-home-label', 'Set your Home ZIP code for drive times');
      if (state.home) {
        const cancel = el('button', 'mkp-ext-link-btn', 'Cancel');
        cancel.type = 'button';
        cancel.onclick = () => {
          editingHome = false;
          homeError = '';
          renderHomeBar(true);
        };
        lbl.append(cancel);
      }
      const row = el('form', 'mkp-ext-row');
      const zipInput = el('input', 'mkp-ext-input mkp-ext-grow');
      zipInput.type = 'text';
      zipInput.placeholder = 'e.g. 37064 or Spring Hill, TN';
      zipInput.value = state.home ? state.home.zip : '';
      const saveBtn = el('button', 'mkp-ext-icon-btn', homeBusy ? 'Saving…' : 'Set Home');
      saveBtn.type = 'submit';
      saveBtn.disabled = homeBusy;
      row.onsubmit = async (e) => {
        e.preventDefault();
        const raw = zipInput.value.trim();
        if (raw.length < 3) {
          homeError = 'Enter a valid ZIP code.';
          renderHomeBar(true);
          return;
        }
        homeBusy = true;
        homeError = '';
        renderHomeBar(true);
        const resp = await sendBg({type: 'MKP_GEOCODE', query: raw});
        homeBusy = false;
        if (resp && resp.ok && resp.place) {
          state.home = {
            zip: raw,
            name: resp.place.name,
            lat: resp.place.lat,
            lng: resp.place.lng,
            locationSchema:2,
          };
          editingHome = false;
          homeError = '';
          saveState();
          renderSavedDistances();
          renderHomeBar(true);
          if (getActiveItemId()) {
            resolveCurrentListingDrive();
          } else {
            updateView();
          }
        } else {
          homeError = (resp && resp.error) || 'Could not look up that ZIP code.';
          renderHomeBar(true);
        }
      };
      row.append(zipInput, saveBtn);
      homeBar.append(lbl, row);
      if (homeError) {
        homeBar.append(el('div', 'mkp-ext-home-msg', homeError));
      }
      return;
    }

    const row = el('div', 'mkp-ext-home-label');
    row.append(el('span', '', state.home.locationSchema===0?(homeBusy?'Verifying Home ZIP…':'Verify Home ZIP: '+state.home.zip):'Home: ' + state.home.zip + ' (' + state.home.name + ')'));
    const changeBtn = el('button', 'mkp-ext-link-btn', 'Change ZIP');
    changeBtn.type = 'button';
    changeBtn.onclick = () => {
      editingHome = true;
      renderHomeBar(true);
    };
    row.append(changeBtn);
    homeBar.append(row);
  }

  function renderDriveCard(force) {
    if (!force && driveSlot.contains(document.activeElement)) return;
    driveSlot.replaceChildren();
    if (!currentListing) return;

    const card = el('div', 'mkp-ext-drive-card');
    const top = el('div', 'mkp-ext-drive-top');
    const left = el('div');

    const drive=readyDistance(currentListing);
    if (drive) {
      card.classList.add('mkp-ext-distance-'+distanceBand(drive.miles));
      const label = formatDriveDuration(drive.minutes) + ' drive';
      left.append(el('div', 'mkp-ext-drive-time', label));
      left.append(el('span', 'mkp-ext-drive-mileage', mileageText(drive)+(drive.approx?' (est.)':'')));
      left.append(el('div', 'mkp-ext-drive-sub',
        currentListing.locationText ? 'to approx ' + currentListing.locationText : 'to approx pickup area'));
      top.append(left, el('span', 'mkp-ext-drive-badge', currentListing.coordSource || 'Approx'));
      card.append(top, createRouteSvg(currentListing.drive));

      const actions = el('div', 'mkp-ext-drive-actions');
      const dirLink = el('a', 'mkp-ext-dir-link', 'Open driving directions');
      const origin = state.home ? state.home.lat + ',' + state.home.lng : '';
      const dest = currentListing.lat + ',' + currentListing.lng;
      dirLink.href =
        'https://www.google.com/maps/dir/?api=1&origin=' +
        encodeURIComponent(origin) +
        '&destination=' +
        encodeURIComponent(dest) +
        '&travelmode=driving';
      dirLink.target = '_blank';
      dirLink.rel = 'noopener noreferrer';
      actions.append(dirLink);

      const fixBtn = el('button', 'mkp-ext-icon-btn', 'Edit area');
      fixBtn.type = 'button';
      fixBtn.onclick = () => {
        manualOverrideOpen = !manualOverrideOpen;
        renderDriveCard(true);
      };
      actions.append(fixBtn);
      card.append(actions);
    } else if (currentListing.status === 'ship_only') {
      left.append(el('div','mkp-ext-drive-time','Shipping only'),el('div','mkp-ext-drive-sub',currentListing.error));
      top.append(left);card.append(top);manualOverrideOpen=false;
    } else if (currentListing.status === 'resolving') {
      left.append(el('div', 'mkp-ext-drive-time', 'Calculating…'));
      left.append(el('div', 'mkp-ext-drive-sub', 'Finding approximate pickup area from this listing…'));
      top.append(left);
      card.append(top);
    } else if (currentListing.status === 'need_home') {
      left.append(el('div', 'mkp-ext-drive-time', 'Set Home ZIP above'));
      left.append(
        el(
          'div',
          'mkp-ext-drive-sub',
          'Found ' +
            (currentListing.locationText || 'approximate listing coordinates') +
            ' — enter your Home ZIP above to calculate drive time.',
        ),
      );
      top.append(left);
      card.append(top);
    } else {
      left.append(el('div', 'mkp-ext-drive-time', 'Pickup area needed'));
      left.append(el('div', 'mkp-ext-drive-sub', currentListing.error || 'Enter the listing city or ZIP below.'));
      top.append(left);
      card.append(top);
      manualOverrideOpen = true;
    }

    if (manualOverrideOpen) {
      const form = el('form', 'mkp-ext-row');
      const input = el('input', 'mkp-ext-input mkp-ext-grow');
      input.type = 'text';
      input.placeholder = 'Listing city or ZIP (e.g. Ballard, WA)';
      input.value = currentListing.locationText || '';
      const goBtn = el('button', 'mkp-ext-icon-btn', 'Calc');
      goBtn.type = 'submit';
      form.onsubmit = (e) => {
        e.preventDefault();
        if (input.value.trim().length >= 2) {
          manualOverrideOpen = false;
          input.blur();
          resolveCurrentListingDrive(input.value.trim());
        }
      };
      form.append(input, goBtn);
      card.append(form);
    }

    driveSlot.append(card);
  }

  function renderTagsAndFavs() {
    favWrap.replaceChildren();
    state.favorites.forEach((fav) => {
      const chip = el(
        'span',
        'mkp-ext-chip' + (state.activeFavId === fav.id ? ' mkp-ext-chip-active' : ''),
      );
      const labelBtn = el('button', '', fav.name);
      labelBtn.type = 'button';
      labelBtn.onclick = () => {
        if (state.activeFavId === fav.id) {
          state.activeFavId = null;
          state.tags = [];
        } else {
          state.activeFavId = fav.id;
          state.tags = fav.tags.slice();
        }
        filterCriteriaChanged();
      };
      const delBtn = el('button', '', '×');
      delBtn.type = 'button';
      delBtn.onclick = (e) => {
        e.stopPropagation();
        state.favorites = state.favorites.filter((f) => f.id !== fav.id);
        if (state.activeFavId === fav.id) state.activeFavId = null;
        saveState();
        updateView();
      };
      chip.append(labelBtn, delBtn);
      favWrap.append(chip);
    });

    tagsWrap.replaceChildren();
    state.tags.forEach((tag) => {
      const chip = el('span', 'mkp-ext-chip', tag);
      const rmBtn = el('button', '', '×');
      rmBtn.type = 'button';
      rmBtn.onclick = () => {
        state.tags = state.tags.filter((t) => t !== tag);
        if (state.activeFavId) {
          state.favorites = state.favorites.map((f) =>
            f.id === state.activeFavId ? Object.assign({}, f, {tags: state.tags.slice()}) : f,
          );
        }
        filterCriteriaChanged();
      };
      chip.append(rmBtn);
      tagsWrap.append(chip);
    });
  }

  function removeInlineDriveBadges() {
    document.querySelectorAll('.mkp-ext-inline-drive').forEach(node=>node.remove());
  }

  // The button is anchored by its right edge so a detected route expands left
  // without shifting the native Facebook menu/account/notification controls.
  const TOPBAR_HEIGHT = 40;
  const TOPBAR_GAP = 8;
  let menuAnchor = null;
  function facebookMenuLabel(node) {
    const values=[node.getAttribute('aria-label'),node.getAttribute('title')];
    return values.some(value=>/^(?:open\\s+)?(?:facebook\\s+)?menu(?:\\s*[,;].*)?$/i.test(String(value||'').trim()));
  }
  function menuCandidate(node) {
    if (!node || !node.isConnected || !facebookMenuLabel(node)) return null;
    const button=node.closest('button,[role="button"],a[href],[tabindex="0"]');
    if (!button || button.closest('article,[role="article"],[role="feed"],[role="dialog"],[role="menu"],[hidden],[aria-hidden="true"],.mkp-ext-panel,.mkp-ext-fab')) return null;
    const rect=button.getBoundingClientRect();
    if (rect.width<16 || rect.height<16 || rect.width>130 || rect.height>100 ||
        rect.top < -8 || rect.top > 100 || rect.left < window.innerWidth/2 || rect.right > window.innerWidth+4) return null;
    const inBanner=Boolean(button.closest('header,[role="banner"]'));
    const label=[node.getAttribute('aria-label'),node.getAttribute('title')].join(' ');
    return {button,node,rect,score:(inBanner?1000:0)+(/facebook/i.test(label)?100:0)-Math.abs(rect.top-8)};
  }
  function findFacebookMenu() {
    const nodes=document.querySelectorAll('[aria-label*="menu" i], [title*="menu" i]');
    let best=null;
    for (const node of nodes) {
      const candidate=menuCandidate(node);
      if (candidate && (!best || candidate.score>best.score)) best=candidate;
    }
    return best;
  }
  function toolbarPlacement(viewportWidth,rect) {
    const anchored=Boolean(rect && rect.left>=108);
    // If Facebook hides the header (or has a different layout), use a top-right
    // fallback below its navigation bar rather than covering its account button.
    const right=anchored?Math.max(8,Math.round(viewportWidth-rect.left+TOPBAR_GAP)):16;
    const top=anchored?Math.max(4,Math.round(rect.top+(rect.height-TOPBAR_HEIGHT)/2)):62;
    const panelWidth=Math.min(404,Math.max(0,viewportWidth-24));
    const panelRight=Math.min(right,Math.max(12,viewportWidth-panelWidth-12));
    return {right,top,panelRight,panelTop:top+TOPBAR_HEIGHT+8,maxWidth:Math.max(72,viewportWidth-right-8)};
  }
  function compactToolbar() {
    // Android's desktop-site mode can use a desktop UA; a coarse pointer also
    // detects compact touch screens, without changing a narrow mouse-driven PC.
    return location.origin==='https://m.facebook.com' ||
      /Android/i.test(window.navigator?.userAgent||'') ||
      (window.innerWidth<=1024&&Boolean(window.matchMedia?.('(pointer: coarse)')?.matches));
  }
  function alignToolbar() {
    if (!overlayPage()) return;
    const compact=compactToolbar();
    for(const node of [fab,filterBar,resultsBar,panel])
      node.classList.toggle('mkp-ext-compact',compact);
    resultsBar.classList.toggle('mkp-ext-filter-above',compact&&!filterBar.hidden);
    if(compact){
      for(const node of [fab,filterBar,resultsBar,panel])
        for(const prop of ['top','right','maxWidth'])if(node.style[prop])node.style[prop]='';
      return;
    }
    let candidate=menuCandidate(menuAnchor);
    if (!candidate) {
      candidate=findFacebookMenu();
      menuAnchor=candidate?candidate.node:null;
    }
    const position=toolbarPlacement(window.innerWidth,candidate&&candidate.rect);
    const setStyle=(node,property,value)=>{
      const v=value+'px';
      if (node.style[property]!==v) node.style[property]=v;
    };
    setStyle(fab,'top',position.top);
    setStyle(fab,'right',position.right);
    setStyle(fab,'maxWidth',position.maxWidth);
    setStyle(filterBar,'top',position.top+TOPBAR_HEIGHT+3);
    setStyle(filterBar,'right',position.right);
    setStyle(filterBar,'maxWidth',position.maxWidth);
    const offset=Math.max(68,fab.getBoundingClientRect().width)+TOPBAR_GAP;
    const room=window.innerWidth-position.right-offset-8,stack=room<170;
    setStyle(resultsBar,'top',stack?position.top+TOPBAR_HEIGHT+30:position.top);
    setStyle(resultsBar,'right',position.right+(stack?0:offset));
    setStyle(resultsBar,'maxWidth',Math.max(0,stack?position.maxWidth:room));
    setStyle(panel,'top',position.panelTop+(filterBar.hidden?0:27)+(stack&&!resultsBar.hidden?43:0));
    setStyle(panel,'right',position.panelRight);
  }
  function readyDistance(listing) {
    const drive=listing&&listing.status==='ready'&&listing.drive;
    return drive&&Number.isFinite(drive.miles)&&drive.miles>=0?drive:null;
  }
  function mileageText(drive) {
    return (drive.approx?'~':'')+Number(drive.miles.toFixed(1))+' mi';
  }
  function renderToolbarDrive(listing) {
    const drive=readyDistance(listing);
    fabBadge.hidden=!drive;
    fabBadge.className='mkp-ext-fab-badge'+(drive?' mkp-ext-distance-'+distanceBand(drive.miles):'');
    fabBadge.textContent=drive?formatDriveDuration(drive.minutes)+' · '+mileageText(drive):'';
    fab.setAttribute('aria-label',drive?'Bazaar, '+fabBadge.textContent+' — open listing overlay':'Bazaar — open listing overlay');
    fab.title=drive?('Approximate drive to '+(listing.locationText||'listing city')+' — open Bazaar for directions'):'Open Bazaar overlay';
    fab.setAttribute('aria-expanded',String(state.open));
  }

  function updateView() {
    const isSavedPage = savedPage();
    const filtered = getFilteredItems();

    renderToolbarDrive(currentListing);
    renderFilterLabel();
    renderRankedResults();pumpRankDistances();
    alignToolbar();

    subtitle.textContent = (isSavedPage ? 'Saved items · ' : '') +
      filtered.length + ' shown' +
      (hiddenYardCount > 0 ? ' · ' + hiddenYardCount + ' old yard sales hidden' : '') +
      (hiddenShippingCount > 0 ? ' · ' + hiddenShippingCount + ' shipped hidden' : '');

    if (!overlayPage()) return;
    const wasHidden = panel.classList.contains('mkp-ext-hidden');
    panel.classList.toggle('mkp-ext-hidden', !state.open);
    if (mapOpen && state.open) {
      renderHomeBar(false);
      if(visualFiltered&&visualHomeKey!==homeDistanceKey(state.home)){visualFilterStatus.textContent='Home ZIP changed. Apply your filter again to update travel times.';resetVisualMap();}
      if(visualFiltered&&wasHidden)requestAnimationFrame(fitMap);
      return;
    }
    if (document.activeElement !== searchInput) {
      searchInput.value = state.query;
    }
    const distanceOption=sortSelect.querySelector('option[value="distance"]');
    if(distanceOption)distanceOption.hidden=!imageFilterActive();
    sortSelect.value = imageFilterActive()?'distance':state.sort;
    sortSelect.disabled=imageFilterActive();


    renderHomeBar(false);
    renderDriveCard(false);
    renderTagsAndFavs();
    archiveCheck.checked=state.searchCacheEnabled===true;
    if(archiveDetails.open&&state.open)refreshSearchCacheList();
    removeInlineDriveBadges();

    listEl.replaceChildren();
    if (filtered.length === 0) {
      listEl.append(
        el(
          'div',
          'mkp-ext-empty',
          items.length === 0
            ? 'No Marketplace listing cards detected yet. Scroll down or click Rescan once items finish loading.'
            : 'No scanned listings match your current filter or tags.',
        ),
      );
      return;
    }

    filtered.forEach((it) => {
      const card = el('a', 'mkp-ext-card');
      card.dataset.bazaarSavedId=it.id;applySavedOutline(card,it.id);
      card.href = it.url || location.href;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';

      if (it.image) {
        const img = document.createElement('img');
        img.className = 'mkp-ext-thumb';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = it.image;
        img.alt = it.title;
        img.referrerPolicy = 'no-referrer';
        card.append(img);
      } else {
        card.append(el('div', 'mkp-ext-thumb'));
      }

      const body = el('div', 'mkp-ext-card-body');
      const priceRow = el('div', 'mkp-ext-price-row');
      priceRow.append(el('span', 'mkp-ext-price', it.price === 0 ? 'Free' : '$' + it.price.toLocaleString()));
      if (it.originalPrice && it.originalPrice > it.price) {
        priceRow.append(el('span', 'mkp-ext-orig', '$' + it.originalPrice.toLocaleString()));
        const pct = Math.round(((it.originalPrice - it.price) / it.originalPrice) * 100);
        priceRow.append(el('span', 'mkp-ext-drop', '-' + pct + '%'));
      }
      body.append(priceRow);
      body.append(el('div', 'mkp-ext-card-title', it.title));
      const meta = [it.location, it.age].filter(Boolean).join(' · ');
      if(imageFilterActive()){const row=el('div','mkp-ext-ranked-location');row.append(el('span','',it.location||'Location unavailable'),rankBadge(it));body.append(row);}
      else if (meta) body.append(el('div', 'mkp-ext-card-meta', meta));
      card.append(body);
      listEl.append(card);
    });
  }

  function addTagFromInput() {
    const parts = tagInput.value.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return;
    parts.forEach((p) => {
      if (!state.tags.some((t) => t.toLowerCase() === p.toLowerCase())) {
        state.tags.push(p);
      }
    });
    tagInput.value = '';
    filterCriteriaChanged();
  }

  fab.onclick = () => {
    if(state.open&&mapOpen)setMapOpen(false);
    state.open = !state.open;
    saveState();
    if (state.open) {
      scrapeListings();
      if (getActiveItemId() && !currentListing) resolveCurrentListingDrive();
    }
    updateView();
  };
  closeBtn.onclick = () => {
    if(mapOpen)setMapOpen(false);
    state.open = false;
    saveState();
    updateView();
  };
  rescanBtn.onclick = () => {
    scrapeListings();
    if (getActiveItemId()) resolveCurrentListingDrive();
  };
  searchInput.oninput = () => {
    state.query = searchInput.value;
    filterCriteriaChanged();
  };
  sortSelect.onchange = () => {
    state.sort = sortSelect.value;
    saveState();
    updateView();
  };
  addTagBtn.onclick = addTagFromInput;
  tagInput.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTagFromInput();
    }
  };
  saveFavBtn.onclick = () => {
    if (state.tags.length === 0) return;
    const name = state.tags.slice(0, 2).join(', ');
    const fav = {id: 'fav-' + Date.now(), name, tags: state.tags.slice()};
    state.favorites = [fav, ...state.favorites].slice(0, 12);
    state.activeFavId = fav.id;
    saveState();
    updateView();
  };
  copyBtn.onclick = async () => {
    const payload = getFilteredItems().map((it) => ({
      title: it.title,
      price: it.price,
      originalPrice: it.originalPrice,
      location: it.location,
      age: it.age,
      url: it.url,
      image: it.image,
    }));
    const text = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = 'Copied ' + payload.length + '!';
      setTimeout(() => { copyBtn.textContent = 'Copy JSON'; }, 2200);
    } catch (_e) {
      copyBtn.textContent = 'Clipboard blocked';
      setTimeout(() => { copyBtn.textContent = 'Copy JSON'; }, 2200);
    }
  };

  if (extApi && extApi.runtime && extApi.runtime.onMessage) {
    extApi.runtime.onMessage.addListener((msg) => {
      if(msg?.type==='MKP_LOADER_OWNER_CHECK')return Promise.resolve({ok:imageFilterActive()||(mapOpen&&visualRunning&&sameLoaderPage(location.href,visualPage)),pageUrl:location.href});
      if(msg?.type==='MKP_LOADER_STEP_WORKER')return Promise.resolve({ok:false,reason:'wrong_role'});
      if (msg && overlayPage() && ['MKP_TOGGLE_OVERLAY', 'MKP_SHOW_OVERLAY', 'MKP_SHOW_MAP'].includes(msg.type)) {
        if(msg.type==='MKP_TOGGLE_OVERLAY'&&state.open&&mapOpen)setMapOpen(false);
        state.open = msg.type === 'MKP_TOGGLE_OVERLAY' ? !state.open : true;
        if (msg.type === 'MKP_SHOW_MAP') setMapOpen(true);
        saveState();
        scrapeListings();
        if (getActiveItemId() && !currentListing) resolveCurrentListingDrive();
        updateView();
        return Promise.resolve({ok: true});
      }
    });
  }

  // Watch Facebook SPA navigation (clicks between browse & listing pages)
  let lastUrl = location.href;
  let toolbarFrame=null;
  function scheduleToolbarAlignment() {
    if (toolbarFrame!==null) return;
    toolbarFrame=requestAnimationFrame(()=>{
      toolbarFrame=null;
      alignToolbar();
    });
  }
  window.addEventListener('resize',scheduleToolbarAlignment,{passive:true});
  window.addEventListener('scroll',scheduleToolbarAlignment,{passive:true});
  window.addEventListener('scroll',queueRankScrollSave,{passive:true,capture:true});
  document.addEventListener('pointerdown',saveBeforeRankNavigation,true);
  setInterval(() => {
    alignToolbar();
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      scrapeListings();
      if (getActiveItemId()) {
        currentListingKey = getActiveItemId();
        setTimeout(() => resolveCurrentListingDrive(), 600);
      }
    }
  }, 700);
  window.addEventListener('popstate', () => {
    lastUrl = location.href;
    scrapeListings();
    if (getActiveItemId()) setTimeout(() => resolveCurrentListingDrive(), 400);
  });

  let scanTimer = null;
  const observer = new MutationObserver((mutations) => {
    const onlySelf = mutations.every((m) => {
      const t = m.target;
      if (panel.contains(t) || fab.contains(t) || resultsBar.contains(t) || filterBar.contains(t) || rankedSection.contains(t)) return true;
      const element = t && (t.nodeType === Node.TEXT_NODE ? t.parentElement : t);
      if (element && element.closest && element.closest('.mkp-ext-inline-drive, .mkp-ext-saved-distance')) return true;
      return false;
    });
    if (onlySelf) return;
    queueNativeImageFilter();
    if (scanTimer!==null) return;
    scanTimer = setTimeout(() => {
      scanTimer=null;
      scrapeListings();
      alignToolbar();
      removeInlineDriveBadges();
    }, 700);
  });

  loadState(() => {
    scrapeListings();
    alignToolbar();
    removeInlineDriveBadges();
    verifyLegacyHome();
    resumeVisualLaunch();
    observer.observe(document.body, {childList: true, characterData: true, subtree: true, attributes:true, attributeFilter:['aria-label','aria-pressed','href','hidden','title','role']});
    // A fast source-only observer handles React assigning src/srcset after a
    // card appears; the general scan is intentionally throttled.
    const photoObserver=new MutationObserver(mutations=>{
      if(!imageFilterActive()&&!suppressedImages.size)return;
      if(mutations.some(m=>!panel.contains(m.target)&&!fab.contains(m.target)&&!filterBar.contains(m.target)&&!resultsBar.contains(m.target)&&!rankedSection.contains(m.target)))queueNativeImageFilter();
    });
    photoObserver.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['src','srcset','alt','href']});
    setInterval(()=>{if(imageFilterActive()||suppressedImages.size)queueNativeImageFilter(true);pumpRankDistances();},10000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&rankPageKey)saveRankFeedNow();});
    window.addEventListener('pagehide',()=>{if(mapOpen&&visualRunning)pauseVisual('Collection paused on navigation.');saveRankFeedNow();sendBg({type:'MKP_IMAGE_FILTER_STATE',enabled:false,pageUrl:location.href});});
    window.addEventListener('pageshow',event=>{if(event.persisted){extApi.storage.local.get(SHIP_ONLY_KEY).then(data=>loadShipOnlyIndex(data[SHIP_ONLY_KEY])).catch(()=>{}).finally(()=>{scrapeListings();queueNativeImageFilter(true);});}});
  });
  }
})();
`;
}

function buildPopupHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Bazaar</title>
    <style>
      body {
        width: 248px;
        margin: 0;
        padding: 14px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #0f172a;
        background: #ffffff;
      }
      h1 { font-size: 14px; margin: 0 0 4px; }
      p { font-size: 11px; color: #64748b; margin: 0 0 12px; line-height: 1.4; }
      button, a {
        display: block;
        width: 100%;
        box-sizing: border-box;
        text-align: center;
        text-decoration: none;
        padding: 9px 10px;
        margin-bottom: 6px;
        border-radius: 9px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .primary { background: #0866ff; color: #fff; border: 0; }
      .secondary { background: #f8fafc; color: #0f172a; border: 1px solid #e2e8f0; }
      .settings { border-top: 1px solid #e2e8f0; margin-top: 12px; padding-top: 12px; }
      h2 { font-size: 13px; margin: 0 0 6px; }
      label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 5px; }
      input { box-sizing: border-box; width: 100%; padding: 8px; border: 1px solid #cbd5e1; border-radius: 7px; font: inherit; font-size: 12px; margin-bottom: 8px; }
      .actions { display: flex; gap: 6px; }
      #carto-status { margin: 3px 0 0; min-height: 14px; }
      .toggle-row { display:flex; gap:8px; align-items:center; font-size:12px; margin:12px 0; }
      .toggle-row input { width:auto; margin:0; }
      @media (pointer: coarse) {
        body { width:auto;max-width:480px;margin:0 auto;box-sizing:border-box;padding:16px; }
        button, a { min-height:44px;font-size:14px; }
        input:not([type="checkbox"]) { min-height:44px;font-size:16px; }
      }
    </style>
  </head>
  <body>
    <h1>Bazaar</h1>
    <p>Drive estimates, pickup maps and listing filters on Marketplace.</p>
    <button id="show" class="primary" type="button">Open Bazaar overlay</button>
    <button id="map" class="secondary" type="button">Visual Map Search</button>
    <button id="toggle" class="secondary" type="button">Show / hide overlay</button>
    <p role="status" id="status"></p>
    <a class="secondary" href="https://www.facebook.com/marketplace/" target="_blank" rel="noopener">Open Marketplace</a>
    <a class="secondary" href="https://www.facebook.com/saved/" target="_blank" rel="noopener">Open Saved items</a>
    <p>Open and scroll Saved items to learn golden outlines in searches.</p>
    <label class="toggle-row"><input id="hide-reels" type="checkbox" checked /> Hide top Reels tab</label>
    <label class="toggle-row"><input id="hide-shipping" type="checkbox" checked /> Hide shipped and verified shipping-only listings</label>
    <section class="settings" aria-labelledby="hidden-loader-title">
      <h2 id="hidden-loader-title">Marketplace background loading</h2>
      <button id="enable-hidden-loader" class="secondary" type="button" disabled>Enable hidden background loading</button>
      <p id="hidden-loader-status" role="status">Allow Firefox to hide Bazaar’s helper tab from the tab strip.</p>
    </section>
    <section class="settings" aria-labelledby="home-filters-title">
      <h2 id="home-filters-title">Facebook home feed</h2>
      <label class="toggle-row"><input id="hide-home-reels" type="checkbox" checked /> Hide Reels</label>
      <label class="toggle-row"><input id="hide-home-people" type="checkbox" checked /> Hide People You May Know</label>
      <label class="toggle-row"><input id="hide-home-ads" type="checkbox" checked /> Hide sponsored posts and ads</label>
    </section>
    <section class="settings" aria-labelledby="carto-title">
      <h2 id="carto-title">CARTO map settings</h2>
      <form id="carto-form" autocomplete="off">
        <label for="carto-key">CARTO API key</label>
        <input id="carto-key" type="password" placeholder="Paste existing key or tile URL" autocomplete="off" spellcheck="false" />
        <p>Use a key restricted to basemap tiles. Saved locally in Firefox, not in GitHub or Marketplace.</p>
        <div class="actions">
          <button class="primary" type="submit">Save key</button>
          <button id="carto-remove" class="secondary" type="button">Remove key</button>
        </div>
        <p role="status" id="carto-status"></p>
      </form>
    </section>
    <script src="popup.js"></script>
  </body>
</html>
`;
}

function buildPopupJs(): string {
  return `const status = document.getElementById('status');
async function command(type) {
  try {
    const [tab] = await browser.tabs.query({active: true,currentWindow: true});
    if (tab && tab.id != null) {
      const response = await browser.tabs.sendMessage(tab.id,{type});
      if (response && response.ok) { window.close(); return; }
    }
  } catch (_) {}
  status.textContent = 'Open or refresh a Marketplace or Saved tab first, then try again.';
}
document.getElementById('show').onclick = () => command('MKP_SHOW_OVERLAY');
document.getElementById('map').onclick = () => command('MKP_SHOW_MAP');
document.getElementById('toggle').onclick = () => command('MKP_TOGGLE_OVERLAY');

const CARTO_KEY_STORAGE = 'bazaar_carto_api_key';
const keyInput = document.getElementById('carto-key');
const keyStatus = document.getElementById('carto-status');
const removeKey = document.getElementById('carto-remove');
function parseCartoKey(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (/^https?:/i.test(raw)) {
    try {
      const url = new URL(raw);
      return (url.searchParams.get('key') || url.searchParams.get('api_key') || '').trim();
    } catch (_) { return ''; }
  }
  return raw;
}
async function refreshCartoStatus() {
  try {
    const data = await browser.storage.local.get(CARTO_KEY_STORAGE);
    const saved = Boolean(data[CARTO_KEY_STORAGE]);
    keyStatus.textContent = saved ? 'Key saved on this device.' : 'No key saved — street and light maps need a key.';
    removeKey.disabled = !saved;
  } catch (_) {
    keyStatus.textContent = 'Unable to read local settings.';
  }
}
document.getElementById('carto-form').onsubmit = async (event) => {
  event.preventDefault();
  const key = parseCartoKey(keyInput.value);
  if (!key || /\\s/.test(key)) {
    keyStatus.textContent = 'Paste a CARTO API key or tile URL containing key= or api_key=.';
    return;
  }
  try {
    await browser.storage.local.set({[CARTO_KEY_STORAGE]:key});
    keyInput.value = '';
    await refreshCartoStatus();
  } catch (_) {
    keyStatus.textContent = 'Could not save the key. Try again.';
  }
};
removeKey.onclick = async () => {
  try {
    await browser.storage.local.remove(CARTO_KEY_STORAGE);
    keyInput.value = '';
    await refreshCartoStatus();
  } catch (_) {
    keyStatus.textContent = 'Could not remove the key.';
  }
};
refreshCartoStatus();
const reelsToggle=document.getElementById('hide-reels');
browser.storage.local.get('bazaar_hide_reels').then(data=>{
  reelsToggle.checked=data.bazaar_hide_reels!==false;
}).catch(()=>{});
reelsToggle.onchange=async()=>{
  try { await browser.storage.local.set({bazaar_hide_reels:reelsToggle.checked}); }
  catch (_) { reelsToggle.checked=!reelsToggle.checked; }
};
const hiddenLoaderButton=document.getElementById('enable-hidden-loader');
const hiddenLoaderStatus=document.getElementById('hidden-loader-status');
async function refreshHiddenLoader(){
  try{
    if(!browser.permissions?.contains||!browser.permissions?.request||
      browser.runtime?.getPlatformInfo&&(await browser.runtime.getPlatformInfo()).os==='android'){
      hiddenLoaderButton.disabled=true;hiddenLoaderButton.textContent='Hidden loading unavailable';hiddenLoaderStatus.textContent='Hidden tabs are not supported here. Use Load here on Marketplace.';return;
    }
    const granted=await browser.permissions.contains({permissions:['tabHide']});
    const unsupported=granted&&typeof browser.tabs?.hide!=='function';
    hiddenLoaderButton.disabled=granted;
    hiddenLoaderButton.textContent=unsupported?'Hidden loading unavailable':granted?'Hidden loading enabled':'Enable hidden background loading';
    hiddenLoaderStatus.textContent=unsupported?'Hidden tabs are not supported here. Use Load here on Marketplace.':granted?'Load More will use a hidden helper tab.':'Allow Firefox to hide Bazaar’s helper tab from the tab strip.';
  }catch(_){hiddenLoaderButton.disabled=true;hiddenLoaderStatus.textContent='Could not check hidden tab permission.';}
}
hiddenLoaderButton.onclick=async()=>{
  try{
    if(!await browser.permissions.request({permissions:['tabHide']})){
      hiddenLoaderStatus.textContent='Permission not granted. No helper tab will open.';return;
    }
    await refreshHiddenLoader();
  }catch(_){hiddenLoaderStatus.textContent='Hidden tabs are unavailable in this Firefox. Use Load here.';}
};
refreshHiddenLoader();
const homeToggles=[
  ['hide-home-reels','bazaar_hide_home_reels'],
  ['hide-home-people','bazaar_hide_home_people'],
  ['hide-home-ads','bazaar_hide_home_ads']
];
for(const [id,key] of homeToggles){
  const toggle=document.getElementById(id);
  browser.storage.local.get(key).then(data=>{toggle.checked=data[key]!==false;}).catch(()=>{});
  toggle.onchange=async()=>{
    try{await browser.storage.local.set({[key]:toggle.checked});}
    catch(_){toggle.checked=!toggle.checked;}
  };
}
const shippingToggle=document.getElementById('hide-shipping');
browser.storage.local.get('bazaar_hide_shipping').then(data=>{
  shippingToggle.checked=data.bazaar_hide_shipping!==false;
}).catch(()=>{});
shippingToggle.onchange=async()=>{
  try { await browser.storage.local.set({bazaar_hide_shipping:shippingToggle.checked}); }
  catch (_) { shippingToggle.checked=!shippingToggle.checked; }
};
`;
}

function buildNavigationJs(): string {
  return `(() => {
  'use strict';
  if (window.__bazaarReelsNav) return;
  window.__bazaarReelsNav=true;
  const KEY='bazaar_hide_reels';
  const CLASS='bazaar-hide-reels-nav-item';
  let enabled=true, timer=null;
  function navLink(link) {
    try {
      const url=new URL(link.getAttribute('href')||'',location.origin);
      if (!['https://www.facebook.com','https://m.facebook.com','https://facebook.com'].includes(url.origin)) return false;
      return /^\\/(?:$|reels?(?:\\/|$)|watch(?:\\/|$)|marketplace(?:\\/|$)|groups(?:\\/|$)|friends(?:\\/|$)|gaming(?:\\/|$)|feed(?:\\/|$))/.test(url.pathname);
    } catch (_) { return false; }
  }
  function isReels(link) {
    const label=(link.getAttribute('aria-label')||link.getAttribute('title')||link.textContent||'').trim().toLowerCase();
    try {
      const url=new URL(link.getAttribute('href')||'',location.origin);
      return navLink(link) && (/^\\/reels?\\/?$/.test(url.pathname) || label==='reels');
    } catch (_) { return false; }
  }
  function tabsIn(scope) {
    return Array.from(scope.querySelectorAll('a[href]')).filter(link=>navLink(link) && !link.closest('[role="menu"],[role="dialog"],[role="menuitem"],article,[role="article"],[role="feed"]'));
  }
  function topScopes() {
    const scopes=new Set(document.querySelectorAll('[role="banner"]'));
    // Facebook sometimes renders the horizontal tabs outside the banner.
    // Require two horizontally aligned top navigation links, not a sidebar.
    for (const nav of document.querySelectorAll('nav,[role="navigation"]')) {
      if (nav.closest('article,[role="article"],[role="feed"],[role="dialog"]')) continue;
      const r=nav.getBoundingClientRect();
      if (r.top>110 || r.bottom<0) continue;
      const peers=tabsIn(nav).filter(link=>!isReels(link)).map(link=>link.getBoundingClientRect()).filter(box=>box.width>0&&box.height>0);
      if (peers.some((b,i)=>peers.some((c,j)=>i!==j&&Math.abs(b.top-c.top)<25&&Math.abs(b.left-c.left)>30))) scopes.add(nav);
    }
    return scopes;
  }
  function tabWrapper(link,scope) {
    // Hide the complete flex/list item, not just the icon, so no blank slot remains.
    const item=link.closest('li,[role="listitem"]');
    if (item && scope.contains(item) && tabsIn(item).every(other=>other===link)) return item;
    let best=link;
    for (let parent=link.parentElement, depth=0;parent && parent!==scope && depth<6;parent=parent.parentElement,depth++) {
      if (tabsIn(parent).some(other=>other!==link)) break;
      if (parent.querySelectorAll('a[href]').length>1) break;
      best=parent;
    }
    return best;
  }
  function scan() {
    const desired=new Set();
    if (enabled) for (const scope of topScopes()) {
      const links=tabsIn(scope);
      if (links.length<2) continue;
      for (const link of links) {
        if (!isReels(link)) continue;
        const wrapper=tabWrapper(link,scope);
        const rect=link.getBoundingClientRect();
        const horizontal=links.some(other=>{
          if (other===link || isReels(other)) return false;
          const box=other.getBoundingClientRect();
          return box.width>0 && box.height>0 && rect.width>0 && rect.height>0 &&
            Math.abs(rect.top-box.top)<30 && Math.abs(rect.left-box.left)>20;
        });
        if (horizontal || wrapper.classList.contains(CLASS)) desired.add(wrapper);
      }
    }
    for (const node of document.querySelectorAll('.'+CLASS)) if (!desired.has(node)) node.classList.remove(CLASS);
    for (const node of desired) if (!node.classList.contains(CLASS)) node.classList.add(CLASS);
  }
  function schedule() { clearTimeout(timer); timer=setTimeout(scan,100); }
  browser.storage.local.get(KEY).then(data=>{enabled=data[KEY]!==false;scan();}).catch(scan);
  browser.storage.onChanged.addListener((changes,area)=>{
    if (area==='local' && Object.prototype.hasOwnProperty.call(changes,KEY)) {
      enabled=changes[KEY].newValue!==false;scan();
    }
  });
  const observer=new MutationObserver(schedule);
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['href','aria-label','title','role']});
  window.addEventListener('popstate',schedule);
})();
`;
}

function buildNavigationCss(): string {
  return `.bazaar-hide-reels-nav-item { display:none !important; }
`;
}

function buildHomeFeedJs(): string {
  return String.raw`(() => {
  'use strict';
  if (window.__bazaarHomeFeed) return;
  window.__bazaarHomeFeed = true;
  const CLASS='bazaar-home-feed-hidden';
  const KEYS={reels:'bazaar_hide_home_reels',people:'bazaar_hide_home_people',ads:'bazaar_hide_home_ads'};
  const state={reels:true,people:true,ads:true};
  const MAIN='main,[role="main"],#m_newsfeed_stream,#main_container';
  const FEED='[role="feed"],#m_newsfeed_stream';
  const RAIL='[role="complementary"],aside,[data-pagelet="RightRail"]';
  const ARTICLE='article,[role="article"]';
  const UNIT=ARTICLE+', [data-testid="fbfeed_story"],[data-testid="story"],[data-pagelet^="FeedUnit"]';
  const EXCLUDED='nav,[role="navigation"],[role="banner"],[role="dialog"],[role="menu"],[role="menuitem"],form,[contenteditable="true"],[role="comment"]';
  const BODY='[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-testid="post_message"],[data-ad-rendering-role="story_message"],[data-testid="comment"],[aria-label^="Comment by"]';
  const HEADING='h1,h2,h3,h4,[role="heading"]';
  const LABELS=HEADING+',a[href],[role="link"],span,abbr,button,[role="button"],[aria-label],[aria-labelledby],[title],[data-testid="story-subtitle"],[data-ad-rendering-role="timestamp"]';
  const HEADER='header,[data-testid="story-subtitle"],[data-ad-rendering-role="timestamp"],[data-ad-rendering-role="profile_name"]';
  const REELS=new Set(['reel','reels','reels and short videos','reels & short videos','reels and videos','suggested reels','reels for you']);
  const PEOPLE=new Set(['people you may know','suggested friends']);
  const ADS=new Set(['ad','sponsored','advertisement','advertisements','ads']);
  const HOME_PATH=/^\/(?:home(?:\.php)?\/?)?$/i;
  const RESERVED=new Set(['reel','reels','watch','marketplace','groups','friends','gaming','feed','feeds','ads','help','settings','notifications','messages','photo','photo.php','video','videos','permalink.php','story.php','share','login','saved','l.php']);
  let ready=false,pending=null,lastPath=location.pathname,hidden=new Set();

  function homePage(){return HOME_PATH.test(location.pathname);}
  function normalize(value){
    return String(value||'').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
  }
  function labels(node){
    const values=[node.getAttribute('aria-label'),node.getAttribute('title'),node.textContent];
    const labelled=node.getAttribute('aria-labelledby');
    if(labelled)values.push(labelled.split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' '));
    return values.filter(v=>v&&String(v).length<=250).map(normalize).filter(v=>v&&v.length<=100);
  }
  function adBadge(value){
    // Facebook Home now uses "Ad" as well as "Sponsored". The metadata
    // may include a separator and the accessible text for the globe icon.
    // Accept an exact badge, not sentences advertising a product.
    const parts=normalize(value).split(/[·•,]/).map(v=>v.trim());
    if(parts.length>2||parts.length===2&&!/^(?:|public|shared with public|visible to the public|everyone)$/.test(parts[1]))return false;
    return /^(?:ad|sponsored|advertisement|paidadvertisement)$/.test(parts[0].replace(/\s/g,''));
  }
  function kind(node){
    for(const value of labels(node)){
      if(REELS.has(value))return 'reels';
      if(PEOPLE.has(value))return 'people';
      if(ADS.has(value)||adBadge(value))return 'ads';
    }
    return '';
  }
  function excluded(node){return Boolean(node.closest(EXCLUDED));}
  function contentLabel(node,article){
    return excluded(node)||Boolean(node.closest(BODY))||
      Boolean(article&&node.closest(ARTICLE)&&node.closest(ARTICLE)!==article);
  }
  function fbPath(anchor){
    try {
      const u=new URL(anchor.getAttribute('href')||'',location.origin);
      if(!['www.facebook.com','m.facebook.com','facebook.com'].includes(u.hostname)||u.protocol!=='https:')return '';
      return u.pathname;
    }catch(_){return '';}
  }
  function reelLink(anchor){return /^\/reels?\/[a-z0-9_-]+\/?$/i.test(fbPath(anchor));}
  function publisherLink(anchor){
    const path=fbPath(anchor);
    return /^\/(?:profile\.php|people\/[^/]+|pages\/[^/]+)/i.test(path)||
      (/^\/[a-z0-9._-]+\/?$/i.test(path)&&!RESERVED.has(path.slice(1).replace(/\/$/,'').toLowerCase()));
  }
  function adLink(anchor){return /^\/(?:ads\/(?:about|details)|about\/ads)(?:\/|$)/i.test(fbPath(anchor));}
  function outbound(anchor){
    try{
      const u=new URL(anchor.getAttribute('href')||'',location.origin);
      return u.protocol==='https:'&&(!['www.facebook.com','m.facebook.com','facebook.com'].includes(u.hostname)||u.pathname==='/l.php');
    }catch(_){return false;}
  }
  function friendControl(node){
    if(!node.matches('button,[role="button"],a[href]'))return false;
    return labels(node).some(v=>v==='add friend'||/^add .{1,70} as a friend$/.test(v));
  }
  function primaryArticles(root){
    return Array.from(root.querySelectorAll(ARTICLE)).filter(node=>{
      for(let p=node.parentElement;p&&p!==root;p=p.parentElement)if(p.matches(ARTICLE))return false;
      return true;
    });
  }
  function primaryArticle(root){
    if(root.matches(ARTICLE))return root;
    const articles=primaryArticles(root);
    return articles.length===1?articles[0]:null;
  }
  function evidence(root,article=null){
    const links=Array.from(root.querySelectorAll('a[href]')).filter(a=>!contentLabel(a,article));
    const reels=links.filter(reelLink);
    const reelMedia=reels.some(a=>a.querySelector('img,video,[role="img"]')||labels(a).some(v=>/^watch (?:this )?reel$|^play (?:this )?reel$|^reel by /.test(v)));
    const friend=Array.from(root.querySelectorAll('button,[role="button"],a[href]')).some(e=>!contentLabel(e,article)&&friendControl(e));
    const outboundMedia=links.some(a=>outbound(a)&&Boolean(a.querySelector('img,[role="img"]')));
    return {reels:reels.length,video:!!root.querySelector('video'),reelMedia,friend,outboundMedia};
  }
  function claimUnit(root){
    const reasons=new Set();
    if(excluded(root)||root.matches(FEED+', '+MAIN+', '+RAIL))return reasons;
    const primary=primaryArticle(root);
    // A feed pagelet must be a single post or a single suggestion module,
    // not an aggregate containing multiple independent stories.
    if(!primary&&primaryArticles(root).length>1)return reasons;
    const article=primary||(root.matches(UNIT)?root:null);
    const domain=article||root;
    const ev=evidence(domain,article);
    let publisher=null,beforeBody=true,index=0,hasAds=false;
    const markers=Array.from(domain.querySelectorAll(LABELS+', '+BODY));
    if(domain.hasAttribute('aria-label')||domain.hasAttribute('aria-labelledby'))markers.unshift(domain);
    for(const n of markers){
      if(n.matches(BODY)){beforeBody=false;continue;}
      if(contentLabel(n,article))continue;
      if((n.matches('a[href]')&&publisherLink(n))||
        (n.matches('[role="link"]')&&!n.matches('a[href]')&&n.closest(HEADING+', [data-ad-rendering-role="profile_name"]')))publisher=n;
      index++;
      const k=kind(n);
      if(!k)continue;
      const heading=n.matches(HEADING)||!!n.closest(HEADING);
      const headingLike=heading||n.hasAttribute('aria-label')||n.hasAttribute('aria-labelledby')||n.hasAttribute('title');
      if(k==='ads'&&article){
        const anchor=n.closest('a[href]');
        const explicitDisclosure=anchor&&adLink(anchor);
        // Exact label in story metadata. Avoid matching arbitrary post text,
        // comments, nested/shared articles, or an organic username.
        const inHeader=!!n.closest(HEADER);
        let metadataGroup=false;
        for(let p=n.parentElement,depth=0;publisher&&p&&p!==domain&&depth<8;p=p.parentElement,depth++){
          if(p.contains(publisher)&&!p.querySelector(BODY)&&normalize(p.textContent).length<300){metadataGroup=true;break;}
        }
        const authorLabel=(anchor&&publisherLink(anchor)&&!adLink(anchor))||
          (publisher&&publisher.contains(n)&&!explicitDisclosure)||
          !!n.closest('[data-ad-rendering-role="profile_name"]')||
          // A publisher heading can be processed before its nested name link.
          // Do not classify that heading itself as a badge.
          (heading&&n!==domain&&!explicitDisclosure&&!n.closest('[data-testid="story-subtitle"],[data-ad-rendering-role="timestamp"]'));
        // Some new layouts place the name and badge in separate header
        // branches. Require a publisher, an early exact badge, and a distinct
        // message body later in the same post before using that fallback.
        const beforeMessage=beforeBody&&publisher&&index<70&&domain.querySelector(BODY)&&
          !n.contains(publisher)&&!publisher.contains(n)&&!heading;
        if(!authorLabel&&labels(n).some(adBadge)&&
          (explicitDisclosure||inHeader||(n===domain&&headingLike)||(beforeBody&&index<70&&metadataGroup)||beforeMessage))hasAds=true;
      }
      if(!beforeBody)continue;
      if(k==='people'&&ev.friend&&(headingLike||index<45))reasons.add('people');
      if(k==='reels'&&(ev.reels>0||ev.video)&&(headingLike||index<45))reasons.add('reels');
    }
    if(hasAds)reasons.add('ads');
    if(article&&ev.reelMedia)reasons.add('reels');
    // Descriptive pagelet attributes on modules are a secondary signal,
    // always requiring actual friend controls or reel media/links.
    const pagelet=normalize(root.getAttribute('data-pagelet'));
    if(/^peopleyoumayknow|^suggestedfriends/.test(pagelet)&&ev.friend)reasons.add('people');
    if(/^reels|^shortvideos/.test(pagelet)&&(ev.reels||ev.video))reasons.add('reels');
    return reasons;
  }

  function topUnit(node,scope){
    for(let p=node.parentElement;p&&p!==scope;p=p.parentElement)
      if(p.matches(UNIT))return false;
    return true;
  }
  function collapseWrapper(node,scope){
    // Collapse single-child layout wrappers, but never a feed, rail, main
    // element or wrapper shared by other posts.
    let best=node;
    for(let p=node.parentElement,depth=0;p&&p!==scope&&depth<4;p=p.parentElement,depth++){
      if(p.matches(FEED+', '+MAIN+', '+RAIL)||p.children.length!==1||excluded(p))break;
      best=p;
    }
    return best;
  }
  function moduleClaim(title,scope,isRail){
    const k=kind(title);
    if(!k||!state[k]||(k==='ads'&&!isRail)||contentLabel(title,null)||title.closest(UNIT))return null;
    // A standalone suggestion/reel/advertising module is not an ordinary
    // story. Require its heading/label plus a matching control or media.
    for(let box=title.parentElement,depth=0;box&&box!==scope&&depth<7;box=box.parentElement,depth++){
      if(box.matches(UNIT+', '+FEED+', '+MAIN+', '+RAIL)||excluded(box))break;
      if(box.querySelector(ARTICLE))break;
      const headings=Array.from(box.querySelectorAll(HEADING)).filter(h=>!h.contains(title)&&!title.contains(h));
      if(headings.some(h=>kind(h)!==k))break;
      const ev=evidence(box);
      if((k==='people'&&ev.friend)||(k==='reels'&&(ev.reels||ev.video))||
        (k==='ads'&&isRail&&ev.outboundMedia))return collapseWrapper(box,scope);
    }
    return null;
  }
  function scan(){
    lastPath=location.pathname;
    const desired=new Set();
    if(ready&&homePage()&&Object.values(state).some(Boolean)){
      const allScopes=new Set([...document.querySelectorAll(FEED),...document.querySelectorAll(MAIN),...document.querySelectorAll(RAIL)]);
      const scopes=[...allScopes].filter(scope=>!excluded(scope));
      // Prefer the concrete feed (including feeds nested inside main);
      // main is a fallback for mobile markup and non-feed modules.
      const seen=new Set();
      for(const scope of scopes){
        const isRail=scope.matches(RAIL);
        if(!isRail)for(const root of scope.querySelectorAll(UNIT)){
          if(seen.has(root)||excluded(root)||!topUnit(root,scope)||(root.closest(FEED)&&root.closest(FEED)!==scope))continue;
          seen.add(root);
          const reasons=claimUnit(root);
          if([...reasons].some(k=>state[k]))desired.add(collapseWrapper(root,scope));
        }
        // Scan titled modules outside article boundaries. Navigation,
        // composer, dialogs and other posts are never considered modules.
        if(state.people||state.reels||(isRail&&state.ads))for(const title of scope.querySelectorAll(LABELS)){
          if(title.closest(UNIT)||excluded(title)||(title.closest(FEED)&&title.closest(FEED)!==scope))continue;
          if(!title.matches(HEADING)&&!title.closest(HEADING)&&
            !title.hasAttribute('aria-label')&&!title.hasAttribute('aria-labelledby')&&!title.matches('span'))continue;
          const box=moduleClaim(title,scope,isRail);
          if(box)desired.add(box);
        }
      }
    }
    for(const node of hidden)if(!desired.has(node))node.classList.remove(CLASS);
    for(const node of desired)if(!hidden.has(node)||!node.classList.contains(CLASS))node.classList.add(CLASS);
    hidden=desired;
  }
  function schedule(){
    if(!homePage()&&hidden.size===0)return;
    if(pending!==null)return;
    pending=setTimeout(()=>{pending=null;scan();},120);
  }
  browser.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    let changed=false;
    for(const [category,key] of Object.entries(KEYS))if(Object.prototype.hasOwnProperty.call(changes,key)){
      state[category]=changes[key].newValue!==false;changed=true;
    }
    if(changed){ready=true;scan();}
  });
  browser.storage.local.get(Object.values(KEYS)).then(data=>{
    for(const [category,key] of Object.entries(KEYS))state[category]=data[key]!==false;
    ready=true;scan();
  }).catch(()=>{ready=true;scan();});
  const observer=new MutationObserver(schedule);
  observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,
    attributeFilter:['href','aria-label','aria-labelledby','role','title','data-pagelet','data-testid','data-ad-preview','data-ad-comet-preview','data-ad-rendering-role']});
  window.addEventListener('popstate',schedule);
  window.addEventListener('pageshow',schedule);
  // Facebook's SPA routing may change path without emitting popstate.
  setInterval(()=>{if(location.pathname!==lastPath)scan();},800);
})();
`;
}

function buildHomeFeedCss(): string {
  return '.bazaar-home-feed-hidden { display:none !important; }\n';
}


function buildReadmeTxt(): string {
  return `Bazaar Firefox Extension v1.4.8
================================
No Facebook developer account, Facebook API key, Google AI Studio or hosted web app is required.

Install for testing:
1. Open about:debugging#/runtime/this-firefox in Firefox 140 or newer.
2. Choose Load Temporary Add-on and select Bazaar-firefox.zip (not GitHub's Source code zip).
3. Refresh an existing Marketplace tab. Click Bazaar in the Facebook top bar next to the nine-square Menu, or use its Firefox toolbar menu.
4. In the Bazaar Firefox toolbar menu, paste your existing CARTO API key in CARTO map settings and click Save key. Street and light maps use CARTO directly; satellite maps use Esri. No OpenStreetMap tile-server fallback.
5. Set your Home ZIP. On listing details, Bazaar expands left to display the drive estimate in the top bar. The popout uses the same distance colors as Saved. No meetup preference is required; the inline meetup badge has been removed.
6. Open Visual Map Search, collect 500, 1,000 or 1,500 unique eligible listings for a normal Marketplace search, then apply tags/words or a price limit. If the hidden search stalls, Bazaar retries three quiet batches before pausing. Load here is also available on the active Marketplace search and restores the previous scroll when finished. Cached searches are local, reusable for 30 days, and store metadata only; listings may change and old thumbnail URLs may expire. Map pins are approximate city centers, with photos, prices and estimated travel times for matching results only.

Saved and navigation:
- Load More keeps the current Marketplace tab in place. After you enable hidden background loading in the Firefox toolbar menu, Bazaar opens/reuses one hidden helper tab on the same normal search, skips known listing IDs, and collects up to five new batches (a bounded catch-up may take longer). Firefox may briefly show the new blank tab before hiding it. Unsupported browsers use the opt-in Load here fallback. The helper avoids downloading Facebook CDN images while registered; photos for matching cards can load normally in your visible tab. Fresh cards show a bottom-right badge and stay grouped at the top in closest-to-farthest order until the next Load More, when older fresh cards merge into the rest. Estimates reorder cards within their group as distances become available; unknown distances appear last in each group. Closing/disabling the search or opening the helper yourself releases it. If Facebook pauses background tabs, Bazaar reports the specific problem and offers the opt-in Load here (temporarily scrolls) action that restores your view after loading; background Load More itself never scrolls the visible page.
- Open a Marketplace listing to calculate its distance. Bazaar displays cached mileage and travel time after the seller on Facebook Saved (not on rows marked Sold), for the same Home ZIP for 30 days. Green <25, yellow 25–<50, orange 50–<75, red 75+ miles. Only the mileage is color-highlighted; the separator, tilde and time are plain text. Open previously calculated listings once to populate time if older records contain mileage only. A ~ marks an estimated route. No additional Facebook requests are made.
- Enable Filter Marketplace images in the popout (or click Image filter beneath Bazaar). Existing search and tags determine which photos load. Nonmatching listing images use a black placeholder with white text reading Does not meet current tag filter criteria. Click the filter label again to restore the images. Firefox briefly holds unknown Facebook CDN image requests to allow classification; unknown or already-started requests may still load.
- Ranked cards include a top-right Hide button. Bazaar invokes a recognizable native Facebook Hide control when available, including in the existing hidden loader when the native card is still present. Cached cards without an available native control cannot be manually hidden by Bazaar.
- Marketplace results labeled Ships to you and IDs verified as shipping-only on an opened detail page are hidden by default. Verified IDs are remembered locally for up to 90 days. Restore them with the Hide shipped and verified shipping-only listings checkbox in the toolbar. The open listing detail is never hidden.
- Bazaar hides the top Reels navigation item by default. Use the Hide top Reels tab checkbox in the Firefox toolbar to restore it. On the Facebook home page only, it hides recognizable Reels, People You May Know modules and clearly labeled posts marked Ad or Sponsored by default. Use the three independent Facebook home feed checkboxes to restore them. This is a local visual filter; it does not prevent Facebook from fetching posts or guarantee detection of all ads.

Android Firefox 140+:
- Version 1.4.1 changes the old generic ID to a unique permanent ID for Mozilla signing. Disable any old copy before enabling this one. Settings and caches are separate; do not uninstall your old copy if you need its data. Future versions will keep this ID.
- This ZIP supports desktop and Android but is unsigned. Do not rename it to XPI and expect it to install.
- Submit it to https://addons.mozilla.org/developers/ for unlisted/self-distributed signing, then download Mozilla's signed XPI.
- On your phone, open Firefox Settings > About Firefox, tap the Firefox logo five times, then return to Settings and choose Install extension from file. Select the signed XPI.
- Open Marketplace in Firefox (not the Facebook app). Bazaar appears in the lower right; tapping it opens a touch-friendly panel. If mobile Marketplace does not expose listing links or location text, try Firefox's Desktop site option.
- Home ZIP, saved markers, cached searches and your CARTO key are device-local; enter the key and ZIP again if necessary. Mobile Facebook's markup may expose different information, so live Android testing is required.

Privacy:
- Bazaar reads Marketplace pages you open in Firefox. It does not gain unrestricted listing access.
- Home ZIP, city searches and approximate coordinates are sent to Nominatim, OSRM and map tile services as needed. Google Maps opens only when you choose directions.
- Saved filters, Home ZIP and the CARTO key live in extension storage. The key is sent only to CARTO by the background script; it is not embedded in this ZIP. Use a restricted tile-only key; local extension storage is not encrypted by Bazaar.
- Public map services have limits and may be unavailable; estimates are not exact addresses or guarantees.
- Temporary add-ons disappear when Firefox restarts. Permanent distribution requires Mozilla signing.
`;
}

export function buildMapketplaceExtensionZipBytes(
  _legacyAppOrigin?: string,
): Uint8Array {
  return createStoredZipBytes([
    {name: 'manifest.json', content: buildManifestJson()},
    {name: 'icon.svg', content: buildIconSvg()},
    {name: 'background.js', content: buildBackgroundJs()},
    {name: 'overlay.css', content: buildOverlayCss()},
    {name: 'content.js', content: buildContentJs()},
    {name: 'navigation.js', content: buildNavigationJs()},
    {name: 'navigation.css', content: buildNavigationCss()},
    {name: 'home-feed.js', content: buildHomeFeedJs()},
    {name: 'home-feed.css', content: buildHomeFeedCss()},
    {name: 'popup.html', content: buildPopupHtml()},
    {name: 'popup.js', content: buildPopupJs()},
    {name: 'README.txt', content: buildReadmeTxt()},
  ]);
}

export function downloadMapketplaceExtension(): void {
  const bytes = buildMapketplaceExtensionZipBytes();
  const blob = new Blob([bytes as BlobPart], {type: 'application/zip'});

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Bazaar-firefox.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}