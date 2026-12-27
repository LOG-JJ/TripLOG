// Places named in Korean found on a map that names them in its own language,
// the server function that asks for them, and shared Google Maps short links.
const assert = require('node:assert/strict');
const M = require('../src/app/services/maps/place-match'), T = require('../src/app/shared/place-text');
const near = { lat: 35.68, lon: 139.76 }, at = { near, country: 'JP', city: '도쿄' };
const spot = (lat, lon, tags) => ({ lat, lon, tags });
const elements = [
  spot(35.7125, 139.7934, { name: '下町天丼 秋光', 'name:en': 'akimitsu', amenity: 'restaurant' }),
  spot(35.7146, 139.7952, { name: '浅草花月堂　本店', 'name:en': 'Asakusa kagetsudo Honten', shop: 'bakery' }),
  spot(35.7117, 139.7980, { name: 'ドン・キホーテ', shop: 'variety_store' }), spot(35.6938, 139.7010, { name: 'ドン・キホーテ', shop: 'variety_store' }),
  spot(35.7114, 139.7981, { name: '浅草駅', 'name:en': 'Asakusa', railway: 'station' }),
  spot(35.6677, 139.7065, { name: 'Kiddy Land', shop: 'toys' }), spot(35.6931, 139.7010, { name: 'キデイランド', shop: 'toys' }),
  spot(35.6716, 139.7031, { name: '竹下通り', 'name:en': 'Takeshita-dōri', highway: 'pedestrian' }),
  spot(35.3192, 139.5504, { name: '鎌倉', 'name:en': 'Kamakura', railway: 'station' }), spot(35.6603, 139.6728, { name: 'KAMAKURA', shop: 'clothes' }),
  spot(35.4524, 139.6429, { name: '横浜赤レンガ倉庫', 'name:en': 'Yokohama Red Brick Warehouse', tourism: 'attraction' }),
  spot(35.7134, 139.7955, { name: '浅草寺', 'name:ko': '센소지', amenity: 'place_of_worship' }),
  spot(35.6917, 139.7709, { name: 'らー麺', 'name:en': 'Akimoto', amenity: 'restaurant' }),
];
const find = (names, group = 'day') => M.choose(names.map(name => ({ name, group })), elements, at), by = (got, lat, lon, note) => { assert(got, `${note} is found`); assert(M.distance(got, { lat, lon }) < .05, `${note}: ${JSON.stringify(got)}`); };

