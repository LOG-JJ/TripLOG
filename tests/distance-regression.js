'use strict';
const assert = require('node:assert/strict');
const Model = require('../src/app/services/maps/distance-model');
const { distance } = require('../cli/commands/distance');
const { parse, validateOptions } = require('../cli/lib/arguments');
const now = Date.parse('2027-01-04T00:00:00Z');
const item = (id, date, time, place, lat, lon, more = {}) => ({ id, date, time, place, lat, lon, trans: 'none', transits: [], ...more });
const encode = points => { let out = '', last = [0, 0]; for (const point of points) point.forEach((value, i) => { const whole = Math.round(value * 1e6); let left = whole - last[i]; last[i] = whole; left = left < 0 ? -left * 2 - 1 : left * 2; while (left >= 32) { out += String.fromCharCode((left % 32) + 32 + 63); left = Math.floor(left / 32); } out += String.fromCharCode(left + 63); }); return out; };
// Answers like the public servers: every road is 1.2 times the straight line.
function world({ transit = null, road = () => true, places = [], named = [] } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: String(url), init }); const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (/interpreter/.test(url)) return reply({ elements: places });
    if (/nominatim/.test(url)) return reply(named);
    if (/\/api\/v5\/plan/.test(url)) return transit ? reply(transit) : reply({ itineraries: [] });
    const stops = new URL(url).pathname.split('/').at(-1).split(';').map(row => { const [lon, lat] = row.split(',').map(Number); return { lat, lon }; });
    const state = road(stops, url); if (state === 'down') return reply({}, 503); if (!state) return reply({ code: 'NoRoute' });
    return reply({ code: 'Ok', waypoints: stops.map(() => ({ distance: 3 })), routes: [{ legs: stops.slice(1).map((to, i) => ({ distance: Model.distance(stops[i], to) * 1200 })) }] });
  };
  return { fetch, calls };
}
const run = (trip, net, env = {}, options = {}) => distance(trip, { json: true, ...options }, { fetch: net.fetch, env, now, gap: 0 });
const near = (got, want, slack = .03) => assert(Math.abs(got - want) <= slack, `${got} is not near ${want}`);

