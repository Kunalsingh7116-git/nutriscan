const assert = require('node:assert/strict');

// Exercise the built router and wizard, with only the API replaced by fixtures.
module.exports = async function checkOnboarding(page, origin) {
  let account;
  let signedIn = false;
  let saved;
  let rejectSkip = true;
  let earlyDashboard = false;
  async function respond(route) {
    const path = new URL(route.request().url()).pathname;
    const send = json => route.fulfill({ json });
    if (path === '/api/users/me') return signedIn ? send(account) : route.fulfill({ status: 401 });
    if (path === '/api/auth/register/code') return send({});
    if (path === '/api/auth/guest' && !route.request().postDataJSON()?.name && !account) return send({ needsName: true });
    if (['/api/auth/guest', '/api/auth/google/claim', '/api/auth/register', '/api/auth/login'].includes(path)) {
      signedIn = true;
      account ??= { user_id: path.split('/').pop(), name: { first: 'Sam' }, isGuest: path.endsWith('guest') };
      return send({ user: account });
    }
    if (path === '/api/health-profiles/skip' || path === '/api/health-profiles/setup') {
      if (rejectSkip && path.endsWith('skip')) {
        rejectSkip = false;
        return route.fulfill({ status: 503, json: { message: 'Please retry' } });
      }
      if (path.endsWith('setup')) saved = route.request().postDataJSON();
      account.hasCompletedOrSkippedHealthProfile = true;
      return send({ user: account });
    }
    if (path === '/api/daily-intake' || path === '/api/consumption') {
      if (!account?.hasCompletedOrSkippedHealthProfile) earlyDashboard = true;
      return send([]);
    }
    if (path === '/api/health-profiles') return send(saved?.profile || {});
    return route.fallback();
  }
  await page.route('**/api/**', respond);
  const tap = name => page.getByRole('button', { name, exact: true }).tap();
  async function singleSkip(step) {
    await page.getByText('Step ' + step + ' of 4', { exact: true }).waitFor().catch(async error => {
      console.log('Setup handoff', new URL(page.url()).pathname, signedIn, (await page.locator('body').innerText()).slice(0, 280));
      throw error;
    });
    await page.waitForSelector('.session-pages[inert]', { state: 'detached' });
    assert.equal(await page.getByRole('button', { name: /^Skip/i }).count(), 1);
    assert.equal(await page.locator('.workspace-header .setup-skip').count(), 1);
    assert.equal(await page.locator('.setup-actions button').count(), step === 1 ? 1 : 2);
  }
  async function firstStep() {
    await singleSkip(1);
    await page.getByText('What matters to you?', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/profile/health');
    assert.equal(await page.locator('.health-choice').count(), 8);
    assert.equal(await page.locator('.sky-badge').textContent(), 'Step 1 of 4');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  }
  async function overview() {
    await page.waitForSelector('.fuel-ring').catch(async error => {
      console.log('Overview check', new URL(page.url()).pathname, { signedIn },
        (await page.locator('body').innerText()).slice(0, 320));
      throw error;
    });
    assert.equal(new URL(page.url()).pathname, '/dashboard');
    assert.match(await page.locator('.fuel-ring').textContent(), /2,000 kcal/);
    assert.match(await page.locator('.fuel-water').textContent(), /2,000 ml/);
    assert.equal(earlyDashboard, false);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(origin + '/login');
  await page.locator('.login-guest-button').tap();
  await page.waitForSelector('.session-pages:not([inert]) #guest-name');
  await page.fill('#guest-name', 'Sam');
  assert.equal(await page.inputValue('#guest-name'), 'Sam');
  await page.locator('.auth-submit').tap();
  await firstStep();
  await tap('Continue');
  await singleSkip(2);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await tap('Back');
  await singleSkip(1);
  await tap('Skip');
  await page.getByText('Please retry').waitFor();
  await tap('Skip');
  await overview();
  await page.getByText('You can customize your health goals anytime in Profile!').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('ns_health_done_guest')), '1');
  signedIn = false;
  await page.goto(origin + '/login');
  await page.locator('.login-guest-button').tap();
  await overview();
  await page.goto(origin + '/profile/health');
  await page.getByRole('link', { name: 'Cancel' }).waitFor();
  assert.equal(await page.locator('.setup-skip').count(), 0);
  console.log('PASS first guest, retry, skip, toast, defaults, returning guest and edit mode');

  signedIn = false;
  account = null;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => sessionStorage.setItem('ns_google_claim', 'fixture'));
  await page.goto(origin + '/auth/google');
  await firstStep();
  await tap('Muscle Gain');
  await tap('Continue');
  await singleSkip(2);
  const age = page.getByRole('slider', { name: 'Age', exact: true });
  await age.press('Home');
  assert.equal(await age.getAttribute('aria-valuenow'), '1');
  await age.press('End');
  assert.equal(await age.getAttribute('aria-valuenow'), '130');
  await age.press('ArrowLeft');
  assert.equal(await age.getAttribute('aria-valuenow'), '129');
  await tap('Continue');
  await singleSkip(3);
  await tap('Continue');
  await singleSkip(4);
  await tap('Save health profile');
  await overview();
  assert.deepEqual(saved.profile.wellness_goals, ['Muscle Gain']);
  assert.equal(saved.profile.height, undefined);
  assert.equal(saved.profile.lifestyle_type, undefined);
  assert.equal(saved.age, 129);
  await page.goto(origin + '/');
  await overview();
  console.log('PASS Google callback, partial plan and restored session');

  signedIn = false;
  account = null;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/register');
  await page.waitForSelector('.session-pages:not([inert]) #register-first');
  for (const [key, value] of Object.entries({ first: 'Sam', last: 'Green', email: 'sam@example.test',
    password: 'Synthetic password 1', dob: '2000-01-01' })) await page.fill('#register-' + key, value);
  await page.locator('.auth-submit').tap();
  await page.fill('#register-code', '12345678');
  await page.locator('.auth-submit').tap();
  await firstStep();
  await page.goto(origin + '/dashboard');
  await firstStep();
  await tap('Skip');
  await overview();
  signedIn = false;
  await page.goto(origin + '/login');
  for (const [field, value] of [['email', 'sam@example.test'], ['password', 'Synthetic password 1']]) {
    const input = page.locator('#login-' + field);
    await input.click();
    await input.pressSequentially(value);
    assert.equal(await input.inputValue(), value);
  }
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await overview();
  console.log('PASS email registration, protected route, header skip and subsequent login');
  await page.unroute('**/api/**', respond);
};
