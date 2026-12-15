// Run against client/build with playwright-core and @sparticuz/chromium installed for testing.
// All accounts, photos and API responses are fixtures. No external requests are allowed.
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const { chromium } = require('playwright-core');
const chromiumPackage = require('@sparticuz/chromium');
const browserBinary = chromiumPackage.default ?? chromiumPackage;

async function check() {
  const app = express();
  const root = path.join(__dirname, '../client/build');
  app.get('/_vercel/insights/script.js', (_, res) => res.type('js').send(''));
  app.use(express.static(root));
  app.get(['/auth/google', '/login', '/register', '/profile', '/profile/*', '/dashboard', '/log-food', '/log-food/*', '/food-products', '/alerts'], (_, res) => res.sendFile(path.join(root, 'index.html')));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browserBinary.setGraphicsMode = false;
    browser = await chromium.launch({ executablePath: await browserBinary.executablePath(), args: [...browserBinary.args, '--disable-gpu'], headless: true });
    const page = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.stack || e.message));
    let guest = true;
    let avatar = null;
    const photos = ['Toast', 'Rice bowl', 'Salad'].map((meal_name, i) =>
      ({ meal_name, record_id: String(i), photo_id: String(i + 1), time: '12:10' }));
    let signedIn = false;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith('/api/')) return route.continue();
      if (url.pathname.startsWith('/api/meal-photos/')) return route.fulfill({
        contentType: 'image/webp', path: path.join(__dirname, '../client/src/assets/meal-bowl.webp'),
      });
      if (url.pathname === '/api/auth/password-reset/code') {
        await new Promise(resolve => setTimeout(resolve, 480));
        return route.fulfill({ status: 202, json: { message: 'Sent' } });
      }
      if (url.pathname === '/api/auth/password-reset') return route.fulfill({ status: 204 });
      if (url.pathname === '/api/users/me' && !signedIn) return route.fulfill({ status: 401 });
      if (url.pathname === '/api/users/me' && route.request().method() === 'PUT') {
        const updates = route.request().postDataJSON();
        if (Object.hasOwn(updates, 'avatar')) avatar = updates.avatar;
      }
      const responses = {
        '/api/auth/guest': { needsName: true },
        '/api/auth/google/config': { origin },
        '/api/users/me': { user_id: 'fixture', displayName: 'Sam Green', hasCompletedOrSkippedHealthProfile: true, avatar, isGuest: guest, calorieGoal: guest ? undefined : 1800,
          ...(guest ? {} : { name: { first: 'Sam', last: 'Green' }, email: 'sam@example.test' }) },
        '/api/alerts/meta/unread': { count: 3 },
        '/api/health-profiles': { lifestyle_type: 'Active' },
        '/api/consumption/profile': { total: 17, streak: 3, calories: 900, protein: 40, photos },
      };
      return route.fulfill({ json: responses[url.pathname] || {} });
    });
    await require('./check-splash.cjs')(page, origin);
    await require('./check-onboarding.cjs')(page, origin);
    for (const [width, height] of [[320, 640], [390, 844], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
      await page.goto(origin + '/');
      await page.waitForSelector('.tour-scan img');
      await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      await page.locator('.tour-next').tap();
      await page.waitForSelector('.tour-drink .water-glass');
      await page.locator('.tour-next').tap();
      await page.waitForSelector('.tour-fan');
      assert.equal(await page.locator('.tour-print').count(), 3);
      assert.equal(await page.locator('.tour-next').textContent().then(text => text.trim()), 'Get Started');
      await page.locator('.tour-next').tap();
      await page.waitForSelector('#register-password');
      await page.locator('.login-password-toggle').tap();
      assert.equal(await page.locator('#register-password').getAttribute('type'), 'text');
      await page.locator('a[href="/login"]').last().tap();
      await page.waitForSelector('#login-email');
      await page.goto(origin + '/');
      await page.locator('.tour-guest').tap();
      await page.waitForSelector('#guest-name');
      await page.getByRole('button', { name: 'Back to sign-in' }).tap();
      await page.waitForSelector('#login-password');
    }
    await page.goto(origin + '/');
    await page.locator('.tour-login').tap();
    await page.waitForSelector('#login-email');
    console.log('PASS onboarding, guest name, registration and login at 320, 390 and 1280px');
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(origin + '/login');
    await page.waitForSelector('.login-guest-button');
    assert.equal(await page.locator('.login-theme-switch, #login-guest-help').count(), 0);
    await page.locator('.auth-forgot').click();
    await page.fill('#login-email', 'sam@example.test');
    await page.locator('.auth-submit').click();
    await page.waitForSelector('.auth-submit[aria-busy=true] .ns-inline');
    await page.fill('#reset-code', '12345678');
    await page.fill('#login-password', 'Synthetic password 1');
    await page.locator('.auth-submit').click();
    await page.getByText(/password was changed/).waitFor();
    console.log('PASS sign-in cleanup, sending placeholder, code form and password confirmation');
    await page.goto(origin + '/register');
    await page.waitForSelector('#register-first');
    assert.equal(await page.locator('.cloud-auth .tab-intro h1').textContent(), 'Create your account');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    console.log('PASS registration header and phone layout');
    signedIn = true;
    for (const width of [320, 390, 768, 1280]) {
      guest = width === 320 || width === 768;
      await page.setViewportSize({ width, height: 840 });
      await page.goto(origin + '/profile');
      await page.waitForSelector('.memory-print img');
      assert.equal(await page.locator('.memory-print').count(), 3);
      assert.equal(await page.locator('.story-sync').count(), Number(guest));
      assert.equal(await page.locator('.story-stats dd').last().innerText(), guest ? '45%' : '50%');
      if (width === 390) {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.waitForSelector('html[data-motion=full]');
        await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
        await page.waitForTimeout(1300);
        await page.evaluate(() => {
          window.samples = [];
          const start = performance.now();
          function frame(now) {
            window.samples.push(now);
            if (now - start < 500) requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        });
      }
      await page.locator('.memory-print').first().tap();
      await page.waitForTimeout(450);
      assert.equal(await page.locator('.memory-print[aria-pressed=true]').count(), 1);
      const layout = await page.evaluate(() => {
        const el = document.querySelector('.profile-sky');
        const avatar = el.querySelector('.profile-avatar').getBoundingClientRect();
        const sky = el.getBoundingClientRect();
        return { overflow: document.documentElement.scrollWidth - innerWidth,
          centered: Math.abs(avatar.left + avatar.width / 2 - sky.left - sky.width / 2) < 1,
          sky: Math.round(sky.width), viewport: innerWidth };
      });
      console.log('Profile layout', width, JSON.stringify(layout));
      assert.equal(layout.overflow, 0);
      assert.ok(layout.centered);
      if (width < 861) assert.equal(layout.sky, layout.viewport);
      if (width === 320 || width === 1280) {
        const nav = width === 320 ? '.mobile-nav-item.active' : '.sidebar-nav .active';
        await page.locator('.portrait-launch').tap();
        assert.equal(await page.locator('.avatar-tray button').count(), 6);
        await page.getByRole('button', { name: 'Winking ramen bowl' }).tap();
        await page.waitForSelector(nav + ' .face-ramen');
        assert.equal(avatar, 'food:ramen');
        await page.locator('.portrait-launch').tap();
        await page.locator('.avatar-editor input[type=file]').setInputFiles(path.join(root, 'nutriscan-meal.webp'));
        await page.locator('.crop-circle').waitFor();
        await page.locator('.avatar-scale input').fill('2.25');
        await page.locator('.crop-circle').press('ArrowRight');
        await page.getByLabel('Rotate right').tap();
        await page.getByRole('button', { name: 'Use photo' }).tap();
        await page.waitForSelector(nav + ' .nav-avatar img');
        assert.ok(avatar.startsWith('data:image/jpeg;base64,') && avatar.length <= 48000);
        assert.equal(await page.locator(nav + ' .nav-avatar img').evaluate(async img => {
          await img.decode(); return img.naturalWidth;
        }), 192);
        console.log('PASS avatar sticker, crop, zoom, pan, rotate and live navigation', width);
      }
      if (width === 390) {
        await page.waitForTimeout(250);
        const sample = await page.evaluate(() => {
          const frames = window.samples;
          return Math.round(1000 * (frames.length - 1) / (frames[frames.length - 1] - frames[0]));
        });
        console.log('390px headless frame callback rate during photo interaction', sample);
        await page.locator('.sky-settings').click();
        await page.getByRole('switch', { name: 'Unread alert badges' }).click();
        await page.waitForSelector('.nav-count', { state: 'detached' });
        assert.equal(await page.getByRole('switch').count(), 1);
        assert.equal(await page.getByText('Reduce motion').count(), 0);
        const trigger = page.locator('.account-setting-delete');
        const dialog = page.locator('.delete-account-dialog');
        for (const dismiss of ['cancel', 'escape', 'backdrop', 'summary']) {
          await trigger.click();
          await dialog.waitFor();
          assert.equal(await dialog.locator('input:checked').inputValue(), '');
          if (dismiss === 'summary') {
            await dialog.locator('input[type="radio"]').first().check();
            await dialog.getByRole('button', { name: 'Continue' }).click();
            await dialog.locator('[data-step="summary"]').waitFor();
          }
          if (dismiss === 'escape') await page.keyboard.press('Escape');
          else if (dismiss === 'backdrop') await page.mouse.click(4, 5);
          else await dialog.getByRole('button', { name: 'Cancel' }).click();
          await dialog.waitFor({ state: 'detached' });
          assert.equal(await trigger.locator('svg').count(), 2);
          assert.ok(await trigger.evaluate(button =>
            document.activeElement === button && document.body.style.overflow !== 'hidden'));
          await trigger.click({ trial: true });
        }
        console.log('PASS repeated delete dismissal, focus and row restoration');
        await page.getByRole('link', { name: 'Personal information' }).click();
        await page.waitForSelector('.profile-editor');
        await page.locator('.portrait-launch').tap();
        await page.locator('.avatar-editor input[type=file]').setInputFiles(path.join(root, 'nutriscan-meal.webp'));
        await page.locator('.crop-circle').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('.avatar-editor').waitFor({ state: 'detached' });
        await page.getByRole('link', { name: /Health profile/ }).click();
        await page.getByRole('button', { name: /Muscle Gain/ }).click();
        assert.equal(await page.getByRole('button', { name: /Muscle Gain/ }).getAttribute('aria-pressed'), 'true');
        await page.locator('.mobile-nav-item[href="/profile"]').tap();
        await page.waitForSelector('.story-bio');
        console.log('PASS badge setting, activity pills and dock');
      }
    }
    for (const width of [320, 390]) {
      guest = width === 320;
      await require('./check-mobile.cjs').editor(page, origin, width);
    }
    await require('./check-tabs.cjs')(page, origin);
    await require('./check-setup.cjs')(page, origin);
    assert.deepEqual(errors, []);
    console.log('PASS guest and member profiles and all tabs, 4 viewports, no page errors');
  } finally {
    await browser?.close();
    server.close();
    server.closeAllConnections();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
