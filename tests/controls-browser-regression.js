'use strict';
// The shared choosers: rolling time, month grid and searchable list. Isolated.
const assert = require('node:assert/strict');
const { launchBrowser, startServer, stopServer, seedTrip, blockExternalRequests, waitForApp } = require('./helpers/browser-fixture');
const seed = { id: 'controls-fixture', tripName: '교토 여행', city: '교토', country: '일본', travelMode: 'overseas', startDate: '2026-09-25', endDate: '2026-09-28', entries: [], companions: [], packingList: [], itineraryItems: [] };

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    for (const width of [320, 390, 768, 1440]) {
      const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 844 }, timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' }); context.setDefaultTimeout(10000);
      await blockExternalRequests(context, origin); await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000099', email: 'controls@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed, marker: 'controls-fixture' });
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message)); await page.goto(`${origin}/Travel?page=itinerary&trip=${seed.id}`); await waitForApp(page);
      const open = (kind, options) => page.evaluate(([kind, options]) => { window.__pick = undefined; window.TripLog.ui.pick[kind]({ ...options, onPick: value => { window.__pick = value; } }, document.querySelector('#itineraryEditView button')); }, [kind, options]);
      const picked = async (id, value) => { await page.locator(id).waitFor({ state: 'hidden' }); assert.equal(await page.evaluate(() => window.__pick), value); }, fits = async id => { const box = await page.locator(id).boundingBox(); assert(box.x >= 0 && box.x + box.width <= width + 1 && box.height <= 845, `${id} fits ${width}`); };
      const hour = page.locator('#skTimePick [data-wheel=hour]'), minute = page.locator('#skTimePick [data-wheel=minute]'), done = () => page.click('#skTimePick [data-act=done]'), at = async (node, value) => assert.equal(await node.getAttribute('aria-valuenow'), String(value));

      await open('time', { title: '출발', value: '23:55', clear: '미정' }); await hour.waitFor(); await fits('#skTimePick'); await at(hour, 23); await at(minute, 55);
      await minute.focus(); await minute.press('ArrowDown'); await at(minute, 0); await hour.focus(); await hour.press('ArrowDown'); await at(hour, 0); await hour.press('End'); await at(hour, 23); await hour.press('Home'); await hour.press('PageDown'); await at(hour, 5); await done(); await picked('#skTimePick', '05:00');
      /* An odd minute from an older record stays selectable; scrolling and a click choose too. */
      await open('time', { value: '09:07' }); await at(minute, 7); const box = await hour.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + 20); await page.mouse.wheel(0, 80); await page.waitForFunction(() => document.querySelector('#skTimePick [data-wheel=hour]').getAttribute('aria-valuenow') === '11');
      await hour.locator('[data-row="12"]').click(); await page.waitForFunction(() => document.querySelector('#skTimePick [data-wheel=hour]').getAttribute('aria-valuenow') === '12'); await done(); await picked('#skTimePick', '12:07');
      /* A wheel still coasting is settled before its value is used. */
      await open('time', { value: '09:00' }); await hour.waitFor(); await page.evaluate(() => { document.querySelector('#skTimePick [data-wheel=hour]').scrollTop = 14 * 40; document.querySelector('#skTimePick [data-act=done]').click(); }); await picked('#skTimePick', '14:00');
      await open('time', { value: '09:00', clear: '미정' }); await page.click('#skTimePick [data-act=clear]'); await picked('#skTimePick', ''); await open('time', { value: '09:00' }); await hour.waitFor(); await page.keyboard.press('Escape'); await picked('#skTimePick', undefined);

      const days = ['2026-09-25', '2026-09-26', '2026-09-27', '2026-09-28'], cell = value => page.locator(`#skDatePick [data-act=date][data-value="${value}"]`);
      await open('date', { title: '날짜', value: days[0], days }); await cell(days[0]).waitFor(); await fits('#skDatePick'); await cell(days[0]).focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await picked('#skDatePick', days[1]);
      await open('date', { value: days[0], days, clear: '미정' }); await page.locator('#skDatePick [data-act=month]').last().click(); await cell('2026-10-01').click(); await picked('#skDatePick', '2026-10-01');

      const rows = [['KRW', '원화'], ['JPY', '엔'], ['USD', '미국 달러'], ['EUR', '유로'], ['TWD', '대만 달러'], ['THB', '바트'], ['VND', '동'], ['GBP', '파운드'], ['<b>X</b>', '<img src=x onerror=alert(1)>']].map(([id, label]) => ({ id, label, note: id })), row = page.locator('#skListPick [data-act=row]');
      await open('list', { title: '통화', value: 'KRW', rows }); await row.first().waitFor(); await fits('#skListPick'); assert.equal(await page.locator('#skListPick img').count(), 0, 'Labels are plain text');
      await page.fill('#skListQuery', 'twd'); assert.equal(await row.count(), 1); await page.fill('#skListQuery', '없는 통화'); assert.equal(await row.count(), 0); await page.fill('#skListQuery', '달러'); assert.equal(await row.count(), 2); await row.last().click(); await picked('#skListPick', 'TWD');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.deepEqual(errors, []); await context.close();
    }
    console.log('PASS shared choosers at 320/390/768/1440: time wheels by key, scroll and tap, odd minutes, coasting, clear, Escape, month grid and list search');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
