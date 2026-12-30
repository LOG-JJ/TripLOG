const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { eventually, launchBrowser, blockExternalRequests } = require('./helpers/browser-fixture');
// Render every dedicated city in the real header, using an isolated fixture.
// These are visual/asset checks; the existing header suite owns live UI flows.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const path = require('node:path');
const { createTripHeaderPreview } = require('../scripts/preview-trip-header');
const data = require('../src/app/data/destination-scenes');
const output = process.env.TRIPLOG_UI_SNAPSHOT_DIR || artifactDirectory('trip-scene-art');
const requestedIds = new Set((process.env.TRIPLOG_SCENE_REVIEW_IDS || '').split(',').map(id => id.trim()).filter(Boolean));
const reviewWidths = process.env.TRIPLOG_SCENE_REVIEW_WIDTHS
  ? process.env.TRIPLOG_SCENE_REVIEW_WIDTHS.split(',').map(value => Number(value.trim())) : [320, 390, 599, 1440];
assert(reviewWidths.length && reviewWidths.every(width => Number.isInteger(width) && width >= 320 && width <= 2560), 'Review widths must be CSS pixels between 320 and 2560');
const cities = data.catalog.filter(entry => entry.dedicated && (!requestedIds.size || requestedIds.has(entry.id)));
for (const id of requestedIds) assert(cities.some(city => city.id === id), 'Unknown dedicated city requested for review: ' + id);
assert(cities.length, 'At least one dedicated city must be reviewed');
// "2/6" reviews every sixth city from the second on, at all widths.
const [part, parts] = (process.env.TRIPLOG_SCENE_REVIEW_SHARD || '1/1').split('/').map(Number);
assert(Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts, 'Shard must look like 1/6');
const own = cities.filter((_, index) => index % parts === part - 1);

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const server = createTripHeaderPreview();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await launchBrowser();
  const results = [];
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await blockExternalRequests(context, origin);
    const page = await context.newPage(), errors = [], devtools = await context.newCDPSession(page);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/Travel?page=overview&trip=trip-header-suncheon');
    await page.waitForFunction(() => document.documentElement.dataset.triplogInitialized === 'true' && document.documentElement.dataset.auth === 'signed-in' && Boolean(state.collaboration?.ownerId));
    await page.evaluate(() => document.fonts.ready);
    const originalTrip = await page.evaluate(() => ({ id: state.id, name: state.tripName, city: state.city }));
    for (const width of reviewWidths) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      for (const city of own) await eventually(async () => {
        await page.evaluate(city => (window.showCity = () => {
          document.querySelector('.th-trip-hero').outerHTML = window.TripLog.features.overview.tripHero.render({
            trip: { countryCode: city.countryCodes[0], city: city.canonicalInput, tripName: city.name + ' 여행' },
            when: { headline: 'D-6', label: '6일 뒤 출발', period: '10.10 – 10.11', nights: 1, periodLabel: '1박 2일' }, memberCount: 2, layout: { wide: innerWidth >= 900 },
          });
        })(), city);
        const expected = width < 768 ? city.mobileSrc : city.src;
        assert(expected, city.id + ': responsive artwork is supplied');
        await page.waitForFunction(({ id, expected }) => {
          const panel = document.querySelector('.th-trip-hero'), image = panel?.querySelector('img');
          // The app may draw its own trip over the city; put it back.
          if (panel?.dataset.destinationId !== id) { window.showCity(); return false; }
          return panel?.dataset.destinationId === id && image?.complete && image.naturalWidth > 0 && image.currentSrc.endsWith('/' + expected);
        }, { id: city.id, expected });
        const metrics = await page.locator('.th-trip-hero').evaluate(panel => {
          const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
          const image = panel.querySelector('img');
          // The same file is shown at several widths; its pixels are read once.
          const measured = window.measuredArt ||= new Map();
          if (!measured.has(image.currentSrc)) {
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            let visible = 0, transparent = 0, visibleRight = 0, visibleBottom = 0;
            for (let i = 3; i < pixels.length; i += 4) {
              if (pixels[i] > 200) visible++;
              if (pixels[i] < 8) transparent++;
              else {
                const pixel = (i - 3) / 4;
                visibleRight = Math.max(visibleRight, pixel % canvas.width + 1);
                visibleBottom = Math.max(visibleBottom, Math.floor(pixel / canvas.width) + 1);
              }
            }
            measured.set(image.currentSrc, { width: canvas.width, height: canvas.height, count: pixels.length / 4, visible, transparent, visibleRight, visibleBottom });
          }
          const art = measured.get(image.currentSrc);
          const imageRect = rect(image), panelRect = rect(panel), panelStyle = getComputedStyle(panel);
          const scale = Math.min(imageRect.width / art.width, imageRect.height / art.height);
          return {
            panel: panelRect, copy: rect(panel.querySelector('.th-trip-facts')), art: rect(panel.querySelector('.th-hero-scene')),
            title: rect(panel.querySelector('.th-countdown')), titleSize: parseFloat(getComputedStyle(panel.querySelector('.th-countdown')).fontSize),
            imageFit: getComputedStyle(image).objectFit, imagePosition: getComputedStyle(image).objectPosition,
            visibleFraction: art.visible / art.count, transparentFraction: art.transparent / art.count,
            // Artwork meets the inside of the card border, not its outside edge.
            paintedBottomGap: panelRect.bottom - parseFloat(panelStyle.borderBottomWidth) - (imageRect.bottom - (art.height - art.visibleBottom) * scale),
            paintedRightGap: panelRect.right - parseFloat(panelStyle.borderRightWidth) - (imageRect.right - (art.width - art.visibleRight) * scale),
            scroll: { x: scrollX, y: scrollY }, fits: document.documentElement.scrollWidth <= innerWidth,
          };
        });
        assert(metrics.fits, city.id + '/' + width + ': no overflow');
        assert(metrics.titleSize >= 38 && metrics.titleSize <= 72, city.id + ': requested title scale');
        assert(metrics.copy.right <= metrics.art.x + metrics.art.width / 2, city.id + ': information remains to the left of the artwork');
        assert(metrics.title.right <= metrics.art.x + metrics.art.width / 2, city.id + ': title does not cross the illustration');
        assert(metrics.art.bottom >= metrics.panel.bottom - 2, city.id + ': no empty band under artwork');
        assert(metrics.paintedBottomGap < 2 && metrics.paintedRightGap < 2, city.id + '/' + width + ': actual painted pixels reach the card edges ' + JSON.stringify({ bottom: metrics.paintedBottomGap, right: metrics.paintedRightGap }));
        assert.equal(metrics.imageFit, 'contain', city.id + '/' + width + ': wider phone slots keep the full portrait instead of cropping the foreground');
        assert.equal(metrics.imagePosition, '100% 100%', city.id + ': artwork touches the right and bottom edges');
        assert(metrics.visibleFraction > .1 && metrics.transparentFraction > .005, city.id + ': visible transparent illustration');
        const filename = city.id + '-' + width + '.png';
        // Thousands of pictures: ask the browser directly, without the checks
        // for a moving page that the reduced-motion setting already rules out.
        const clip = { x: metrics.panel.x + metrics.scroll.x, y: metrics.panel.y + metrics.scroll.y, width: metrics.panel.width, height: metrics.panel.height, scale: 1 };
        const shot = await devtools.send('Page.captureScreenshot', { format: 'png', clip, optimizeForSpeed: true, captureBeyondViewport: false });
        await fs.promises.writeFile(path.join(output, filename), Buffer.from(shot.data, 'base64'));
        assert.equal(await page.locator('.th-trip-hero').getAttribute('data-destination-id'), city.id, city.id + '/' + width + ': the picture taken shows this city');
        results.push({ city: city.id, width, expected, filename, metrics });
      });
    }
    assert.deepEqual(await page.evaluate(() => ({ id: state.id, name: state.tripName, city: state.city })), originalTrip, 'Visual rendering never changes the saved trip');
    assert.equal(results.length, own.length * reviewWidths.length);
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, parts > 1 ? `results-${part}.json` : 'results.json'), JSON.stringify({ passed: true, count: results.length, results }, null, 2));
    console.log('PASS city illustrations: ' + results.length + ' rendered city/viewport combinations, selected image variants, transparency, left/right layout, compact typography and preserved trip data. ' + output);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
