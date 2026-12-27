// Shared steps for the trip collection: more menu, removal and the new trip form.
async function showList(page) {
  if (await page.locator('.tl-library').getAttribute('data-view') !== 'list') await page.locator('button[data-library-view="list"]').click();
}
async function openTripMenu(page, id) {
  await showList(page);
  await page.locator(`[data-library-menu="${id}"]`).click();
  await page.locator('#tripLibraryMenu').waitFor({ state: 'visible' });
}
async function askRemove(page, id) {
  await openTripMenu(page, id);
  await page.locator(`[data-library-remove="${id}"]`).click();
}
// Leaves the form on its last step, ready for the create button.
async function fillNewTrip(page, { name, city, mode = 'domestic' }) {
  const form = page.locator('#newTripModal'), next = form.locator('[data-form="next"]');
  await form.locator(`[data-mode="${mode}"]`).click();
  await form.locator('.tp-search input').fill(city);
  await form.locator('.tp-place').first().click();
  if (await next.isVisible()) await next.click();
  await page.locator('#newTripNameInput').fill(name);
  if (await next.isVisible()) await next.click();
}
module.exports = { showList, openTripMenu, askRemove, fillNewTrip };
