import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';

const dir = process.argv[2];
const read = (name) => readFileSync(join(dir, name), 'utf8');
const storage = {};
const requests = [];
let status = 200, contentType = 'image/png';
const browser = {
  storage: {local: {
    get: async (key) => ({[key]: storage[key]}),
    set: async (values) => Object.assign(storage, values),
    remove: async (key) => { delete storage[key]; },
  }},
  runtime: {onMessage: {addListener: () => {}}},
};
class MockFileReader {
  readAsDataURL() { this.result = 'data:image/png;base64,AA=='; this.onload(); }
}
const bg = vm.createContext({browser, URL, AbortSignal, FileReader: MockFileReader, setTimeout,
  fetch: async (rawUrl, options) => {
    requests.push({url: new URL(rawUrl), options});
    return {ok: status === 200, status, headers:{get:() => contentType}, blob:async()=>({})};
  },
});
vm.runInContext(read('background.js'), bg);
const getTile = (style, z=9, x=2,y=3) => bg.getMapTile({style,z,x,y});
assert.equal((await getTile('street')).reason, 'carto_key_required');
assert.equal(requests.length, 0, 'Missing key must not make unauthenticated requests');

const testKey = 'mock+key/with=chars';
storage.bazaar_carto_api_key = testKey;
let result = await getTile('street');
assert.equal(result.ok, true);
assert.deepEqual(Object.keys(result).sort(), ['data','ok'], 'Tile response must not include key or URL');
let req = requests.at(-1);
assert.equal(req.url.hostname, 'b.basemaps.cartocdn.com');
assert.equal(req.url.pathname, '/rastertiles/voyager/9/2/3.png');
assert.equal(req.url.searchParams.get('key'), testKey);
assert.equal(req.options.redirect, 'error', 'Do not forward a credential to another host on redirect');
result = await getTile('light');
assert.equal(result.ok, true);
assert.equal(requests.at(-1).url.pathname, '/light_all/9/2/3.png');
assert.equal(requests.at(-1).url.searchParams.get('key'), testKey);
const count = requests.length;
status=403;
assert.equal((await getTile('street')).reason, 'carto_key_rejected');
assert.equal(requests.length, count+1, 'A rejected request must not trigger any fallback');
status=429;
assert.equal((await getTile('light')).reason, 'tile_rate_limited');
status=200; contentType='text/html';
assert.equal((await getTile('street')).reason, 'tile_unavailable');
contentType='image/png';
delete storage.bazaar_carto_api_key;
assert.equal((await getTile('satellite')).ok, true);
assert.equal(requests.at(-1).url.hostname, 'server.arcgisonline.com');
assert.equal(requests.at(-1).url.search, '');
assert.equal((await getTile('street',9,-1,3)).reason, 'invalid_tile');
assert(requests.every(r=>/\.basemaps\.cartocdn\.com$/.test(r.url.hostname) || r.url.hostname==='server.arcgisonline.com'));

const nodes = new Map();
const document = {getElementById(id) {
  if (!nodes.has(id)) nodes.set(id, {value:'',textContent:'',disabled:false});
  return nodes.get(id);
}};
vm.runInNewContext(read('popup.js'), {browser, document, URL});
await Promise.resolve();
const input=document.getElementById('carto-key');
const form=document.getElementById('carto-form');
const message=document.getElementById('carto-status');
input.value='https://a.basemaps.cartocdn.com/light_all/9/2/3.png?api_key='+encodeURIComponent(testKey);
await form.onsubmit({preventDefault(){}});
assert.equal(storage.bazaar_carto_api_key,testKey);
assert.equal(input.value,'');
assert(!message.textContent.includes(testKey));
input.value='replacement-key';
await form.onsubmit({preventDefault(){}});
assert.equal(storage.bazaar_carto_api_key,'replacement-key');
await document.getElementById('carto-remove').onclick();
assert.equal(storage.bazaar_carto_api_key,undefined);
console.log('CARTO mocked tests passed: authentication, style URLs, denial/no fallback, satellite, save/remove local key.');
