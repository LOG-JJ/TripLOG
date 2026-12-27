// A plan with names only still becomes a map: found by itself when a map
// opens, kept on this device, never written into the plan, and a way to set the
// place by hand (or by a shared link) when nobody knows it.
const assert = require('node:assert/strict');
const { launchBrowser, seedTrip, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');
const spot = (lat, lon, tags) => ({ type: 'node', lat, lon, tags });
const elements = [
  spot(35.7125, 139.7934, { name: '下町天丼 秋光', 'name:en': 'akimitsu', amenity: 'restaurant' }), spot(35.7117, 139.7980, { name: 'ドン・キホーテ', shop: 'variety_store' }),
  spot(35.7114, 139.7981, { name: '浅草駅', 'name:en': 'Asakusa', railway: 'station' }), spot(35.6677, 139.7065, { name: 'Kiddy Land', shop: 'toys' }),
];
const day = (date, names) => names.map((place, i) => ({ id: `${date}-${i}`, date, time: `1${i}:00`, place, location: place, theme: 'sightseeing', createdAt: i }));
const seed = { id: 'lookup-fixture', tripName: '도쿄', travelMode: 'overseas', city: '도쿄', country: '일본', countryCode: 'JP', startDate: '2026-10-23', endDate: '2026-10-25', entries: [], companions: [], packingList: [],
  itineraryItems: [...day('2026-10-23', ['키디랜드']), ...day('2026-10-24', ['센소지', 'Akimitsu Tempura Bar', '돈키호테 아사쿠사점']), ...day('2026-10-25', ['없는 가게 이름'])] };

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    await Promise.all([390, 1440].map(async width => {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' }), asked = [], errors = [];
      context.setDefaultTimeout(15000);
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000098', email: 'lookup@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed, marker: 'lookup-seed' });
      await context.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === origin && url.pathname === '/api/places') { asked.push(JSON.parse(request.postData())); return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ elements }) }); }
        if (url.origin === origin && url.pathname === '/api/map-link') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ url: 'https://www.google.com/maps/place/Little+Shop/@35.70,139.79,17z/data=!8m2!3d35.7001!4d139.7902' }) });
        if (url.origin === origin) return route.continue();
        if (url.hostname === 'nominatim.openstreetmap.org') { const hit = url.searchParams.get('q') === '센소지'; return route.fulfill({ contentType: 'application/json', body: JSON.stringify(hit ? [{ place_id: 1, name: '센소지', lat: '35.7134', lon: '139.7955', display_name: '센소지, 도쿄도, 일본', address: { country_code: 'jp' } }] : []) }); }
        if (url.hostname === 'ko.wikipedia.org') return route.fulfill({ contentType: 'application/json', body: '{}' });
        return route.abort();
      });
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.stack));
      const lost = only => page.evaluate(only => { const glance = window.TripLog.features.glance; return glance.routes.missing(glance.workspace.describe(), only); }, only), idle = () => page.waitForFunction(() => !window.TripLog.features.glance.routes.looking());
      const pickDay = date => page.evaluate(date => { state.selectedItineraryDate = date; render(); }, date);
      await page.goto(`${origin}/Travel?page=itinerary`); await waitForApp(page); await pickDay('2026-10-24');
      const plan = () => page.evaluate(() => JSON.stringify(state.itineraryItems.map(({ id, place, lat, lon }) => [id, place, lat, lon]))), before = await plan();
      await page.waitForFunction(() => { const glance = window.TripLog.features.glance; return glance.routes.missing(glance.workspace.describe(), 1) === 0; });
      await page.locator('#itineraryEditView [data-pin]').first().waitFor(); await idle();
      assert.equal(asked.length, 1, 'the whole trip is one question'); assert.equal(asked[0].names.length, 5); assert.deepEqual(Object.keys(asked[0]).sort(), ['city', 'country', 'lat', 'lon', 'names'], 'only names and the city leave the app');
      assert.equal(await lost(0), 0); assert.equal(await lost(2), 1, 'an unknown place stays unknown'); assert.equal(await plan(), before, 'the plan is not rewritten');

      /* The overview draws the same places. */
      await page.evaluate(() => window.TripLog.features.itinerary.summary.setMode('summary')); await page.evaluate(() => { const ui = window.TripLog.features.glance.workspace.ui(); ui.view = 'route'; window.TripLog.features.glance.workspace.render(true); });
      await page.locator('[data-gl-map] [data-pin]').first().waitFor(); assert.match(await page.locator('[data-gl=map-find]').first().innerText(), /위치 없음 1/);

      /* Known places are not asked about again. */
      await page.reload(); await waitForApp(page); await page.waitForTimeout(600); assert.equal(await lost(1), 0); assert.equal(asked.length, 1, 'kept on this device');

      /* What nobody knows is set by hand, here with a shared short link. */
      await page.evaluate(() => { window.TripLog.features.itinerary.summary.setMode('edit'); }); await pickDay('2026-10-25');
      if (width > 768) await page.locator('#itineraryEditView [data-act=place-find]').click(); else await page.evaluate(() => window.TripLog.features.glance.routes.findNow(window.TripLog.features.glance.workspace.describe(), 2));
      const finder = page.locator('#itineraryFinder[open]'); await finder.waitFor(); await finder.locator('#itineraryPlaceInput').fill('https://maps.app.goo.gl/AbCdEf123'); await finder.locator('#placeSearchButton').click();
      await finder.getByRole('radio', { name: /Little Shop/ }).waitFor(); assert.equal(await finder.getByRole('radio', { name: /Little Shop/ }).getAttribute('aria-checked'), 'true');
      const chosen = await page.evaluate(() => window.TripLog.features.itinerary.placeSearch.lookUpPlaces('https://maps.app.goo.gl/AbCdEf123', new AbortController()).then(rows => [rows[0].lat, rows[0].lon, rows[0].source])); assert.deepEqual(chosen, [35.7001, 139.7902, 'coordinate-text']);
      assert.deepEqual(errors, []); await context.close();
    }));
    console.log('PASS place lookup: one question for the trip, both maps drawn, kept on the device, plan untouched, shared link by hand');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
