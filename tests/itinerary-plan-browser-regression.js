// The day-by-day plan: writing, moving, copying, removing, the way between
// stops, and places kept for later. Isolated fixtures; no live data.
const assert = require('node:assert/strict');
const { launchBrowser, seedTrip, blockExternalRequests, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');

const plan = (id, date, time, endTime, place, extra = {}) => ({ id, date, time, endTime, place, location: `${place} 주소`, memo: '', theme: 'sightseeing', trans: 'none', transits: [], duration: 0, cost: 0, syncExpense: true, expenseId: null, createdAt: 1, ...extra });
const seed = () => ({ id: 'plan-fixture', tripName: '일정 검증', country: '일본', city: '도쿄', travelMode: 'overseas', startDate: '2026-10-20', endDate: '2026-10-22', entries: [], companions: [{ id: 'c1', name: '지민', role: '동행' }], packingList: [], itineraryItems: [
  plan('a', '2026-10-21', '10:00', '11:00', '센소지', { theme: 'sightseeing', themeSubtype: 'temple' }), plan('b', '2026-10-21', '12:00', '13:00', '이치란 라멘', { theme: 'food', trans: 'train', transits: [{ trans: 'train', lineName: '긴자선', duration: 10, cost: 200, memo: '1번 출구', platform: '3' }], duration: 10, cost: 200, googlePlaceId: 'keep-me' }),
  plan('c', '2026-10-21', '15:00', '16:00', '도쿄 타워'), plan('w', '', '', '', '우에노 공원'),
] });

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' });
      context.setDefaultTimeout(8000);
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000097', email: 'plan@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed: seed(), marker: `plan-${width}` });
      await blockExternalRequests(context, origin);
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.stack));
      await page.goto(`${origin}/Travel?page=itinerary`); await waitForApp(page);
      const item = id => page.evaluate(id_ => { const row = state.itineraryItems.find(entry => entry.id === id_); return row ? JSON.parse(JSON.stringify(row)) : null; }, id), items = () => page.evaluate(() => JSON.parse(JSON.stringify(state.itineraryItems)));
      const edit = id => page.evaluate(id_ => startItineraryEdit(findItineraryItem(id_)), id), closed = id => page.waitForFunction(id_ => !document.querySelector(id_)?.open, id), save = async () => { await page.click('#itinerarySubmitButton'); await closed('#itineraryEditor'); };
      await page.locator('#itineraryEditView [role=tab][data-leaf="2026-10-21"], #itineraryEditView [role=tab][aria-label*="21일"]').first().click();
      assert.equal(await page.locator('#itineraryEditView [data-stop]').count(), 3, 'every stop of the day is listed');

      /* An unrelated edit keeps everything else as it was. */
      const before = await item('b');
      await edit('b'); await page.fill('#itineraryMemoInput', '맵기 3단계'); await save();
      const { updatedAt: u1, _syncPosition: p1, ...afterMemo } = await item('b'), { updatedAt: u2, _syncPosition: p2, ...old } = before;
      assert.deepEqual(afterMemo, { ...old, memo: '맵기 3단계' });

      /* Hours by wheel keys: moving the start keeps the length. */
      await edit('c'); await page.click('#itineraryEditor [data-act=time][data-key=time]');
      const hour = page.locator('#itineraryClock [data-wheel=hour]'); await hour.focus(); await hour.press('ArrowDown'); await page.click('#itineraryClock [data-act=done]'); await closed('#itineraryClock'); await save();
      assert.deepEqual([(await item('c')).time, (await item('c')).endTime], ['16:00', '17:00']);

      /* A new place by hand, on another day, then removed and brought back. */
      await page.evaluate(() => TripLog.features.itinerary.workspace.show({ date: '2026-10-22' }));
      await page.click('#itineraryFinder [data-act=manual]'); await page.fill('#itineraryManualName', '숨은 편집숍'); await page.fill('#itineraryLocationInput', '35.6595, 139.7005'); await page.click('#itineraryManual [data-act=use]');
      await page.waitForFunction(() => !document.querySelector('#itineraryFinder').open); await save();
      const added = (await items()).find(row => row.place === '숨은 편집숍'); assert.equal(added.date, '2026-10-22'); assert.equal(Number(added.lat), 35.6595);
      await edit(added.id); await page.click('#itineraryEditor [data-act=delete]'); await page.click('#rdConfirmAccept'); await closed('#itineraryEditor');
      assert.equal(await item(added.id), null);
      await page.locator('.sk-toast button', { hasText: '복구' }).first().click(); await page.waitForFunction(() => state.itineraryItems.some(row => row.place === '숨은 편집숍'));
      assert.notEqual((await items()).find(row => row.place === '숨은 편집숍').id, added.id, 'a restored plan returns under a new id');

      /* A copy never repeats the way or the booking of its source. */
      await edit('b'); await page.click('#itineraryEditor [data-act=copy]'); await page.waitForFunction(() => state.itineraryItems.filter(row => row.place === '이치란 라멘').length === 2);
      const copy = (await items()).find(row => row.place === '이치란 라멘' && row.id !== 'b'); assert.deepEqual([copy.transits, copy.cost, copy.expenseId ?? null], [[], 0, null]);

      /* The way between stops: minutes, a new leg, money into the ledger. */
      await page.evaluate(() => TripLog.features.itinerary.transitEditor.open('b', 'a'));
      await page.click('#itineraryTransitDialog [data-act=step][data-value="1"]'); await page.click('#itineraryTransitDialog [data-act=add][data-value=taxi]'); await page.locator('#itineraryTransitDialog [data-in=minutes]').last().fill('5');
      await page.click('#itineraryTransitDialog [data-act=money]'); await page.fill('#transitCostInput', '1500'); await page.click('#itineraryTransitSave'); await closed('#itineraryTransitDialog');
      const moved = await item('b'); assert.equal(moved.duration, 16); assert.equal(moved.cost, 1500); assert.equal(moved.transits[0].platform, '3', 'fields this screen does not show survive'); assert.deepEqual([moved.transits[1].trans, moved.transits[1].lineName], ['car', '택시']);
      const paid = await page.evaluate(id => state.entries.find(entry => entry.id === id), moved.expenseId); assert.equal(paid.amount, 1500); assert.equal(paid.category, '교통');
      assert.deepEqual([moved.time, moved.endTime], ['12:00', '13:00'], 'the way never shifts a stop');

      /* Order by keyboard; nothing is stored before saving. */
      await page.evaluate(() => TripLog.features.itinerary.dayView.startOrder('c')); const grip = page.locator('#itineraryEditView [data-card="c"] [data-grip], #itineraryEditView [data-grip="c"], #itineraryEditView [data-act=lift][data-id="c"]').first(); await grip.focus(); await grip.press('ArrowUp');
      assert.equal((await item('c')).time, '16:00'); await page.click('#itineraryEditView [data-act=order-save]'); await page.waitForFunction(() => state.itineraryItems.find(row => row.id === 'c').time !== '16:00');

      /* The same by dragging: nothing is written until the card is let go. */
      const dayOf = id => page.evaluate(key => { const row = state.itineraryItems.find(item => item.id === key); return [row.date, row.time]; }, id), was = await dayOf('a');
      if (width >= 1100) {
        await page.evaluate(() => TripLog.features.itinerary.dayView.startOrder('a')); const card = await page.locator('#itineraryEditView [data-card="a"]').boundingBox(), to = await page.locator('#itineraryEditView [data-column="2026-10-22"]').boundingBox();
        await page.mouse.move(card.x + 60, card.y + 20); await page.mouse.down(); await page.mouse.move(card.x + 80, card.y + 40, { steps: 3 }); await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 8 }); assert.deepEqual(await dayOf('a'), was); await page.mouse.up();
        await page.click('#itineraryEditView [data-act=order-save]'); await page.waitForFunction(() => state.itineraryItems.find(row => row.id === 'a').date === '2026-10-22');
      } else {
        const cdp = await context.newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        await page.evaluate(() => TripLog.features.itinerary.dayView.startOrder('a')); await page.waitForTimeout(100);
        const card = page.locator('#itineraryEditView [data-card="a"]'), box = await card.boundingBox(), x = box.x + 60, y = box.y + 20;
        await touch('touchStart', x, y); await page.waitForTimeout(500); for (let i = 1; i <= 8; i++) await touch('touchMove', x, y + i * 12); assert.deepEqual(await dayOf('a'), was); await touch('touchEnd');
        await page.click('#itineraryEditView [data-act=order-save]:not([disabled])'); await page.waitForFunction(old => state.itineraryItems.find(row => row.id === 'a').time !== old, was[1]);
      }

      /* Kept places: like, find names in a pasted post, give one a day. */
      await page.evaluate(() => TripLog.features.itinerary.ideas.open()); await page.click('#itineraryIdeas [data-act=like][data-id="w"]'); await page.waitForFunction(() => Object.entries(state.itineraryItems.find(row => row.id === 'w')).some(([key, value]) => /^like_/.test(key) && value === true));
      if (width < 1200) await page.click('#itineraryIdeas [data-act=import]');
      const box = page.locator(width < 1200 ? '#itineraryImport' : '#itineraryIdeas'); await box.locator('[data-act=tab][data-value=text]').click(); await box.locator('[data-in=text]').fill('1일차\n10:00 센소지\n- 네즈 신사\n3. 기요스미 커피'); await box.locator('[data-act=take]:not([disabled])').click();
      await page.waitForFunction(() => state.itineraryItems.filter(row => !row.date).length === 3); assert.equal((await items()).filter(row => row.place === '센소지').length, 1, 'a place already planned is not added again');
      await page.click('#itineraryIdeas [data-act=wish-plan][data-id="w"]'); await page.click('#itineraryWishPlan [data-act=day][data-date="2026-10-20"]'); await page.click('#itineraryWishPlan [data-act=put]'); await closed('#itineraryWishPlan'); assert.equal((await item('w')).date, '2026-10-20');

      /* Everything is still there after a reload, and nothing spills over. */
      const stored = (await items()).map(row => [row.id, row.date, row.time, row.place]).sort(); await page.reload(); await waitForApp(page);
      assert.deepEqual((await items()).map(row => [row.id, row.date, row.time, row.place]).sort(), stored);
      for (const size of width < 768 ? [320, 390, 834] : [1100, 1440]) { await page.setViewportSize({ width: size, height: 900 }); await page.waitForTimeout(150); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${size}`); }
      assert.deepEqual(errors, []); await context.close();
    }
    console.log('itinerary plan browser regression passed');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exit(1); });
