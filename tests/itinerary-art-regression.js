const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const art = require('../src/app/shared/itinerary-art');
const data = require('../src/app/data/itinerary-art');
const sync = require('../src/app/sync/model');
const root = path.resolve(__dirname, '..');
const cases = [
  ['Cafe de Flore', 'food', 'cafe'], ['CAFÉ DU PORT', 'food', 'cafe'], ['카페 호텔 파크', 'food', 'cafe'],
  ['Aéroport international', 'transport', 'airport'], ['東京駅', 'transport', 'train'], ['مطار دبي', 'transport', 'airport'],
  ['Museo Nacional', 'sightseeing', 'museum'], ['Musée national', 'sightseeing', 'museum'], ['美術館', 'sightseeing', 'gallery'],
  ['متحف المدينة', 'sightseeing', 'museum'], ['Городской музей', 'sightseeing', 'museum'], ['พิพิธภัณฑ์', 'sightseeing', 'museum'],
  ['Bảo tàng', 'sightseeing', 'museum'], ['Restaurante del Sol', 'food', 'restaurant'], ['Bäckerei am Markt', 'food', 'bakery'],
  ['Playa del Sol', 'sightseeing', 'beach'], ['海水浴場', 'sightseeing', 'beach'], ['شاطئ البحر', 'sightseeing', 'beach'],
  ['순천만국가정원', 'sightseeing', 'garden'], ['순천만습지', 'sightseeing', 'wetland'], ['중앙시장', 'shopping', 'market'],
  ['Hostel Central', 'lodging', 'hostel'], ['Airport Hotel', 'lodging', 'hotel'], ['Waterside Resort', 'lodging', 'resort'],
  ['Barcelona', 'etc', 'travel'], ['Scarborough', 'transport', 'transport'], ['Park Hyatt', 'lodging', 'hotel'],
  ['Hotel Cafe', 'etc', 'travel'], ['알 수 없는 장소', 'sightseeing', 'sightseeing'], ['', 'food', 'restaurant'],
  ['순천역', 'transport', 'train'], ['낙안읍성', 'sightseeing', 'castle'], ['경복궁', 'sightseeing', 'castle'],
  ['한강공원', 'sightseeing', 'park'], ['설악산 국립공원', 'sightseeing', 'mountain'], ['석촌호수', 'sightseeing', 'lake'], ['세느강', 'sightseeing', 'river'],
  ['Tower Bridge', 'sightseeing', 'bridge'], ['광안대교', 'sightseeing', 'bridge'], ['사다리', 'sightseeing', 'sightseeing'], ['케임브리지', 'sightseeing', 'sightseeing'],
  ['콩코르드 광장', 'sightseeing', 'square'], ['광장시장', 'etc', 'market'], ['베르사유 궁전', 'sightseeing', 'palace'], ['프라하 구시가지', 'sightseeing', 'oldtown-eu'],
  ['호이안 올드타운', 'sightseeing', 'oldtown'], ['북촌 한옥마을', 'sightseeing', 'oldtown'], ['Wat Arun', 'sightseeing', 'temple-sea'], ['Water Museum', 'sightseeing', 'museum'],
  ['불국사 사찰', 'sightseeing', 'temple'], ['발마사지', 'sightseeing', 'spa'], ['온천 스파', 'sightseeing', 'wellness'], ['스파이더맨 전시', 'sightseeing', 'sightseeing'], ['남산 케이블카', 'sightseeing', 'cablecar'],
  ['이치란 라멘 저녁', 'food', 'noodle'], ['갈비 맛집', 'food', 'grill'], ['노량진 수산시장', 'food', 'seafood'], ['초밥집', 'food', 'seafood'], ['Pizzeria Da Michele', 'food', 'pizza'],
  ['맥도날드', 'food', 'burger'], ['떡볶이', 'food', 'streetfood'], ['디저트 카페', 'food', 'dessert'], ['찻집', 'food', 'tea'],
  ['편의점', 'shopping', 'convenience'], ['이마트24', 'shopping', 'convenience'], ['이마트', 'shopping', 'supermarket'], ['마트', 'shopping', 'supermarket'], ['스마트폰 매장', 'shopping', 'shopping'],
  ['올리브영', 'shopping', 'drugstore'], ['기념품 가게', 'shopping', 'souvenir'], ['지하철', 'transport', 'subway'], ['강남역', 'transport', 'train'], ['공항 택시', 'transport', 'transport'],
  ['트램', 'transport', 'tram'], ['택시 이동', 'transport', 'taxi'], ['수산시장', 'etc', 'seafood'], ['템스강 산책', 'etc', 'river'], ['Athabasca Glacier', 'etc', 'snow'],
  ['Sri Temple', 'sightseeing', 'sightseeing'], ['मंदिर', 'sightseeing', 'sightseeing'],
];
cases.forEach(([place, theme, expected]) => assert.equal(art.resolve({ place, theme }).id, expected, `${place} -> ${expected}`));
assert.equal(art.resolve({ place: '식당', theme: 'food', trans: 'flight', transits: [{ trans: 'train' }] }).id, 'restaurant', 'Incoming transport never classifies the destination');
assert.equal(art.resolve({ place: '이름 없는 예약', theme: 'transport', transportReservation: { kind: 'flight' } }).id, 'airport');
for (const kind of ['subway', 'taxi', 'tram']) assert.equal(art.resolve({ place: '이름 없는 예약', theme: 'transport', transportReservation: { kind } }).id, kind);
assert.equal(art.resolve({ place: '이름 없는 장소', theme: 'sightseeing', placeTypes: ['tourist_attraction', 'art_gallery'] }).id, 'gallery');
assert.equal(art.resolve({ place: '중앙 박물관', theme: 'sightseeing', placeTypes: ['tourist_attraction'] }).id, 'museum', 'A broad provider type does not hide a precise name');
assert.equal(art.resolve({ place: '국립공원', theme: 'sightseeing', placeTypes: ['national_park'] }).id, 'park', 'A national park is not assumed to be forest');
assert.equal(art.resolve({ place: 'Unknown', theme: 'sightseeing', placeTypes: ['hindu_temple'] }).id, 'sightseeing', 'Unknown religious architecture uses a neutral fallback');
assert.equal(art.resolve({ place: 'Park Cafe', theme: 'food', placeTypes: ['museum'] }).id, 'cafe', 'User category takes precedence over conflicting imported metadata');
for (const value of [null, undefined, '', 0, [], { theme: '__proto__', placeTypes: ['__proto__', 'constructor'], transportReservation: { kind: 'constructor' } }]) {
  assert.equal(art.resolve(value).id, 'travel');
}
const item = Object.freeze({ place: 'カフェ', theme: 'food', transits: Object.freeze([]) });
const baseline = JSON.stringify(item), selected = art.resolve(item);
for (const countryCode of ['KR', 'JP', 'US', 'FR', 'BR', 'ZA', 'EG', 'AE', 'IN', 'TH', 'VN', 'AU', 'NZ', 'ZZ', '']) {
  assert.deepEqual(art.resolve(item, { countryCode }), selected, 'Type coverage never depends on a supported-country list');
}
assert.equal(JSON.stringify(item), baseline);
assert.equal(Object.keys(art.catalog).length, 74);
assert.equal(art.resolve({ theme: 'food', place: '국립 박물관', themeSubtype: 'cafe', placeType: 'bakery' }).id, 'cafe', 'Manual subtype wins over place names and provider metadata');
assert.equal(art.resolve({ theme: 'transport', themeSubtype: 'bus', transportReservation: { kind: 'flight' } }).id, 'bus', 'Manual subtype wins over reservation artwork');
assert.equal(art.resolve({ theme: 'food', place: '카페', themeSubtype: 'museum' }).id, 'cafe', 'A stale subtype from another theme falls back to automatic selection');
assert.equal(art.resolve({ theme: 'food', place: '카페', themeSubtype: '__proto__' }).id, 'cafe');
assert.equal(art.presentation({ theme: 'food', themeSubtype: 'cafe' }).label, '카페');
assert.equal(art.presentation({ theme: 'food' }).label, '맛집', 'Existing items retain broad theme labels');
const iconCss = fs.readFileSync(path.join(root, 'vendor/phosphor-2.1.1/regular.css'), 'utf8');
for (const [id, row] of Object.entries(art.catalog)) {
  assert.equal(row.id, id);
  assert(/^src\/assets\/itinerary-art\/v[12]\/[a-z-]+\.webp$/.test(row.src));
  assert(fs.existsSync(path.join(root, row.src)), `Missing final asset ${row.src}`);
  assert(iconCss.includes(`.ph-${row.icon}:`), `Missing subtype icon: ${row.icon}`);
  assert(/^src\/assets\/(?:noto-emoji\/emoji_u[0-9a-f]+|place-icons\/[a-z-]+)\.svg$/.test(row.colorIcon), `Missing color mapping: ${id}`);
  assert(fs.readFileSync(path.join(root, row.colorIcon), 'utf8').includes('<svg'), `Missing color asset: ${id}`);
  assert(row.emoji, `Missing offline emoji fallback: ${id}`);
  assert(art.subtypes(row.group).some(item => item.id === id));
  const explicit = { id: `subtype-${id}`, date: '2026-10-26', place: '직접 선택한 장소', theme: row.group, themeSubtype: id };
  assert.equal(art.resolve(explicit).id, id);
  assert.equal(art.resolve(explicit).reason, 'selected');
  const snapshot = { id: 'subtype-trip', itineraryItems: [explicit] };
  const restored = sync.decode(sync.encode(snapshot));
  assert.equal(restored.itineraryItems[0].themeSubtype, id, 'Subtype survives shared sync serialization');
  const resolved = art.resolve({ place: data.keywords[id]?.split('|')[0] || '', theme: row.group });
  assert(fs.existsSync(path.join(root, resolved.src)));
  assert(fs.existsSync(path.join(root, resolved.fallbackSrc)));
  assert(fs.existsSync(path.join(root, resolved.universalSrc)));
}
console.log('PASS itinerary artwork: 74 real assets, multilingual type selection, category precedence, stable country-independent fallbacks, malformed metadata and no state mutation.');
