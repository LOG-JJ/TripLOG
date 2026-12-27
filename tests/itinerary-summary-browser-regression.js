// The summary's timetable, routes, board and export, on synthetic trips.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launchBrowser, startServer, stopServer, blockExternalRequests, waitForApp } = require('./helpers/browser-fixture');
const { createTripHeaderPreview } = require('../scripts/preview-trip-header');
const base = require('./fixtures/app-redesign')[0];

const PLACES = { shrine: [35.6764, 139.6993], lunch: [35.6702, 139.7027], omotesando: [35.6653, 139.7123], sky: [35.6585, 139.7022], bar: [35.6938, 139.7034] };
const trip = structuredClone(base);
trip.itineraryItems = trip.itineraryItems.map(item => ({ ...item, ...(PLACES[item.id] ? { lat: PLACES[item.id][0], lon: PLACES[item.id][1], coordinateSource: 'nominatim-search' } : {}) }))
  .concat({ id: 'ferry', date: '2026-11-03', time: '21:00', endTime: '22:00', place: '유람선', location: '도쿄 유람선', theme: 'transport', expenseId: 'boat', createdAt: 9 }, { id: 'gift', date: '2026-11-03', time: '', place: '기념품', location: '기념품', theme: 'shopping', createdAt: 9 }, { id: 'beach', date: '2026-11-05', time: '10:00', endTime: '11:00', place: '바다', location: '가마쿠라', theme: 'sightseeing', createdAt: 9 });
trip.itineraryItems.find(item => item.id === 'museum').linkedReservationId = 'manual:museum';
trip.entries.push({ ...trip.entries.find(entry => entry.id === 'coffee'), id: 'boat', description: '유람선', category: '교통', itineraryItemId: 'ferry' });
// Twenty-four days with crowded, overlapping, timeless and late plans.
const long = structuredClone(trip);
Object.assign(long, { id: 'summary-long', tripName: '도쿄에서 시작해 가마쿠라와 하코네까지 천천히 돌아보는 우리 가족 가을 여행', startDate: '2026-10-28', endDate: '2026-11-20' });
long.itineraryItems.push(...[['18:00', '20:30', '두 시간 전부터 줄을 서야 하는 아주 유명한 가게 본점'], ['18:30', '19:30', '저녁'], ['19:00', '21:00', '공연'], ['23:30', '02:10', '심야 영화'], ['', '', '세탁'], ['', '', '<img src=x onerror=alert(1)>']]
  .map(([time, endTime, place], i) => ({ id: `h${i}`, date: '2026-11-03', time, endTime, place, location: place, theme: 'food', createdAt: 50 + i })));

