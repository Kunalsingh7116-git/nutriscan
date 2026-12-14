const assert = require('node:assert/strict');

module.exports = async function checkSetup(page, origin) {
  let health = null;
  let saved;
  let account = { user_id: 'fixture', displayName: 'Sam Green', isGuest: true, hasCompletedOrSkippedHealthProfile: true };
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/users/me') return route.fulfill({ json: account });
    if (url.pathname === '/api/health-profiles') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(health) });
    if (url.pathname === '/api/health-profiles/setup') {
      saved = route.request().postDataJSON();
      health = saved.profile;
      account = { ...account, age: saved.age, calorieGoal: saved.calories, macroGoals: require('../client/src/utils/macroGoals')(saved.calories) };
      return route.fulfill({ json: { profile: health, user: account } });
    }
    return route.fallback();
  });
  const tap = name => page.getByRole('button', { name, exact: typeof name === 'string' }).tap();
  async function check(name) {
    await page.waitForTimeout(420);
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      header: document.querySelector('.workspace-header') && getComputedStyle(document.querySelector('.workspace-header')).backgroundColor,
      gap: Math.round(document.querySelector('.profile-sky').getBoundingClientRect().top -
        document.querySelector('.workspace-header').getBoundingClientRect().bottom),
    }));
    assert.equal(result.overflow, 0, name);
    assert.equal(result.gap, 0, name);
    assert.equal(result.header, 'rgba(0, 0, 0, 0)');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(origin + '/profile');
  await page.getByRole('link', { name: 'Set up health profile' }).tap();
  await page.waitForSelector('.setup-panel');
  await check('preferences');
  assert.equal(await page.locator('.health-choice .choice-art svg').count(), 8);
  await page.getByText('Any food allergies or intolerances?', { exact: true }).waitFor();
  await tap('Dairy / Lactose');
  await tap('Peanuts');
  await tap('Peanuts');
  await tap('Other');
  await page.getByLabel('Other allergy').fill('Mustard');
  await tap('Add');
  await tap(/Thyroid/);
  await tap(/Just Staying Fit/);
  assert.equal(await page.getByRole('button', { name: /Thyroid/ }).getAttribute('aria-pressed'), 'false');
  await tap(/Muscle Gain/);
  await tap('Continue');
  await check('measurements');
  await tap('Continue');
  await page.getByRole('alert').waitFor();
  assert.equal(await page.locator('.measurement [role="slider"]').count(), 4);
  assert.equal(await page.locator('.setup-panel input[type=range]').count(), 0);
  const weight = page.getByRole('slider', { name: 'Weight', exact: true });
  const target = page.getByRole('slider', { name: 'Target weight', exact: true });
  await weight.scrollIntoViewIfNeeded();
  const bounds = await weight.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 39, y, { steps: 5 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(500);
  assert.equal(await weight.getAttribute('aria-valuenow'), '66.5');
  await tap('Decrease Weight');
  await tap('Decrease Weight');
  await tap('Decrease Weight');
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const touch = await page.context().newCDPSession(page);
  const point = dx => ({ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] });
  for (const dx of [-12, -28, -52]) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(dx)] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await page.waitForTimeout(650);
  assert.ok(Number(await target.getAttribute('aria-valuenow')) >= 62);
  await tap('Clear Target weight');
  await page.getByRole('button', { name: 'Set 60 kg' }).waitFor();
  console.log('PASS mouse drag, half-kilo buttons, touch flick and clearing a target');
  for (const label of ['Set 25 yr','Set 170 cm','Set 60 kg','Increase Target weight']) {
    await page.getByRole('button', { name: label, exact: true }).first().tap();
  }
  await tap('Continue');
  await check('routine');
  await tap(/Moderate/);
  await tap('Jain');
  await tap('Female');
  await tap('Continue');
  assert.equal(await page.locator('.health-summary > strong').textContent(), '2,310 kcal');
  await check('targets');
  await tap('Save health profile');
  await page.getByText('Profile saved', { exact: true }).waitFor();
  assert.deepEqual(saved.profile.wellness_goals, ['Muscle Gain']);
  assert.deepEqual(saved.profile.medical_conditions, []);
  assert.equal(saved.profile.diet_preference, 'Jain');
  assert.deepEqual(saved.profile.allergies, ['Dairy / Lactose', 'Mustard']);
  assert.equal(saved.profile.weight, 65);
  assert.equal(saved.profile.target_weight, 60.5);
  assert.equal(saved.calories, 2310);
  assert.equal(saved.age, 25);
  await page.getByRole('link', { name: 'Edit health profile' }).tap();
  await page.waitForSelector('.setup-panel');
  assert.equal(await page.getByRole('button', { name: /Muscle Gain/ }).getAttribute('aria-pressed'), 'true');
  for (const name of ['Dairy / Lactose', 'Mustard']) {
    assert.equal(await page.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), 'true');
  }
  await page.setViewportSize({ width: 320, height: 760 });
  await check('small setup');
  await page.goto(origin + '/dashboard');
  await page.waitForSelector('.reel-item');
  await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
  await check('small dashboard');
  assert.match(await page.locator('.fuel-protein').textContent(), /116 g/);
  await page.goto(origin + '/log-food/manual');
  await page.waitForSelector('.manual-log-grid');
  await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
  await check('manual log');
  console.log('PASS merged header, optional goals, four-step guest setup, input validation, estimates, edit and saved macros');
};