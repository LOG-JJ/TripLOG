// Distances: nothing is sent before the traveler agrees, the servers are asked
// once for each leg, and the numbers agree on every screen that shows them.
const assert = require('node:assert/strict');
const { launchBrowser, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { createTripHeaderPreview } = require('../scripts/preview-trip-header');
const Model = require('../src/app/services/maps/distance-model');
const base = require('./fixtures/app-redesign')[0], output = artifactDirectory('trip-distance');
const PLACES = { airport: [35.772, 140.3929], checkin: [35.7372, 139.7281], izakaya: [35.7335, 139.7287], shrine: [35.6764, 139.6993], lunch: [35.6702, 139.7027], omotesando: [35.6653, 139.7123], sky: [35.6585, 139.7022], bar: [35.6938, 139.7034], return: [35.7372, 139.7281], ueno: [35.7098, 139.7745] };
const trip = structuredClone(base);
trip.itineraryItems = trip.itineraryItems.map(item => ({ ...item, ...(PLACES[item.id] ? { lat: PLACES[item.id][0], lon: PLACES[item.id][1], coordinateSource: 'coordinate-text' } : {}) }));
trip.itineraryItems.push({ id: 'secret', date: '2026-11-05', time: '10:00', place: '아무도 모르는 곳', theme: 'food', createdAt: 60, memo: '비밀 메모' });
trip.travelCompanion.reservations.push({ id: 'air', type: 'transport', transportKind: 'flight', title: '항공', from: 'ICN', to: 'NRT', date: '2026-11-02', time: '10:30', returnDate: '2026-11-06', returnTime: '19:40', people: [] });

function world(context, origin) {
  const calls = { foot: [], car: [], transit: [], other: [] }, mode = { down: false, slow: 0 };
  const bend = (a, b) => [a, { lat: (a.lat + b.lat) / 2 + .004, lon: (a.lon + b.lon) / 2 }, b];
  return context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()); if (url.origin === origin) return route.continue();
    const json = body => route.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    const known = ['routing.openstreetmap.de', 'api.transitous.org'].includes(url.hostname);
    if (known && mode.slow) await new Promise(resolve => setTimeout(resolve, mode.slow));
    if (known && mode.down) return route.abort();
    if (url.hostname === 'routing.openstreetmap.de') {
      calls[url.pathname.includes('foot') ? 'foot' : 'car'].push(url.href);
      const stops = url.pathname.split('/').at(-1).split(';').map(row => { const [lon, lat] = row.split(',').map(Number); return { lat, lon }; });
      return json({ code: 'Ok', waypoints: stops.map(() => ({ distance: 2 })), routes: [{ legs: stops.slice(1).map((to, i) => ({ distance: Model.lengthOf(bend(stops[i], to)) * 1000, steps: [{ geometry: Model.encode(bend(stops[i], to), 6) }] })) }] });
    }
    if (url.hostname === 'api.transitous.org') {
      calls.transit.push(url.href);
      const [a, b] = ['fromPlace', 'toPlace'].map(key => { const [lat, lon] = url.searchParams.get(key).split(',').map(Number); return { lat, lon }; });
      return json({ itineraries: [{ duration: 1200, legs: [{ mode: 'WALK', distance: 300, legGeometry: { points: Model.encode([a, a], 6), precision: 6 } }, { mode: 'SUBWAY', routeShortName: 'G', from: { name: 'A', ...a }, to: { name: 'B', ...b }, legGeometry: { points: Model.encode(bend(a, b), 6), precision: 6 } }] }] });
    }
    calls.other.push(`${url.href} ${request.postData() || ''}`); return route.abort();
  }).then(() => ({ calls, mode }));
}

