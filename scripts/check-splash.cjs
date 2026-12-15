const assert = require('node:assert/strict');

module.exports = async function checkSplash(page, origin) {
  // Hold only the entry script so we test real, pre-React HTML without network dependencies.
  let start;
  const bundle = new Promise(resolve => { start = resolve; });
  let releaseAuth, releaseData;
  const auth = new Promise(resolve => { releaseAuth = resolve; });
  const data = new Promise(resolve => { releaseData = resolve; });
  let fail = false;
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
    fail = true;
    await page.goto(origin + '/login');
    await page.waitForSelector('.session-retry button');
    fail = false;
    await page.locator('.session-retry button').tap();
    await page.waitForSelector('.fuel-ring');
    await page.waitForSelector('.logo-welcome', { state: 'detached' });
    console.log('PASS sky before JS, slow auth, continuous lazy route and data handoff, retry and fade');
  } finally {
    start(); releaseAuth(); releaseData();
    await page.unroute('**/*', handler);
  }
};
