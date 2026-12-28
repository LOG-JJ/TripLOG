// The way between two stops on a map: Naver inside Korea, Google elsewhere,
// lookups that never rewrite the plan, and a draft that survives the map app.
const assert = require('node:assert/strict');
const { launchBrowser, seedTrip, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');
const places = {
  '우도': { name: '우도', lat: '33.5072572', lon: '126.9550015', display_name: '우도, 우도면, 제주시, 제주특별자치도, 대한민국', address: { country_code: 'kr', state: '제주특별자치도' }, namedetails: { name: '우도' } },
  '성산일출봉': { name: '성산일출봉', lat: '33.4588891', lon: '126.9408178', display_name: '성산일출봉, 성산읍, 서귀포시, 제주특별자치도, 대한민국', address: { country_code: 'kr', state: '제주특별자치도' }, namedetails: { name: '성산일출봉' } },
};
const seed = { id: 'route-fixture', tripName: '제주 여행', travelMode: 'domestic', city: '제주', country: '대한민국', countryCode: 'KR', startDate: '2026-09-25', endDate: '2026-09-25', entries: [], companions: [], packingList: [], itineraryItems: [
  { id: 'udo', date: '2026-09-25', place: '우도', theme: 'sightseeing', createdAt: 1, coordinateSource: 'google-query-preview', mapQuery: '우도 제주 대한민국', lat: 37.5, lon: 127 },
  { id: 'peak', date: '2026-09-25', place: '성산일출봉', theme: 'sightseeing', createdAt: 2, mapQuery: '성산일출봉 제주 대한민국' },
] };

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    await Promise.all([390, 1440].map(async width => {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' }), requests = [], errors = [];
      context.setDefaultTimeout(12000);
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000099', email: 'route@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed, marker: 'route-seed' });
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === origin) return route.continue();
        if (['map.naver.com', 'www.google.com'].includes(url.hostname) && route.request().resourceType() === 'document') return route.fulfill({ contentType: 'text/html', body: '<h1>map</h1>' });
        if (url.hostname !== 'nominatim.openstreetmap.org') return route.abort();
        const q = url.searchParams.get('q'), name = Object.keys(places).find(key => q.startsWith(key)); requests.push(Date.now());
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(name ? [places[name]] : []) });
      });
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.stack));
      await page.goto(`${origin}/Travel?page=itinerary`); await waitForApp(page);
      await page.waitForFunction(() => state.itineraryItems.every(item => Number.isFinite(item._syncPosition)));
      const plan = () => page.evaluate(() => JSON.parse(JSON.stringify(state.itineraryItems))), before = await plan(), link = page.locator('#itineraryTransitRoute [data-transit-map]');
      const open = async () => { await page.evaluate(() => TripLog.features.itinerary.transitEditor.open('peak', 'udo')); await page.click('#itineraryTransitDialog [data-act=route]'); await page.locator('#itineraryTransitRoute[open]').waitFor(); };
      const resolved = () => page.waitForFunction(() => document.querySelector('#itineraryTransitRoute [data-transit-map]').href.includes('slat='));
      // The map finds its own places first; only the way between two is counted.
      await page.waitForFunction(() => { const { workspace, routes } = window.TripLog.features.glance; return !routes.looking() && !routes.missing(workspace.describe()); });
      assert.equal(requests.length, 2); assert(requests[1] - requests[0] >= 900, 'the shared rate limit holds');
      requests.length = 0;
      await open(); await resolved();
      const first = new URL(await link.getAttribute('href')); assert.equal(first.hostname, 'map.naver.com'); assert.equal(first.searchParams.get('stext'), '우도'); assert.equal(first.searchParams.get('etext'), '성산일출봉');
      assert(Math.abs(Number(first.searchParams.get('slat')) - 33.5072572) < .01, 'a guessed coordinate is looked up again');
      for (const [mode, type] of [['walking', '3'], ['transit', '1'], ['driving', '0']]) { await page.click(`#itineraryTransitRoute [data-act=mode][data-value=${mode}]`); assert.equal(new URL(await link.getAttribute('href')).searchParams.get('pathType'), type); }
      assert.deepEqual(await plan(), before, 'a lookup never rewrites the plan'); assert.equal(requests.length, 1, 'only the legacy search-only stop needs a fresh lookup, shared by all modes');
      await page.locator('#itineraryTransitRoute [data-act=close]').first().click(); await page.locator('#itineraryTransitDialog [data-in=minutes]').first().fill('23');
      if (width < 768) {
        await page.click('#itineraryTransitDialog [data-act=route]'); await Promise.all([page.waitForURL('https://map.naver.com/**'), link.click()]); await page.goBack(); await waitForApp(page);
        await page.waitForFunction(() => state.itineraryItems.every(item => Number.isFinite(item._syncPosition)));
        await page.locator('#itineraryTransitDialog[open]').waitFor(); assert.equal(await page.locator('#itineraryTransitDialog [data-in=minutes]').first().inputValue(), '23', 'coming back keeps what was typed');
      }
      /* A stop changed elsewhere is never overwritten by an open draft. */
      if (await page.locator('#itineraryTransitRoute[open]').count()) await page.locator('#itineraryTransitRoute [data-act=close]').first().click();
      // Changed and saved in one step, so nothing loading in between can undo the change first.
      const stopped = await page.evaluate(() => { state.itineraryItems = state.itineraryItems.map(item => item.id === 'peak' ? { ...item, duration: 40, transits: [{ trans: 'bus', duration: 40, cost: 0 }] } : item); document.querySelector('#itineraryTransitSave').click(); return document.querySelector('#itineraryTransitDialog').textContent; });
      assert.match(stopped, /다른 곳에서 바뀐 일정/); await page.waitForTimeout(300); assert(await page.locator('#itineraryTransitDialog[open]').count(), 'the draft stays open'); assert.notEqual((await plan()).find(item => item.id === 'peak').duration, 23);
      await page.evaluate(() => { TripLog.ui.sketch.closeAll(); Object.assign(state, { travelMode: 'overseas', country: '일본', countryCode: 'JP', city: '교토' }); render(); });
      await open(); assert.equal(new URL(await link.getAttribute('href')).hostname, 'www.google.com'); assert.equal(await page.locator('#itineraryTransitRoute iframe').count(), 1);
      assert.deepEqual(errors, []); await context.close();
    }));
    console.log('itinerary route browser regression passed');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exit(1); });
