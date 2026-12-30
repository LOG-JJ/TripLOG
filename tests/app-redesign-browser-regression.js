// Overview, quick add and search on synthetic trips. Production services are blocked.
const assert = require('node:assert/strict');
const path = require('node:path');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { createTripHeaderPreview } = require('../scripts/preview-trip-header');
const { launchBrowser, startServer, stopServer, waitForApp, blockExternalRequests } = require('./helpers/browser-fixture');
const fixtures = require('./fixtures/app-redesign');
const output = artifactDirectory('app-redesign');
const during = '2026-11-03T15:25:00+09:00', before = '2026-10-28T15:25:00+09:00';

async function main() {
  const servers = await Promise.all([during, before].map(now => startServer(() => createTripHeaderPreview({ fixtures, now, displayName: '서윤' }))));
  const browser = await launchBrowser();
  const errors = [];
  const open = async ({ origin }, trip, width, height = 844, page_ = 'overview') => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height }, timezoneId: 'Asia/Seoul', locale: 'ko-KR', permissions: ['clipboard-read', 'clipboard-write'] });
    context.setDefaultTimeout(30000);
    await blockExternalRequests(context, origin);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/Travel?page=${page_}&trip=redesign-${trip}`); await waitForApp(page);
    await page.locator('#rdOverview .tk-heading').first().waitFor({ state: 'attached' });
    return page;
  };
  const fits = (page, label) => page.evaluate(() => {
    const wide = document.documentElement.clientWidth;
    return [...document.querySelectorAll('#rdOverview *, .rd-header *, .rd-nav *, dialog[open] *')].filter(node => {
      const box = node.getBoundingClientRect();
      return box.width && !node.closest('.th-hero-scene, .tk-sr, svg, .sync-badge-label') && (box.right > wide + 1 || box.left < -1);
    }).map(node => `${node.tagName}.${node.className}`).concat(document.documentElement.scrollWidth > wide ? ['page'] : []);
  }).then(found => assert.deepEqual(found, [], `${label} stays inside the page`));
  try {
    // Layout: every breakpoint, long names, empty and not yet started trips.
    // A few pages at a time: seventeen at once starve each other.
    const cases = [
      ...[[320, 700], [390, 844], [767, 900], [768, 900], [899, 900], [900, 900], [1199, 900], [1200, 900], [1440, 900], [1440, 600]].map(size => [servers[0], 'tokyo', ...size]),
      [servers[0], 'long', 320, 700], [servers[0], 'long', 1440, 900], [servers[0], 'empty', 390, 844], [servers[0], 'jeju', 320, 700],
      [servers[1], 'tokyo', 390, 844], [servers[1], 'long', 320, 700], [servers[1], 'empty', 1440, 900],
    ], look = async ([server, trip, width, height]) => {
      const page = await open(server, trip, width, height), label = `${trip} ${width}x${height}`;
      await fits(page, label);
      const wide = width >= 1200 && height >= 640;
      await page.locator('.app-shell > .rd-nav').waitFor(); await page.locator('.th-hero-scene').waitFor();
      const nav = await page.locator('.app-shell > .rd-nav').boundingBox();
      assert.equal(nav.height > nav.width, wide, `${label}: ${wide ? 'side' : 'bottom'} navigation`);
      assert.equal(await page.locator('[data-rd-action="quick-add"]').filter({ visible: true }).count(), 1, `${label}: one quick add entry`);
      const hero = await page.locator('.th-trip-hero').boundingBox(), scene = await page.locator('.th-hero-scene').boundingBox();
      assert(scene.x + scene.width / 2 > hero.x + hero.width / 2, `${label}: destination art stays on the right`);
      await page.context().close();
    };
    await Promise.all(Array.from({ length: 4 }, async () => { while (cases.length) await look(cases.shift()); }));
    console.log('PASS overview layout: 320 to 1440px and every breakpoint, long name, empty, domestic and upcoming trips without overflow.');

    // Quick add: validation, foreign amounts, undo and keyboard focus.
    const page = await open(servers[0], 'tokyo', 390);
    const saved = () => page.evaluate(() => state.entries.length);
    const add = page.locator('.rd-fab'), sheet = page.locator('#tlQuickAdd'), line = page.locator('#tlQuickLine');
    await add.focus(); await add.press('Enter'); await sheet.waitFor();
    assert.equal(await sheet.locator('select').inputValue(), '2026-11-03', 'Today is chosen in the destination time zone');
    await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' });
    assert(await add.evaluate(node => node === document.activeElement), 'Focus returns to the add button');
    const count = await saved();
    await add.click(); await line.fill('<b>라멘</b>'); await line.press('Enter');
    assert.equal(await page.locator('#tlQuickError').textContent(), '금액을 함께 입력');
    assert.equal(await saved(), count, 'A line without an amount is not stored');
    await line.fill('<b>라멘</b> 3400엔 지민이 냄');
    assert.equal(await sheet.locator('.qa-slip strong').textContent(), '<b>라멘</b>', 'Typed text is escaped');
    await page.screenshot({ path: path.join(output, 'quick-line-390.png') });
    await line.press('Enter');
    await sheet.locator('[data-quick="undo"]').waitFor();
    const entry = await page.evaluate(() => state.entries.at(-1));
    assert.deepEqual([entry.description, entry.foreignAmount, entry.currency, entry.amount, entry.payerKey, entry.date, entry.category], ['<b>라멘</b>', 3400, 'JPY', 32300, 'companion:jm', '2026-11-03', '식비']);
    await page.reload(); await waitForApp(page);
    assert.equal(await saved(), count + 1, 'The expense survives a reload');
    // After a reload the newest expense is still listed, but removing it asks first.
    await add.click(); assert.match(await sheet.locator('.qa-recent').innerText(), /라멘/);
    await sheet.locator('[data-quick="undo"]').click(); await page.locator('#rdConfirm[open]').waitFor();
    await page.keyboard.press('Escape'); await page.locator('#rdConfirm').waitFor({ state: 'hidden' });
    assert.equal(await saved(), count + 1, 'Declining keeps the expense');
    await line.fill('커피 500엔'); await line.press('Enter');
    await sheet.locator('[data-quick="undo"]').click();
    await page.waitForFunction(size => state.entries.length === size, count + 1);
    await line.fill('택시 2100엔 현금'); await sheet.locator('[data-quick="detail"]').click();
    const editor = page.locator('#expenseEditor'); await editor.waitFor();
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#expenseName').value, document.querySelector('#expenseAmount').value.replace(',', '')]), ['택시', '2100']);
    await page.keyboard.press('Escape'); await editor.waitFor({ state: 'hidden' });
    assert.equal(await saved(), count + 1, 'Opening the full form stores nothing');
    for (const [key, target] of [['receipt', '#receiptScreen'], ['booking', 'dialog[open]'], ['pack', 'dialog[open], #ttCompanion'], ['plan', '#itineraryFinder, #itineraryEditor']]) {
      await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(node => node.close()); window.TripLog.features.redesign.workspace.navigate('overview'); });
      await add.click(); await sheet.locator(`[data-quick="${key}"]`).click();
      await page.locator(target).filter({ visible: true }).first().waitFor();
      assert.equal(await sheet.isVisible(), false, `${key} leaves the sheet`);
    }
    await page.evaluate(() => window.TripLog.features.redesign.workspace.navigate('overview'));
    await page.locator('#rdOverview .tk-ticket').getByRole('button', { name: '티켓 3' }).click();
    await page.locator('dialog[open]').filter({ hasText: 'K82M7N' }).waitFor();
    const upcoming = await open(servers[1], 'tokyo', 390);
    await upcoming.locator('[data-rd-action="itinerary-summary"]').click();
    await upcoming.waitForFunction(() => activePage === 'itinerary' && window.TripLog.features.itinerary.summary.isActive());
    await upcoming.context().close();
    console.log('PASS quick add: destination day, amount check, escaping, conversion, payer, save, reload, undo, full form hand-over, every shortcut and focus return.');

    // Search: groups, scope, copying, opening rows and changing trips.
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(node => node.close()); window.TripLog.features.redesign.workspace.navigate('overview'); });
    const search = page.locator('#tlSearch'), field = page.locator('#tlSearchInput'), hits = kind => search.locator(`[data-hit="${kind}"]`);
    await page.locator('.hd-search').click(); await search.waitFor();
    assert(await field.evaluate(node => node === document.activeElement), 'Search starts in the field');
    await field.fill('스카이');
    assert.deepEqual([await hits('plans').count(), await hits('bookings').count(), await hits('expenses').count()], [1, 1, 1]);
    await fits(page, 'search 390');
    await search.locator('.sr-copy').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'K82M7N');
    await search.locator('[data-search="all"]').click();
    assert(await hits('plans').count() > 1, 'All trips widen the results');
    await search.locator('[data-search="trip"]').click(); await field.fill('zzz');
    assert.match(await search.innerText(), /검색 결과 없음/);
    await field.fill('스카이'); await field.press('Enter');
    assert(await hits('plans').first().evaluate(node => node === document.activeElement), 'Enter moves to the first result');
    await hits('bookings').first().click();
    await page.locator('dialog[open]').filter({ hasText: 'K82M7N' }).waitFor();
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(node => node.close()); window.TripLog.features.redesign.workspace.navigate('overview'); });
    await page.locator('.hd-search').click(); await field.fill('하늘 카페'); await search.locator('[data-search="all"]').click();
    await hits('plans').first().click();
    await page.waitForFunction(() => state.id === 'redesign-jeju');
    await page.evaluate(() => window.TripLog.persistence.stateStorage.whenSaved());
    await page.goto(`${servers[0].origin}/Travel?page=overview&trip=redesign-tokyo`); await waitForApp(page);
    assert.deepEqual(await page.evaluate(() => [state.id, state.entries.length]), ['redesign-tokyo', count + 1], 'Changing trips keeps the first trip');
    await page.context().close();
    console.log('PASS search: plans, bookings, expenses, scope, empty result, keyboard, code copy, opening a booking and a plan in another trip.');

    assert.deepEqual(errors, []);
  } finally { await browser.close(); await Promise.all(servers.map(({ server }) => stopServer(server))); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
