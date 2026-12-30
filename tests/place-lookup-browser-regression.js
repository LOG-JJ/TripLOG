// A plan with names only still becomes a map: found by itself when a map
// opens, kept on this device, never written into the plan, and a way to set the
// place by hand (or by a shared link) when nobody knows it.
const assert = require('node:assert/strict');
const path = require('node:path');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { launchBrowser, seedTrip, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');
const spot = (lat, lon, tags) => ({ type: 'node', lat, lon, tags });
const elements = [
  spot(35.7125, 139.7934, { name: '下町天丼 秋光', 'name:en': 'akimitsu', amenity: 'restaurant' }), spot(35.7117, 139.7980, { name: 'ドン・キホーテ', shop: 'variety_store' }),
  spot(35.7114, 139.7981, { name: '浅草駅', 'name:en': 'Asakusa', railway: 'station' }), spot(35.6677, 139.7065, { name: 'Kiddy Land', shop: 'toys' }),
];
const day = (date, names) => names.map((place, i) => ({ id: `${date}-${i}`, date, time: `1${i}:00`, place, location: place, theme: 'sightseeing', createdAt: i }));
const seed = { id: 'lookup-fixture', tripName: '도쿄', travelMode: 'overseas', city: '도쿄', country: '일본', countryCode: 'JP', startDate: '2026-10-23', endDate: '2026-10-25', entries: [], companions: [], packingList: [],
  itineraryItems: [...day('2026-10-23', ['키디랜드']), ...day('2026-10-24', ['센소지', 'Akimitsu Tempura Bar', '돈키호테 아사쿠사점']), ...day('2026-10-25', ['없는 가게 이름'])] };

async function pinFlow(browser, origin, width) {
  const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 844 } });
  context.setDefaultTimeout(9000);
  const name = '도쿄도청 전망대', query = name + ' 일본', date = seed.startDate;
  const original = { id: 'stop', theme: 'sightseeing', place: name, date, time: '16:00', memo: '예약 확인', createdAt: 1,
    location: query, mapQuery: query, coordinateSource: 'google-query-preview' };
  await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000092', email: 'pin@example.test' },
    expiry: Math.floor(Date.now() / 1000) + 3600, seed: { ...seed, id: 'pin-test', itineraryItems: [original] } });
  const shared = 'https://maps.app.goo.gl/MockTower';
  let release, offlineMap = true;
  const pending = new Promise(resolve => { release = resolve; });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'tiles.openfreemap.org') {
      const headers = { 'Access-Control-Allow-Origin': '*' };
      if (url.pathname === '/planet') return offlineMap ? route.abort() : route.fulfill({ headers, json: {
        tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/tiles/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14,
      } });
      return route.fulfill({ status: 204, headers });
    }
    if (url.hostname === 'nominatim.openstreetmap.org') {
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: url.searchParams.get('q') === 'North Tower'
        ? [{ place_id: 'north', name: 'North Tower', display_name: 'North Tower, Tokyo', type: 'building', lat: '35.691', lon: '139.692' }] : [] });
    }
    if (url.hostname === 'www.google.com') return route.fulfill({ contentType: 'text/html', body: '<body style="background:#f3f6fa">Google Maps</body>' });
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/places') return route.fulfill({ json: { elements: [] } });
    if (url.pathname === '/api/map-link') {
      if (route.request().postDataJSON().url === shared) await pending;
      return route.fulfill({ json: { url: 'https://www.google.com/maps/place/Tower/@35.60,139.60,17z/data=!3d35.6897!4d139.6916' } });
    }
    return route.continue();
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.stack));
  const editor = page.locator('#itineraryEditor[open]'), finder = page.locator('#itineraryFinder[open]'), pin = page.locator('#itineraryPin[open]');
  const input = pin.locator('#itineraryPinLink'), use = pin.locator('[data-act=use]');
  const toLink = () => pin.getByRole('tab', { name: '링크 등록' }).click();
  const canvas = pin.locator('[data-picker-map] canvas.maplibregl-canvas');
  const capture = async (dialog, stage) => {
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), stage + ' overflow at ' + width);
    await page.screenshot({ path: path.join(artifactDirectory('pin-registration'), stage + '-' + width + '.png') });
  };
  try {
    await page.goto(origin + '/Travel?page=itinerary'); await waitForApp(page);
    await page.evaluate(() => startItineraryEdit(findItineraryItem('stop')));
    await editor.waitFor(); await capture(editor, 'edit');
    await editor.locator('[data-act=register-pin]').click();
    assert(await use.isDisabled());
    await pin.getByRole('button', { name: '다시 시도' }).waitFor();
    offlineMap = false;
    await pin.getByRole('button', { name: '다시 시도' }).click();
    await pin.locator('[data-act=pick-reset]').waitFor();
    assert(await use.isDisabled(), 'the trip centre alone must not become a pin');
    await capture(pin, 'unconfirmed');
    if (width < 768) await canvas.tap({ position: { x: 80, y: 90 } });
    else await canvas.click({ position: { x: 80, y: 90 } });
    await pin.getByText('위치 선택됨').waitFor();
    assert(await use.isEnabled());
    await pin.locator('[data-act=pick-reset]').click();
    assert(await use.isDisabled());
    await toLink();
    await capture(pin, 'empty');
    await input.fill('https://www.google.com/maps/place/Tower/@35.60,139.60,17z');
    await pin.getByText(/좌표를 찾지 못했어요/).waitFor();
    assert(await use.isDisabled()); await capture(pin, 'error');
    const request = page.waitForRequest(req => req.url().endsWith('/api/map-link'));
    await input.fill(shared); await request;
    await capture(pin, 'loading');
    await input.fill('https://www.google.com/maps/search/?api=1&query=Tower');
    release(); await pin.getByText(/좌표를 찾지 못했어요/).waitFor();
    assert(await use.isDisabled(), 'a slow previous pin cannot replace a search-only link');
    await pin.locator('[data-act=close]').click();
    await editor.locator('[data-act=find]').click();
    await finder.getByText(/좌표 미확정/).waitFor();
    assert.equal(await finder.locator('[data-act=choose]').count(), 0);
    await capture(finder, 'current');
    await finder.locator('[data-act=register-pin]').click();
    await toLink();
    await page.evaluate(url => Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => url } }), shared);
    await pin.locator('[data-act=paste]').click();
    await pin.getByText('위치 확인됨').waitFor();
    assert.equal(new URL(await pin.locator('iframe').getAttribute('src')).searchParams.get('q'), '35.6897,139.6916');
    assert(await use.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), 'pin action stays visible');
    await capture(pin, 'success');
    await use.click();
    await finder.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => findItineraryItem('stop').coordinateSource), 'google-query-preview');
    await editor.locator('#itinerarySubmitButton').click(); await editor.waitFor({ state: 'hidden' });
    await page.reload(); await waitForApp(page);
    assert.deepEqual(await page.evaluate(() => {
      const item = findItineraryItem('stop'), { routes, workspace } = TripLog.features.glance;
      const point = routes.routesOf(workspace.describe()).days[0].marks[0].at;
      return [item.place, item.date, item.time, item.memo, item.coordinateSource, hasMatchingCoordinateSignature(item),
        point.lat, point.lon, Boolean(point.rough), buildGoogleMapsRouteStopQuery(item)];
    }), [name, date, '16:00', original.memo, 'coordinate-text', true, 35.6897, 139.6916, false, '35.6897,139.6916']);
    await page.evaluate(() => startItineraryEdit(findItineraryItem('stop')));
    await editor.locator('[data-act=register-pin]').click();
    await toLink();
    await input.fill('https://www.google.com/maps/search/8Q98GQ29%2BCX5');
    await pin.getByText('위치 확인됨').waitFor();
    await input.fill('https://example.org/maps/?q=37.5,126.77');
    assert(await use.isDisabled(), 'editing a resolved link immediately invalidates the previous pin');
    await pin.getByText(/좌표를 찾지 못했어요/).waitFor();
    await pin.locator('[data-act=close]').click();
    assert.equal(await page.evaluate(() => itineraryDraft.candidate.lat), 35.6897, 'cancelling preserves the draft');
    await editor.locator('[data-act=register-pin]').click();
    await pin.locator('[data-act=pick-reset]').waitFor();
    const search = pin.locator('#pinSearch');
    await search.fill('North Tower'); await search.press('Enter');
    await pin.locator('[data-act=pick-result]').first().click();
    const status = pin.locator('[data-pin-selection]');
    assert.match(await status.innerText(), /35\.691000, 139\.692000/);
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + 85, box.y + 110); await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + 150, { steps: 10 }); await page.mouse.up();
    await pin.getByText('위치 선택됨').waitFor();
    const picked = await status.innerText();
    assert(!picked.includes('35.691000, 139.692000'), 'drag chooses a new centre');
    await capture(pin, 'map-pick');
    await toLink(); assert(await use.isDisabled());
    await pin.getByRole('tab', { name: '지도에서 지정' }).click();
    await pin.getByText('위치 선택됨').waitFor();
    assert.equal(await status.innerText(), picked, 'map selection survives switching tabs');
    await use.click(); await pin.waitFor({ state: 'hidden' });
    const draftPoint = await page.evaluate(() => [itineraryDraft.candidate.lat, itineraryDraft.candidate.lon]);
    assert(picked.includes(draftPoint.map(v => v.toFixed(6)).join(', ')));
    assert.equal(await page.evaluate(() => findItineraryItem('stop').lat), 35.6897);
    await editor.locator('#itinerarySubmitButton').click(); await editor.waitFor({ state: 'hidden' });
    await page.reload(); await waitForApp(page);
    assert.deepEqual(await page.evaluate(() => {
      const item = findItineraryItem('stop');
      return [item.place, item.date, item.time, item.memo, item.lat, item.lon, item.coordinateSource, hasMatchingCoordinateSignature(item)];
    }), [name, date, '16:00', original.memo, ...draftPoint, 'coordinate-text', true]);
    assert.deepEqual(errors, []);
  } finally { release(); await context.close(); }
}

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser({ args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const width of [320, 390, 1440]) await pinFlow(browser, origin, width);
    console.log('PASS pin registration: both entries, preview guard, loading, stale response, paste, draft and saved route at 320, 390 and 1440px');
    await Promise.all([390, 1440].map(async width => {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' }), asked = [], errors = [];
      context.setDefaultTimeout(15000);
      let codeRedirects = 0;
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000098', email: 'lookup@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed, marker: 'lookup-seed' });
      await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === origin && url.pathname === '/api/places') {
          const input = request.postDataJSON(); asked.push(input);
          if (input.names[0].startsWith('Aurum')) {
            if (input.names.length === 3) await new Promise(resolve => setTimeout(resolve, 1400));
            return route.fulfill({ json: { elements: input.names.map(name => spot(35.67, 139.77 + Number(name.slice(-2)) * .003, { name, shop: 'toys' })) } });
          }
          if (input.names.includes('신토신육교')) return route.fulfill({ json: { elements: [
            spot(35.892629, 139.632118, { name: '新都心', 'name:en': 'Shintoshin', place: 'quarter' }),
            spot(35.693131, 139.696995, { name: '新都心歩道橋下', 'name:en': 'Shintoshin Footbridge', junction: 'yes' }),
            spot(35.693274, 139.697117, { name: '新都心歩道橋', 'name:en': 'Shintoshin pedestrian overpass', bridge: 'yes', highway: 'pedestrian' }),
            spot(35.710872, 139.774957, { name: 'Miura Misakiko', amenity: 'restaurant' }),
            spot(35.454001, 139.638898, { name: 'Yokohama World Porters', building: 'retail' }),
          ] } });
          if (input.names.includes('롯폰기 우나세')) return route.fulfill({ json: { elements: [
            spot(35.6628, 139.7314, { name: '六本木', 'name:en': 'Roppongi', railway: 'station' }),
            spot(35.97, 139.45, { name: 'Unase', amenity: 'restaurant' }),
          ] } });
          return route.fulfill({ json: { elements } });
        }
        if (url.origin === origin && url.pathname === '/api/map-link' && request.postDataJSON().url.endsWith('/MockPin')) {
          codeRedirects++;
          await new Promise(resolve => setTimeout(resolve, 200));
          return route.fulfill({ json: { url: 'https://www.google.com/maps/search/GQ29%2BCX5+' + encodeURIComponent('부천시 경기도') + '?entry=tts' } });
        }
        if (url.hostname === 'nominatim.openstreetmap.org' && url.searchParams.has('namedetails')) {
          const name = url.searchParams.get('q');
          assert(!url.searchParams.has('countrycodes'));
          const city = { name, addresstype: 'town', lat: '37.50', lon: '126.77' };
          return route.fulfill({ json: name === 'Testville' ? [city] : [city, { ...city, lat: '38.50' }] });
        }
        if (url.origin === origin && url.pathname === '/api/map-link' && request.postDataJSON().url.endsWith('/MockBranch')) {
          return route.fulfill({ json: { url: 'https://www.google.com/maps/place/우나기+나루세/@35.6616997,139.7328047,17z/data=!8m2!3d35.6616997!4d139.735385' } });
        }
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

      /* What an earlier version found, possibly wrong, is looked up again. */
      await page.evaluate(() => { const rows = JSON.parse(localStorage.getItem('triplog.routePlaces.v6')).map(([key, row]) => [key, typeof row === 'object' ? [35, 139, 0] : row]); localStorage.removeItem('triplog.routePlaces.v6'); localStorage.setItem('triplog.routePlaces.v5', JSON.stringify(rows)); });
      await page.reload(); await waitForApp(page); await page.evaluate(() => window.TripLog.features.itinerary.summary.setMode('edit')); await pickDay('2026-10-24'); await page.waitForFunction(() => localStorage.getItem('triplog.routePlaces.v6')); await page.waitForFunction(() => { const { routes, workspace } = window.TripLog.features.glance; return !routes.looking() && routes.missing(workspace.describe()) === 1; });
      const again = await page.evaluate(() => [localStorage.getItem('triplog.routePlaces.v5'), localStorage.getItem('triplog.routePlaces.v6')]); assert.equal(again[0], null); assert(!again[1].includes('"lat":35,"lon":139,'), 'old answers are not carried over'); assert.equal(asked.length, 2);

      /* What nobody knows is set by hand, here with a shared short link. */
      await page.evaluate(() => { window.TripLog.features.itinerary.summary.setMode('edit'); }); await pickDay('2026-10-25');
      if (width > 768) await page.locator('#itineraryEditView [data-act=place-find]').click(); else await page.evaluate(() => window.TripLog.features.glance.routes.findNow(window.TripLog.features.glance.workspace.describe(), 2));
      const finder = page.locator('#itineraryFinder[open]'); await finder.waitFor(); await finder.locator('#itineraryPlaceInput').fill('https://maps.app.goo.gl/AbCdEf123'); await finder.locator('#placeSearchButton').click();
      await finder.getByRole('radio', { name: /Little Shop/ }).waitFor(); assert.equal(await finder.getByRole('radio', { name: /Little Shop/ }).getAttribute('aria-checked'), 'true');
      const chosen = await page.evaluate(() => window.TripLog.features.itinerary.placeSearch.lookUpPlaces('https://maps.app.goo.gl/AbCdEf123', new AbortController()).then(rows => [rows[0].lat, rows[0].lon, rows[0].source])); assert.deepEqual(chosen, [35.7001, 139.7902, 'coordinate-text']);
      await finder.locator('[data-act=choose]').click();
      await page.locator('#itineraryEditor[open] #itinerarySubmitButton').waitFor();
      assert.equal(await plan(), before, 'choosing a replacement must not edit the saved item before submit');
      await page.evaluate(() => new Promise(resolve => {
        document.getElementById('itineraryEditor').addEventListener('close', () => resolve(), { once: true });
        TripLog.features.itinerary.editor.close();
      }));
      assert.equal(await plan(), before, 'cancel leaves the saved item untouched');
      await page.evaluate(() => TripLog.features.glance.routes.findNow(TripLog.features.glance.workspace.describe(), 2));
      await finder.locator('#itineraryPlaceInput').fill('https://maps.app.goo.gl/AbCdEf123');
      await finder.locator('#placeSearchButton').click();
      await finder.getByRole('radio', { name: /Little Shop/ }).waitFor();
      await finder.locator('[data-act=choose]').click();
      await page.locator('#itinerarySubmitButton').click();
      await page.waitForFunction(() => !document.querySelector('#itineraryEditor[open]'));
      const changed = () => page.evaluate(() => {
        const item = findItineraryItem('2026-10-25-0');
        return [item.place, item.lat, item.lon, item.date, item.time, item.coordinateSource, hasMatchingCoordinateSignature(item)];
      });
      const expected = ['Little Shop', 35.7001, 139.7902, '2026-10-25', '10:00', 'coordinate-text', true];
      assert.deepEqual(await changed(), expected);
      await page.reload(); await waitForApp(page); await pickDay('2026-10-25');
      assert.deepEqual(await changed(), expected, 'place, coordinates and signature survive reload');
      assert.equal(await lost(2), 0, 'the saved pin replaces the miss');
      // Same name and address as the saved item, but a different pin.
      await page.evaluate(() => {
        const { editor, form } = TripLog.features.itinerary;
        editor.open(form.draftOfItem(findItineraryItem('2026-10-25-0')), {
          find: true, query: 'https://www.google.com/maps/place/Little+Shop/@35.7,139.79,17z/data=!8m2!3d35.7005!4d139.7906',
        });
      });
      await finder.getByRole('radio', { name: /Little Shop/ }).nth(1).waitFor();
      await finder.locator('[data-act=choose]').click();
      await page.locator('#itinerarySubmitButton').click();
      await page.waitForFunction(() => !document.querySelector('#itineraryEditor[open]'));
      assert.deepEqual(await changed(), ['Little Shop', 35.7005, 139.7906, ...expected.slice(3)]);
      const check = await page.evaluate(async () => {
        const service = TripLog.services.maps.placeFinder, points = {};
        await service.find([{ key: 'a', name: '롯폰기 우나세', group: 'a' }], { onFound: (key, point) => { points[key] = point; } });
        await service.find([{ key: 'repeat', name: '롯폰기 우나세', group: 'a' }, { key: 'b', name: '우나기 나루세', link: 'https://maps.app.goo.gl/MockBranch', group: 'b' }], {
          onFound: (key, point) => { points[key] = point; },
        });
        const [item] = await TripLog.features.itinerary.placeSearch.lookUpPlaces('https://maps.app.goo.gl/MockBranch', new AbortController());
        const link = new URL(buildPlaceMapUrl(item)).searchParams.get('query');
        return { points, link, preview: buildGoogleMapPreviewQuery(item) };
      });
      assert.equal(check.points.a.rough, true); assert.equal(check.points.a.confirmed, false);
      assert.equal(check.points.a.lon, 139.7314);
      assert.equal(check.points.repeat.lon, 139.735385, 'a unique explicit pin within the independently matched district helps identify a repeated stop');
      assert.equal(check.points.repeat.confirmed, false, 'a shortened label is not a verified navigation point');
      assert.equal(check.points.b.confirmed, true); assert.equal(check.points.b.lon, 139.735385);
      assert.equal(check.link, '35.6616997,139.735385'); assert.equal(check.preview, check.link);
      const repeat = await page.evaluate(() => {
        const original = state.itineraryItems;
        try {
          const source = { id: 'known', place: 'Garden', location: '21 Market Street', coordinateSource: 'coordinate-text', lat: 35.69, lon: 139.72 };
          state.itineraryItems = [...original, source];
          const stop = { id: 'later', place: source.place, location: source.location };
          const same = getBestRouteCoordinates(stop);
          const different = getBestRouteCoordinates({ ...stop, location: '22 Market Street' });
          state.itineraryItems.push({ ...source, id: 'conflict', lon: 139.76 });
          return [same?.lon, different, getBestRouteCoordinates(stop)];
        } finally { state.itineraryItems = original; }
      });
      assert.deepEqual(repeat, [139.72, null, null], 'reuse explicit pins only for a unique address match');
      const facilities = await page.evaluate(async () => {
        const result = {};
        await TripLog.services.maps.placeFinder.find(['신토신육교', '미우라 미사키코 요코하마 월드 포터'].map((name, key) => ({ key, name, group: String(key) })),
          { onFound: (key, value) => { result[key] = value; } });
        return result;
      });
      assert.equal(facilities[0].lat, 35.693274);
      assert(facilities[0].confirmed && !facilities[0].rough);
      assert.equal(facilities[1].lon, 139.638898);
      assert(facilities[1].rough && !facilities[1].confirmed);
      const progressive = await page.evaluate(async () => {
        const service = TripLog.services.maps.placeFinder, seen = new Map(), start = performance.now();
        const places = Array.from({ length: 23 }, (_, index) => ({ key: index, name: 'Aurum' + String(index).padStart(2, '0'), group: index < 6 ? 'today' : 'later' }));
        places.push({ key: 23, name: places[0].name, group: 'later' });
        await service.find(places, { onFound(key, at) {
          if (at && !seen.has(key)) seen.set(key, { preview: at.preview, ms: Math.round(performance.now() - start) });
        } });
        return { first: seen.get(0), last: seen.get(22), count: seen.size };
      });
      assert.equal(progressive.count, 24);
      assert.equal(asked.flatMap(row => row.names).filter(name => name === 'Aurum00').length, 1, 'a repeated name is only requested in one batch');
      assert(progressive.first.preview && progressive.first.ms < progressive.last.ms, 'first batch is visible before the slow batch');
      // Isolated Google JS client. No account, API call or key is used.
      const google = await page.evaluate(async () => {
        let request;
        window.TripLogGoogleMapsApiKey = 'test-only';
        window.google = { maps: { importLibrary: async () => ({ Place: { searchByText: async options => {
          request = options;
          const cafe = (id, country, address) => ({
            id, displayName: 'Morning Café', formattedAddress: address, location: { lat: () => id === 'selected' ? 35.67 : 35.01, lng: () => id === 'selected' ? 139.76 : 135.77 },
            addressComponents: [{ types: ['country'], shortText: country }],
          });
          return { places: [cafe('foreign', 'KR', '서울'), cafe('other', 'JP', '교토'), cafe('selected', 'JP', '도쿄')] };
        } } }) } };
        await TripLog.features.itinerary.placeSearch.lookUpPlaces('센소지', new AbortController());
        if (request) throw new Error('standard searches must not use paid APIs even with a key');
        const items = await TripLog.features.itinerary.placeSearch.lookUpPlaces('Morning Café', new AbortController(), { allowGoogle: true });
        const chosen = { ...items[0], googlePlaceId: items[0].placeId, coordinateSource: 'google-places' };
        chosen.coordinateSignature = buildItemCoordinateSignature(chosen);
        const directions = TripLog.features.travelCompanion.model.directions(chosen, state);
        return [items.map(item => item.placeId), request.region, request.locationBias.radius, new URL(directions).searchParams.get('destination_place_id')];
      });
      assert.deepEqual(google, [['selected', 'other'], 'JP', 40000, 'selected']);
      // Immediately submit a manually named shared pin, before the debounce
      // or the redirect completes. The open trip is in a different country.
      await page.evaluate(() => {
        const { editor, form } = TripLog.features.itinerary;
        editor.open(form.draftOfItem(findItineraryItem('2026-10-25-0')), { find: true });
      });
      await finder.locator('[data-act=manual]').click();
      await page.fill('#itineraryManualName', '공원 입구');
      await page.fill('#itineraryLocationInput', 'https://maps.app.goo.gl/MockPin');
      await page.click('#itineraryManual [data-act=use]');
      await page.waitForFunction(() => !document.querySelector('#itineraryManual[open]'));
      await page.click('#itinerarySubmitButton');
      await page.waitForFunction(() => !document.querySelector('#itineraryEditor[open]'));
      await page.reload(); await waitForApp(page);
      assert.deepEqual(await changed(), ['공원 입구', 37.5010125, 126.769984375, ...expected.slice(3)]);
      const pins = await page.evaluate(async () => {
        const lookup = q => TripLog.features.itinerary.placeSearch.lookUpPlaces(q, new AbortController());
        const link = 'https://maps.app.goo.gl/MockPin', [candidate] = await lookup(link);
        let result;
        await TripLog.services.maps.placeFinder.find([{ name: '공원 입구', key: 'pin', link }], { onFound: (_, pin) => { result = pin; } });
        const stop = findItineraryItem('2026-10-25-0');
        return [candidate.lon, result.confirmed, result.lat, buildGoogleMapsRouteStopQuery(stop),
          (await lookup('GQ29+CX5 Testville'))[0]?.lon, (await lookup('GQ29+CX5 Ambiguous')).length,
          (await lookup('GQ29+CX5')).length];
      });
      assert.deepEqual(pins, [126.769984375, true, 37.5010125, '37.5010125,126.7699844', 126.769984375, 0, 0]);
      assert.equal(codeRedirects, 2, 'one redirect per page, shared by search and route');
      await page.evaluate(() => {
        const { editor, form } = TripLog.features.itinerary;
        editor.open(form.draftOfItem(findItineraryItem('2026-10-25-0')), { find: true, query: 'V75V+9Q9 Paris, France' });
      });
      await finder.getByRole('radio', { name: /V75V/ }).waitFor();
      await finder.locator('[data-act=choose]').click();
      await page.click('#itinerarySubmitButton');
      await page.waitForFunction(() => !document.querySelector('#itineraryEditor[open]'));
      assert.deepEqual(await changed(), ['공원 입구', 48.8584125, 2.294484375, ...expected.slice(3)]);
      assert.deepEqual(errors, []); await context.close();
    }));
    console.log('PASS place lookup: one question for the trip, both maps drawn, kept on the device, plan untouched, shared link by hand');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
