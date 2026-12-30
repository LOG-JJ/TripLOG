'use strict';
const Model = require('../../src/app/services/maps/distance-model');
const { ROUTES, TRANSIT, GAP, router, measure } = require('../../src/app/services/maps/distance-routes');
const Places = require('../../src/app/services/maps/place-match');
const Scenes = require('../../src/app/shared/destination-scenes');
const Centres = require('../../src/app/data/destination-coordinates');
const { fail } = require('../lib/errors');
const { version } = require('../../package.json');
// Each public server can be replaced from outside. Terms: docs/security.md.
const NAMES = 'https://nominatim.openstreetmap.org/search', LOOKUPS = 25;
const SOURCES = { osm: '© OpenStreetMap contributors (ODbL) https://www.openstreetmap.org/copyright', routes: 'OSRM · FOSSGIS https://routing.openstreetmap.de/about.html', transit: 'Transitous https://transitous.org/sources/' };
function endpoint(value, name) {
  let url; try { url = new URL(value); } catch (_) { fail('USAGE', `${name}은 올바른 주소여야 합니다.`); }
  if (url.username || url.password || url.search || url.hash || url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) fail('USAGE', `${name}은 HTTPS 또는 로컬 테스트 주소여야 합니다.`);
  return url.href.replace(/\/$/, '');
}
function contactOf(value) {
  const text = String(value || '').trim(); if (!text) return '';
  if (text.length > 200 || !/^(https:\/\/[\x21-\x7e]+|[^\s@()<>]+@[^\s@()<>]+\.[a-z]{2,})$/i.test(text) || /[()]/.test(text)) fail('USAGE', 'TRIPLOG_TRANSIT_CONTACT는 이메일 또는 https 주소여야 합니다.');
  return text;
}

