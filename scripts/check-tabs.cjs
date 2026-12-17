const assert = require('node:assert/strict');

const { waterEffects, review } = require('./check-mobile.cjs');

module.exports = async function checkTabs(page, origin) {
  await page.addInitScript(() => {
    window.permissionCount = 0;
    const sensors = location.search === '?auto' ? {} : {
      requestPermission: async () => { window.permissionCount++; return location.search === '?deny' ? 'denied' : 'granted'; },
    };
    for (const name of ['DeviceMotionEvent', 'DeviceOrientationEvent']) {
      Object.defineProperty(window, name, { configurable: true, value: sensors });
    }
  });
  const today = await page.evaluate(() => {
    localStorage.removeItem('ns_motion');
    return new Date().toLocaleDateString('sv-SE');
  });
  const values = { calories: 420, protein: 24, carbs: 35, fat: 19, fiber: 5, sugar: 5, sodium: 300 };
  const meals = ['Paneer tikka', 'Avocado toast', 'Berry yogurt'].map((display_name, i) => ({
    record_id: String(i), display_name, date: today, nutrients: values,
    time: ['13:00', '09:40', '08:00'][i], photo_id: i === 0 ? '1' : undefined,
  }));
  const additions = [];
  const deletes = [];
  const changes = [];
  const alerts = ['Logging streak', 'Meal reminder', 'High Sodium'].map((alert_type, i) => ({
    alert_id: String(i), alert_type, date: today, status: 'Unread', createdAt: new Date().toISOString(),
    message: ['You logged meals on 3 consecutive days.', 'Time to check your food log.', 'Sodium reference exceeded.'][i],
  }));
  const prior = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  for (let i = 3; i < 7; i++) {
    alerts.push({ alert_id: String(i), alert_type: 'Balanced', date: prior, status: 'Read', message: 'A balanced meal' });
  }
  let water = 750;
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const send = json => route.fulfill({ json });
    const method = request.method();
    const body = request.postDataJSON();
    if (url.pathname === '/api/users/me' && method === 'PUT') return send({ user_id: 'fixture', ...body });
    if (url.pathname === '/api/consumption/days') return send([today]);
    if (url.pathname === '/api/daily-intake/water') {
      water = body.water_ml;
      return send(body);
    }
    if (url.pathname === '/api/daily-intake') return send([{ date: today, water_ml: water,
      total_calories: 1260, total_fat: 57, total_carbs: 105, total_protein: 72 }]);
    if (url.pathname === '/api/consumption' && method === 'GET') {
      return send(url.searchParams.get('date') === today ? meals : []);
    }
    if (['/api/consumption', '/api/consumption/meal'].includes(url.pathname) && method === 'POST') {
      additions.push(body);
      return send({});
    }
    if (url.pathname.endsWith('/type') && method === 'PATCH') {
      changes.push([url.pathname, body.meal_type]);
      return send(body);
    }
    if (url.pathname.startsWith('/api/consumption/') && method === 'DELETE') {
      deletes.push(url.pathname);
      if (deletes.length === 1) return route.fulfill({ status: 503, json: {} });
      return send({});
    }
    if (url.pathname === '/api/saved-foods/s1') return send({ _id: 's1', title: 'Rice bowl', photo_id: '1',
      items: ['Basmati rice', 'Paneer','Peas','Carrots','Beans','Curd'].map(name => ({ ...values, name, grams: 120 })) });
    if (url.pathname === '/api/consumption/trending') return send([{ product: 'p1', count: 2 }]);
    if (url.pathname === '/api/food-products') return send([
      { product_id: 'p1', product_name: 'Paneer tikka', category: 'Indian', serving_size: '180g', nutrition: values },
      { product_id: 'p2', product_name: 'Greek yogurt', category: 'Dairy', serving_size: '100g',
        nutrition: { calories: 90, protein: 10, fat: 2, carbs: 6 } },
    ]);
    if (url.pathname === '/api/saved-foods') return send([{ _id: 's1', title: 'Rice bowl', photo_id: '1',
      items: [{ ...values, name: 'Rice', grams: 180 }] }]);
    if (url.pathname === '/api/alerts') return send(alerts);
    if (url.pathname === '/api/alerts/daily' || url.pathname === '/api/alerts/reminder') return send({ created: false });
    if (url.pathname.startsWith('/api/alerts/') && method === 'PATCH') return send({});
    return route.fallback();
  });
  for (const width of [390, 320, 768, 1280]) {
    const navigate = path => page.locator((width < 861 ? '.mobile-nav-item' : '.sidebar-nav a') + '[href="' + path + '"]').tap();
    const pill = (label, name) => page.getByRole('group', { name: label }).getByRole('button', { name, exact: true }).tap();
    async function check(name) {
      await page.waitForTimeout(width === 390 ? 1050 : 90);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      console.log('Layout', name, width, 'overflow', overflow);
      assert.equal(overflow, 0, name + ' overflow at ' + width);
      if (width === 390) {
        const hidden = await page.locator('.tab-pills').evaluateAll(rows =>
          rows.filter(row => row.scrollWidth > row.clientWidth + 1).map(row => row.getAttribute('aria-label')));
        assert.deepEqual(hidden, [], 'All phone filters should fit');
      }
    }
    await page.setViewportSize({ width, height: 840 });
    await page.emulateMedia({ reducedMotion: width === 390 ? 'no-preference' : 'reduce' });
    await page.goto(origin + '/dashboard');
    await page.waitForSelector('.reel-item');
    await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
    await check('overview');
    if (width !== 390) {
      await page.locator('.fuel-today').tap();
      await page.locator('.ns-month button[aria-current=date] i').waitFor();
      const rect = await page.locator('.ns-calendar').boundingBox();
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
      await page.getByLabel('Previous month').tap();
      await page.getByLabel('Next month').tap();
      await page.locator('.ns-calendar footer button').last().tap();
    }
    if (width === 390) {
      await page.waitForSelector('.fuel-ring canvas');
      assert.equal(await page.evaluate(() => window.permissionCount), 0);
      await page.locator('.fuel-ring').tap();
      assert.equal(await page.evaluate(() => window.permissionCount), 1);
      await page.getByText('Calories by meal').waitFor();
      await page.locator('.fuel-water').tap();
      await page.getByRole('button', { name: 'Add 250 ml', exact: true }).tap();
      await page.getByText('1,000 ml logged').waitFor();
      assert.equal(water, 1000);
      await page.locator('.water-quick').tap();
      await page.getByText('1,250 ml logged').waitFor();
      assert.equal(water, 1250);
      await waterEffects(page, origin);
      await page.locator('.fuel-scan').tap();
      await page.waitForSelector('.log-scanner');
      await page.getByRole('button', { name: 'Try an example scan' }).tap();
      await page.locator('.photo-review').waitFor();
      for (let i = 0; i < 12 && await page.locator('.answer-options').count(); i++) {
        await page.getByRole('button', { name: 'Use the estimate' }).tap();
      }
      await page.locator('.review-totals').waitFor();
      await check('scan result');
      await page.getByRole('button', { name: 'Finish example' }).tap();
      await review(page, origin);
      const logged = additions.pop();
      assert.equal(logged.savedFoodId, 's1');
      assert.equal(logged.items.at(-1).grams, 180);
    }
    await navigate('/log-food');
    await page.waitForSelector('.log-summary');
    await check('log');
    await page.locator('.pick-log-day').tap();
    if (width === 390) {
      const touch = await page.context().newCDPSession(page);
      async function swipe(selector, direction) {
        const box = await page.locator(selector).boundingBox();
        // Real touch sequences expose browser scroll interception that mouse drags miss.
        for (let i = 0; i <= 8; i++) {
          const x = box.x + box.width * (.5 + direction * (i - 4) * .075);
          await touch.send('Input.dispatchTouchEvent', {
            type: i === 0 ? 'touchStart' : 'touchMove',
            touchPoints: [{ x, y: box.y + box.height * .38 }],
          });
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(600);
      }
      const current = await page.locator('.month-capsule strong').textContent();
      await swipe('.ns-calendar .date-viewport', 1);
      assert.notEqual(await page.locator('.month-capsule strong').textContent(), current);
      await swipe('.ns-calendar .date-viewport', -1);
      assert.equal(await page.locator('.month-capsule strong').textContent(), current);
      await page.locator('.ns-calendar [aria-label="Close calendar"]').tap();
      assert.equal(await page.locator('.pick-log-day').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
      await swipe('.log-calendar .date-viewport', 1);
      const past = new URL(page.url()).searchParams.get('date');
      assert.ok(past && past < today);
      await swipe('.log-calendar .date-viewport', -1);
      await page.waitForSelector('.log-summary');
      await page.locator('.pick-log-day').tap();
      await touch.detach();
      console.log('PASS touch month and week swipes, focus restoration');
    }
    await page.locator('.ns-month button[aria-current=date]').tap();
    if (width === 390) {
      assert.equal(await page.locator('.log-summary').count(), 3);
      const frames = page.evaluate(() => new Promise(resolve => {
        const start = performance.now();
        let count = 0;
        requestAnimationFrame(function tick(stamp) {
          if (stamp - start < 800) { count++; requestAnimationFrame(tick); }
          else resolve(Math.round(1000 * count / (stamp - start)));
        });
      }));
      await pill('Meal filters', 'Breakfast');
      assert.equal(await page.locator('.log-summary').count(), 2);
      await page.locator('.log-summary').first().tap();
      await page.waitForSelector('.log-disclosure .pill-sodium');
      console.log('390px headless frame callback rate during filtering and expansion', await frames);
      await page.locator('.log-summary').first().tap();
      const firstMeal = page.locator('.log-summary').first();
      assert.equal(await firstMeal.getAttribute('aria-expanded'), 'false');
      assert.ok(await firstMeal.evaluate(b => b.nextElementSibling.inert));
      await firstMeal.focus();
      await page.keyboard.press('Tab');
      assert.ok(await page.locator('.log-summary').nth(1).evaluate(b => b === document.activeElement));
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Enter');
      assert.equal(await firstMeal.getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('Tab');
      assert.ok(await page.locator('.category-trigger').first().evaluate(b => b === document.activeElement));
      console.log('PASS keyboard Tab / Shift+Tab / Enter, inert disclosure and focus');
      const dialog = page.getByRole('dialog');
      const option = name => dialog.getByRole('button', { name, exact: true });
      const category = page.locator('.category-trigger').first();
      await category.tap();
      await dialog.waitFor();
      assert.equal(await option('Breakfast').getAttribute('aria-pressed'), 'true');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.action-dialog', { state: 'detached' });
      assert.equal(changes.length, 0);
      await category.tap();
      await page.waitForTimeout(520);
      await option('Snacks').tap();
      await page.waitForFunction(() => document.querySelectorAll('.log-summary').length === 1);
      assert.deepEqual(changes, [['/api/consumption/1/type', 'Snacks']]);
      await pill('Meal filters', 'All');
      await page.locator('.log-summary').first().tap();
      const remove = page.locator('.remove-meal').first();
      await remove.tap();
      await page.waitForTimeout(550);
      await option('Cancel').tap();
      await page.waitForSelector('.action-dialog', { state: 'detached' });
      assert.equal(deletes.length, 0);
      await remove.tap();
      await option('Remove').tap();
      const undo = page.getByRole('button', { name: /Undo removal/ });
      await undo.waitFor();
      assert.equal(await page.locator('.log-summary').count(), 2);
      await undo.evaluate(button => { button.click(); button.click(); });
      await page.waitForSelector('[data-meal-row="0"].ns-restored');
      assert.deepEqual(await page.locator('[data-meal-row]').evaluateAll(rows => rows.map(r => r.dataset.mealRow)), ['0','1','2']);
      assert.equal(deletes.length, 0);
      console.log('PASS repeated Undo, original IDs, order and zero requests');
      async function confirmRemoval() {
        await firstMeal.tap();
        await remove.tap();
        await option('Remove').tap();
        await undo.waitFor();
        await undo.waitFor({ state: 'detached', timeout: 12000 });
      }
      await confirmRemoval();
      await page.getByText(/Couldn’t remove/).waitFor();
      assert.equal(await page.locator('.log-summary').count(), 3);
      await confirmRemoval();
      await page.waitForFunction(() => !document.querySelector('.ns-undo'));
      assert.deepEqual(deletes, ['/api/consumption/0','/api/consumption/0']);
      assert.equal(await page.locator('.log-summary').count(), 2);
      console.log('PASS category sheet, Escape, cancel, delete error and retry');
      await page.locator('.day-strip button').nth(5).tap();
      await page.getByText('No meals logged yet').waitFor();
      await page.getByRole('button', { name: 'Today', exact: true }).tap();
      await page.waitForSelector('.log-summary');
      await page.locator('.log-floating a').tap();
      await page.waitForSelector('.log-scanner');
    }
    await navigate('/food-products');
    await page.waitForSelector('.pantry-add');
    await check('library');
    if (width === 390) {
      await page.getByRole('button', { name: 'Log a custom food' }).tap();
      await page.locator('.product-dialog[open]').waitFor();
      await page.getByRole('button', { name: 'Close custom food form' }).tap();
      await page.getByRole('button', { name: 'Add product', exact: true }).tap();
      await page.getByRole('button', { name: 'Close add product' }).tap();
      await page.locator('.pantry-search input').fill('yogurt');
      assert.equal(await page.locator('.pantry-card').count(), 1);
      await page.locator('.pantry-search input').fill('');
      await pill('Food categories', 'Trending');
      assert.equal(await page.locator('.pantry-card').count(), 1);
      await page.locator('.pantry-add').tap();
      await page.waitForSelector('.pantry-add[data-added=true]');
      await pill('Food categories', 'Saved');
      await page.locator('.pantry-add').tap();
      await page.waitForSelector('.pantry-add[data-added=true]');
      assert.equal(additions.length, 2);
      assert.equal(additions[0].product_id, 'p1');
      assert.equal(additions[1].savedFoodId, 's1');
      assert.ok(additions.every(item => item.date === today && item.id));
    }
    await navigate('/alerts');
    await page.waitForSelector('.notification');
    await check('alerts');
    if (width !== 390) {
      await page.evaluate(() => {
        window.NutriScanReminders = { send(action) {
          window.dispatchEvent(new CustomEvent('nutriscan:alarm', {
            detail: { action, allowed: true, exact: false, enabled: true },
          }));
        } };
        window.dispatchEvent(new Event('nutriscan:bridge-ready'));
      });
      await page.waitForSelector('.reminder-exact');
      const fit = await page.evaluate(() => {
        const left = document.querySelector('.reminder-test').getBoundingClientRect();
        const right = document.querySelector('.reminder-exact').getBoundingClientRect();
        return left.right + 7 <= right.left && right.right <= innerWidth &&
          [...document.querySelectorAll('.reminder-actions button, .alerts-wrap > .tab-pills button')]
            .every(button => button.scrollWidth <= button.clientWidth + 1);
      });
      assert.ok(fit, 'Reminder actions and category labels fit at ' + width);
      console.log('PASS Android reminder button spacing', width);
    }
    if (width === 390) {
      assert.equal(await page.locator('.notification').count(), 5);
      await page.locator('.more-alerts').tap();
      assert.equal(await page.locator('.notification').count(), 7);
      await page.locator('.alerts-calendar').tap();
      await page.locator('.ns-month [aria-current=date]').tap();
      assert.equal(await page.locator('.notification').count(), 3);
      await page.locator('.filter-date').tap();
      assert.equal(await page.locator('.clock-pill, .reminder-panel input[type=time]').count(), 0);
      assert.equal(await page.locator('.reminder-times li').count(), 4);
      assert.equal(await page.locator('.reminder-times time').first().textContent(), '9:00 AM');
      // Simulate an explicit denial, independent of the runner's notification policy.
      await page.evaluate(() => {
        Object.defineProperty(window, 'Notification', { configurable: true,
          value: { permission: 'default', requestPermission: async () => 'denied' } });
      });
      await page.locator('.reminder-switch').tap();
      await page.getByText(/Allow notifications in your device/).waitFor();
      assert.equal(await page.locator('.reminder-switch').getAttribute('aria-checked'), 'false');
      await pill('Alert categories', 'Goals & Streaks');
      assert.equal(await page.locator('.notification').count(), 2);
      await page.getByRole('heading', { name: 'High Sodium' }).waitFor();
      await page.locator('.alert-action').first().tap();
      await page.waitForSelector('.notification:not(.fresh)');
      await pill('Alert categories', 'Meal Reminders');
      await page.getByRole('heading', { name: 'Meal reminder', exact: true }).waitFor();
      const card = page.locator('.notification');
      await card.scrollIntoViewIfNeeded();
      const box = await card.boundingBox();
      const x = box.x + box.width - 32;
      const y = box.y + 28;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 132, y, { steps: 12 });
      await page.mouse.up();
      await page.waitForSelector('.notification:not(.fresh)');
      await pill('Alert categories', 'Tips');
      assert.equal(await page.getByRole('heading', { name: 'High Sodium' }).count(), 0);
      assert.equal(await page.locator('.notification').count(), 4);
      await page.getByRole('button', { name: 'Mark all as read' }).tap();
      await page.waitForSelector('.alert-action', { state: 'detached' });
      console.log('PASS counter, water, scanner, dates, filters, macros, meal type, search, Quick Add, reminders, swipe and read actions');
    }
  }
};
