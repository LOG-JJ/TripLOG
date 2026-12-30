'use strict';
// Closing any window gives the page its scrolling back; while one is open the
// page behind stays still. Native touch and wheel input on isolated fixtures.
const assert = require('node:assert/strict');
const { launchBrowser, startServer, stopServer, seedTrip, blockExternalRequests, waitForApp } = require('./helpers/browser-fixture');
const seed = { id: 'scroll-lock', tripName: '스크롤 검증', city: '오사카', country: '일본', countryCode: 'JP', travelMode: 'overseas', startDate: '2026-10-17', endDate: '2026-10-19', entries: [], companions: [], packingList: [],
  itineraryItems: Array.from({ length: 12 }, (_, index) => ({ id: `stop-${index}`, date: '2026-10-17', time: `${String(8 + index).padStart(2, '0')}:00`, place: `검증 장소 ${index + 1}`, theme: 'sightseeing', memo: '창 전환 후 스크롤', createdAt: index })),
  travelCompanion: { reservations: [{ id: 'pass', type: 'activity', title: '입장권', date: '2026-10-17', time: '09:00', reference: 'SCROLL' }] } };

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    await Promise.all([390, 320, 1440].map(async width => {
      const mobile = width < 600, context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: mobile ? 700 : 760 }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce' }); context.setDefaultTimeout(12000);
      await blockExternalRequests(context, origin); await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000077', email: 'scroll@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed, marker: 'scroll-fixture' });
      const page = await context.newPage(), errors = [], cdp = await context.newCDPSession(page); page.on('pageerror', error => errors.push(error.message));
      const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))), touch = (type, points = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      const swipe = async () => { if (mobile) { await touch('touchStart', [{ x: width / 2, y: 520 }]); for (let i = 1; i <= 7; i++) { await touch('touchMove', [{ x: width / 2, y: 520 - i * 35 }]); await frame(); } await touch('touchEnd'); } else { await page.mouse.move(width / 2, 500); await page.mouse.wheel(0, 300); } await page.waitForTimeout(120); };
      const locked = async label => { assert(await page.locator('dialog[open]').count(), label); await page.waitForTimeout(400); const y = await page.evaluate(() => scrollY); await swipe(); assert.equal(await page.evaluate(() => scrollY), y, `${label}: the page behind stays still`); };
      const scrolls = async label => {
        /* The browser reports a close up to a quarter of a second later; a swipe already under way would be cut short. */
        await page.waitForTimeout(350); await frame(); assert.equal(await page.locator('dialog[open]').count(), 0, label); await page.evaluate(() => scrollTo(0, 0)); const room = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight); if (room < 2) return;
        await swipe(); assert(await page.evaluate(() => scrollY) >= Math.min(30, room) - 1, `${label}: the page scrolls again`); await page.evaluate(() => scrollTo(0, 0));
      };
      const editor = page.locator('#itineraryEditor'), confirm = page.locator('#rdConfirm'), gone = node => node.waitFor({ state: 'hidden' }), edit = async () => { await page.evaluate(() => startItineraryEdit(state.itineraryItems[0])); await editor.waitFor(); };
      await page.goto(`${origin}/Travel?page=itinerary&trip=${seed.id}`); await waitForApp(page); await page.locator('#itineraryEditView [data-stop]').first().waitFor(); assert.equal(await page.locator('#itineraryEditView [data-stop]').count(), 12); await scrolls('Day view');

      await edit(); await locked('Editor'); await page.click('#itineraryEditor [data-act=delete]'); await confirm.waitFor(); await locked('Question over the editor'); await page.click('#rdConfirmCancel'); await gone(confirm); await locked('Editor after declining'); await page.keyboard.press('Escape'); await gone(editor); await scrolls('Decline and close');
      await edit(); await page.click('#itineraryEditor [data-act=delete]'); await page.click('#rdConfirmAccept'); await gone(editor); await page.waitForFunction(() => state.itineraryItems.length === 11); await scrolls('Remove a stop');
      await edit(); await page.click('#itineraryEditor [data-act=delete]'); await confirm.waitFor(); await page.keyboard.press('Escape'); await gone(confirm); await page.click('#itinerarySubmitButton'); await gone(editor); await scrolls('Escape, then save');

      await page.evaluate(() => window.TripLog.features.travelCompanion.workspace.open('wallet')); if (mobile) { await page.evaluate(() => window.TripLog.features.travelCompanion.workspace.showReservation('manual:pass')); await page.locator('dialog[open]').waitFor(); await locked('Ticket'); await page.keyboard.press('Escape'); } await scrolls('Close the ticket');
      await page.evaluate(() => window.TripLog.features.redesign.workspace.navigate('settings')); await page.evaluate(() => window.TripLog.sync.statusUi.open('notes')); await page.locator('#triplogSyncStatus').waitFor(); await locked('Shared notes'); await page.locator('#triplogSyncStatus .sync-close').click(); await scrolls('Close shared notes');

      /* A tall window scrolls inside while the page behind does not. */
      await page.evaluate(() => { window.TripLog.features.redesign.workspace.navigate('itinerary'); }); await edit(); const moved = await editor.evaluate(node => { const box = [node, ...node.querySelectorAll('*')].find(el => el.scrollHeight > el.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(el).overflowY)); if (!box) return true; box.scrollTop = 200; return box.scrollTop > 0; }); assert(moved);
      await page.keyboard.press('Escape'); await gone(editor); await scrolls('Last close'); assert.deepEqual(errors, []); await context.close();
    }));
    console.log('PASS scroll recovery: nested question, removal, save, ticket and shared notes with touch and wheel at 320/390/1440px');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
