// Isolated Playwright fixtures: creating, editing and sharing trips. Checks what
// is stored and where focus goes; every external request is blocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launchBrowser, blockExternalRequests, startServer, stopServer, seedTrip, waitForApp } = require('./helpers/browser-fixture');
const { showList, openTripMenu } = require('./helpers/trip-library');
const fixtures = require('./fixtures/my-trips');
const fixedDate = new Date('2026-11-03T15:20:00+09:00');

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser(), errors = [];
  async function start(viewport) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport, timezoneId: 'Asia/Seoul', acceptDownloads: true }); context.setDefaultTimeout(12000);
    const user = { id: '00000000-0000-4000-8000-000000000095', email: 'form@example.test', user_metadata: { display_name: '정재' } };
    await seedTrip(context, { origin, user, expiry: Math.floor(fixedDate.getTime() / 1000) + 86400, seed: fixtures[0] });
    await context.addInitScript(({ origin, fixtures }) => {
      if (location.origin !== origin || localStorage.getItem('trip-form-fixture')) return;
      localStorage.setItem('trip-form-fixture', '1');
      localStorage.setItem('domesticTravelExpensePlanner.trips.v2', JSON.stringify(fixtures));
    }, { origin, fixtures });
    await blockExternalRequests(context, origin);
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(fixedDate);
    await page.goto(origin + '/Travel?page=start'); await waitForApp(page);
    await page.waitForFunction(count => window.TripLog.features.home.tripLibrary.trips().length === count, fixtures.length);
    return { page, context };
  }
  const stored = (page, id) => page.evaluate(id => JSON.parse(JSON.stringify(window.TripLog.persistence.stateStorage.getTrips().find(trip => trip.id === id) || null)), id);
  const activeDay = page => page.evaluate(() => document.activeElement.dataset.day);
  const phone = async () => {
    const { page, context } = await start({ width: 390, height: 844 }), form = page.locator('#newTripModal'), next = form.locator('.tf-next');
    const before = await page.evaluate(() => JSON.stringify(window.TripLog.persistence.stateStorage.getTrips()));
    await page.locator('#rdTripCreate').click();
    assert.equal(await next.isDisabled(), true, 'A destination comes first');
    await form.locator('[data-mode="overseas"]').click(); await form.locator('.tp-search input').fill('교토');
    await page.keyboard.press('Enter');
    assert.equal(await form.locator('.tp-place[aria-pressed="true"]').getAttribute('data-code'), 'JP');
    await next.click();
    assert.equal(await page.locator('#newTripNameInput').inputValue(), '교토 여행');
    await page.locator('#newTripNameInput').fill('교토에서 단풍');
    await form.locator('[data-day="2026-11-20"]').click();
    for (const [key, day] of [['ArrowRight', '2026-11-21'], ['ArrowDown', '2026-11-28'], ['ArrowDown', '2026-12-05'], ['ArrowUp', '2026-11-28'], ['ArrowLeft', '2026-11-27'], ['ArrowUp', '2026-11-20']]) { await page.keyboard.press(key); assert.equal(await activeDay(page), day, key); }
    await form.locator('[data-day="2026-11-23"]').click();
    await form.locator('[data-cover="sky"]').focus(); await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.cover), 'mint');
    assert.equal(await page.locator('#newTripCopy').getAttribute('aria-checked'), 'true');
    await next.click();
    const guest = form.locator('[data-guest]').first(), dropped = await guest.getAttribute('data-guest');
    const chosen = await form.locator('[data-guest][aria-pressed="true"]').evaluateAll(nodes => nodes.map(node => node.dataset.guest));
    await guest.click(); assert.equal(await form.locator(`[data-guest="${dropped}"]`).getAttribute('aria-pressed'), 'false');
    await page.locator('#newTripGuest').fill('새친구'); await page.locator('#newTripGuest').press('Enter');
    await page.locator('#newTripRate').fill('0'); await form.locator('.tf-submit').click();
    assert.match(await page.locator('#newTripError').innerText(), /환율/); assert(await form.isVisible());
    await page.locator('#newTripRate').fill('912.5');
    // Going back keeps every answer.
    await form.locator('.tf-back').click(); assert.equal(await page.locator('#newTripNameInput').inputValue(), '교토에서 단풍'); await next.click();
    await page.evaluate(() => { const storage = window.TripLog.persistence.stateStorage; window.__create = storage.createNewTrip; storage.createNewTrip = async () => false; });
    await form.locator('.tf-submit').click();
    await page.waitForFunction(() => document.querySelector('#newTripError').textContent.includes('저장 실패'));
    assert.equal(await page.evaluate(() => JSON.stringify(window.TripLog.persistence.stateStorage.getTrips())), before, 'A failed save changes nothing');
    await page.evaluate(() => { window.TripLog.persistence.stateStorage.createNewTrip = window.__create; });
    await form.locator('.tf-submit').click();
    await page.waitForFunction(() => activePage === 'overview' && state.tripName === '교토에서 단풍');
    await page.evaluate(() => window.TripLog.persistence.stateStorage.whenSaved());
    const id = await page.evaluate(() => state.id); await page.reload(); await waitForApp(page);
    await page.waitForFunction(id => window.TripLog.persistence.stateStorage.getTrips().some(trip => trip.id === id), id);
    const trip = await stored(page, id), source = fixtures.find(row => row.city?.includes('오사카'));
    assert.deepEqual([trip.city, trip.country, trip.countryCode, trip.travelMode, trip.startDate, trip.endDate, trip.coverColor], ['교토', '일본', 'JP', 'overseas', '2026-11-20', '2026-11-23', 'mint']);
    assert.deepEqual([trip.currencyCode, trip.exchangeRate, trip.exchangeRateSource], ['JPY', 912.5, '수동 입력']);
    assert.deepEqual(trip.packingList.map(item => [item.name, item.checked]), source.packingList.map(item => [item.name, false]), 'The packing list arrives unchecked');
    assert.equal(new Set([...trip.packingList, ...source.packingList].map(item => item.id)).size, trip.packingList.length * 2, 'Copied rows have their own ids');
    assert.deepEqual(trip.companions.map(person => person.name).sort(), [...chosen.filter(name => name !== dropped), '새친구'].sort());
    assert.deepEqual([trip.entries.length, trip.itineraryItems.length], [0, 0]);
    assert.deepEqual(await stored(page, source.id), JSON.parse(before).find(row => row.id === source.id), 'The lending trip is untouched');
    console.log('PASS trip form: phone steps keep answers, calendar and color keys, failed save, copied packing/members, currency and dates survive reload');
    // The route map leaves the app as a picture.
    await page.goto(origin + '/Travel?page=start'); await waitForApp(page);
    await page.locator('button[data-library-view="route"]').click();
    await page.evaluate(() => { window.__shared = []; navigator.canShare = () => true; navigator.share = async data => { window.__shared.push([data.files[0].type, data.files[0].size > 1000]); }; });
    await page.locator('[data-library-share]').click(); await page.waitForFunction(() => window.__shared.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__shared[0]), ['image/png', true]);
    await page.waitForFunction(() => !document.querySelector('[data-library-share]').disabled);
    await page.evaluate(() => { navigator.canShare = () => false; });
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-library-share]').click()]);
    assert.equal(fs.readFileSync(await download.path()).subarray(1, 4).toString(), 'PNG');
    await download.saveAs(require('node:path').join(require('../scripts/helpers/artifact-output').artifactDirectory('trip-form'), 'route.png'));
    await page.locator('[data-library-back]').click(); assert.equal(await page.locator('.tl-library').getAttribute('data-view'), 'passport');
    assert.equal(await page.locator('button[data-library-view="passport"]').evaluate(node => node === document.activeElement), true);
    // A trip still to come opens today's plan from the ticket.
    await page.locator('[data-library-today]').click(); await page.waitForFunction(id => state.id === id && activePage !== 'start', fixtures[0].id);
    console.log('PASS trip form: route map picture, back button focus and today ticket');
    await context.close();
  };
  const desk = async () => {
    const { page, context } = await start({ width: 1440, height: 900 }), sheet = page.locator('#rdTripEdit'), target = fixtures.find(row => row.city === '제주');
    await showList(page); await openTripMenu(page, target.id); await page.locator(`[data-library-edit="${target.id}"]`).click();
    await sheet.waitFor({ state: 'visible' });
    const before = await stored(page, target.id);
    await page.locator('#tripNameInput').fill('버릴 이름'); await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' });
    assert.equal((await stored(page, target.id)).tripName, before.tripName, 'Escape discards the draft');
    assert.equal(await page.locator(`[data-library-menu="${target.id}"]`).evaluate(node => node === document.activeElement), true, 'Focus returns to the menu button');
    await openTripMenu(page, target.id); await page.locator(`[data-library-edit="${target.id}"]`).click(); await sheet.waitFor({ state: 'visible' });
    await sheet.locator('[data-mode="overseas"]').click(); await page.locator('#rdTripSave').click();
    assert.match(await page.locator('#rdTripEditError').innerText(), /목적지/, 'A new kind of trip needs a new destination');
    await sheet.locator('.tp-search input').fill('없는도시마을'); await sheet.locator('.tp-write').click();
    await sheet.locator('.tp-country input').fill('아르헨'); await sheet.locator('.tp-country button').first().click();
    await page.locator('#tripNameInput').fill('남쪽 끝');
    await page.evaluate(() => { const set = (input, value) => { input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); }; set(els.startDateInput, '2027-01-04'); });
    assert.equal(await page.evaluate(() => els.endDateInput.value), '2027-01-04', 'The return day never falls before departure');
    await page.evaluate(() => { els.endDateInput.value = '2027-01-09'; els.endDateInput.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.locator('#rdTripSave').click(); await sheet.waitFor({ state: 'hidden' });
    await page.evaluate(() => window.TripLog.persistence.stateStorage.whenSaved()); await page.reload(); await waitForApp(page);
    const after = await stored(page, target.id);
    assert.deepEqual([after.tripName, after.city, after.countryCode, after.travelMode, after.startDate, after.endDate], ['남쪽 끝', '없는도시마을', 'AR', 'overseas', '2027-01-04', '2027-01-09']);
    assert.deepEqual([after.entries, after.packingList, after.companions], [before.entries, before.packingList, before.companions], 'Recorded money and lists stay as they were');
    // Someone who may only look gets no way to edit.
    await page.evaluate(id => window.TripLogSyncRepository.update(id, record => ({ ...record, serverId: 'fixture-viewer', role: 'viewer' })), target.id);
    await showList(page); await openTripMenu(page, target.id);
    assert.equal(await page.locator('[data-library-edit]').count(), 0); await page.keyboard.press('Escape');
    await page.evaluate(id => window.TripLog.features.home.tripForm.edit(id), target.id);
    assert.equal(await sheet.isVisible(), false);
    console.log('PASS trip form: editing from the list, discard, destination change, typed city and country, date order, saved money kept, viewers cannot edit');
    await page.locator('[data-library-go="route"]').waitFor({ state: 'attached' });
    await page.locator('button[data-library-view="route"]').click();
    assert(await page.locator('.tr-map').evaluate(map => { const now = map.querySelector('.is-now').getBoundingClientRect(); return now.left >= 0 && now.right <= innerWidth; }), 'The current trip is on screen');
    await context.close();
  };
  try {
    await Promise.all([phone(), desk()]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
