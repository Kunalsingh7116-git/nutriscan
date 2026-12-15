const assert = require('node:assert/strict');

module.exports = async function checkSplash(page, origin) {
  // Hold only the entry script so we test real, pre-React HTML without network dependencies.
  let start;
  const bundle = new Promise(resolve => { start = resolve; });
  let releaseAuth, releaseData;
  const auth = new Promise(resolve => { releaseAuth = resolve; });
  const data = new Promise(resolve => { releaseData = resolve; });
  let fail = false;
  let holdDate = false;
  let releaseDate, releaseAlerts;
  const dateWait = new Promise(resolve => { releaseDate = resolve; });
  const alertsWait = new Promise(resolve => { releaseAlerts = resolve; });
  const handler = async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith('/static/js/index.')) await bundle;
    if (pathname === '/api/users/me') {
      await auth;
      if (fail) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { user_id: 'demo', name: { first: 'Sam' }, hasCompletedOrSkippedHealthProfile: true } });
    }
    if (pathname === '/api/daily-intake' || pathname === '/api/consumption') {
      await data;
      if (holdDate) await dateWait;
      return route.fulfill({ json: [] });
    }
    if (pathname === '/api/alerts/daily') return route.fulfill({ json: { created: false } });
    if (pathname === '/api/alerts') {
      await alertsWait;
      return route.fulfill({ json: [] });
    }
    return route.fallback();
  };
  await page.route('**/*', handler);
  try {
    await page.goto(origin + '/dashboard', { waitUntil: 'commit' });
    await page.waitForSelector('#ns-launch');
    assert.equal(await page.locator('#ns-launch .center > svg').count(), 4);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(124, 196, 248)');
    start();
    await page.waitForSelector('.logo-welcome');
    await page.waitForTimeout(2700);
    assert.equal(await page.locator('.logo-welcome .entry-sticker').count(), 4);
    assert.equal(await page.locator('.loading, .spinner').count(), 0);
    await page.evaluate(() => { window.firstSplash = document.querySelector('.logo-welcome'); });
    releaseAuth();
    await page.waitForTimeout(500);
    assert.ok(await page.evaluate(() => window.firstSplash === document.querySelector('.logo-welcome:not([data-leaving])')));
    releaseData();
    await page.waitForSelector('.fuel-ring');
    await page.waitForSelector('.logo-welcome', { state: 'detached' });
    assert.equal(await page.locator('.session-pages[inert]').count(), 0);
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(124, 196, 248)');
    await page.evaluate(() => {
      window.skyReplayed = false;
      new MutationObserver(changes => {
        if (changes.some(change => [...change.addedNodes].some(node => node.matches?.('.logo-welcome')))) {
          window.skyReplayed = true;
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    holdDate = true;
    await page.getByRole('button', { name: 'Previous day', exact: true }).tap();
    await page.waitForSelector('.fuel-card .ns-ring');
    assert.ok(await page.locator('.fuel-today').isVisible());
    assert.equal(await page.locator('.session-pages[inert]').count(), 0);
    assert.equal(await page.locator('.fuel-card .ns-tile').count(), 4);
    const tile = page.locator('.fuel-card .ns-tile').first();
    const motion = await tile.evaluate(el => getComputedStyle(el, '::before').animationDuration);
    assert.equal(motion, '1.4s');
    const checkWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await checkWidth();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await tile.evaluate(el => getComputedStyle(el, '::before').animationName), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    releaseDate();
    await page.waitForSelector('.fuel-ring');
    await page.locator('a[href="/alerts"]:visible').first().tap();
    await page.waitForSelector('.alerts-wrap .ns-item');
    assert.equal(await page.locator('.alerts-wrap .ns-item').count(), 3);
    assert.equal(await page.locator('.session-pages[inert]').count(), 0);
    await checkWidth();
    releaseAlerts();
    await page.waitForSelector('.alerts-heading');
    assert.equal(await page.evaluate(() => window.skyReplayed), false);
    console.log('PASS inline calendar and Alerts loading with no splash replay');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForSelector('.logo-welcome');
    await page.waitForSelector('.logo-welcome', { state: 'detached' });
    await page.waitForSelector('.alerts-heading');
    assert.equal(new URL(page.url()).pathname, '/alerts');
    console.log('PASS background resume preserves active tab');
    fail = true;
    await page.goto(origin + '/login');
    await page.waitForSelector('.session-retry button');
    fail = false;
    await page.locator('.session-retry button').tap();
    await page.waitForSelector('.fuel-ring');
    await page.waitForSelector('.logo-welcome', { state: 'detached' });
    console.log('PASS sky before JS, slow auth, continuous lazy route and data handoff, retry and fade');
  } finally {
    start(); releaseAuth(); releaseData(); releaseDate(); releaseAlerts();
    await page.unroute('**/*', handler);
  }
};
