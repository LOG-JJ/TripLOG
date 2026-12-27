'use strict';
// Accounts, invitations, settings, saved points, conflicts and removal, against
// an isolated server and synthetic trips. No live account or trip is used.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { launchBrowser, fixtureToken, seedTrip, startServer, stopServer, waitForApp } = require('./helpers/browser-fixture');
const user = { id: '00000000-0000-4000-8000-000000000097', email: 'settings@example.test', user_metadata: { display_name: '서윤' } }, expiry = Math.floor(Date.now() / 1000) + 3600, token = fixtureToken(user, expiry);
const stop = (id, time, endTime, place) => ({ id, date: '2026-11-03', time, endTime, place, location: place, theme: 'sightseeing', memo: '입장권', trans: 'none', transits: [], duration: 0, cost: 0, createdAt: 1 });
const seed = () => ({ id: 'settings-fixture', tripName: '설정 검증', country: '일본', countryCode: 'JP', city: '도쿄', travelMode: 'overseas', currencyCode: 'JPY', currencySymbol: '¥', currencyUnit: '엔', exchangeBase: 100, exchangeRate: 950, startDate: '2026-11-02', endDate: '2026-11-04', travelers: 2, totalBudget: 1000000,
  companions: [{ id: 'c1', name: '지민', individualSpent: 0 }], packingList: [], itineraryItems: [stop('a', '10:00', '11:00', '메이지 신궁'), stop('b', '13:00', '14:00', '시부야')],
  entries: [{ id: 'gift', date: '2026-11-03', paymentDate: '2026-11-03', category: '쇼핑', description: '백화점', amount: 38000, currency: 'KRW', mode: 'domestic', payment: '카드', payerKey: 'leader', createdAt: 1 }] });

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser();
  const visit = async (width, { invite = 'open', ready = false } = {}) => {
    const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: width < 768, reducedMotion: 'reduce', acceptDownloads: true, viewport: { width, height: 900 }, timezoneId: 'Asia/Seoul' }); context.setDefaultTimeout(15000);
    const asked = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url()); if (url.origin === origin) return route.continue();
      if (route.request().method() !== 'GET' && route.request().method() !== 'OPTIONS') asked.push([url.pathname, route.request().postDataJSON?.() || {}, url.search]);
      if (url.pathname === '/auth/v1/settings') return route.fulfill({ json: { external: { google: true, kakao: false } } });
      if (url.pathname === '/auth/v1/token') return route.fulfill({ status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } });
      if (url.pathname === '/auth/v1/signup' || url.pathname === '/auth/v1/user') return route.fulfill({ json: user });
      if (url.pathname === '/auth/v1/recover') return route.fulfill({ json: {} });
      if (url.pathname === '/functions/v1/triplog-sync' && invite !== 'off') {
        const { action } = route.request().postDataJSON();
        if (action === 'resolve') return invite === 'gone' ? route.fulfill({ status: 400, json: { code: 'INVALID_INVITE', error: 'INVALID_INVITE' } }) : route.fulfill({ json: { protocolVersion: 2, invite: { trip_id: 't', trip_name: '도쿄 가을', expires_at: new Date(Date.now() + 9 * 864e5).toISOString(), invite_role: 'editor' } } });
        return route.fulfill({ json: { protocolVersion: 2, trips: [] } });
      }
      return route.abort();
    });
    if (ready) await seedTrip(context, { origin, user, expiry, token, seed: seed(), marker: 'settings-seed' });
    const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.stack));
    return { context, page, asked, errors, done: async () => { assert.deepEqual(errors, []); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `overflow at ${width}`); await context.close(); } };
  };

  async function account(width) {
    const { page, asked, done } = await visit(width); await page.goto(`${origin}/Travel?page=itinerary`); await page.waitForFunction(() => document.documentElement.dataset.appReady === 'true' && document.querySelector('#entrySplash')?.hidden !== false);
    /* A wrong password keeps the address and offers a new one. */
    await page.fill('#authGateEmailInput', user.email); await page.fill('#authGatePasswordInput', 'wrong-password'); await page.click('#authGateSubmitButton');
    await page.locator('#authGateStatus:not([hidden])').waitFor(); await page.waitForFunction(() => document.querySelector('#authGateStatus').textContent.trim().length > 3); assert.equal(await page.inputValue('#authGateEmailInput'), user.email);
    /* Only providers the server has switched on are offered. */
    await page.waitForFunction(() => /Google/i.test(document.querySelector('#authGateSocial').textContent + document.querySelector('#authGateSocial').innerHTML)); assert.doesNotMatch(await page.innerHTML('#authGateSocial'), /kakao/i);
    await page.click('#authGateForgotButton'); await page.locator('#authGateMail:visible').waitFor(); assert.ok(asked.some(([where]) => where === '/auth/v1/recover')); assert.equal(await page.inputValue('#authGateEmailInput'), user.email);
    await page.click('#authGateBack'); await page.click('#authModeSignup'); await page.fill('#authGateNameInput', '서윤'); await page.fill('#authGateEmailInput', user.email); await page.fill('#authGatePasswordInput', 'password12'); await page.fill('#authGatePasswordConfirmInput', 'password13'); await page.click('#authGateSubmitButton');
    assert.ok(!asked.some(([where]) => where === '/auth/v1/signup'), 'two different passwords never reach the server');
    await page.fill('#authGatePasswordConfirmInput', 'password12'); await page.click('#authGateSubmitButton'); await page.locator('#authGateMail:visible').waitFor(); assert.equal(asked.find(([where]) => where === '/auth/v1/signup')[1].data.display_name, '서윤');
    await done();
  }
  async function invitation(width) {
    for (const invite of ['open', 'gone']) {
      const { page, asked, done } = await visit(width, { invite, ready: true }); await page.goto(`${origin}/Travel?page=overview&invite=abcdefabcdef`); await page.locator('#tripInviteAcceptModal[open]').waitFor(); await page.waitForFunction(open => new RegExp(open ? '도쿄 가을' : '만료').test(document.querySelector('#tripInviteAcceptModal').innerText), invite === 'open');
      assert.ok(!asked.some(([, body]) => body.action === 'accept'), 'opening an invitation does not join it');
      if (invite === 'open') { await page.click('#tripInviteLaterButton'); await page.waitForFunction(() => !document.querySelector('#tripInviteAcceptModal').open); assert.doesNotMatch(page.url(), /invite=/); }
      await done();
    }
  }
  async function settings(width) {
    const { page, context, done } = await visit(width, { invite: 'off', ready: true }), wide = width > 1000, act = name => page.locator(`#settingsPage [data-act="${name}"]`).first(), saved = async run => { await page.waitForFunction(run); };
    await page.goto(`${origin}/Travel?page=settings`); await waitForApp(page); await page.locator('#settingsPageBody [data-act]').first().waitFor();
    /* People who only share the costs. */
    if (!wide) await act('members').click(); const people = wide ? page.locator('#settingsPage') : page.locator('#settingsMembers');
    await people.locator('#settingsNameOnly').fill('도현'); await people.locator('[data-act=name-add]').click(); await saved(() => state.companions.some(row => row.name === '도현'));
    await people.locator('[data-act=name-edit][data-id=c1]').first().click(); await page.fill('#settlementName', '지민이'); await page.locator('#settingsName [data-act=save]').click(); await saved(() => state.companions[0].name === '지민이');
    if (!wide) { await page.locator('#settingsName').waitFor({ state: 'hidden' }); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#settingsMembers').open); }
    /* The rate applies from the next expense; earlier amounts stay. */
    await act('currency').click(); await page.fill('#settingsRate', '1010'); await page.locator('#settingsCurrency [data-act=save]').click(); await saved(() => state.exchangeRate === 1010); assert.equal(await page.evaluate(() => state.entries[0].amount), 38000);
    /* A saved point comes back as a trip of its own. */
    await page.evaluate(() => window.TripLog.features.settings.history.open()); await page.locator('#settingsHistory [data-act=point-save], #settingsPage [data-act=point-save]').last().click(); await saved(() => historyRecords.some(row => row.state?.id === 'settings-fixture'));
    const file = page.waitForEvent('download'); await page.locator('#settingsHistory [data-act=export]').first().click(); const kept = JSON.parse(fs.readFileSync(await (await file).path(), 'utf8')); assert.equal(kept.trips.find(row => row.id === 'settings-fixture').exchangeRate, 1010);
    await page.evaluate(() => { const row = historyRecords.find(item => item.state?.id === 'settings-fixture'); window.TripLog.features.settings.history.show(`save:${row.id}`); }); await page.locator('#settingsPoint [data-act=restore]').click();
    await page.waitForFunction(() => document.querySelector('#rdConfirm')?.open || document.querySelector('dialog[open] [data-confirm]') || state.id !== 'settings-fixture'); if (await page.evaluate(() => state.id === 'settings-fixture')) await page.locator('#rdConfirm').getByRole('button', { name: '복원' }).click();
    await saved(() => state.id !== 'settings-fixture' && state.itineraryItems.length === 2 && activePage === 'overview'); assert.equal(await page.evaluate(() => window.TripLog.persistence.stateStorage.getTrips().length), 2);
    /* A clash is settled field by field. */
    await page.evaluate(async () => {
      const M = window.TripLogSyncModel;
      await window.TripLogSyncRepository.update(state.id, record => {
        const base = M.encode(record.snapshot), item = record.snapshot.itineraryItems[0], key = M.key('itinerary', item.id), mine = { 'g:schedule': { ...base[key].fields['g:schedule'], time: '12:00', endTime: '13:00' }, 'p:memo': '현장 구매' };
        for (const row of Object.values(base)) Object.assign(row, { version: 2, fieldVersions: {} });
        record.base = base; record.conflicts = [{ id: 'c1', source: 'server', intentId: 'q1', createdAt: Date.now(), details: [], patches: [{ kind: 'itinerary', id: item.id, action: 'patch', before: {}, fields: mine }] }]; return record;
      }); window.TripLog.sync.statusUi.open();
    });
    const clash = page.locator('#syncConflict'); await clash.locator('[data-act=all][data-value=server]').click(); await clash.locator('[data-act=side][data-key*="g:schedule"][data-value=local]').click(); await clash.locator('[data-act=save]').click();
    await page.waitForFunction(() => !window.TripLogSyncRepository.cached(state.id).conflicts.length); await saved(() => state.itineraryItems[0].time === '12:00'); assert.equal(await page.evaluate(() => state.itineraryItems[0].memo), '입장권', 'the unpicked note stays as it was shared');
    /* Without a connection the app says so and keeps what was written. */
    await context.setOffline(true); await page.waitForFunction(() => navigator.onLine === false); await page.evaluate(() => window.TripLog.sync.statusUi.open()); await page.locator('#syncOffline').waitFor(); await context.setOffline(false); await page.waitForFunction(() => !document.querySelector('#syncOffline')?.open);
    /* Removing a trip offers a backup first and leaves the others. */
    await page.evaluate(() => window.TripLog.features.redesign.workspace.navigate('settings')); await act('trip-delete').click(); const removal = page.locator('#tripDelete'); assert.equal(await removal.locator('[data-act=backup]').getAttribute('aria-checked'), 'true');
    await removal.locator('[data-act=cancel]').click(); assert.equal(await page.evaluate(() => window.TripLog.persistence.stateStorage.getTrips().length), 2);
    await act('trip-delete').click(); const backup = page.waitForEvent('download'); await removal.locator('[data-act=accept]').click(); await backup; await page.waitForFunction(() => window.TripLog.persistence.stateStorage.getTrips().length === 1); assert.equal(await page.evaluate(() => window.TripLog.persistence.stateStorage.getTrips()[0].id), 'settings-fixture');
    await done();
  }
  try {
    await Promise.all([390, 1440].flatMap(width => [account, invitation, settings].map(run => run(width).catch(error => { console.error(run.name, width, error); process.exitCode = 1; }))));
    if (!process.exitCode) console.log('settings browser regression: accounts, invitations, people, rate, saved points, conflicts, offline, removal ok');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
