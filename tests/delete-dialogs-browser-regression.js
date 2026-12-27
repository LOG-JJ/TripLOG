'use strict';
// Confirmations before something is removed: one compact shape, cancel is the
// safe default, failures keep the record. Isolated fixtures; no live data.
const assert = require('node:assert/strict');
const { launchBrowser, startServer, stopServer, seedTrip, blockExternalRequests, waitForApp } = require('./helpers/browser-fixture');
const user = { id: '00000000-0000-4000-8000-000000000088', email: 'delete-dialogs@example.test' };
const seed = {
  id: 'delete-dialogs', tripName: '오사카·교토 여행', startDate: '2026-10-17', endDate: '2026-10-20', country: '일본', countryCode: 'JP', city: '오사카', travelMode: 'overseas', currencyCode: 'JPY', currencySymbol: '¥', exchangeBase: 100, exchangeRate: 950, travelers: 2,
  entries: [
    { id: 'dinner', date: '2026-10-17', description: '저녁 식사', category: '식비', amount: 38000, paymentMethod: 'card' }, { id: 'fare', date: '2026-10-17', description: '공항 이동', category: '교통', amount: 24000, paymentMethod: 'card' },
    { id: 'failure', date: '2026-10-17', description: '보존할 지출', category: '식비', amount: 12000, paymentMethod: 'card' },
  ],
  itineraryItems: [
    { id: 'castle', date: '2026-10-17', time: '10:00', endTime: '11:30', place: '오사카성 산책', theme: 'sightseeing' },
    { id: 'airport', date: '2026-10-17', time: '12:30', endTime: '13:00', place: '공항에서 숙소로', theme: 'transport', expenseId: 'fare', syncExpense: true, trans: 'train', transits: [{ trans: 'train', duration: 25, cost: 24000 }], duration: 25, cost: 24000 },
    { id: 'restaurant', date: '2026-10-17', time: '18:00', endTime: '19:00', place: '저녁 식사 장소', theme: 'food', expenseId: 'dinner', syncExpense: true },
  ],
  packingList: [], companions: [{ id: 'minsu', name: '민수', individualSpent: 5000 }], settlement: { leaderName: '나', splitMode: 'equal', customShares: {}, itemSplits: {} },
  travelCompanion: { reservations: [{ id: 'hotel', type: 'stay', title: '난바 호텔', date: '2026-10-17', endDate: '2026-10-19', reference: 'FIXTURE' }] },
};

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  const visit = async width => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 844 }, timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' }); context.setDefaultTimeout(10000);
    await blockExternalRequests(context, origin); await seedTrip(context, { origin, user, expiry: Math.floor(Date.now() / 1000) + 3600, seed, marker: 'delete-fixture' });
    const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.stack));
    await page.goto(`${origin}/Travel?page=itinerary&trip=${seed.id}`); await waitForApp(page);
    const confirm = page.locator('#rdConfirm'), gone = selector => page.locator(selector).waitFor({ state: 'hidden' });
    const asked = async kind => { await confirm.waitFor(); assert.equal(await confirm.getAttribute('data-kind'), kind); assert.equal(await page.evaluate(() => document.activeElement.id), 'rdConfirmCancel', 'Cancel is the default'); };
    const cancel = async () => { await page.click('#rdConfirmCancel'); await gone('#rdConfirm'); }, accept = async () => { await page.click('#rdConfirmAccept'); await gone('#rdConfirm'); await page.evaluate(() => window.TripLog.persistence.stateStorage.whenSaved()); };
    return { context, page, confirm, asked, cancel, accept, gone, done: async () => { assert.deepEqual(errors, []); await context.close(); } };
  };

  async function shape() {
    const { page, confirm, asked, cancel, done } = await visit(320);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const kind of await page.evaluate(() => window.TripLog.ui.confirmation.kinds())) {
        await page.evaluate(kind => { window.TripLog.ui.confirmation.ask({ kind, subject: '오사카성 산책' }); }, kind); await asked(kind);
        const box = await confirm.boundingBox(); assert(box.width <= 360 && box.x >= 12 && box.height < 320, `${kind} stays compact at ${width}`);
        for (const button of await confirm.locator('button').all()) assert((await button.boundingBox()).height >= 44);
        await cancel();
      }
    }
    /* A long, untrusted name is plain text and never hides the choice. */
    const name = '<img src=x onerror=alert(1)>아주 긴 여행 이름 '.repeat(20); await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(subject => { window.__answer = null; window.TripLog.ui.confirmation.ask({ kind: 'itinerary', subject }).then(value => { window.__answer = value; }); }, name);
    assert.equal(await page.locator('#rdConfirmSubject').textContent(), name); assert.equal(await confirm.locator('img').count(), 0); assert.equal(await page.locator('#rdConfirmSubject').getAttribute('tabindex'), '0');
    assert.equal(await page.evaluate(() => window.TripLog.ui.confirmation.ask({ kind: 'packing' })), false, 'Only one question at a time'); await cancel(); assert.equal(await page.evaluate(() => window.__answer), false);
    await done();
  }
  async function records() {
    const { page, asked, cancel, accept, gone, done } = await visit(390), item = id => page.evaluate(id => Boolean(findItineraryItem(id)), id), entry = id => page.evaluate(id => Boolean(findEntry(id)), id);
    const plan = id => page.evaluate(id => startItineraryEdit(findItineraryItem(id)), id), remove = '#itineraryEditor [data-act=delete]';
    await plan('castle'); await page.click(remove); await asked('itinerary'); await page.keyboard.press('Enter'); await gone('#rdConfirm'); assert(await page.locator('#itineraryEditor').isVisible()); assert(await item('castle'));
    await page.click(remove); await page.locator('#rdConfirm').waitFor(); await page.keyboard.press('Escape'); await gone('#rdConfirm'); assert(await page.locator('#itineraryEditor').isVisible(), 'Escape closes only the question');
    await page.click(remove); await accept(); await gone('#itineraryEditor'); assert.equal(await item('castle'), false);
    await plan('airport'); await page.click(remove); await asked('itinerary-linked'); assert.match(await page.innerText('#rdConfirmDescription'), /지출도 함께/); await cancel(); assert(await entry('fare'));
    await page.click(remove); await accept(); await gone('#itineraryEditor'); assert.deepEqual([await item('airport'), await entry('fare')], [false, false]);

    await page.evaluate(() => window.TripLog.features.redesign.workspace.navigate('budget')); const cost = id => page.evaluate(id => window.TripLog.features.expenses.sheet.open({ id }), id), drop = page.locator('#expenseEditor [data-act=delete]');
    await cost('dinner'); await drop.click(); await asked('expense'); await cancel(); assert(await entry('dinner')); await drop.click(); await accept(); await gone('#expenseEditor'); assert.deepEqual([await entry('dinner'), await item('restaurant')], [false, true], 'The plan stays when its expense goes');
    await cost('failure'); await page.evaluate(() => { window.__save = window.TripLogSyncRepository.save; window.TripLogSyncRepository.save = async () => { throw new Error('QuotaExceededError fixture'); }; });
    await drop.click(); await accept(); await page.locator('.sk-toast, .tl-toast, [role=status]').filter({ hasText: '실패' }).first().waitFor(); assert(await entry('failure'), 'A failed removal keeps the expense'); assert(await page.locator('#expenseEditor').isVisible());
    await page.evaluate(() => { window.TripLogSyncRepository.save = window.__save; }); await drop.click(); await accept(); await gone('#expenseEditor');

    /* Someone with money from an older version is not removed by accident. */
    await page.evaluate(() => { window.TripLog.features.redesign.workspace.navigate('settings'); window.TripLog.features.settings.workspace.openMembers(); }); const person = page.locator('#settingsMembers [data-act=name-remove]').first();
    await person.click(); assert.equal(await page.locator('#rdConfirm').isVisible(), false); assert.equal(await page.evaluate(() => state.companions[0].individualSpent), 5000);
    await page.evaluate(() => { state.companions[0].individualSpent = 0; }); await person.click(); await asked('companion'); await cancel(); await person.click(); await accept(); await page.waitForFunction(() => state.companions.length === 0); await page.keyboard.press('Escape');

    await page.evaluate(() => { window.TripLog.features.redesign.workspace.navigate('itinerary'); startItineraryEdit(findItineraryItem('restaurant')); }); await page.fill('#itineraryMemoInput', '작성 중인 메모');
    await page.waitForFunction(async () => (await window.TripLog.sync.drafts.list(state.id)).length === 1); await page.reload(); await waitForApp(page); await page.evaluate(() => window.TripLog.sync.statusUi.open('recovery'));
    const draft = page.locator('#triplogSyncStatus .sync-conflict').filter({ hasText: '작성 중인 메모' }).getByRole('button', { name: '초안 삭제' }); await draft.click(); await asked('draft'); await cancel(); await draft.click(); await accept(); await draft.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(async () => (await window.TripLog.sync.drafts.list(state.id)).length), 0); await page.locator('#triplogSyncStatus .sync-close').click();

    await page.evaluate(() => { saveGoogleGeocodingApiKey('fixture-map-key'); window.TripLog.features.settings.sheets.openConnection(); }); const key = page.locator('#settingsConnection [data-act=map-clear]');
    await key.click(); await asked('map-key'); await cancel(); assert(await page.evaluate(() => hasGoogleGeocodingApiKey())); await key.click(); await accept(); await page.waitForFunction(() => !hasGoogleGeocodingApiKey());
    await page.reload(); await waitForApp(page); assert.deepEqual(await page.evaluate(() => [state.entries.length, state.itineraryItems.filter(row => row.theme !== 'lodging').map(row => row.id)]), [0, ['restaurant']], 'Removals survive a reload');
    await done();
  }
  async function shared() {
    const { page, asked, cancel, accept, done } = await visit(390);
    await page.evaluate(async user => {
      window.__sent = []; const S = window.TripLog.sync.controller;
      S.request = async kind => kind === 'members' ? { members: [{ user_id: user.id, display_name: '나', role: 'owner' }, { user_id: 'fixture-member', display_name: '지은', role: 'editor' }] } : { history: [] };
      S.engine.control = async (id, action, value) => { window.__sent.push([action, value]); return {}; }; S.engine.refresh = async () => {};
      state.collaboration = { ...state.collaboration, members: [{ id: user.id, name: '나', role: 'owner' }, { id: 'fixture-member', name: '지은', role: 'editor' }] }; await saveAndRender();
      await window.TripLogSyncRepository.update(state.id, record => ({ ...record, serverId: 'fixture-shared-trip', role: 'owner' }));
      state.collaboration = { ...state.collaboration, members: [{ id: user.id, name: '나', role: 'owner' }, { id: 'fixture-member', name: '지은', role: 'editor' }] };
      window.TripLog.sync.statusUi.open('comments');
    }, user);
    await page.fill('#triplogCommentText', '9시 로비'); await page.getByRole('button', { name: '댓글 남기기' }).click(); const comment = page.getByRole('button', { name: '댓글 삭제' });
    await comment.click(); await asked('comment'); await cancel(); assert.equal(await comment.count(), 1); await comment.click(); await accept(); await comment.waitFor({ state: 'detached' }); await page.locator('#triplogSyncStatus .sync-close').click();
    const out = () => page.evaluate(user => { state.collaboration = { ...state.collaboration, members: [{ id: user.id, name: '나', role: 'owner' }, { id: 'fixture-member', name: '지은', role: 'editor' }] }; window.TripLog.features.settings.sheets.role('fixture-member'); }, user), pick = () => page.locator('dialog[open]').last().getByText('내보내기', { exact: true }).click();
    await out(); await pick(); await asked('member'); await cancel(); assert.deepEqual(await page.evaluate(() => window.__sent), []);
    await out(); await pick(); await accept(); await page.waitForFunction(() => window.__sent.length === 1); assert.deepEqual(await page.evaluate(() => window.__sent[0]), ['member', { userId: 'fixture-member', role: 'remove' }]);
    await page.evaluate(() => window.TripLogSyncRepository.update(state.id, record => ({ ...record, role: 'editor' }))); const leave = () => page.evaluate(() => { window.TripLog.features.settings.sheets.leave(); });
    await leave(); await asked('leave'); await cancel(); assert.equal(await page.evaluate(() => window.__sent.length), 1); await leave(); await accept(); await page.waitForFunction(() => window.__sent.some(row => row[0] === 'leave') && window.TripLogSyncRepository.cached('delete-dialogs').hidden);
    await done();
  }
  try {
    await Promise.all([shape, records, shared].map(run => run().catch(error => { console.error(run.name, error); process.exitCode = 1; })));
    if (!process.exitCode) console.log('PASS deletion dialogs: every kind at 320/390/1440, safe default, long names, linked records, failed saves, people, drafts, map key, comments, members and leaving');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
