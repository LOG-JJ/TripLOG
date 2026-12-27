// Reports: totals with refunds, missing times written into the plan, sorting
// that never touches it, looking back, and PDFs that leave nothing out.
const assert = require('node:assert/strict'), fs = require('node:fs');
const { launchBrowser, seedTrip, blockExternalRequests, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');

const LONG = Array.from({ length: 60 }, (_, i) => `메모 ${i + 1}번째 줄, 끝까지 남아야 함`).join('\n');
const spend = (id, date, category, description, amount, extra = {}) => ({ id, date, paymentDate: date, category, description, amount, note: '', paymentMethod: 'card', mode: 'domestic', payerKey: 'leader', createdAt: 1, ...extra });
const stop = (id, date, time, endTime, place, extra = {}) => ({ id, date, time, endTime, place, location: '', theme: 'sightseeing', themeSubtype: '', memo: '', trans: 'none', transits: [], duration: 0, cost: 0, createdAt: 1, ...extra });
const leg = (duration, extra = {}) => ({ trans: 'train', duration, transits: [{ trans: 'train', duration, cost: 0, memo: '' }], ...extra });
const seed = (extra = {}) => ({ id: 'report-fixture', tripName: '도쿄, 리포트 검증', country: '일본', countryCode: 'JP', city: '도쿄', travelMode: 'overseas', currencyCode: 'JPY', currencySymbol: '¥', currencyUnit: '엔', exchangeBase: 100, exchangeRate: 900, startDate: '2026-10-20', endDate: '2026-10-22', totalBudget: 900000,
  companions: [{ id: 'c1', name: '지민', individualSpent: 0 }], packingList: [{ id: 'p1', name: '여권', checked: true }], travelCompanion: { timeZone: 'Asia/Tokyo', reservations: [] },
  itineraryItems: [stop('a', '2026-10-20', '09:00', '10:00', '첫 장소', { memo: LONG, voucherName: '표', voucherCode: 'A1' }), stop('b', '2026-10-20', '11:00', '14:00', '둘째 장소', leg(0)), stop('c', '2026-10-21', '10:00', '', '셋째 장소'), stop('d', '2026-10-21', '15:00', '16:30', '넷째 장소', leg(25))],
  entries: [spend('dinner', '2026-10-20', '식비', '첫날 저녁', 100000, { note: LONG }), spend('back', '2026-10-21', '식비', '저녁 환불', -20000), spend('taxi', '2026-10-21', '교통', '택시', 30000, { payerKey: 'companion:c1' }), spend('usd', '2026-10-21', '쇼핑', '기념품', 13000, { mode: 'overseas', currency: 'USD', currencySymbol: '$', foreignAmount: 10, exchangeRate: 1300, exchangeBase: 1 }),
    spend('hotel', '__pretrip__', '숙소', '호텔', 90000, { paymentDate: '2026-10-01', pretripType: 'hotel' })], ...extra });

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    await Promise.all([390, 1440].map(async width => {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' }); context.setDefaultTimeout(10000);
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000096', email: 'report@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed: seed(), marker: `report-${width}` }); await blockExternalRequests(context, origin);
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.stack)); await page.clock.setFixedTime(new Date('2026-10-21T12:20:00+09:00'));
      const pc = width > 1000, body = page.locator('#reportPageBody'), text = () => body.innerText(), items = () => page.evaluate(() => JSON.stringify(state.itineraryItems)), fits = async what => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${what} fits ${width}`);
      await page.goto(`${origin}/Travel?page=report`); await waitForApp(page); await body.locator('[data-act=scope]').first().waitFor();

      /* Costs: every scope adds up, refunds included. */
      assert.match(await text(), /213,000원/); await page.click('[data-act=scope][data-value=trip]'); assert.match(await text(), /123,000원/); await page.click('[role=tab][data-act=scope][data-value=pre]'); assert.match(await text(), /90,000원/); await page.click('[data-act=scope][data-value=all]');
      assert.deepEqual(await page.evaluate(() => { const view = TripLog.features.reports.figures.costs('all'); return [view.total, view.refunds, view.each, view.kinds.map(row => row.share).join(' ')]; }), [213000, -20000, 106500, '42.9% 38.6% 12.9% 5.6%']); await fits('costs');
      await body.locator('[data-act=kind][data-value="식비"]').first().click(); await page.locator('#budgetPage:not([hidden])').waitFor(); assert.match(await page.innerText('#moneyPage'), /저녁 환불/); assert.doesNotMatch(await page.innerText('#moneyPage'), /택시/); await page.goBack(); await body.locator('[data-act=scope]').first().waitFor();

      /* Plan: the order on screen is not the saved order; times come back. */
      await page.click('[data-act=tab][data-value=itinerary]'); assert.match(page.url(), /reportTab=itinerary/); const before = await items(); await page.click('[data-act=sort]'); await page.click('[data-act=sort]'); assert.equal(await items(), before); await fits('plan');
      await page.locator('[data-act=missing]').first().click(); const sheet = page.locator('#reportMissing'); await sheet.locator('[role=radio]', { hasText: '20분' }).first().click(); await sheet.locator('[role=radio]', { hasText: '1시간' }).first().click(); await sheet.locator('button', { hasText: '2건 저장' }).click(); await sheet.waitFor({ state: 'hidden' });
      const saved = JSON.parse(await items()); assert.deepEqual([saved[1].duration, saved[1].transits[0].duration, saved[2].endTime], [20, 20, '11:00']);
      await page.click('[role=tab][data-act=day][data-value="2026-10-21"]'); assert.match(await text(), /넷째 장소/); assert.doesNotMatch(await text(), /둘째 장소/); await fits('day');

      /* Looking back. */
      await page.click('[data-act=tab][data-value=recap]'); assert.match(await text(), /최장 체류/); assert.match(await text(), /DAY 2 \/ 3/); await fits('recap');
      await page.locator('[data-act=poster]').click(); await page.locator('#itineraryPage:not([hidden])').waitFor(); assert.match(await page.innerText('#itineraryPage'), /포스터/); await page.goto(`${origin}/Travel?page=report&reportTab=recap`); await waitForApp(page); assert.match(await text(), /최장 체류/);

      /* PDF: whole notes, the original currency and every row, on any paper. */
      await page.evaluate(() => TripLog.features.reports.pdf.open('expense')); const pdf = page.locator('#reportPdf'); await pdf.locator('[data-act=save]').waitFor();
      const sheets = () => page.evaluate(() => TripLog.features.reports.pdf.pages().map(row => { const box = document.createElement('div'); box.innerHTML = row.sheet.html; return box.textContent; }).join('\n')); assert.doesNotMatch(await sheets(), /메모 60번째/); await pdf.locator('[data-act=want][data-value=memo]').click(); const paper = await sheets();
      for (const part of ['첫날 저녁', '저녁 환불', '-20,000원', '$10', '13,000원', '213,000원']) assert(paper.includes(part), part); for (let i = 1; i <= 60; i += 1) assert(paper.includes(`메모 ${i}번째`), `note line ${i}`);
      assert.deepEqual(await page.evaluate(() => { const list = TripLog.features.reports.pdf.pages(), box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0'; document.querySelector('#reportPdf').append(box); const bad = list.map((row, i) => { box.innerHTML = `<div class="sk"><div class="gl">${row.sheet.html}</div></div>`; const all = [...box.querySelectorAll('[data-entry],[data-more]')].map(node => node.getBoundingClientRect().bottom); return all.some(bottom => bottom > 622 - 38) ? i : -1; }).filter(i => i >= 0); box.remove(); return bad; }), [], 'nothing runs under the edge of a page');
      const save = async () => { const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), pdf.locator('[data-act=save]').click()]); return { name: file.suggestedFilename(), bytes: fs.readFileSync(await file.path()).toString('latin1') }; };
      const first = await save(); assert.match(first.name, /리포트 검증.*지출 리포트\.pdf$/); assert.equal((first.bytes.match(/\/Type \/Page\b/g) || []).length, await page.evaluate(() => TripLog.features.reports.pdf.pages().length)); assert.match(first.bytes, /MediaBox \[0 0 595\.28 841\.89\]/);
      if (pc) { await pdf.locator('[data-act=wide][data-value="1"]').click(); await pdf.locator('[data-act=gray][data-value="1"]').click(); assert.match((await save()).bytes, /MediaBox \[0 0 841\.89 595\.28\]/); }
      await pdf.locator('[data-act=kind][data-value=full]').click(); await pdf.locator('[data-act=want][data-value=way]').click(); const all = await sheets(); assert(all.includes('메모 60번째') && all.includes('둘째 장소') && /20분/.test(all)); await fits('pdf');
      await pdf.locator('[data-act=period]').click(); await page.locator('#skListPick [data-id="2026-10-21"]').click(); assert.doesNotMatch(await sheets(), /둘째 장소/); assert.match(await sheets(), /넷째 장소/); await page.keyboard.press('Escape'); await pdf.waitFor({ state: 'hidden' });

      /* A finished trip: its plan starts a new one without its bookings. */
      await page.clock.setFixedTime(new Date('2026-12-01T12:00:00+09:00')); await page.reload(); await waitForApp(page); await page.locator('[data-act=copy]').click(); const form = page.locator('#newTripModal'), next = form.locator('[data-form=next]'); if (!pc) { await next.click(); assert.match(await page.innerText('#newTripCopy'), /일정 4개/); await next.click(); } await form.locator('.tf-submit').click(); await page.waitForFunction(() => state.id !== 'report-fixture');
      const copy = await page.evaluate(() => JSON.parse(JSON.stringify({ start: state.startDate, end: state.endDate, items: state.itineraryItems, entries: state.entries.length }))); assert.equal(copy.items.length, 4); assert.deepEqual([copy.items[0].date, copy.items[2].date === copy.start, copy.entries, copy.items[0].voucherCode], [copy.start, false, 0, undefined]); assert(copy.items.every(item => !['a', 'b', 'c', 'd'].includes(item.id)));

      /* Nothing yet, and costs that are not shared. */
      await page.evaluate(() => TripLog.features.redesign.workspace.navigate('report')); await page.evaluate(() => TripLog.features.reports.workspace.setTab('expenses')); assert.match(await text(), /지출/); await fits('empty');
      await page.evaluate(() => { state.collaboration.privacy = { shareExpenses: false }; const real = TripLogSyncRepository.cached; TripLogSyncRepository.cached = id => ({ ...real(id), role: 'editor' }); TripLog.features.reports.workspace.render(); }); assert.doesNotMatch(await text(), /\d원/);
      assert.deepEqual(errors, []); await context.close();
    }));
    console.log('PASS reports: scopes with refunds, missing times saved, sorting without changes, looking back, copied plans and complete PDFs at 390 and 1440.');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
