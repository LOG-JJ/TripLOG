const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const c = vm.createContext({
  window: { TripLog: { core: { config: { STORAGE_KEY: 'fixture' } }, register() {} } },
  URL,
  state: { city: '교토', country: '일본', travelMode: 'overseas', itineraryItems: [] },
  escapeHtml: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
});
for (const file of ['shared/map-links.js', 'services/maps/query-utils.js', 'services/maps/domestic-route.js', 'features/itinerary/map-preview.js',
  'features/itinerary/place-search.js', 'persistence/state-storage.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/app', file), 'utf8'), c, { filename: file });
}

// A same-name result in another city must never replace the displayed Google search.
const query = '텐류지', googleQuery = '텐류지 교토 일본';
const otherCity = { id: 'other-city', source: 'nominatim-search', place: query,
  location: '일본 도쿄 시부야', lat: 35.6595, lon: 139.7005, type: 'temple' };
const results = [c.createGoogleMapSearchCandidate(query, googleQuery), otherCity], link = item => new URL(c.buildPlaceMapUrl(item)).searchParams;
assert.equal(results[0].source, 'google-query-preview');
assert.equal(c.buildGoogleMapPreviewQuery(results[0]), googleQuery);
assert.equal(link(results[0]).get('query'), googleQuery);
assert.equal(results[0].lat, undefined);
assert.equal(c.buildGoogleMapPreviewQuery(otherCity), '35.6595,139.7005');

// Real Google results keep their original identity and address.
const googlePlace = { ...otherCity, id: 'google', source: 'google-places', place: '天龍寺',
  location: '교토시 우쿄구 사가텐류지', lat: 35.0158, lon: 135.6738, placeId: 'fixture-place-id' };
assert.equal(c.buildGoogleMapPreviewQuery(googlePlace), '35.0158,135.6738');
assert.equal(link(googlePlace).get('query_place_id'), 'fixture-place-id');

// Direct coordinates remain exact.
assert.equal(c.buildGoogleMapPreviewQuery(c.createCoordinateTextPlaceCandidate('35.0158,135.6738')), '35.0158,135.6738');

// Viewports and origins are not destination pins.
const viewport = 'https://www.google.com/maps/@?api=1&map_action=map&center=35.61,139.72&zoom=12';
assert.equal(c.createCoordinateTextPlaceCandidate(viewport), null);
assert.equal(c.extractLatLngFromText('https://www.google.com/maps/place/Cafe/@35.61,139.72,17z'), null);
assert.equal(c.extractLatLngFromText('https://www.google.com/maps/dir/?api=1&origin=35.61,139.72&destination=34.85,135.33').lat, 34.85);
assert.equal(c.extractLatLngFromText('위도 -33.876, 경도 -71.5').lat, -33.876);
const route = new URL(c.buildGoogleMapsRouteUrls([googlePlace, { ...googlePlace, placeId: 'branch-b' }], { travelMode: 'driving' }).external);
assert.equal(route.searchParams.get('origin_place_id'), 'fixture-place-id');
assert.equal(route.searchParams.get('destination_place_id'), 'branch-b');
assert.equal(route.searchParams.get('travelmode'), 'driving');
const stale = { ...googlePlace, coordinateSignature: 'old', mapQuery: '35.1,139.9' };
assert.equal(c.getBestRouteCoordinates(stale, { requireSignature: false }), null);
assert(!c.buildGoogleMapPreviewQuery(stale).includes('35.1,139.9'));
assert.equal(link(stale).has('query_place_id'), false);
// Legacy records can arrive from sync or drafts. Ignore the mismatched
// coordinate and place ID in every navigation path without mutating the record.
const legacy = { place: query, location: googleQuery, mapQuery: googleQuery,
  lat: otherCity.lat, lon: otherCity.lon, coordinateSource: 'map-match', googlePlaceId: 'wrong-city-id' };
legacy.coordinateSignature = c.buildItemCoordinateSignature(legacy);
const originalLegacy = JSON.stringify(legacy);
for (const item of [legacy, { ...legacy, source: 'map-match' }]) {
  assert.equal(c.getBestRouteCoordinates(item), null);
  assert.equal(c.buildGoogleMapPreviewQuery(item), googleQuery);
  assert.equal(c.buildGoogleMapsRouteStopQuery(item), googleQuery);
  assert.equal(link(item).has('query_place_id'), false);
}
assert.equal(JSON.stringify(legacy), originalLegacy);

// Explicitly selected public-provider results survive reload with their precise
// coordinates, while old automatic geocoding remains subject to cleanup.
const normalized = c.normalizePlaceSearchResult({ place_id: 1, name: '天龍寺',
  display_name: '天龍寺, 京都市, 日本', lat: '35.0158', lon: '135.6738', type: 'temple' });
assert.equal(normalized.source, 'nominatim-search');
for (const source of ['nominatim-search', 'knowledge-search', 'google-places', 'coordinate-text']) {
  const item = { ...googlePlace, source: undefined, coordinateSource: source };
  item.coordinateSignature = c.buildItemCoordinateSignature(item);
  assert.equal(c.cleanSavedItineraryCoordinates(item).lat, googlePlace.lat);
  assert.equal(c.buildGoogleMapPreviewQuery(c.cleanSavedItineraryCoordinates(item)), '35.0158,135.6738');
  assert.equal(c.isHighTrustCoordinateSource(source), true);
}
assert.equal(c.cleanSavedItineraryCoordinates({ ...legacy, coordinateSource: 'photon' }).lat, undefined);

// Empty or partial domestic places keep a useful destination; absent/stale
// coordinates must never produce a route to an invented location.
c.state.travelMode = 'domestic'; c.state.city = '서울'; c.state.country = '대한민국';
c.window.TripLog.shared = { plusCode: require('../src/app/shared/plus-code') };
const namedPin = { ...c.createCoordinateTextPlaceCandidate('GQ29+CX5 부천시 경기도'), place: '공원 입구' };
assert.equal(link(namedPin).get('elng'), '126.769984375');
assert.equal(link(namedPin).get('etext'), '공원 입구');
assert.equal(c.getBestRouteCoordinates({ place: '공원 입구', location: 'GQ29+CX5 부천시 경기도' }).lat, 37.5010125);
assert.equal(c.getBestRouteCoordinates({ place: '부천', location: 'GQ29+CX5' }), null, 'do not combine a bare code with the stop name');
assert.ok(!c.buildNaverMapsSearchQuery({}).includes('[object Object]'));
assert.match(c.buildNaverMapsSearchQuery({ place: '호텔', location: '서울 종로구 사직로 161' }), /사직로 161/);
const incompleteRoute = c.buildTripMapRouteUrls([{ place: '서울역' }, { place: '경복궁', lat: null, lon: '' }]);
assert.equal(incompleteRoute.isSearchFallback, true);
assert.equal(new URL(incompleteRoute.external).hostname, 'map.naver.com');
assert.ok(incompleteRoute.external.includes(encodeURIComponent('경복궁')));
assert.equal(c.getNaverRouteCoordinates({ lat: 0, lon: 0 }), null);
assert.equal(c.getNaverRouteCoordinates({ lat: 35, lon: 135 }), null);

(async () => {
  // Search-only selections must not acquire another provider's coordinates later.
  assert.equal(await c.fetchLatLngForItineraryItem(legacy), null);
  assert.equal(await c.fetchLatLngForItineraryItem(results[0]), null);
  console.log('PASS: search identity, explicit coordinates, legacy match guards, reload provenance and route consistency');
})().catch(error => { console.error(error); process.exitCode = 1; });
