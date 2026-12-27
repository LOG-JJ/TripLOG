// While travelling and bookings: steps through a day, tickets, and every kind
// of booking written, changed, linked, removed. Isolated fixtures; no live data.
const assert = require('node:assert/strict');
const { launchBrowser, seedTrip, blockExternalRequests, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');

const stop = (id, time, endTime, place, extra = {}) => ({ id, date: '2026-10-21', time, endTime, place, location: `${place} 주소`, memo: '', theme: 'sightseeing', trans: 'none', transits: [], duration: 0, cost: 0, syncExpense: true, expenseId: null, createdAt: 1, ...extra });
const seed = () => ({ id: 'wallet-fixture', tripName: '예약 검증', country: '일본', city: '도쿄', travelMode: 'overseas', startDate: '2026-10-20', endDate: '2026-10-24', entries: [], companions: [{ id: 'c1', name: '지민', role: '동행' }], packingList: [], travelCompanion: { timeZone: 'Asia/Seoul', reservations: [] },
  itineraryItems: [stop('a', '10:00', '11:00', '센소지'), stop('b', '12:00', '13:00', '이치란 라멘', { theme: 'food' }), stop('c', '15:00', '16:00', '도쿄 타워')] });

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    await Promise.all([390, 1440].map(async width => {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' });
      context.setDefaultTimeout(8000);
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000098', email: 'wallet@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed: seed(), marker: `wallet-${width}` });
      await blockExternalRequests(context, origin);
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.stack));
      await page.clock.setFixedTime(new Date('2026-10-21T12:20:00+09:00'));
      await page.goto(`${origin}/Travel?page=travel`); await waitForApp(page);
      const T = '#travelPage-sketch', pc = width > 1000, form = pc ? T : '#reservationEditor', data = () => page.evaluate(() => JSON.parse(JSON.stringify({ rows: state.travelCompanion.reservations, items: state.itineraryItems, entries: state.entries, done: state.travelCompanion.completedItineraryIds || [] })));
      const closed = id => page.waitForFunction(sel => !document.querySelector(sel)?.open, id), save = async () => { await page.click(`${form} [data-act=save]`); await page.waitForFunction(() => !TripLog.features.travelCompanion.reservationForm.isOpen()); };
      const again = async (id, values = {}) => { await page.evaluate(([key, patch]) => { const R = TripLog.features.travelCompanion, row = R.model.reservations(state).find(item => item.id === `manual:${key}`); R.reservationForm.open(row); }, [id, values]); };

      /* The day moves on by finishing or skipping; times stay as planned. */
      await page.locator(`${T} h1, ${T} h2`, { hasText: '이치란 라멘' }).first().waitFor();
      const times = (await data()).items.map(item => [item.id, item.time, item.endTime]);
      await page.click(`${T} [data-act=complete]`); await page.waitForFunction(() => state.travelCompanion.completedItineraryIds?.includes('b'));
      await page.locator(`${T} h1, ${T} h2`, { hasText: '도쿄 타워' }).first().waitFor();
      await page.click(`${T} [data-act=skip]`); await page.waitForFunction(() => !document.querySelector('#travelPage-sketch [data-act=skip]'));
      assert(!(await data()).done.includes('c'), 'a skipped stop is not finished'); assert.deepEqual((await data()).items.map(item => [item.id, item.time, item.endTime]), times);

      /* A return flight is one booking with two tickets, and one payment. */
      await page.click(`${T} [data-act=tab][data-value=wallet]`); await page.evaluate(() => TripLog.features.travelCompanion.workspace.newReservation('flight'));
      await page.click(`${form} [data-act=round][data-value="1"]`); await page.fill('#reservation-from', 'icn'); await page.fill('#reservation-to', 'NRT');
      await page.click(`${form} [data-act=time][data-name=time]`); const hour = page.locator('#skTimePick [data-wheel=hour]'); await hour.focus(); await hour.press('ArrowDown'); await page.click('#skTimePick [data-act=done]'); await closed('#skTimePick');
      await page.click(`${form} [data-act=date][data-name=returnDate]`); await page.locator('#skDatePick [data-value="2026-10-24"]').click(); if (await page.evaluate(() => document.querySelector('#skDatePick')?.open)) await page.click('#skDatePick [data-act=done]'); await closed('#skDatePick');
      await page.fill('#reservation-reference', 'ZG1234'); await page.fill('#reservationAmount', '320000');
      await page.click(`${form} [data-act=code]`); await page.locator('#skListPick [data-id=KRW]').click(); await closed('#skListPick'); await page.click(`${form} [data-act=spend]`);
      await page.evaluate(() => { window.realSave = saveAndRender; saveAndRender = async () => false; }); await page.click(`${form} [data-act=save]`); await page.waitForTimeout(300);
      assert.equal((await data()).rows.length, 0, 'a failed save stores nothing'); assert.equal(await page.inputValue('#reservation-reference'), 'ZG1234', 'and keeps what was typed');
      await page.evaluate(() => { saveAndRender = window.realSave; }); await save();
      let now = await data(); const air = now.rows[0]; assert.deepEqual([air.from, air.to, air.returnDate, air.reference], ['ICN', 'NRT', '2026-10-24', 'ZG1234']); assert.match(air.time, /^\d\d:\d\d$/);
      assert.equal(now.entries.length, 1); assert.equal(now.entries[0].amount, 320000);
      assert.equal(await page.evaluate(() => TripLog.features.travelCompanion.model.reservationOccurrences(state).filter(row => row.type === 'transport').length), 2);
      await page.reload(); await waitForApp(page); assert.deepEqual((await data()).rows[0], air, 'everything survives a reload');

      /* Nights follow the stay; a night edited by hand keeps its edits. */
      await page.evaluate(() => TripLog.features.travelCompanion.workspace.open('wallet')); await page.evaluate(() => TripLog.features.travelCompanion.reservationForm.open(null, { type: 'stay', title: '아사쿠사 호텔', date: '2026-10-20', endDate: '2026-10-23', location: '아사쿠사', time: '15:00' })); await page.fill('#reservation-reference', 'H-1'); await save();
      const stay = (await data()).rows.find(row => row.type === 'stay'), nights = async () => (await data()).items.filter(item => item.linkedReservationId === `manual:${stay.id}`);
      assert.deepEqual((await nights()).map(item => item.date), ['2026-10-20', '2026-10-21', '2026-10-22']); const first = (await nights())[0].id;
      await page.evaluate(id => { findItineraryItem(id).memo = '짐 맡기기'; return saveAndRender(); }, first);
      await again(stay.id); await page.click(`${form} [data-act=date][data-name=endDate]`); await page.locator('#skDatePick [data-value="2026-10-22"]').click(); if (await page.evaluate(() => document.querySelector('#skDatePick')?.open)) await page.click('#skDatePick [data-act=done]'); await save();
      assert.deepEqual((await nights()).map(item => [item.date, item.memo || '']), [['2026-10-20', '짐 맡기기'], ['2026-10-21', '']]);

      /* A mail fills the form; a pass shows each person's own code. */
      await page.evaluate(() => TripLog.features.travelCompanion.workspace.newReservation('activity', {})); await page.click(`${form} [data-act=paste]`);
      await page.locator('#reservationPaste textarea').fill('예약이 확정되었습니다\n상품명: 도쿄 타워 전망대 입장권\n이용일: 2026년 10월 21일 15:00\n인원: 2명\n예약번호: TT-7788'); await page.click('#reservationPaste [data-act=fill]'); await closed('#reservationPaste');
      assert.equal(await page.inputValue('#reservation-reference'), 'TT-7788'); await page.click(`${form} [data-act=codes]`); for (const code of ['CODE-A', 'CODE-B']) { await page.fill('#reservationCode', code); await page.click('#reservationCodes [data-act=add]'); } await page.keyboard.press('Escape'); await closed('#reservationCodes'); await save();
      const pass = (await data()).rows.find(row => row.reference === 'TT-7788'); assert.equal(pass.ticketCodes, 'CODE-A\nCODE-B'); assert.equal(pass.date, '2026-10-21');
      await page.evaluate(id => TripLog.features.travelCompanion.workspace.showReservation(`manual:${id}`), pass.id); const T2 = pc ? T : '#travelTicket'; await page.locator(`${T2} [data-act=who]`).nth(1).click(); await page.locator(`${T2} [role=img][aria-label*=QR], ${T2} svg[aria-label*=QR]`).first().waitFor();
      await page.click(`${T2} [data-act=link]`); await page.locator('#skListPick [data-id=c]').click(); await page.waitForFunction(id => state.itineraryItems.find(item => item.id === 'c').linkedReservationId === `manual:${id}`, pass.id);
      if (!pc) await page.keyboard.press('Escape');

      /* Removing the flight brings nothing else down, and can be taken back. */
      await again(air.id); await page.click(`${form} [data-act=delete]`); await page.click('#rdConfirmAccept'); await page.waitForFunction(id => !state.travelCompanion.reservations.some(row => row.id === id), air.id);
      assert.equal((await data()).entries.length, 1, 'the payment stays'); await page.locator('.sk-toast button', { hasText: '복구' }).first().click(); await page.waitForFunction(() => state.travelCompanion.reservations.some(row => row.reference === 'ZG1234'));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(errors, []);
      console.log(`PASS travel and wallet ${width}px`); await context.close();
    }));
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