(async () => {
  /* ---- Names to places ---- */
  const [tempura, bakery, store, temple] = find(['Akimitsu Tempura Bar', '아사쿠사 카게츠도 본점', '돈키호테 아사쿠사점', '센소지']);
  by(tempura, 35.7125, 139.7934, 'a name in Latin letters'); by(bakery, 35.7146, 139.7952, 'a shop by its sound'); by(store, 35.7117, 139.7980, 'the branch in that district'); by(temple, 35.7134, 139.7955, 'a Korean name on the map');
  const [street, toys] = find(['타케시타도리', '키디랜드']); by(street, 35.6716, 139.7031, 'a street'); by(toys, 35.6677, 139.7065, 'the branch near the rest of the day');
  by(find(['가마쿠라역'])[0], 35.3192, 139.5504, 'a station, not a shop of that name'); by(find(['요코하마 아카렌가 창고'])[0], 35.4524, 139.6429, 'a translated name');
  assert.equal(find(['산토리니 와인바'])[0], null, 'nothing alike stays unknown');
  assert.equal(find(['이치란 아사쿠사점'])[0].rough, true, 'only the district is known, and it says so');
  assert(M.list('돈키호테', elements, at).length === 2, 'every branch to choose from');

  /* ---- What is asked ---- */
  const asks = M.requests(["돈키호테 아사쿠사점", `x"](1,1,2,2);out;'; DROP TABLE a;--`], at); assert.equal(asks.length, 3);
  for (const { url, body } of asks) { assert.equal(new URL(url).protocol, 'https:'); const text = decodeURIComponent(body); assert(!text.includes('DROP TABLE') && !text.includes('(1,1,2,2)'), 'typed text never reaches the question'); if (url.includes('postpass')) assert(!/\[[^\]]*[^\x00-\x7f][^\]]*\]/.test(text), 'brackets hold plain letters only'); }
  assert.deepEqual(M.requests([''], at), []); assert.equal(M.elementsOf({ elements: [], remark: 'timed out' }), null); assert.equal(M.elementsOf({ result: [1] }).length, 1);
  const order = []; assert.equal(await M.first([1, 2, 3], async item => { order.push(item); return item === 2 ? 'two' : null; }, { stagger: 1000 }), 'two'); assert.deepEqual(order, [1, 2]);
  await assert.rejects(M.first([1, 2], async () => { throw new Error('busy'); }));

  /* ---- The server functions ---- */
  const places = await import('../functions/api/places.js'), links = await import('../functions/api/map-link.js'), real = globalThis.fetch, origin = 'https://app.test', kept = new Map(); let calls = [];
  const post = (value, headers = {}) => new Request(`${origin}/api/x`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: typeof value === 'string' ? value : JSON.stringify(value) });
  globalThis.caches = { default: { match: async key => kept.get(key.url)?.clone(), put: async (key, value) => { kept.set(key.url, value); } } };
  const json = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } }), wait = [], run = (value, headers) => places.onRequestPost({ request: post(value, headers), waitUntil: job => wait.push(job) });
  try {
    globalThis.fetch = async url => { calls.push(String(url)); return calls.length === 1 ? new Response('<busy>', { status: 504 }) : json({ version: .6, elements }); };
    const good = { names: ['센소지', '키디랜드'], ...near, country: 'JP', city: '도쿄' }, first = await run(good); assert.equal(first.status, 200); assert.equal(M.elementsOf(await first.json()).length, elements.length); assert.equal(calls.length, 2, 'a busy server hands over'); await Promise.all(wait);
    assert.equal((await run({ ...good, names: ['키디랜드', '센소지'] })).status, 200); assert.equal(calls.length, 2, 'the same question is answered from the cache');
    assert.equal((await run(good, { Origin: 'https://elsewhere.test' })).status, 403);
    for (const bad of [{ ...good, names: [] }, { ...good, names: Array(41).fill('a') }, { ...good, names: [3] }, { ...good, lat: 'north' }, { ...good, lat: null }, '[]', '{', 'x'.repeat(13000)]) assert.equal((await run(bad)).status, 400);
    globalThis.fetch = async () => new Response('', { status: 429 }); assert.equal((await run({ ...good, names: ['도쿄 스카이트리'] })).status, 503); assert.equal(kept.size, 1, 'a refusal is never kept');

    const hops = { 'https://maps.app.goo.gl/AbC': 'https://www.google.com/maps/place/Kiddy+Land/@35.6,139.7,17z/data=!8m2!3d35.6677!4d139.7065', 'https://maps.app.goo.gl/away': 'https://evil.test/maps/', 'https://maps.app.goo.gl/loop': 'https://maps.app.goo.gl/loop', 'https://maps.app.goo.gl/plain': 'http://www.google.com/maps/place/A', 'https://maps.app.goo.gl/like': 'https://google.com.evil.test/maps/' };
    calls = []; globalThis.fetch = async url => { calls.push(String(url)); return new Response(null, { status: 302, headers: { Location: hops[url] || '' } }); };
    const open = url => links.onRequestPost({ request: post({ url }) }), got = await open('https://maps.app.goo.gl/AbC'); assert.equal(got.status, 200);
    const [read] = T.links((await got.json()).url); assert.equal(read.name, 'Kiddy Land'); assert.equal(read.lat, 35.6677); assert.equal(calls.length, 1, 'the page itself is never opened');
    for (const id of ['away', 'loop', 'plain', 'like']) assert.equal((await open(`https://maps.app.goo.gl/${id}`)).status, 422, id); assert(calls.every(url => new URL(url).hostname === 'maps.app.goo.gl'), 'nothing outside Google is contacted');
    for (const url of ['https://evil.test/', 'http://maps.app.goo.gl/a', 'https://goo.gl/other', 'https://user@maps.app.goo.gl/a', 'file:///etc/passwd', '', 'https://www.google.com/maps/place/A']) assert.equal((await open(url)).status, 400, url);
  } finally { globalThis.fetch = real; delete globalThis.caches; }
  console.log('PASS place lookup: Korean names by sound, sign, branch and day, safe questions, server hand-over and cache, short links kept inside Google.');
})().catch(error => { console.error(error); process.exitCode = 1; });