async function main() {
  const { server, origin } = await startServer(() => createTripHeaderPreview({ fixtures: [trip, long], now: '2026-11-03T15:25:00+09:00', displayName: '서윤' })), browser = await launchBrowser(), errors = [];
  const open = async (id, width, extra = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul', acceptDownloads: true, ...extra });
    await blockExternalRequests(context, origin);
    const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', error => errors.push(error.message)); page.on('dialog', dialog => { errors.push('dialog'); dialog.dismiss(); });
    await page.goto(`${origin}/Travel?page=itinerary&trip=${id}`); await waitForApp(page);
    await page.locator('#itineraryEditView [data-act=summary]').first().click(); await page.locator('#itinerarySummaryView .gl-table').waitFor();
    // Late answers (weather, sync) redraw once more after opening.
    await page.waitForFunction(() => { const now = document.querySelector('#itinerarySummaryView').firstElementChild, same = window.steady?.node === now; if (!same) window.steady = { node: now, at: performance.now() }; return same && performance.now() - window.steady.at > 500; });
    return page;
  };
  const item = (page, id) => page.evaluate(key => { const row = state.itineraryItems.find(value => value.id === key); return [row.date, row.time, row.endTime]; }, id);
  const until = (page, id, expected) => page.waitForFunction(([key, want]) => { const row = state.itineraryItems.find(value => value.id === key); return JSON.stringify([row.date, row.time, row.endTime]) === want; }, [id, JSON.stringify(expected)]);
  const ticket = page => page.evaluate(() => { const row = state.travelCompanion.reservations.find(value => value.id === 'sky'); return [row.date, row.time]; });
  const revision = page => page.evaluate(() => window.TripLogSyncRepository.cached(state.id)?.localRevision);
  const stop = (page, id) => page.locator(`#itinerarySummaryView [data-gl="stop"][data-id="${id}"]`).first();
  try {
    const page = await open(trip.id, 390), view = page.locator('#itinerarySummaryView'), before = await item(page, 'sky');

    // Move with buttons: the ticket goes along, the save reaches the sync store, undo restores both.
    await stop(page, 'sky').click(); await page.locator('dialog[open] [data-gl="move"]').first().click();
    await view.locator('[data-gl="move-save"]').waitFor();
    await view.locator('[data-gl="move-day"][data-delta="-1"]').click(); assert.equal(await view.locator('[data-gl="move-save"]').isDisabled(), true, 'Its own day and time leave nothing to save');
    await view.locator('[data-gl="move-day"][data-delta="1"]').click(); await view.locator('[data-gl="move-time"][data-delta="10"]').click();
    const start = await revision(page); await view.locator('[data-gl="move-save"]').click();
    await until(page, 'sky', ['2026-11-04', '16:20', '17:50']); assert.deepEqual(await ticket(page), ['2026-11-04', '16:20']);
    assert((await revision(page)) !== start, 'The move goes through the usual saved-change store');
    await page.locator('.sk-toast.show [data-toast-act]').click(); await until(page, 'sky', before); assert.deepEqual(await ticket(page), ['2026-11-03', '16:10']);

    // Move with the keyboard, cancel, then really save and reload.
    await stop(page, 'ferry').focus(); await page.keyboard.press('Enter');
    await page.locator('dialog[open] [data-gl="move"]').first().focus(); await page.keyboard.press('Enter'); await view.locator('[data-gl="move-save"]').waitFor();
    await page.keyboard.press('ArrowDown'); await view.locator('[data-gl="move-cancel"]').click(); assert.deepEqual(await item(page, 'ferry'), ['2026-11-03', '21:00', '22:00']);
    await stop(page, 'ferry').focus(); await page.keyboard.press('Enter'); await page.locator('dialog[open] [data-gl="move"]').first().click(); await view.locator('[data-gl="move-save"]').waitFor();
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); await view.locator('[data-gl="move-save"]').focus(); await page.keyboard.press('Enter');
    await until(page, 'ferry', ['2026-11-04', '20:50', '21:50']);
    assert.equal(await page.evaluate(() => state.entries.find(entry => entry.id === 'boat').date), '2026-11-04', 'The fare follows its ride');
    await page.reload(); await waitForApp(page); await view.locator('.gl-table').waitFor();
    assert.deepEqual(await item(page, 'ferry'), ['2026-11-04', '20:50', '21:50']);
    console.log('PASS summary move: buttons, keyboard, cancel, linked ticket and fare, undo, reload.');

    // Swap two days.
    await view.locator('[data-gl="swap"]').click();
    const swap = page.locator('dialog.gl-swap[open]'), dates = () => page.evaluate(() => Object.fromEntries(state.itineraryItems.map(row => [row.id, row.date])));
    const day = date => swap.locator(`.gl-cal [data-date="${date}"]`); await swap.waitFor(); const old = await dates();
    assert.equal(await day('2026-11-02').isDisabled(), true, 'A day already over stays');
    for (const date of ['2026-11-04', '2026-11-05']) if (await day(date).getAttribute('aria-pressed') !== 'true') await day(date).click();
    if (await swap.locator('[data-gl="swap-save"]').isDisabled()) await swap.locator('[data-gl="swap-flip"]').click();
    await swap.locator('[data-gl="swap-save"]').click(); await page.waitForFunction(() => state.itineraryItems.find(row => row.id === 'museum').date === '2026-11-05');
    const pass = () => page.evaluate(() => state.travelCompanion.reservations.find(row => row.id === 'museum').date), swapped = await dates();
    assert.equal(swapped.beach, '2026-11-04'); assert.equal(swapped.shrine, old.shrine); assert.equal(await pass(), '2026-11-05');
    await page.locator('.sk-toast.show [data-toast-act]').click(); await page.waitForFunction(() => state.itineraryItems.find(row => row.id === 'museum').date === '2026-11-04');
    assert.deepEqual(await dates(), old); assert.equal(await pass(), '2026-11-04');
    console.log('PASS summary swap: both days, tickets, untouched days and undo.');

    // Views, a single day, and the way back to editing.
    const seen = await page.evaluate(() => JSON.stringify(state.itineraryItems));
    for (const [id, inside] of [['route', '.gl-map'], ['board', '.gl-board'], ['time', '.gl-table']]) { await view.locator(`[role="tab"][data-gl="view"][data-value="${id}"]`).click(); await view.locator(inside).first().waitFor(); }
    await view.locator('[role="tab"][data-gl="view"][data-value="time"]').focus(); await page.keyboard.press('ArrowRight');
    assert.equal(await view.locator('[role="tab"][data-value="route"]').getAttribute('aria-selected'), 'true');
    await view.locator('.gl-map').getByText('지도 연결 안 됨').waitFor({ timeout: 20000 });
    assert(await view.locator('.gl-map').getByText('메이지신궁').count(), 'The route is still drawn without map tiles');
    await page.keyboard.press('ArrowLeft'); await view.locator('[data-gl="day"][data-date="2026-11-03"]').click(); await view.locator('[data-gl="edit-day"], [data-gl="open-day"]').filter({ hasText: '열기' }).first().click();
    await page.waitForFunction(() => !window.TripLog.features.itinerary.summary.isActive());
    assert.equal(await page.evaluate(() => JSON.stringify(state.itineraryItems)), seen, 'Looking around changes nothing');
    await page.locator('#itineraryEditView [data-act=summary]').first().click(); await view.locator('.gl-table').waitFor();
    console.log('PASS summary views: timetable, offline route, board, keyboard tabs and day editing.');

    // Saved files are real files.
    const save = async selector => { const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).first().click()]); return { name: file.suggestedFilename(), bytes: fs.readFileSync(await file.path()) }; };
    const size = png => [png.readUInt32BE(16), png.readUInt32BE(20)];
    await view.locator('[data-gl="share"]').first().click();
    let file = await save('[data-gl="share-save"]'); assert.match(file.name, /\.pdf$/); assert.equal(file.bytes.subarray(0, 5).toString(), '%PDF-'); assert(file.bytes.length > 50000);
    await view.locator('[data-gl="share-tab"][data-value="lock"]').click(); file = await save('[data-gl="share-save"]'); assert.match(file.name, /\.png$/); assert(size(file.bytes)[1] > size(file.bytes)[0] * 2);
    await view.locator('[data-gl="share-tab"][data-value="poster"]').click(); file = await save('[data-gl="share-save"]'); assert.match(file.name, /\.png$/); assert(file.bytes.length > 100000);
    await view.locator('[data-gl="share-tab"][data-value="sheet"]').click();
    await page.evaluate(() => { window.print = () => { window.printed = document.querySelectorAll('#printReport .gl-paper').length; }; });
    await view.locator('[data-gl="share-print"]').click(); await page.waitForFunction(() => window.printed === 1); await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.equal(await page.locator('#printReport').evaluate(node => node.childElementCount), 0); await view.locator('[data-gl="share-close"]').first().click(); await view.locator('.gl-table').waitFor();
    console.log('PASS summary export: PDF, lock screen, poster and print.');

    // A viewer sees everything and changes nothing.
    await page.evaluate(() => { window.canWriteItinerary = () => false; render(); });
    assert.equal(await view.locator('[data-gl="swap"], [data-gl="add"]').count(), 0); await stop(page, 'sky').click(); await page.locator('dialog[open]').waitFor();
    assert.equal(await page.locator('dialog[open] [data-gl="move"]').count(), 0); await page.keyboard.press('Escape'); await page.context().close();

    // Drag on a wide screen; dropping outside keeps the plan.
    const wide = await open(trip.id, 1440), drag = async (id, dx, dy) => { const box = await stop(wide, id).boundingBox(); await wide.mouse.move(box.x + 20, box.y + 12); await wide.mouse.down(); await wide.mouse.move(box.x + 30, box.y + 20, { steps: 3 }); await wide.mouse.move(box.x + 20 + dx, box.y + 12 + dy, { steps: 6 }); };
    await stop(wide, 'bar').evaluate(node => node.scrollIntoView({ block: 'center' })); const column = await wide.evaluate(() => { const [a, b] = [...document.querySelectorAll('.gl-table .gl-day')].slice(1, 3).map(node => node.getBoundingClientRect().left); return b - a; });
    await drag('bar', column, 0); await wide.keyboard.press('Escape'); await wide.mouse.up(); assert.deepEqual(await item(wide, 'bar'), ['2026-11-03', '18:10', '20:00'], 'Escape cancels a drag');
    await drag('bar', column, 0); await wide.mouse.up(); await wide.waitForFunction(() => state.itineraryItems.find(row => row.id === 'bar').date === '2026-11-04'); await wide.context().close();

    // A finger: a quick swipe scrolls, holding first picks the stop up.
    const phone = await open(trip.id, 390, { hasTouch: true, isMobile: true }), cdp = await phone.context().newCDPSession(phone), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const finger = async (hold, dx, dy) => { await stop(phone, 'sky').evaluate(node => node.scrollIntoView({ block: 'center' })); await phone.waitForTimeout(150); const box = await stop(phone, 'sky').boundingBox(), x = box.x + 20, y = box.y + 20; await touch('touchStart', x, y); await phone.waitForTimeout(hold); for (let i = 1; i <= 6; i++) { await touch('touchMove', x + dx * i / 6, y + dy * i / 6); await phone.waitForTimeout(30); } await touch('touchEnd'); };
    await finger(20, 0, -80); await phone.waitForTimeout(200); assert.deepEqual(await item(phone, 'sky'), before, 'A swipe never moves a stop');
    const step = await phone.evaluate(() => { const [a, b] = [...document.querySelectorAll('.gl-table .gl-day')].slice(1, 3).map(node => node.getBoundingClientRect().left); return b - a; });
    await finger(550, step, 0); await phone.waitForFunction(() => state.itineraryItems.find(row => row.id === 'sky').date === '2026-11-04'); assert.equal((await ticket(phone))[0], '2026-11-04'); await phone.context().close();
    console.log('PASS summary drag, touch and read-only.');

    for (const width of [320, 390, 834, 1440]) {
      const page = await open(long.id, width), view = page.locator('#itinerarySummaryView'), fits = async name => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} fits at ${width}px`);
      assert.equal(await view.locator('.gl-table .gl-day').count(), 24); await fits('timetable');
      for (const id of ['board', 'route']) { await view.locator(`[role="tab"][data-gl="view"][data-value="${id}"]`).click(); await fits(id); }
      await view.locator('[role="tab"][data-gl="view"][data-value="time"]').click(); assert.equal(await view.locator('img[src="x"]').count(), 0); await page.context().close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS summary limits: 24 days, overlaps, no times, past midnight and long names at 320-1440px.');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
