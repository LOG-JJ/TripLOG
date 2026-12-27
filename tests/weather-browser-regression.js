// The city's weather on the first screen and the overview, with a stand-in for
// the weather service. Every other external request is blocked.
const assert = require('node:assert/strict');
const { launchBrowser, blockExternalRequests, startServer, stopServer, seedTrip, waitForApp } = require('./helpers/browser-fixture');
const fixtures = require('./fixtures/my-trips');
const fixedDate = new Date('2026-11-03T15:20:00+09:00');

async function main() {
  const { server, origin } = await startServer(), browser = await launchBrowser(), errors = [];
  async function start(answer, change = {}) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul' }), calls = []; context.setDefaultTimeout(12000);
    const user = { id: '00000000-0000-4000-8000-000000000096', email: 'weather@example.test', user_metadata: { display_name: '서윤' } }, seed = { ...fixtures[0], ...change };
    await seedTrip(context, { origin, user, expiry: Math.floor(fixedDate.getTime() / 1000) + 86400, seed });
    await blockExternalRequests(context, origin);
    await context.route(/open-meteo\.com/, route => { calls.push(new URL(route.request().url())); return answer(route, calls.at(-1)); });
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(fixedDate);
    await page.goto(origin + '/Travel?page=start'); await waitForApp(page);
    await page.locator('.tl-hero').waitFor();
    return { page, context, calls, seed };
  }
  const forecast = (temperature_2m, weather_code) => ({ current: { temperature_2m, weather_code, is_day: 1 }, daily: { time: ['2026-11-03'], weather_code: [weather_code], temperature_2m_max: [19], temperature_2m_min: [11] } });
  try {
    let run = await start(route => route.fulfill({ json: forecast(17.2, 0) }));
    const chip = run.page.locator('.tl-hero .tk-weather'); await chip.waitFor();
    assert.equal((await chip.innerText()).trim(), '17°');
    assert.match(await chip.getAttribute('aria-label'), /맑음.*Open-Meteo/);
    assert.equal(await chip.getAttribute('href'), 'https://open-meteo.com/');
    assert.deepEqual(await run.page.evaluate(() => { const { max, min, icon } = window.TripLog.services.weather.day(state, '2026-11-03'); return [max, min, icon, window.TripLog.services.weather.day(state, '2026-11-05')]; }), [19, 11, 'sun', null]);
    await run.page.locator('.tl-hero-open').click();
    await run.page.locator('.th-trip-hero .tk-weather').waitFor();
    assert.equal(run.calls.length, 1, 'Both screens share one answer');
    assert.deepEqual([run.calls[0].searchParams.get('latitude'), run.calls[0].searchParams.get('past_days')], ['35.69', '1']);
    const sent = decodeURIComponent(run.calls[0].href);
    for (const secret of [run.seed.tripName, run.seed.id, 'weather@example.test', '서윤']) assert(!sent.includes(secret), 'Only the city centre is sent');
    await run.context.close();

    run = await start(route => route.fulfill({ status: 503, body: '' }));
    await run.page.waitForTimeout(300); await run.page.evaluate(() => window.TripLog.features.home.tripLibrary.render());
    assert.equal(await run.page.locator('.tk-weather').count(), 0, 'No figure is made up');
    assert.equal(run.calls.length, 1, 'A failure is not retried at once');
    await run.context.close();

    // A city written in by hand is looked up once, then forecast.
    run = await start((route, url) => route.fulfill({ json: url.pathname.includes('search') ? { results: [{ country_code: 'CL', latitude: 1, longitude: 1 }, { country_code: 'AR', latitude: -45.866, longitude: -67.5 }] } : forecast(4, 71) }), { city: '코모도로리바다비아', country: '아르헨티나', countryCode: 'AR' });
    await run.page.locator('.tl-hero .tk-weather').waitFor();
    assert.match(await run.page.locator('.tl-hero .tk-weather').getAttribute('aria-label'), /4도, 눈/);
    assert.deepEqual(run.calls.map(url => url.searchParams.get('name') || url.searchParams.get('latitude')), ['코모도로리바다비아', '-45.87'], 'The country must match');
    await run.context.close();
    assert.deepEqual(errors, []);
    console.log('PASS weather screens: one shared request, no personal data sent, failure stays quiet, hand-written cities are looked up.');
  } finally { await browser.close(); await stopServer(server); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
