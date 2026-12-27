'use strict';
// Travel tools: what each one works out, what it writes to the trip, and what
// stays on this device. Isolated fixtures; no live data.
const assert = require('node:assert/strict'), fs = require('node:fs');
const { launchBrowser, seedTrip, blockExternalRequests, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');
const stop = (id, date, time, endTime, place, theme, extra = {}) => ({ id, date, time, endTime, place, location: place, theme, memo: '', trans: 'none', transits: [], duration: 0, cost: 0, createdAt: 1, ...extra });
const seed = () => ({ id: 'tools-fixture', tripName: '도구 검증', country: '일본', countryCode: 'JP', city: '도쿄', travelMode: 'overseas', currencyCode: 'JPY', currencySymbol: '¥', currencyUnit: '엔', exchangeBase: 100, exchangeRate: 950, exchangeRateSource: '수동 입력', startDate: '2026-11-02', endDate: '2026-11-04',
  companions: [{ id: 'c1', name: '지민', individualSpent: 0 }], packingList: [{ id: 'p1', name: '여권', checked: true }, { id: 'p2', name: '우산', checked: false }, { id: 'p3', name: '상비약', checked: false }],
  travelCompanion: { timeZone: 'Asia/Tokyo', reservations: [{ id: 'home', type: 'transport', transportKind: 'flight', title: '귀국', from: 'NRT', to: 'ICN', date: '2026-11-04', time: '13:10', endTime: '15:40', reference: 'ZG9999', status: 'confirmed' }] },
  itineraryItems: [stop('a', '2026-11-03', '10:00', '11:00', '메이지 신궁', 'sightseeing', { voucherCode: 'SECRET-1' }), stop('b', '2026-11-03', '16:00', '17:00', '시부야', 'shopping', { trans: 'transit', duration: 30, transits: [{ id: 't', trans: 'subway', duration: 30, lineName: '긴자선', cost: 210 }] }), stop('c', '2026-11-04', '18:00', '19:00', '공원', 'sightseeing', { trans: 'transit', duration: 20, transits: [{ id: 'u', trans: 'bus', duration: 20, lineName: '64', cost: 300 }] })],
  entries: [{ id: 'gift', date: '2026-11-03', paymentDate: '2026-11-03', category: '쇼핑', description: '백화점', amount: 38000, foreignAmount: 4000, currency: 'JPY', exchangeRate: 950, exchangeBase: 100, mode: 'overseas', paymentMethod: 'card', payerKey: 'leader', note: '', createdAt: 1 }], settlement: {} });

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  try {
    await Promise.all([390, 1440].map(async width => {
      const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', acceptDownloads: true, viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' }); context.setDefaultTimeout(8000);
      await seedTrip(context, { origin, user: { id: '00000000-0000-4000-8000-000000000098', email: 'tools@example.test' }, expiry: Math.floor(Date.now() / 1000) + 3600, seed: seed(), marker: `tools-${width}` }); await blockExternalRequests(context, origin);
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.stack)); await page.clock.setFixedTime(new Date('2026-11-03T15:25:00+09:00'));
      const root = '#travelPage-sketch', text = selector => page.innerText(`${root} ${selector || ''}`), data = () => page.evaluate(() => JSON.parse(JSON.stringify(state))), open = async id => { await page.evaluate(id => TripLog.features.travelCompanion.tools.open(id), id); await page.locator(`[data-key="tool-${id || 'bag'}"]`).waitFor(); }, tap = selector => page.click(`${root} ${selector}`), saved = () => page.waitForFunction(() => !document.querySelector('#toolForm[open]')), form = async values => { for (const [key, value] of Object.entries(values)) await page.fill(`#toolForm-${key}`, value); await page.click('#toolForm [data-act=save] >> nth=0'); await saved(); };
      await page.goto(`${origin}/Travel?page=travel&travelTab=tools&travelTool=ToolCurrency`); await waitForApp(page); await page.locator('[data-key="tool-ToolCurrency"]').waitFor();

      /* The calculator follows the trip's own rate and hands over to an expense. */
      for (const key of ['2', '4', '00']) await tap(`[data-act=cur-key][data-value="${key}"]`); assert.match(await text(), /22,800/); await tap('[data-act=cur-key][data-value=split]'); assert.match(await text(), /11,400/);
      await tap('[data-act=cur-spend]'); await page.fill('#expenseName', '간식'); await page.locator('#expenseEditor [data-act=save], #moneyPage aside [data-act=save]').first().click(); await page.waitForFunction(() => state.entries.length === 2); const snack = (await data()).entries.find(row => row.description === '간식'); assert.deepEqual([snack.foreignAmount, snack.amount, snack.currency], [1200, 11400, 'JPY']);

      /* A tool has its own address: Back leaves it, a reload keeps it. */
      await open(''); await tap('[data-act=tool][data-id=Packing] >> nth=0'); await page.waitForURL(/travelTool=Packing/); await page.goBack(); await page.locator('[data-key="tool-bag"]').waitFor(); assert.doesNotMatch(page.url(), /travelTool/); await page.goForward(); await page.locator('[data-key="tool-Packing"]').waitFor();
      await tap('[data-act=pack-check][data-id=p2]'); await page.waitForFunction(() => state.packingList.find(row => row.id === 'p2').checked); await page.fill('#toolPackName', '필름'); await page.press('#toolPackName', 'Enter'); await page.waitForFunction(() => state.packingList.some(row => row.name === '필름'));
      const film = (await data()).packingList.find(row => row.name === '필름').id; await tap(`[data-act=pack-edit][data-id="${film}"]`); await page.click('#toolForm [data-act=set][data-value="companion:c1"]'); await page.click('#toolForm [data-act=set][data-value=yes]'); await form({ note: '기내 휴대' }); await tap('[data-act=pack-only][data-value=buy]'); assert.equal(await page.locator(`${root} [data-pack]`).count(), 1); await tap('[data-act=pack-only][data-value=all]');
      await page.locator(`${root} [data-pack="${film}"] [data-pack-grip]`).focus(); await page.keyboard.press('Alt+ArrowUp'); await page.waitForFunction(id => { const list = state.packingList.map(row => row.id); return list.indexOf(id) < list.indexOf('p3'); }, film); await page.reload(); await waitForApp(page); await page.locator('[data-key="tool-Packing"]').waitFor(); const kept = (await data()).packingList.find(row => row.id === film); assert.deepEqual([kept.owner, kept.buy, kept.note, kept.checked], ['companion:c1', true, '기내 휴대', false]);
      await tap('[data-act=pack-edit][data-id=p3]'); await page.click('#toolForm [data-act=remove]'); await page.waitForFunction(() => !state.packingList.some(row => row.id === 'p3')); await page.locator('.toss-toast button').first().click(); await page.waitForFunction(() => state.packingList.some(row => row.name === '상비약'));

      /* Bags are shared; the code that opens the locker is not. */
      await open('Locker'); await tap('[data-act=bag-new] >> nth=0'); await form({ spot: 'B2-17', where: '도쿄역 지하 1층', what: '쇼핑백', count: '3', price: '800', code: '4821' }); assert.match(await text(), /B2-17[\s\S]*¥800/); assert.doesNotMatch(await text(), /4821/); await tap('[data-act=bag-code]'); assert.match(await text(), /4821/);
      let share = (await data()).settlement.customShares; const bag = Object.entries(share).find(([key]) => key.startsWith('tool:locker:'))[1]; assert.deepEqual([bag.spot, bag.count, bag.price, bag.coin], ['B2-17', 3, 800, 'JPY']); assert(!JSON.stringify(await data()).includes('4821'), 'the code stays on this device'); await tap('[data-act=bag-done]'); await page.waitForFunction(() => Object.entries(state.settlement.customShares).some(([key, row]) => key.startsWith('tool:locker:') && row.done)); assert.match(await text(), /맡긴 짐 없음/);
      await open('TransitCard'); await tap('[data-act=card-edit]'); await form({ balance: '100' }); assert.match(await text(), /¥200 부족/); await tap('[data-act=card-add] >> nth=0'); assert.equal(await page.inputValue('#toolForm-amount'), '1000'); await page.click('#toolForm [data-act=set][data-value=no]'); await page.click('#toolForm [data-act=save]'); await saved(); await page.waitForFunction(() => state.settlement.customShares['tool:card:leader'].balance === 1100); assert.equal((await data()).entries.length, 2);

      /* Coins, tips and refunds. */
      await open('CoinPurse'); for (const value of [500, 100, 100, 50, 10, 5, 1]) await tap(`[data-act=coin][data-value="${value}"][data-step="1"]`); await page.fill('#toolCoinPrice', '665'); assert.match(await text(), /5개/); await tap('[data-act=coin-paid]'); assert.match(await text(), /지갑\s*¥101/);
      await open('ToolTip'); await tap('[data-act=goto][data-id=US]'); await page.fill('#toolTipBill', '84'); assert.match(await text(), /\$15\.12[\s\S]*\$99\.12[\s\S]*\$49\.56/); await tap('[data-act=tip-rate][data-value=own]'); await page.fill('#toolTipOwn', '10'); assert.match(await text(), /\$92\.40/); await page.evaluate(() => TripLog.features.travelCompanion.toolsStore.keep({ place: 'trip' }));
      await open('TaxFree'); assert.match(await text(), /¥1,000 부족/); await tap('[data-act=tax-plan]'); await page.waitForFunction(() => state.itineraryItems.some(item => item.place === '세금 환급' && item.date === '2026-11-04'));

      /* The way: a leg of the plan, an alarm that rings, the airport counted back. */
      await open('StopAlarm'); assert.match(await text(), /공원/); await tap('[data-act=ride-lead][data-value="5"]'); await tap('[data-act=ride-alarm]'); const at = await page.evaluate(() => TripLog.features.travelCompanion.toolsStore.alarmOf('ride').at), want = Date.parse('2026-11-04T18:00:00+09:00'); assert(at < want && at > Date.parse('2026-11-03T15:25:00+09:00'), new Date(at).toISOString());
      await page.clock.setFixedTime(new Date(at + 1000)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.locator('#toolAlarm[open]').waitFor(); await page.click('#toolAlarm [data-act=close] >> nth=0'); await page.clock.setFixedTime(new Date('2026-11-03T15:25:00+09:00'));
      await open('AirportTime'); assert.match(await text(), /10:25/); await page.locator('#toolAirSpare').evaluate(node => { node.value = '120'; node.dispatchEvent(new Event('input', { bubbles: true })); }); assert.match(await text(), /10:10/);

      /* Looking up. */
      await open('ToolTime'); assert.match(await text(), /런던[\s\S]*6:25[\s\S]*뉴욕[\s\S]*1:25/); await open('ToolUnits'); await tap('[data-act=goto], [data-act=unit-kind][data-value=temp]'); await page.fill('#toolUnit1', '68'); assert.equal(await page.inputValue('#toolUnit0'), '20'); await tap('[data-act=unit-kind][data-value=distance]'); await page.fill('#toolUnit0', '10'); assert.equal(await page.inputValue('#toolUnit1'), '16.09');
      await open('ToolSun'); await page.waitForFunction(() => /16:4\d/.test(document.querySelector('#travelPage-sketch').innerText)); await open('CarryOn'); await page.fill('#toolCarry', '30000mah'); assert.match(await text(), /111 Wh[\s\S]*승인 필요/); await page.fill('#toolCarry', '육포'); assert.match(await text(), /반입 금지/);
      await open('ToolWifi'); await page.fill('#toolWifiName', 'Hotel-Guest'); await page.fill('#toolWifiKey', 'sample-only'); await page.locator(`${root} [aria-label="Wi-Fi 연결 QR"]`).waitFor(); await open('ToolTime'); await open('ToolWifi'); assert.equal(await page.inputValue('#toolWifiKey'), '');

      /* The calendar file rings half an hour ahead and hides booking codes. */
      await open('ToolCalendar'); await tap('[data-act=cal-to][data-value=file]'); const take = async () => { const waiting = page.waitForEvent('download'); await tap('[data-act=cal-out]'); return fs.readFileSync(await (await waiting).path(), 'utf8'); }, file = await take(); assert.match(file, /TRIGGER:-PT30M/); assert.doesNotMatch(file, /SECRET-1/); await tap('[data-act=cal-set][data-value=codes]'); assert.match(await take(), /SECRET-1/);

      /* Pins are kept for this device. */
      await open(''); await tap('[data-act=arrange]'); await tap('[data-act=pin][data-id=ToolWifi], [data-pin=ToolWifi]'); await tap('[data-act=arrange-done]'); await page.reload(); await waitForApp(page); await page.locator('[data-key="tool-bag"]').waitFor(); assert(await page.evaluate(wide => TripLog.features.travelCompanion.toolsStore.get()[wide ? 'wide' : 'pins'].includes('ToolWifi'), width > 1000));
      for (const id of ['', 'StopAlarm', 'ToolCurrency', 'AirportTime', 'ToolUnits']) { await open(id); const [all, room] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(all <= room, `${id || 'bag'} fits ${width}`); }
      assert.deepEqual(errors, []); await context.close();
    }));
    console.log('PASS travel tools: rates and expenses, own address, packing fields and order, lockers with a local code, cards, coins, tips, refunds, alarms, airport, clocks, units, sun, carry-on, Wi-Fi, calendar file and pins at 390 and 1440px.');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
