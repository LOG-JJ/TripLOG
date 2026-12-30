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
  /* A bridge by what it is, never the far district that shares half its name. */
  const quarter = spot(35.8926, 139.6321, { name: '新都心', 'name:en': 'Shintoshin', place: 'quarter' }), bridge = spot(35.6932, 139.6974, { name: '新都心歩道橋', 'name:en': 'Shintoshin pedestrian overpass', highway: 'pedestrian' }), station = spot(35.6896, 139.7006, { name: '新宿駅', railway: 'station' });
  for (const name of ['신토신육교', '신토신 육교']) {
    by(M.choose([{ name, group: 'd' }], [quarter, bridge, station], at)[0], 35.6932, 139.6974, name); assert.equal(M.choose([{ name, group: 'd', friends: [{ lat: 35.6896, lon: 139.7006 }] }], [quarter, station], at)[0], null, 'too far from that day to be it');
    assert(M.requests([name], at).every(({ body }) => /pedestrian/.test(decodeURIComponent(body))));
  }
  assert(M.list('돈키호테', elements, at).length === 2, 'every branch to choose from');

  // The bridge, the junction underneath and the district have similar labels.
  // Adapted from OpenStreetMap ways/nodes 245762060, 260567674, 2817542842.
  const crossing = spot(35.6931306, 139.6969955, { name: '新都心歩道橋下', 'name:en': 'Shintoshin Footbridge', junction: 'yes' });
  const walkway = spot(35.693274, 139.6971168, { ...bridge.tags, bridge: 'yes' });
  const region = spot(35.894, 139.63, { name: 'Shintoshin', place: 'city' });
  for (const name of ['신토신육교', '신토신 육교', 'Shintoshin Footbridge']) {
    const obstacles = [crossing, region, quarter, station];
    assert.equal(M.choose([{ name }], obstacles, at)[0], null, 'a city or junction does not stand in for a bridge');
    assert(!M.compatibleResult(name, 'administrative'));
    const [point] = M.choose([{ name }], [...obstacles, walkway], at);
    assert.equal(point.lon, walkway.lon, 'the actual bridge wins without a station hint');
    assert.equal(point.rough, false);
    assert(point.structure);
  }
  const mall = spot(35.4540008, 139.6388976, { name: 'Yokohama World Porters', building: 'retail' });
  const chain = spot(35.7108723, 139.774957, { name: 'Miura Misakiko', amenity: 'restaurant' });
  const town = spot(35.1441984, 139.6207589, { name: 'Miura', place: 'city' });
  for (const name of ['미우라 미사키코 요코하마 월드 포터', '미우라 미사키코 요코하마 월드 포터스', '미우라 미사키코 요코하마 월드포터스', 'Miura Misakiko Yokohama World Porters']) {
    const [building] = M.choose([{ name }], [town, chain, mall], at);
    assert.equal(building?.lon, mall.lon, name);
    assert(building.rough && building.area && building.venue, 'building location is approximate');
    const shop = spot(mall.lat + .0002, mall.lon, chain.tags);
    const [inside] = M.choose([{ name }], [town, chain, mall, shop], at);
    assert.equal(inside?.lat, shop.lat, name + ' actual tenant');
    assert(!inside.area && inside.sure);
    assert.equal(M.choose([{ name }], [town, chain], at)[0], null, 'no venue evidence, no distant branch');
  }
  const uk = { country: 'GB', city: 'London', near: { lat: 51.51, lon: -.13 } };
  const endpoints = [{ lat: 51.3, lon: -.1 }, { lat: 51.5, lon: -.1 }];
  assert(M.plausible({ name: 'Bakery' }, { lat: 51.4, lon: -.1 }, endpoints));
  assert(!M.plausible({ name: 'Bakery' }, { lat: 51.8, lon: -.1 }, endpoints), 'multi-city days still reject large unrelated detours');
  const twoRecords = [51.51, 51.511].map(lat => spot(lat, -.13, { name: 'Market Hall', wikidata: 'Q123', building: 'yes' }));
  assert(M.choose([{ name: 'Market Hall' }], twoRecords, uk)[0].sure, 'one facility mapped twice');
  const branches = twoRecords.map(({ lat, lon }) => spot(lat, lon, { name: 'Market Hall', 'brand:wikidata': 'Q123', shop: 'clothes' }));
  const [ambiguous] = M.choose([{ name: 'Market Hall' }], branches, uk);
  assert.equal(M.choose([{ name: 'Market Hall Main Branch', friends: [branches[0]] }], branches, uk)[0], null, 'nearby chain outlets do not identify a flagship');
  assert(!ambiguous.sure && !ambiguous.cluster, 'neighbouring branches cannot share a pin by brand');
  const streetParts = twoRecords.map(({ lat, lon }) => spot(lat, lon, { name: 'Cedar Street', highway: 'pedestrian' }));
  const [road] = M.choose([{ name: 'Cedar Street' }], streetParts, uk);
  assert(road.rough && road.cluster && !road.sure, 'a street split into sections is approximate');
  const [stay] = M.choose([{ name: 'Cedar Hotel', theme: 'lodging' }], [
    spot(51.51, -.11, { name: 'Cedar', railway: 'station' }),
    spot(51.52, -.12, { name: 'Cedar', amenity: 'restaurant' }),
  ], uk);
  assert(stay.area && stay.rough && stay.lat === 51.51, 'a lodging nickname can only establish a district');
  const mislabeled = spot(51.51, -.13, { name: 'West End', shop: 'gift' });
  assert.equal(M.choose([{ name: 'West End Visitor Centre' }], [mislabeled], uk)[0], null);
  const terminal = spot(35.78, 140.38, { name: 'Narita Airport Terminal 3', aeroway: 'terminal' });
  const otherAirport = spot(35.55, 139.78, { name: 'Haneda Airport Terminal 3', 'name:ko': '제3터미널', aeroway: 'terminal' });
  const otherNumber = spot(35.76, 140.37, { name: 'Narita Airport Terminal 30', aeroway: 'terminal' });
  const terminalName = { name: '나리타공항3터미널' };
  assert.equal(M.choose([terminalName], [otherAirport, otherNumber], at)[0], null);
  assert.equal(M.choose([terminalName], [otherAirport, otherNumber, terminal], at)[0].lat, terminal.lat);
  const visitor = spot(35.7106, 139.7965, { name: '浅草文化観光センター', 'name:en': 'Asakusa Culture and Tourism Center', tourism: 'information' });
  const unrelated = spot(35.7139, 139.7931, { name: 'Don Qui Asakusa', shop: 'variety_store' });
  const centre = { name: '아사쿠사 관광문화센터' };
  assert.equal(M.choose([centre], [unrelated, ...elements], at)[0], null, 'a district name alone cannot identify a visitor centre');
  assert.equal(M.choose([centre], [unrelated, visitor, ...elements], at)[0].lat, visitor.lat);
  const arcade = spot(51.52, -.11, { name: 'Cedar Arcade', shop: 'mall' });
  const retailer = spot(51.4, -.2, { name: 'Olive Kitchen', amenity: 'restaurant' });
  for (const name of ['Olive Kitchen Cedar Arcade', 'Cedar Arcade Olive Kitchen']) {
    const [result] = M.choose([{ name }], [retailer, arcade], uk);
    assert(result.venue && result.rough && result.lat === arcade.lat);
    assert.equal(M.choose([{ name }], [retailer, arcade, spot(51.54, -.18, arcade.tags)], uk)[0], null, 'two equally plausible buildings');
  }

  /* ---- What is asked ---- */
  // Region tokens, aliases, geography and address evidence use the same
  // ranking pipeline independently of the country or spelling of a chain.
  const stationAt = spot(35.6628, 139.7314, { name: '六本木', 'name:en': 'Roppongi', railway: 'station' });
  const far = spot(35.97, 139.45, { name: 'Unase', amenity: 'restaurant' });
  const actual = spot(35.6616997, 139.735385, { name: '鰻の成瀬 六本木店', 'name:en': 'Unagi no Naruse', amenity: 'restaurant' });
  const distant = spot(35.97, 139.45, { name: 'Unagi no Naruse', amenity: 'restaurant' });
  const [area] = M.choose([{ name: '롯폰기 우나세' }], [far, stationAt], at);
  assert(T.find('https://maps.app.goo.gl/ExampleLink')[0]?.url.endsWith('ExampleLink'), 'a short link survives importing text');
  assert.equal(T.links('https://www.google.com/maps/@?api=1&map_action=map&center=35.61,139.72')[0].lat, undefined);
  const codes = require('../src/app/shared/plus-code');
  const shared = 'https://www.google.com/maps/search/GQ29%2BCX5+' + encodeURIComponent('부천시 경기도') + '?entry=tts';
  const pin = { lat: 37.5010125, lon: 126.769984375 };
  assert.deepEqual(codes.read('8q98gq29+cx5').point, pin);
  assert.deepEqual(codes.read('https://www.google.com/maps/search/8Q98GQ29+CX5').point, pin);
  assert.deepEqual(codes.read('GQ29+CX5 Bucheon-si, Gyeonggi-do, South Korea').point, pin);
  assert.deepEqual(T.links(shared)[0].plus.point, pin);
  assert.equal(T.find(shared)[0].lon, pin.lon);
  assert.equal(T.find('V75V+9Q9 Paris, France')[0].lat, 48.8584125);
  assert.deepEqual(codes.read('https://maps.google.com/?q=46V8%2B74F+Sydney,+Australia').point,
    { lat: -33.8568125, lon: 151.215296875 });
  assert.equal(codes.read('https://www.google.co.jp/maps/place/MP6P%2BM5C+東京/@12.3,45.6,10z').point.lon, 139.735390625);
  assert.equal(codes.read('https://www.google.com/maps/search/?api=1&query=Q257%2B6Q5+New+York,+USA').point.lon, -73.985515625);
  assert.equal(codes.read('https://www.google.com/maps/dir/?origin=8Q98GQ29%2BCX5&destination=9G8F%2B6XQ+Zürich').point.lat, 47.3655875);
  assert.equal(T.links(shared.split('?')[0] + '/data=!3d35.123!4d139.123')[0].lat, 35.123, 'explicit markers take priority');
  for (const input of ['GQ29+CX5', 'GQ29+CX5 Unknown City', 'V75V+9Q9 Paris, Texas', 'V75V+9Q9 Paris, Australia',
    '29+CX5 Bucheon', '8Q98GQ29+', 'ZZZZZZZZ+ZZ', 'Coffee+Cake', 'https://example.com/maps/search/8Q98GQ29%2BCX5',
    'https://www.google.com/maps/dir/?origin=8Q98GQ29%2BCX5', 'https://www.google.com/maps/@?center=8Q98GQ29%2BCX5']) {
    assert(!codes.read(input)?.point, input);
  }
  assert(area.rough && area.area, 'a district is only approximate');
  by(area, stationAt.lat, stationAt.lon, 'the region is used when no shop matches');
  for (const name of ['우나기 나루세 롯폰기점', '롯폰기 우나기 나루세', '鰻の成瀬 六本木店']) {
    by(M.choose([{ name, theme: 'food' }], [distant, stationAt, actual], at)[0], actual.lat, actual.lon, name);
  }
  for (const [country, city, lat, lon, name] of [
    ['FR', 'Paris', 48.8566, 2.3522, 'Café des Arts'], ['KR', '서울', 37.55, 126.98, '바람커피'],
    ['TH', 'กรุงเทพ', 13.75, 100.5, 'บ้านกาแฟ'], ['EG', 'القاهرة', 30.04, 31.23, 'مقهى النيل'],
  ]) {
    const context = { country, city, near: { lat, lon } };
    const shops = ['12', '120'].map((number, i) => spot(lat, lon + i * .008, { name, 'addr:street': 'Market Street', 'addr:housenumber': number, amenity: 'cafe' }));
    const [one, two] = M.choose(['12', '120'].map(n => ({ name, location: n + ' Market Street' })), shops, context);
    by(one, lat, lon, country); by(two, lat, lon + .008, country);
    assert.equal(M.choose([{ name }], shops, context)[0].sure, false, 'close branches are still distinct');
    by(M.choose([{ name, friends: [shops[1]] }], shops, context)[0], lat, lon + .008, 'known neighbour');
    assert.equal(M.choose([{ name }], [spot(lat, lon, { name, 'addr:country': 'XX' })], context)[0], null);
    assert.equal(M.choose([{ name, friends: shops }], [spot(lat + .45, lon, { name })], context)[0], null, 'detour needs evidence');
    assert(M.requests([name], context).length > 0, 'non-Latin names are searchable');
  }
  const paris = { near: { lat: 48.86, lon: 2.35 }, city: 'Paris', country: 'FR' };
  const detour = M.choose(['Alpha', 'Bravo', 'Charlie'].map((name, order) => ({ name, order, group: 'day' })),
    [spot(48.86, 2.35, { name: 'Alpha' }), spot(49.35, 2.3, { name: 'Bravo' }), spot(48.88, 2.36, { name: 'Charlie' })], paris);
  assert(detour[0] && detour[2]); assert.equal(detour[1], null, 'recheck even a lone exact hit against neighbours found in the same batch');
  const cafe = spot(48.865, 2.35, { name: 'Café Étoile', amenity: 'cafe' });
  by(M.choose([{ name: 'Cafe Etoile', theme: 'food' }], [cafe, spot(48.88, 2.35, { name: 'Cafe Etoile', tourism: 'hotel' })], paris)[0], cafe.lat, cafe.lon, 'diacritics and type');

  const asks = M.requests(["돈키호테 아사쿠사점", `x"](1,1,2,2);out;'; DROP TABLE a;--`], at); assert.equal(asks.length, 3);
  for (const { url, body } of asks) { assert.equal(new URL(url).protocol, 'https:'); const text = decodeURIComponent(body); assert(!text.includes('DROP TABLE') && !text.includes('(1,1,2,2)'), 'typed text never reaches the question'); if (url.includes('postpass')) assert(!/\[[^\]]*[^\x00-\x7f][^\]]*\]/.test(text), 'brackets hold plain letters only'); }
  /* One name with a common word must not crowd the others out, and an answer that was cut short is no answer. */
  const sql = decodeURIComponent(M.requests(['미야시타 파크', '센소지'], at)[2].body); assert.equal(sql.match(/VALUES (.*?)\), pick/)[1].match(/'\(\?n\)/g).length, 4, 'each name is asked with its own share'); assert.match(sql, /'traffic_signals', 'bus_stop'/);
  const total = value => ({ elements: [{ type: 'count', id: 0, tags: { total: String(value) } }, ...elements] }); assert.equal(M.elementsOf(total(20)).length, elements.length); assert.equal(M.elementsOf(total(90000)), null); assert(M.cut(JSON.stringify(total(90000)).slice(0, 900)));
  /* An island is not the station named after it, nor a shrine the rink beside it. */
  const isle = [spot(35.3110, 139.4875, { name: '江ノ島', 'name:ko': '에노시마', railway: 'station', wikidata: 'Q1' }), spot(35.3001, 139.4806, { name: '江の島', 'name:en': 'Enoshima', place: 'islet', wikidata: 'Q2' })];
  by(M.choose([{ name: '에노시마', group: 'd' }], isle, at)[0], 35.3001, 139.4806, 'the island'); by(M.choose([{ name: '에노시마역', group: 'd' }], isle, at)[0], 35.3110, 139.4875, 'the station');
  const meiji = [spot(35.6802, 139.7149, { name: '明治神宮外苑アイススケート場', 'name:ko': '메이지 신궁 외원 스케이트장', leisure: 'ice_rink', wikidata: 'Q3' }), spot(35.6761, 139.6993, { name: '明治神宮', 'name:ko': '메이지 신궁', amenity: 'place_of_worship' })];
  by(M.choose([{ name: '메이지신궁', group: 'd' }], meiji, at)[0], 35.6761, 139.6993, 'the shrine'); assert.notEqual(M.choose([{ name: '메이지신궁', group: 'd' }], meiji.slice(0, 1), at)[0]?.rough, false, 'a longer name is never taken as certain');
  const toyosu = [spot(35.6549, 139.7963, { name: '豊洲', 'name:en': 'Toyosu', shop: 'mall' })]; assert.equal(M.choose([{ name: '도요스 시장', group: 'd' }], toyosu, at)[0]?.rough, true, 'a mall is not that market');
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