async function locate(trip, items, { fetch, gap = GAP }) {
  const positions = new Map(), names = new Map(), key = item => String(item.place || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  for (const item of items) { const point = Model.pointOf(item); if (point) { positions.set(item.id, point); if (key(item)) names.set(key(item), point); } }
  // A hotel pinned once is the same hotel on the other days.
  for (const item of items) if (!positions.has(item.id) && names.has(key(item))) positions.set(item.id, names.get(key(item)));
  const wanted = items.filter(item => !positions.has(item.id) && String(item.place || '').trim());
  const scene = Scenes.resolve(trip), near = Centres.get(scene.destinationId) || positions.values().next().value;
  if (!wanted.length || !near) return { positions, searched: 0, failed: false };
  const context = { near, country: trip.countryCode || '', city: String(trip.city || '').trim() }, elements = [];
  let failed = false; const unique = [...new Set(wanted.map(item => item.place))];
  for (let i = 0; i < unique.length; i += Places.BATCH) {
    const ask = Places.requests(unique.slice(i, i + Places.BATCH), context); if (!ask.length) continue;
    try {
      elements.push(...await Places.first(ask, async (row, stop) => {
        const response = await fetch(row.url, { method: 'POST', body: row.body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, signal: AbortSignal.any([stop, AbortSignal.timeout(45000)]) });
        if (!response.ok) throw new Error(`place service ${response.status}`);
        return Places.elementsOf(await response.json());
      }, { stagger: 8000 }));
    } catch (_) { failed = true; }
  }
  // Two rounds: places settled first help to tell branches of the rest apart.
  for (let round = 0; round < 2; round++) {
    const left = wanted.filter(item => !positions.has(item.id));
    const friends = item => items.filter(other => other.date === item.date && other !== item).map(other => positions.get(other.id)).filter(point => point && !point.rough).slice(0, 8);
    Places.choose(left.map(item => ({ name: item.place, location: item.location || '', theme: item.theme, friends: friends(item) })), elements, context).forEach((got, i) => {
      if (got && Model.valid(got) && (got.sure && !got.rough || round && (got.sure || got.cluster || got.area))) positions.set(left[i].id, { lat: got.lat, lon: got.lon, ...(got.sure && !got.rough ? {} : { rough: true }) });
    });
  }
  // What is left is asked for one by one, and stays marked as approximate.
  const rest = new Map(); for (const item of wanted) if (!positions.has(item.id)) rest.set(item.place, [...(rest.get(item.place) || []), item]);
  let refused = 0;
  for (const [name, rows] of [...rest].slice(0, LOOKUPS)) {
    if (refused >= 2) break;
    const query = new URLSearchParams({ format: 'jsonv2', limit: '1', 'accept-language': 'ko', q: [name, context.city].filter(Boolean).join(' '), ...(/^[A-Z]{2}$/.test(context.country) ? { countrycodes: context.country.toLowerCase() } : {}) });
    try {
      const response = await fetch(`${NAMES}?${query}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }); if (!response.ok) throw new Error('refused');
      const [got] = await response.json(), point = got && { lat: Number(got.lat), lon: Number(got.lon), rough: true };
      if (Model.valid(point) && Model.distance(point, near) < 150 && Places.compatibleResult(name, got.type)) rows.forEach(item => positions.set(item.id, point));
    } catch (_) { refused++; failed = true; }
    await new Promise(resolve => setTimeout(resolve, gap));
  }
  return { positions, searched: unique.length, failed };
}

function text(result) {
  const cell = value => value.toFixed(1).padStart(8), rows = [['날짜        ', '합계 km', '도보 km', '교통 km', '비행 km'].join('  ')];
  for (const row of [...result.days, { date: '전체      ', ...result.total }]) rows.push([row.date.padEnd(10), cell(row.km), cell(row.walkKm), cell(row.rideKm), cell(row.flightKm)].join(' '));
  if (result.total.estimatedKm) rows.push('', `추정 거리 ${result.total.estimatedKm.toFixed(1)}km 포함. 구간별 근거는 --json으로 확인할 수 있습니다.`);
  if (result.missing.length) rows.push('', `위치를 찾지 못해 건너뛴 장소 ${result.missing.length}곳: ${result.missing.map(row => row.place).join(', ')}`.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' '));
  return [...rows, '', ...result.warnings, ...result.sources].join('\n');
}
async function distance(trip, options = {}, { fetch = globalThis.fetch, env = process.env, now = Date.now(), gap } = {}) {
  if (options.date && !/^\d{4}-\d{2}-\d{2}$/.test(options.date)) fail('USAGE', '--date는 YYYY-MM-DD 형식입니다.');
  const contact = contactOf(env.TRIPLOG_TRANSIT_CONTACT), base = endpoint(env.TRIPLOG_ROUTE_URL || ROUTES, 'TRIPLOG_ROUTE_URL'), transit = endpoint(env.TRIPLOG_TRANSIT_URL || TRANSIT, 'TRIPLOG_TRANSIT_URL');
  const named = (url, init = {}) => fetch(url, { ...init, credentials: 'omit', headers: { 'User-Agent': `TripLOG/${version}`, ...init.headers } });
  const items = trip.itineraryItems || [], found = await locate(trip, items, { fetch: named, gap });
  const { days, missing } = Model.plan(items, found.positions, { date: options.date });
  await measure(days.map(day => day.legs), router({ fetch: named, base, transit, headers: contact ? { 'User-Agent': `TripLOG/${version} (${contact})` } : {}, now, gap }));
  const result = Model.summarize(days, missing), legs = days.flatMap(day => day.legs);
  result.warnings = [
    ...(found.failed ? ['장소 검색 서버가 응답하지 않아 일부 위치를 찾지 못했습니다.'] : []),
    ...(legs.some(leg => leg.source === 'straight') ? ['경로를 찾지 못한 구간은 직선거리의 1.3배로 추정했습니다.'] : []),
    ...(legs.some(leg => leg.mode === 'transit' && leg.source === 'road') ? ['대중교통 경로를 찾지 못한 구간은 도로 거리로 추정했습니다.'] : []),
    ...(legs.some(leg => leg.assumed) ? ['이동수단이 없는 구간은 직선 1.5km 미만이면 도보, 700km 초과면 비행, 나머지는 대중교통으로 보았습니다.'] : []),
  ];
  result.sources = [SOURCES.osm, ...(legs.some(leg => ['foot', 'road'].includes(leg.source)) && base === ROUTES ? [SOURCES.routes] : []), ...(legs.some(leg => leg.source === 'timetable') && transit === TRANSIT ? [SOURCES.transit] : [])];
  return options.json ? result : text(result);
}
module.exports = { distance, locate, contactOf };
