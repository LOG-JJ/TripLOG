const assert = require('node:assert/strict');
const weather = require('../src/app/services/weather');
const coordinates = require('../src/app/data/destination-coordinates');
const { catalog } = require('../src/app/data/destination-scenes');

const now = Date.parse('2026-11-03T06:00:00Z'), trip = (startDate, endDate) => ({ startDate, endDate });
assert.deepEqual(weather.range(trip('2026-11-02', '2026-11-06'), now), { past: 1 });
assert.deepEqual(weather.range(trip('2026-11-18', '2026-11-25'), now), { past: 0 }, 'A trip within the forecast');
assert.equal(weather.range(trip('2026-11-19', '2026-11-25'), now), null, 'Too far ahead to know');
assert.equal(weather.range(trip('2026-01-02', '2026-01-06'), now), null, 'Too long ago');
assert.deepEqual(weather.range(trip('2026-01-02', '2026-12-06'), now), { past: 92 });
for (const bad of [null, {}, trip('', ''), trip('2026-11-06', '2026-11-02'), trip('x', 'y')]) assert.equal(weather.range(bad, now), null);

const names = [[0, 'clear'], [1, 'clear'], [2, 'cloud'], [3, 'cloud'], [45, 'fog'], [61, 'rain'], [71, 'snow'], [80, 'rain'], [86, 'snow'], [95, 'storm'], [99, 'storm']];
for (const [code, kind] of names) assert.equal(weather.kind(code), kind, `code ${code}`);
assert.equal(weather.kind(0, false), 'night');
for (const none of [null, undefined, 'x']) assert.equal(weather.kind(none), '');

const read = weather.read({ current: { temperature_2m: -0.3, weather_code: 0, is_day: 0 }, daily: { time: ['2026-11-03', '2026-11-04', 'bad'], weather_code: [61, 3, 0], temperature_2m_max: [17.6, null, 1], temperature_2m_min: [9.4, 3, 1] } }, now);
assert.deepEqual(read, { at: now, current: { temp: 0, kind: 'night' }, days: { '2026-11-03': { max: 18, min: 9, kind: 'rain' } } }, 'Rounded, no minus zero, incomplete days dropped');
for (const empty of [null, {}, { current: { temperature_2m: '17' } }]) assert.equal(weather.read(empty, now), null, 'Nothing is made up');

assert.equal(coordinates.size, catalog.length);
for (const { id, countryCodes } of catalog) {
  const at = coordinates.get(id);
  assert(at && Math.abs(at.lat) <= 90 && Math.abs(at.lon) <= 180, `${id} has a centre`);
  if (countryCodes[0] === 'KR') assert(at.lat > 33 && at.lat < 38.7 && at.lon > 126 && at.lon < 131, `${id} is in Korea`);
}
console.log('PASS weather: trip range, sky codes, rounding, missing values and a city centre for every destination.');