async function main() {
  // Polylines, southern and western halves included.
  const shape = [[-33.8568, 151.2153], [40.7484, -73.9857], [48.8584, 2.2945]];
  Model.decode(encode(shape)).forEach((point, i) => { near(point.lat, shape[i][0], 1e-6); near(point.lon, shape[i][1], 1e-6); });
  // A detour down a siding is not travelled; turning round at a station is.
  const ways = list => list.map(([lat, lon]) => ({ lat, lon })), east = (n, lat = 0, from = 0) => Array.from({ length: n }, (_, i) => [lat, from + i * .001]);
  const siding = ways([...east(21), ...east(20, .0004, .001).reverse().map(([lat, lon]) => [lat, lon]).filter(([, lon]) => lon >= .01), [.001, .0095], [.01, .0095]]);
  const direct = Model.lengthOf(ways([...east(10), [.001, .0095], [.01, .0095]])), ends = [siding[0], siding.at(-1)];
  assert(Model.lengthOf(siding) > direct + 2); near(Model.lengthOf(Model.withoutSpurs(siding, ends)), direct, .2);
  assert(Model.lengthOf(Model.withoutSpurs(siding, [...ends, { lat: 0, lon: .02 }])) > direct + 2, 'a train may reverse at a stop');
  assert(Model.lengthOf(Model.withoutSpurs(siding, ends, .025)) > direct + 2, 'a road may fold back beside itself');
  near(Model.lengthOf(Model.withoutSpurs(ways(east(30)))), Model.lengthOf(ways(east(30)))); assert.deepEqual(Model.withoutSpurs([]), []);
  assert.throws(() => Model.decode('_'), /polyline/);

  // How a leg was travelled: what is recorded wins over a guess.
  assert.deepEqual(Model.modeOf({ transits: [{ trans: 'walk' }, { trans: 'train' }] }, 1), { mode: 'transit', assumed: false });
  assert.deepEqual(Model.modeOf({ trans: 'car' }, 900), { mode: 'car', assumed: false });
  assert.deepEqual([1, 30, 2000].map(km => Model.modeOf({ trans: 'none' }, km).mode), ['walk', 'transit', 'flight']);

  // Past and far-off dates move to the same weekday soon, at the same local hour.
  for (const date of ['2026-10-22', '2027-09-02']) { const at = new Date(Model.departure({ date, time: '09:00', a: { lat: 35, lon: 139.7 } }, now)); assert(at >= now && at - now <= 7 * 86400000); assert.equal(at.getUTCDay(), 4); assert.equal(at.getUTCHours(), 0); }
  assert.equal(Model.departure({ date: '2027-01-08', time: '', a: { lat: 48, lon: 2.3 } }, now), '2027-01-08T10:00:00Z');

  const paris = { city: '파리', countryCode: 'FR', tripName: '비밀 여행', itineraryItems: [
    item('b', '2026-05-01', '11:00', '트로카데로', 48.8617, 2.2885), item('a', '2026-05-01', '09:00', '에펠탑', 48.8584, 2.2945),
    item('c', '2026-05-01', '15:00', '사크레쾨르', 48.8867, 2.3431), item('d', '2026-05-02', '09:00', '북역', 48.8809, 2.3553),
    item('e', '2026-05-02', '14:00', '로마', 41.8902, 12.4922) ] };
  let net = world(), got = await run(paris, net);
  assert.deepEqual(got.days.map(day => day.legs.map(leg => `${leg.from}>${leg.to}:${leg.source}`)), [['에펠탑>트로카데로:foot', '트로카데로>사크레쾨르:road', '사크레쾨르>북역:foot'], ['북역>로마:air']]);
  assert.equal(got.days[0].legs[2].overnight, true); assert.equal(got.days[0].legs[1].estimated, true); assert.equal(got.days[0].legs[0].estimated, undefined);
  near(got.total.km, got.days[0].km + got.days[1].km); near(got.total.km, got.total.walkKm + got.total.rideKm + got.total.flightKm);
  near(got.days[0].legs[0].km, got.days[0].legs[0].straightKm * 1.2);
  // Only rounded positions reach the route servers.
  for (const call of net.calls) { assert(!/2026|%EB|에펠|비밀/.test(call.url)); assert(!/\d\.\d{5}/.test(call.url)); assert.match(call.init.headers['User-Agent'], /^TripLOG\//); }
  assert.deepEqual((await run(paris, world(), {}, { date: '2026-05-02' })).days.map(day => day.date), ['2026-05-02']);

  // The line itself is measured, and walks to it are kept apart.
  const line = [[48.8617, 2.2885], [48.87, 2.31], [48.8867, 2.3431]], answer = { itineraries: [
    { duration: 5000, legs: [{ mode: 'BUS', legGeometry: { points: encode([[0, 0], [5, 5]]), precision: 6 } }] },
    { duration: 1800, legs: [{ mode: 'WALK', distance: 400 }, { mode: 'SUBWAY', routeShortName: '6', from: { name: 'Trocadéro' }, to: { name: 'Anvers' }, legGeometry: { points: encode(line), precision: 6 } }, { mode: 'WALK', distance: 600 }] } ] };
  net = world({ transit: answer }); got = await run(paris, net, { TRIPLOG_TRANSIT_CONTACT: 'https://example.com/contact' });
  const ride = got.days[0].legs[1]; assert.equal(ride.source, 'timetable'); assert.equal(ride.walkKm, 1); assert.equal(ride.lines[0].line, '6'); assert.equal(ride.estimated, undefined);
  near(ride.rideKm, Model.lengthOf(line.map(([lat, lon]) => ({ lat, lon })))); assert(got.sources.some(row => row.includes('transitous.org/sources')));
  assert(net.calls.filter(call => /transitous/.test(call.url)).every(call => call.init.headers['User-Agent'].includes('https://example.com/contact')));
  assert.equal((await run(paris, world({ transit: answer }))).days[0].legs[1].source, 'timetable', 'a contact is optional');
  // Refused by the timetable service: asked twice at most, then the road.
  const refused = world(), rides = { itineraryItems: [0, 1, 2, 3, 4].map(i => item(`r${i}`, '2026-05-01', `1${i}:00`, `곳${i}`, 10 + i * .05, 20)) }; let asked = 0;
  got = await run(rides, { fetch: (url, init) => /\/api\/v5\/plan/.test(url) ? (asked++, Promise.resolve(new Response('{"error":"blocked"}', { status: 403 }))) : refused.fetch(url, init) });
  assert.equal(asked, 2); assert(got.days[0].legs.every(leg => leg.source === 'road' && leg.estimated));
  for (const contact of ['nobody', 'http://example.com', 'a@example.com)\r\nX: 1']) await assert.rejects(run(paris, world(), { TRIPLOG_TRANSIT_CONTACT: contact }), { code: 'USAGE' });
  for (const url of ['http://example.com', 'https://a:b@example.com', 'nope']) await assert.rejects(run(paris, world(), { TRIPLOG_ROUTE_URL: url }), { code: 'USAGE' });

  // One leg with no road must not spoil its neighbours, nor a dead server hang.
  const walks = { itineraryItems: [0, 1, 2, 3].map(i => item(`w${i}`, '2026-05-01', `1${i}:00`, `곳${i}`, 10 + i * .005, 20)) };
  got = await run(walks, world({ road: stops => !(stops.length > 2 || stops[0].lat === 10.005) }));
  assert.deepEqual(got.days[0].legs.map(leg => leg.source), ['foot', 'straight', 'foot']); near(got.days[0].legs[1].km, got.days[0].legs[1].straightKm * 1.3);
  const many = { itineraryItems: Array.from({ length: 12 }, (_, i) => item(`m${i}`, `2026-05-${String(1 + i).padStart(2, '0')}`, '10:00', `곳${i}`, 10 + i * .005, 20)) };
  net = world({ road: () => 'down' }); got = await run(many, net); assert.equal(net.calls.length, 2); assert(got.total.km > 0); assert(got.days.flatMap(day => day.legs).every(leg => leg.source === 'straight' && leg.estimated));

  // Places without a pin: the same name elsewhere, then the map, then left out.
  const spot = (id, name, lat, lon) => ({ type: 'node', id, lat, lon, tags: { name, 'name:ko': name, tourism: 'attraction', wikidata: `Q${id}` } });
  const lost = { city: '파리', countryCode: 'FR', itineraryItems: [
    item('h1', '2026-05-01', '09:00', '숙소', 48.8584, 2.2945), item('x', '2026-05-01', '10:00', '개선문'), item('y', '2026-05-01', '11:00', '어디에도없는곳'), item('h2', '2026-05-01', '12:00', '숙소') ] };
  net = world({ places: [spot(1, '개선문', 48.8738, 2.295)] }); got = await run(lost, net);
  assert.deepEqual(got.missing.map(row => row.id), ['y']); assert.deepEqual(got.days[0].legs.map(leg => `${leg.from}>${leg.to}`), ['숙소>개선문', '개선문>숙소']);
  assert(!decodeURIComponent(net.calls[0].init.body).includes('2026'));
  got = await run(lost, world({ places: [spot(1, '개선문', 48.8738, 2.295)], named: [{ lat: '48.8530', lon: '2.3499', type: 'cathedral' }] }));
  assert.deepEqual(got.missing, []); assert.equal(got.days[0].legs.find(leg => leg.to === '어디에도없는곳').approximate, true);
  got = await run(lost, world({ named: [{ lat: '40', lon: '-74', type: 'house' }] })); assert.equal(got.missing.length, 2, 'a namesake far away is not the place');
  assert.equal(lost.itineraryItems[1].lat, undefined, 'the trip itself is not changed');

  // Nothing to measure, readable text, and the options.
  got = await run({ itineraryItems: [] }, world()); assert.equal(got.total.km, 0);
  const text = await run(paris, world(), {}, { json: false }); assert.match(text, /전체/); assert.match(text, /추정/); assert.match(text, /openstreetmap\.org\/copyright/);
  await assert.rejects(run(paris, world(), {}, { date: '내일' }), { code: 'USAGE' });
  const { options } = parse(['itinerary', 'distance', '--trip', 'a', '--date', '2026-05-01', '--json']); validateOptions('itinerary', 'distance', undefined, options);
  assert.throws(() => validateOptions('itinerary', 'distance', undefined, { ...options, inPlace: true }), { code: 'USAGE' });
  console.log('PASS trip distance: modes, routes, timetables, fallbacks, missing places and privacy.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