async function main() {
  const { server, origin } = await startServer(() => createTripHeaderPreview({ fixtures: [trip], now: '2026-11-03T14:10:00+09:00', displayName: '서윤' })), browser = await launchBrowser(), errors = [];
  const open = async (width, height = 900) => {
    const context = await browser.newContext({ serviceWorkers: 'block', bypassCSP: true, reducedMotion: 'reduce', viewport: { width, height }, timezoneId: 'Asia/Tokyo', hasTouch: width < 768 }), net = await world(context, origin);
    const page = await context.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', error => errors.push(error.stack));
    await page.goto(`${origin}/Travel?page=itinerary&trip=${trip.id}`); await waitForApp(page);
    return { page, context, view: page.locator('#itinerarySummaryView'), ...net };
  };
  const summary = async page => { await page.locator('#itineraryEditView [data-act=summary]').first().click(); await page.locator('#itinerarySummaryView [role=tab][data-value=route]').click(); await page.locator('#itinerarySummaryView [data-gl=dist]').first().waitFor(); };
  const shot = (page, name) => page.screenshot({ path: `${output}/${name}.png`, fullPage: true, animations: 'disabled' });
  const fits = async (page, name) => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} is wider than the screen`);
  // The position is filled in by the sync layer whenever it gets to it.
  const plan = page => page.evaluate(() => [state.itineraryItems.map(({ _syncPosition, ...item }) => item), JSON.parse(JSON.stringify(state.travelCompanion))]);
  const asked = calls => calls.foot.length + calls.car.length + calls.transit.length;
  const settled = page => page.waitForFunction(() => { const { distance, workspace, routes } = window.TripLog.features.glance; return !routes.looking() && distance.status(distance.of(workspace.describe())) === 'ready'; }, null, { timeout: 45000 });
  try {
    const widths = (process.env.TRIPLOG_WIDTHS || '390,320,834,1440').split(',').map(Number);
    await Promise.all(widths.map(async width => {
      const { page, view, calls, mode, context } = await open(width), before = await plan(page), desk = width >= 1100;
      await summary(page); await page.waitForTimeout(400);
      assert.equal(asked(calls), 0, 'positions stay here until the traveler agrees');
      await view.locator('[data-gl=dist][data-date=all]').first().click(); await view.locator('[data-gl=dist-start]').waitFor(); await fits(page, 'start'); await shot(page, `${width}-start`);
      assert.equal(asked(calls), 0);
      if (width === 390) {
        // Stopping takes the agreement back; a dead service says so and retries.
        mode.slow = 900; await view.locator('[data-gl=dist-start]').click(); await view.locator('[data-gl=dist-stop]').waitFor(); await shot(page, '390-loading');
        await view.locator('[data-gl=dist-stop]').click(); await view.locator('[data-gl=dist-start]').waitFor(); const quiet = asked(calls); await page.waitForTimeout(1500); assert(asked(calls) - quiet <= 2, 'a stopped search stays stopped');
        mode.slow = 0; mode.down = true; await page.evaluate(() => localStorage.removeItem('triplog.legDistances.v1')); await page.reload(); await waitForApp(page); await view.locator('[role=tab][data-value=route]').click(); await view.locator('[data-gl=dist]').first().click();
        await view.locator('[data-gl=dist-start]').click(); await view.getByText('거리를 계산하지 못했어요').waitFor({ timeout: 30000 }); await shot(page, '390-error'); mode.down = false;
      }
      await view.locator('[data-gl=dist-start]').click(); await settled(page); await view.getByText('위치를 몰라 뺀 곳').first().waitFor(); await fits(page, 'whole trip'); await shot(page, `${width}-all`);
      const urls = [...calls.foot, ...calls.car, ...calls.transit].map(decodeURIComponent);
      for (const url of urls) { assert(!/\d\.\d{5}/.test(url), 'positions are rounded'); assert(!/호텔|메이지|비밀|서윤/.test(url)); }
      const sum = await page.evaluate(() => { const { distance, workspace } = window.TripLog.features.glance, got = distance.of(workspace.describe()); return { km: got.km, days: got.days.map(day => day.km), modes: got.days.map(day => day.legs.map(leg => leg.mode)), flights: got.flights.map(row => [row.from.code, row.to.code, Math.round(row.km)]), missing: got.missing.map(row => row.name) }; });
      assert(Math.abs(sum.km - sum.days.reduce((a, b) => a + b, 0)) < 1e-6); assert(sum.km > 80, 'the airport is far away'); assert.deepEqual(sum.flights, [['ICN', 'NRT', 2516]]); assert(sum.missing.includes('아무도 모르는 곳'));
      assert.equal(sum.modes[0][0], 'transit', 'a ride between two places joins them');
      assert((await view.innerText()).includes('2,516'));

      // One day, reached from its row, agrees with the total and with the plan.
      await view.locator('[data-gl=dist][data-date="2026-11-03"]').last().click(); await view.getByText('11.3 화').waitFor(); await fits(page, 'one day'); await shot(page, `${width}-day`);
      const day = sum.days[1].toFixed(1); assert((await view.innerText()).replace(/\s/g, '').includes(`${day}km`));
      await view.locator('[data-gl=dist-back]').click(); await view.locator('[data-gl=dist-back]').click();
      await view.locator('.gl-route-card').first().waitFor(); assert.equal(await view.locator('.gl-dist').count(), 0); await fits(page, 'routes'); await shot(page, `${width}-route`);
      assert((await view.locator('.gl-route-card[data-date="2026-11-03"]').innerText()).replace(/\s/g, '').includes(`${day}km`));

      // The plan shows the same day, leads to its page and back.
      await page.evaluate(() => window.TripLog.features.itinerary.summary.setMode('edit')); const edit = page.locator('#itineraryEditView'); await edit.locator('[data-leaf="2026-11-03"]').click();
      const link = edit.locator('[data-act=distance]'); await link.waitFor(); assert((await link.innerText()).replace(/\s/g, '').includes(`${day}km`)); assert(await edit.locator('[data-transit-open]', { hasText: 'km' }).count() >= 4, 'each leg has its distance'); await fits(page, 'plan'); await shot(page, `${width}-plan`);
      const count = asked(calls); await link.click(); await view.getByText('11.3 화').waitFor(); await view.locator('[data-gl=dist-back]').click(); await edit.locator('[data-act=distance]').waitFor();
      assert.deepEqual(await plan(page), before, 'looking never changes the trip');

      if (width === 390) {
        // Kept on the device: a reload asks for nothing, a moved stop only for its own legs.
        await page.reload(); await waitForApp(page); await settled(page); await page.waitForTimeout(500); assert.equal(asked(calls), count);
        await page.evaluate(() => { state.itineraryItems = state.itineraryItems.map(item => item.id === 'lunch' ? { ...item, lat: 35.6712, lon: 139.7047 } : item); window.TripLog.features.itinerary.dayView.draw(); });
        await page.waitForFunction(() => { const { distance, workspace } = window.TripLog.features.glance; return distance.of(workspace.describe()).pending === 0; }); assert(asked(calls) > count && asked(calls) <= count + 2, `only the changed legs are asked for: ${asked(calls) - count}`);
        // A place without a position is pinned in the usual editor.
        await summary(page); await view.locator('[data-gl=dist]').first().click(); await view.locator('[data-gl=dist-pin]').last().click(); await page.waitForFunction(() => window.TripLog.features.itinerary.editor.isOpen());
      }
      if (desk) { await summary(page); await view.locator('[data-gl=dist][data-date=all]').first().click(); assert(await view.locator('.gl-map').count(), 'the map stays beside the numbers'); }
      await context.close();
    }));
    assert.deepEqual(errors, []);
    console.log('PASS trip distance: agreement, rounding, stop, failure, totals, days, cache, pins and 320-1440px.');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
