const assert = require('node:assert/strict');

async function clearOfDock(page, selector) {
  const { top, bottom, dock } = await page.evaluate(selector => {
    const { top, bottom } = document.querySelector(selector).getBoundingClientRect();
    return { top, bottom, dock: document.querySelector('.mobile-bottom-nav').getBoundingClientRect().top };
  }, selector);
  assert.ok(top >= 0 && bottom <= dock, selector + ' overlaps ' + JSON.stringify({ top, bottom, dock }));
}

async function editor(page, origin, width) {
  await page.setViewportSize({ width, height: width === 320 ? 660 : 840 });
  await page.goto(origin + '/profile/edit');
  await page.waitForSelector('.profile-editor');
  await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
  await page.waitForTimeout(650);
  const result = await page.evaluate(() => {
    const html = document.documentElement;
    html.style.setProperty('--sky-safe-top', '34px');
    html.style.setProperty('--sky-safe-bottom', '26px');
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const avatar = rect('.profile-edit-image .profile-avatar');
    const header = [rect('.app-bar .brand-mark').top, rect('.workspace-actions .icon-button').top];
    return { overflow: html.scrollWidth - innerWidth, centered: Math.abs(avatar.left + avatar.width / 2 - innerWidth / 2) < 1,
      clear: header.every(y => y >= 34), clearance: parseFloat(getComputedStyle(document.querySelector('.profile-edit-page')).paddingBottom) };
  });
  console.log('Edit profile', width, JSON.stringify(result));
  assert.equal(result.overflow, 0);
  assert.ok(result.centered && result.clear && result.clearance >= 138);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior:'instant' }));
  await clearOfDock(page, '.profile-account-link');
  await clearOfDock(page, '.profile-edit-footer');
  if (width === 320) {
    await page.getByLabel('Display name').fill('Sam');
    await page.getByRole('link', { name: /Health profile/ }).tap();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).tap();
    await page.waitForSelector('.action-dialog', { state: 'detached' });
    assert.equal(await page.getByLabel('Display name').inputValue(), 'Sam');
  }
}

async function waterEffects(page, origin) {
  const surface = '.water-glass > g';
  await page.waitForFunction(selector => document.querySelector(selector).getAttribute('transform').startsWith('translate(0 37.50'), surface);
  assert.equal(await page.evaluate(() => window.permissionCount), 1);
  assert.equal(await page.locator('.metric-detail button').count(), 2);
  await clearOfDock(page, '.water-controls');
  const tilt = await page.evaluate(async () => {
    const angle = (screen.orientation?.angle || window.orientation || 0) * Math.PI / 180;
    const path = document.querySelector('.water-glass g path:last-of-type');
    let slope = 0;
    for (let i = 0; i < 36; i++) {
      const event = new Event('devicemotion');
      event.accelerationIncludingGravity = { x: 7 * Math.cos(angle), y: -7 * Math.sin(angle), z: 7 };
      event.acceleration = { x: 0, y: 0, z: 0 };
      window.dispatchEvent(event);
      await new Promise(requestAnimationFrame);
      const [left, right] = path.getAttribute('d').split('L160 ');
      slope = Math.max(slope, Math.abs(parseFloat(left.slice(3)) - parseFloat(right)));
    }
    return { slope, angle, wave: path.getAttribute('d').slice(0, 30) };
  });
  assert.ok(tilt.slope > 15, JSON.stringify(tilt));
  await page.evaluate(() => {
    const event = new Event('devicemotion');
    event.accelerationIncludingGravity = { x: -14, y: 2, z: -6 };
    event.acceleration = { x: -14, y: 2, z: -16 };
    window.dispatchEvent(event);
  });
  await page.waitForTimeout(90);
  assert.ok(!(await page.locator(surface + ' path').last().getAttribute('d')).includes('NaN'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector('.water-bubble', { state: 'detached' });
  assert.equal(await page.locator(surface).getAttribute('transform'), 'translate(0 37.5)');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  async function openWater(query) {
    await page.goto(origin + '/dashboard?' + query);
    await page.waitForSelector('.reel-item');
    await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
    await page.waitForSelector('.water-glass.water-moving');
    assert.equal(await page.evaluate(() => window.permissionCount), 0);
  }
  await openWater('auto');
  // Before any tap, verify devices that only send orientation events.
  await page.evaluate(() => {
    const event = new Event('deviceorientation');
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
    event.gamma = 40 * Math.cos(angle);
    event.beta = 40 * Math.sin(angle);
    window.dispatchEvent(event);
  });
  await page.waitForFunction(() => {
    const [left, right] = document.querySelector('.water-glass g path:last-of-type').getAttribute('d').split('L160 ');
    return parseFloat(left.slice(3)) - parseFloat(right) > 15;
  });
  await openWater('deny');
  await page.locator('.water-quick').tap();
  await page.locator('.fuel-water').tap();
  await page.getByText('1,500 ml logged').waitFor();
  await page.getByRole('button', { name: 'Remove 250 ml' }).tap();
  await page.getByText('1,250 ml logged').waitFor();
  assert.equal(await page.evaluate(() => window.permissionCount), 1);
  assert.equal(await page.locator('.metric-detail button').count(), 2);
  assert.equal(await page.locator('.metric-detail p').count(), 0);

  // Hover changes the surface slope but must never write to the log.
  for (const selector of ['.water-quick', '.water-controls button:first-child', '.water-controls button:last-child']) {
    await page.waitForTimeout(950);
    const peak = await page.locator(selector).evaluate(async button => {
      const path = document.querySelector('.water-glass g path:last-of-type');
      const slope = () => {
        const [left, right] = path.getAttribute('d').split('L160 ');
        return parseFloat(right) - parseFloat(left.slice(3));
      };
      const before = slope();
      button.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      let movement = 0;
      for (let frame = 0; frame < 20; frame++) {
        await new Promise(requestAnimationFrame);
        movement = Math.max(movement, Math.abs(slope() - before));
      }
      return movement;
    });
    assert.ok(peak > 1, selector + ' should ripple on hover, got ' + peak);
  }
  await page.getByText('1,250 ml logged').waitFor();
  const box = await page.locator('.fuel-water').boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.waitForFunction(() => {
    const [left, right] = document.querySelector('.water-glass g path:last-of-type').getAttribute('d').split('L160 ');
    return parseFloat(left.slice(3)) - parseFloat(right) > 6;
  });
  assert.equal(await page.locator('.water-quick').isEnabled(), true);
  console.log('PASS automatic orientation, first tap, tilt, shake, reduced motion, denied access, plus/minus and hover ripples');
}

async function review(page, origin) {
  await page.goto(origin + '/log-food?saved=s1');
  await page.waitForSelector('.review-actions');
  await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 840 });
    await page.waitForTimeout(650);
    assert.equal(await page.locator('.scan-links').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await clearOfDock(page, '.review-actions');
    const last = page.locator('.review-foods details').last();
    await last.locator('summary').evaluate(node => node.parentElement.open = true);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior:'instant' }));
    await clearOfDock(page, '.review-actions');
    const field = await last.locator('select').last().boundingBox();
    assert.ok(field.y + field.height <= (await page.locator('.review-actions').boundingBox()).y);
    await last.locator('select').last().selectOption('1.5');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior:'instant' }));
  }
  await page.getByRole('button', { name: 'Save to Food Log' }).tap();
  await page.waitForSelector('.fuel-card');
  await page.setViewportSize({ width: 390, height: 840 });
  console.log('PASS saved meal review, portion controls and sticky save button clear the mobile dock');
}
module.exports = { editor, waterEffects, review };
