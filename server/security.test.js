const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

const port = process.env.NUTRISCAN_AUDIT_MONGO_PORT;
const headers = { 'Content-Type': 'application/json' };

test('supported app security flows on a disposable local MongoDB replica set', { skip: !port }, async t => {
  assert.match(port, /^\d{4,5}$/);
  const database = 'nutriscan_audit_' + randomBytes(8).toString('hex');
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.RESEND_API_KEY = 'local-fake-key';
  process.env.ACCOUNT_EMAIL_FROM = 'security@example.test';
  process.env.GEMINI_API_KEY = 'local-fake-provider';
  const objects = require('./test/fakeR2')(t);
  const app = require('./app');
  const User = require('./models/User');
  const { RateBucket, limit } = require('./security');
  const photo = readFileSync(path.join(__dirname, '../client/src/assets/meal-bowl.webp'));

  await mongoose.connect('mongodb://127.0.0.1:' + port + '/' + database, { serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));

  const nativeFetch = global.fetch;
  const codes = new Map();
  let providerCalls = 0;
  let releaseMockScan;
  let notifyScanStarted;
  const providerStarted = new Promise(resolve => { notifyScanStarted = resolve; });
  global.fetch = async (url, options) => {
    if (String(url) === 'https://api.resend.com/emails') {
      const { to, text } = JSON.parse(options.body);
      if (to[0] === 'delivery-error@example.test') return new Response('{}', { status: 403 });
      codes.set(to[0], /:\s(\d{8})\./.exec(text)[1]);
      return new Response('{}', { status: 200 });
    }
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      return Response.json({ access_token: options.body.get('code') });
    }
    if (String(url) === 'https://openidconnect.googleapis.com/v1/userinfo') {
      const identity = options.headers.Authorization.slice('Bearer '.length);
      return Response.json({ sub: identity, email: identity + '@example.test', email_verified: true });
    }
    if (String(url).startsWith('https://generativelanguage.googleapis.com/')) {
      providerCalls++;
      await new Promise(resolve => { releaseMockScan = resolve; notifyScanStarted(); });
      const estimate = { status: 'ready', title: 'Rice', foods: [{ question: '', options: [{
        name: 'Rice', label: 'Serving', grams: 100, calories: 120,
        protein: 2, carbs: 25, fat: 1, fiber: 1, sugar: 0, sodium: 2,
      }] }] };
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(estimate) }] } }] });
    }
    throw new Error('Test disabled external fetch');
  };
  t.after(() => { global.fetch = nativeFetch; });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));

  const origin = 'http://127.0.0.1:' + server.address().port;
  process.env.GOOGLE_CLIENT_ID = 'synthetic-google-client';
  process.env.GOOGLE_CLIENT_SECRET = 'synthetic-google-secret';
  process.env.GOOGLE_REDIRECT_URI = origin + '/api/auth/google/callback';

  async function request(apiPath, method = 'GET', body, token, extraHeaders) {
    const binary = Buffer.isBuffer(body);
    const response = await nativeFetch('http://127.0.0.1:' + server.address().port + '/api' + apiPath, {
      method, redirect: 'manual',
      headers: { 'X-NutriScan': '1', Origin: origin, ...(binary ? { 'Content-Type': 'application/octet-stream' } : headers),
        ...(token ? { Cookie: 'ns_session=' + token } : {}), ...extraHeaders },
      body: body === undefined || binary ? body : JSON.stringify(body),
    });
    const json = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
    assert.equal(json?.token, undefined);
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('ns_session='));
    const session = cookie?.split(';')[0].slice('ns_session='.length);
    return { status: response.status, json, headers: response.headers, session };
  }

  const password = 'Synthetic password 123';
  const email = 'case-a@example.test';
  const details = { email, password, first_name: 'Audit', last_name: 'Example', date_of_birth: '1999-01-01' };
  const missingCode = await request('/auth/register', 'POST', details);
  assert.equal(missingCode.status, 400);
  assert.equal(await User.countDocuments(), 0);
  const missing = await request('/auth/password-reset/code', 'POST', { email });
  assert.equal(missing.status, 202);
  assert.equal(codes.has(email), false);
  assert.equal((await request('/auth/register/code', 'POST', { email })).status, 202);
  const signup = await request('/auth/register', 'POST', { ...details, code: codes.get(email) });
  assert.equal(signup.status, 201);
  assert.ok(signup.session);
  const storedUser = await User.findOne({ email }).select('+password').lean();
  assert.notEqual(storedUser.password, password);
  assert.ok(await require('bcryptjs').compare(password, storedUser.password));
  assert.equal((await request('/auth/login', 'POST', { email: { $ne: null }, password })).status, 400);
  assert.equal((await request('/users/me', 'PUT', { displayName: '<b>test</b>' }, signup.session)).status, 400);
  assert.equal((await request('/users/me', 'PUT', { role: 'admin' }, signup.session)).status, 400);
  delete process.env.ACCOUNT_EMAIL_FROM;
  const unconfigured = await request('/auth/password-reset/code', 'POST', { email });
  process.env.ACCOUNT_EMAIL_FROM = 'security@example.test';
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.json.code, 'ACCOUNT_EMAIL_UNAVAILABLE');
  const providerFailure = await request('/auth/register/code', 'POST', { email: 'delivery-error@example.test' });
  assert.equal(providerFailure.status, 503);
  assert.equal(providerFailure.json.code, 'ACCOUNT_EMAIL_UNAVAILABLE');
  assert.equal((await request('/auth/register', 'POST', { ...details, code: codes.get(email) })).status, 400);
  assert.equal((await request('/users/me', 'GET', undefined, signup.session)).json.requires_password, true);
  assert.equal((await request('/users/me', 'GET', undefined, signup.session)).json.password, undefined);
  assert.equal((await request('/users/me', 'GET', undefined, signup.session)).json._id, undefined);
  assert.equal((await request('/auth/logout', 'POST', {}, signup.session)).status, 204);
  assert.equal((await request('/users/me', 'GET', undefined, signup.session)).status, 401);

  const otherEmail = 'case-b@example.test';
  assert.equal((await request('/auth/register/code', 'POST', { email: otherEmail })).status, 202);
  const other = await request('/auth/register', 'POST', { ...details, email: otherEmail, code: codes.get(otherEmail) });
  assert.equal(other.status, 201);

  const legacy = require('jsonwebtoken').sign({ userId: signup.json.user.user_id }, process.env.JWT_SECRET, { expiresIn: '15m' });
  assert.equal((await request('/users/me', 'GET', undefined, legacy)).status, 200);
  const prior = await request('/auth/login', 'POST', { email, password });
  assert.equal(prior.status, 200);
  assert.equal((await request('/auth/password-reset/code', 'POST', { email })).status, 202);
  const updatedPassword = 'Different synthetic password 456';
  assert.equal((await request('/auth/password-reset', 'POST', { email, password: updatedPassword, code: codes.get(email) })).status, 204);
  assert.equal((await request('/users/me', 'GET', undefined, prior.session)).status, 401);
  assert.equal((await request('/users/me', 'GET', undefined, legacy)).status, 401);
  const loggedIn = await request('/auth/login', 'POST', { email, password: updatedPassword });
  const token = loggedIn.session;
  assert.equal(loggedIn.status, 200);

  const item = { product_name: 'Test cereal', brand: 'Test brand', category: 'Test breakfast', serving_size: '100g',
    calories: '100', fat: '2', sugar: '3', sodium: '25', protein: '5' };
  const product = await request('/food-products', 'POST', item, token);
  assert.equal(product.status, 201);
  assert.equal(product.json.nutrition.calories, 100);
  assert.equal(product.json._id, undefined);
  assert.equal((await request('/food-products', 'POST', { ...item, product_name: 'Test flakes' }, token)).status, 201);
  const firstPage = await request('/food-products?limit=1', 'GET', undefined, token);
  assert.equal(firstPage.json.length, 1);
  assert.equal(firstPage.headers.get('X-Next-Offset'), '1');
  const nutritionWrite = t.mock.method(mongoose.model('NutritionDetails').prototype, 'save',
    async () => { throw new Error('Test forces the second catalog write to fail'); });
  try {
    assert.equal((await request('/food-products', 'POST', { ...item, product_name: 'Never stored' }, token)).status, 500);
    assert.equal(await mongoose.model('FoodProduct').countDocuments(), 2);
  } finally {
    nutritionWrite.mock.restore();
  }

  assert.equal((await request('/health-profiles', 'PUT', { weight: 75, height: 180, lifestyle_type: 'Active' }, token)).status, 200);
  const date = '2026-11-27';
  const manual = await request('/consumption', 'POST', { product_id: product.json.product_id, quantity: '2', date, time: '12:00' }, token);
  assert.equal(manual.status, 201);
  const intake = await request('/daily-intake?date=' + date, 'GET', undefined, token);
  assert.equal(intake.json[0].total_calories, 200);
  assert.deepEqual((await request('/consumption', 'GET', undefined, other.session)).json, []);

  assert.deepEqual((await request('/auth/guest', 'POST', { user_id: signup.json.user.user_id })).json, { needsName: true });
  const guest = await request('/auth/guest', 'POST', { name: 'Nutrition Tester', motionPreference: 'reduced' });
  const secondGuest = await request('/auth/guest', 'POST', { name: 'Separate Device' });
  assert.equal(guest.status, 201);
  assert.equal(secondGuest.status, 201);
  assert.equal(guest.headers.get('cache-control'), 'no-store');
  assert.notEqual(guest.json.user.user_id, secondGuest.json.user.user_id);
  const guestToken = guest.session;
  assert.equal(guest.json.user.isGuest, true);
  assert.equal(guest.json.user.email, undefined);
  assert.deepEqual((await request('/users/me', 'GET', undefined, guestToken)).json, guest.json.user);
  assert.match(guest.headers.get('set-cookie'), /HttpOnly.*SameSite=Strict/);
  const deviceCookie = guest.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/users/me', 'GET', undefined, undefined, { Cookie: deviceCookie })).status, 401);
  const editedGuest = await request('/users/me', 'PUT', {
    displayName: 'Updated Guest', profileAge: 24, calorieGoal: 2100,
  }, guestToken);
  assert.equal(editedGuest.json.displayName, 'Updated Guest');
  assert.equal((await request('/users/me', 'PUT', { avatar: 'data:image/png;base64,AA==' }, guestToken)).status, 400);
  assert.equal((await request('/health-profiles', 'PUT', { height: 176 }, guestToken)).json.height, 176);
  assert.equal((await request('/users/me', 'DELETE', {}, guestToken)).status, 403);
  assert.equal((await request('/users/me/deletion-summary', 'GET', undefined, guestToken)).status, 403);
  assert.equal((await request('/food-products', 'POST', item, guestToken)).status, 403);
  assert.equal((await request('/food-products', 'GET', undefined, guestToken)).status, 200);
  assert.deepEqual((await request('/consumption', 'GET', undefined, guestToken)).json, []);
  assert.equal((await request('/consumption/' + manual.json.record_id, 'DELETE', undefined, guestToken)).status, 404);
  assert.equal((await request('/consumption', 'POST', { product_id: product.json.product_id, quantity: '1', date, time: '12:00' }, guestToken)).status, 201);
  assert.equal((await request('/consumption', 'GET', undefined, guestToken)).json.length, 1);
  assert.deepEqual((await request('/consumption', 'GET', undefined, secondGuest.session)).json, []);
  assert.equal((await request('/auth/logout', 'POST', {}, secondGuest.session)).status, 204);
  assert.equal((await request('/users/me', 'GET', undefined, secondGuest.session)).status, 401);
  const secondCookie = secondGuest.headers.get('set-cookie').split(';')[0];
  const googleGuest = await request('/auth/guest', 'POST', {}, undefined, { Cookie: secondCookie });
  const google = await request('/auth/google/start', 'POST', { upgrade: true }, googleGuest.session, { Origin: origin });
  assert.equal(google.status, 200);
  const googleState = new URL(google.json.url).searchParams.get('state');
  assert.equal((await request('/auth/google/callback?state=' + googleState + '&code=google-guest')).status, 303);
  const googleClaim = await request('/auth/google/claim', 'POST', { claim: google.json.claim }, googleGuest.session);
  assert.equal(googleClaim.status, 200);
  assert.equal(googleClaim.json.user.user_id, secondGuest.json.user.user_id);
  assert.equal(googleClaim.json.user.displayName, 'Separate Device');
  assert.equal(googleClaim.json.user.isGuest, undefined);
  const social = await request('/auth/password-reset/code', 'POST', { email: googleClaim.json.user.email });
  assert.equal(social.status, 202);
  assert.deepEqual(social.json, missing.json);
  assert.equal(codes.has(googleClaim.json.user.email), false);

  async function stage(token, kind = 'scans', bytes = photo, type = 'image/webp') {
    const result = await request('/meal-photos/presign', 'POST', { kind, size: bytes.length, type }, token);
    assert.equal(result.status, 200);
    objects.set(result.json.key, { bytes, type });
    return { key: result.json.key };
  }
  const upload = async token => request('/meal-photos', 'POST', await stage(token), token);
  const guestPhoto = await upload(guestToken);
  assert.equal(guestPhoto.status, 201);
  assert.equal((await request('/consumption/meal', 'POST', {
    id: randomUUID(), title: 'Guest scan', date, time: '13:00', photoId: guestPhoto.json.id, saveToLibrary: true,
    items: [{ name: 'Example', grams: 50, calories: 50, protein: 3, carbs: 8, fat: 1, fiber: 1, sugar: 0, sodium: 4 }],
  }, guestToken)).status, 201);
  assert.equal((await request('/auth/logout', 'POST', {}, guestToken)).status, 204);
  assert.equal((await request('/users/me', 'GET', undefined, guestToken)).status, 401);
  const resumed = await request('/auth/guest', 'POST', {}, undefined, { Cookie: deviceCookie });
  assert.equal(resumed.status, 200);
  assert.equal(resumed.json.user.user_id, guest.json.user.user_id);
  assert.equal(resumed.json.user.displayName, 'Updated Guest');
  assert.equal(resumed.json.user.motionPreference, 'reduced');
  assert.equal(resumed.json.user.calorieGoal, 2100);
  assert.equal(resumed.json.user.age, 24);
  const resumedToken = resumed.session;
  assert.equal((await request('/consumption', 'GET', undefined, resumedToken)).json.length, 2);
  assert.equal((await request('/meal-photos/' + guestPhoto.json.id + '?url=1', 'GET', undefined, resumedToken)).status, 200);
  assert.equal((await request('/auth/register/code', 'POST', { email: otherEmail })).status, 202);
  assert.equal((await request('/auth/register', 'POST', { ...details, email: otherEmail, code: codes.get(otherEmail), upgrade: true }, resumedToken)).status, 400);
  assert.equal((await request('/users/me', 'GET', undefined, resumedToken)).json.isGuest, true);
  const convertedEmail = 'converted@example.test';
  assert.equal((await request('/auth/register/code', 'POST', { email: convertedEmail })).status, 202);
  const converted = await request('/auth/register', 'POST', { ...details, email: convertedEmail, code: codes.get(convertedEmail), upgrade: true }, resumedToken);
  assert.equal(converted.status, 201);
  assert.equal(converted.json.user.user_id, guest.json.user.user_id);
  assert.equal(converted.json.user.displayName, 'Updated Guest');
  assert.equal(converted.json.user.isGuest, undefined);
  assert.equal((await request('/users/me', 'GET', undefined, resumedToken)).status, 401);
  assert.deepEqual((await request('/auth/guest', 'POST', {}, undefined, { Cookie: deviceCookie })).json, { needsName: true });
  const convertedLogin = await request('/auth/login', 'POST', { email: convertedEmail, password });
  assert.equal(convertedLogin.status, 200);
  const convertedToken = convertedLogin.session;
  assert.equal((await request('/health-profiles', 'GET', undefined, convertedToken)).json.height, 176);
  assert.equal((await request('/daily-intake?date=' + date, 'GET', undefined, convertedToken)).json[0].total_calories, 150);
  assert.equal((await request('/saved-foods', 'GET', undefined, convertedToken)).json.length, 1);
  assert.equal((await request('/meal-photos/' + guestPhoto.json.id + '?url=1', 'GET', undefined, convertedToken)).status, 200);


  const uploaded = await upload(token);
  assert.equal(uploaded.status, 201);
  assert.match(uploaded.json.id, /^[0-9a-f-]{36}$/);
  assert.equal((await request('/meal-photos/' + uploaded.json.id + '?url=1', 'GET', undefined, other.session)).status, 404);
  assert.equal((await request('/meal-photos/' + uploaded.json.id + '?url=1', 'GET', undefined, convertedToken)).status, 404);
  assert.equal((await request('/meal-photos/' + uploaded.json.id + '?url=1', 'GET', undefined, token)).status, 200);
  assert.equal((await upload(token)).json.id, uploaded.json.id);
  const stored = await mongoose.model('MealPhoto').findOne({ public_id: uploaded.json.id }).select('objectKey +data');
  assert.equal(stored.data, undefined);
  assert.ok(objects.has(stored.objectKey));
  const cleanup = require('./photoCleanup');
  const orphanKey = require('./r2').destination(signup.json.user.user_id, 'scans', 'image/webp');
  objects.set(orphanKey, { bytes: photo, type: 'image/webp' });
  await cleanup.enqueue([stored.objectKey, orphanKey], null);
  assert.equal(await cleanup.drain(), true);
  assert.ok(objects.has(stored.objectKey));
  assert.equal(objects.has(orphanKey), false);
  const link = await request('/meal-photos/' + stored.id + '?url=1', 'GET', undefined, token);
  assert.equal(new URL(link.json.url).pathname, '/' + stored.objectKey);
  const legacyPhoto = await mongoose.model('MealPhoto').create({
    user_id: signup.json.user.user_id, digest: 'old', mime: 'image/webp', data: photo,
  });
  const old = await request('/meal-photos/' + legacyPhoto.id + '?url=1', 'GET', undefined, token);
  assert.equal(old.headers.get('content-type'), 'image/webp');
  const { migrate } = require('../scripts/r2-photos');
  assert.equal(await migrate(legacyPhoto, false, true), 'invalid');
  const original = await mongoose.model('MealPhoto').create({
    user_id: other.json.user.user_id, digest: require('node:crypto').createHash('sha256').update(photo).digest('hex'),
    mime: 'image/webp', data: photo,
  });
  assert.equal(await migrate(original, false, false), 'eligible');
  assert.equal(await migrate(original, false, true), 'migrated');
  const migrated = await mongoose.model('MealPhoto').findById(original.id).select('objectKey +data');
  assert.equal(migrated.data, undefined);
  assert.deepEqual(objects.get(migrated.objectKey).bytes, photo);
  await original.deleteOne();
  await legacyPhoto.deleteOne();
  assert.equal((await request('/meal-photos/' + stored.id + '?url=1', 'GET', undefined, token)).status, 200);

  const logged = await request('/consumption/meal', 'POST', { id: randomUUID(), title: 'Audit meal', date,
    time: '13:00', photoId: uploaded.json.id, saveToLibrary: true,
    items: [{ name: 'Example', grams: 50, calories: 50, protein: 3, carbs: 8, fat: 1, fiber: 1, sugar: 0, sodium: 4 }],
  }, token);
  assert.equal(logged.status, 201);
  assert.equal(logged.json.photo_id, uploaded.json.id);
  const summaryPath = '/consumption/profile?date=' + date;
  const summary = (await request(summaryPath, 'GET', undefined, token)).json;
  assert.equal(summary.total, 2);
  assert.equal(summary.streak, 1);
  assert.deepEqual(summary.photos.map(p => p.photo_id), [uploaded.json.id]);
  const otherMeals = (await request(summaryPath, 'GET', undefined, other.session)).json;
  assert.equal(otherMeals.total, 0);
  assert.deepEqual(otherMeals.photos, []);
  const [saved] = (await request('/saved-foods', 'GET', undefined, token)).json;
  assert.match(saved._id, /^[0-9a-f-]{36}$/);
  assert.equal((await request('/saved-foods/' + saved._id, 'GET', undefined, token)).status, 200);

  const payload = await stage(token, 'labels');
  assert.equal((await request('/meal-photos', 'POST', payload, other.session)).status, 400);
  assert.equal((await request('/meal-scan', 'POST', payload, other.session)).status, 400);
  assert.equal((await request('/users/me', 'PUT', { avatar: payload.key }, token)).status, 400);
  const activeScan = request('/meal-scan', 'POST', payload, token);
  try {
    const began = await Promise.race([providerStarted.then(() => true), activeScan.then(() => false)]);
    assert.equal(began, true);
    assert.equal((await request('/meal-scan', 'POST', payload, token)).status, 429);
  } finally {
    releaseMockScan?.();
  }
  assert.equal((await activeScan).status, 200);
  assert.equal(providerCalls, 1);

  assert.equal((await request('/users/me/deletion-summary', 'GET')).status, 401);
  const accountSummary = await request('/users/me/deletion-summary', 'GET', undefined, token);
  assert.equal(accountSummary.status, 200);
  assert.ok(Number.isFinite(Date.parse(accountSummary.json.createdAt)));
  assert.deepEqual(accountSummary.json.meals, { count: 2, latest: date });
  assert.deepEqual(accountSummary.json.nutrition, { count: 1, latest: date });
  assert.equal(accountSummary.json.savedFoods.count, 1);
  assert.equal(accountSummary.json.photos.count, 1);
  assert.equal(accountSummary.json.health.count, 1);
  const otherSummary = (await request('/users/me/deletion-summary', 'GET', undefined, other.session)).json;
  for (const item of ['meals', 'savedFoods', 'photos', 'nutrition', 'health', 'alerts']) {
    assert.deepEqual(otherSummary[item], { count: 0, latest: null });
  }
  assert.equal((await request('/users/me', 'PUT', { avatar: 'data:image/jpeg;base64,AAAA' }, token)).status, 400);

  // A solid black 192 x 192 canvas exported as JPEG, matching the crop editor.
  const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCADAAMADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2Q==', 'base64');
  const account = { user_id: signup.json.user.user_id };
  const uri = 'data:image/jpeg;base64,' + jpeg.toString('base64');
  await User.updateOne(account, { $set: { avatar: uri } });
  assert.equal((await request('/users/me', 'GET', undefined, token)).json.avatar, uri);
  assert.equal(await migrate(await User.findOne(account), true, true), 'migrated');
  const firstAvatar = (await User.findOne(account)).avatarKey;
  assert.deepEqual(objects.get(firstAvatar).bytes, jpeg);
  const staged = await stage(token, 'avatars', jpeg, 'image/jpeg');
  assert.equal((await request('/users/me', 'PUT', { avatar: staged.key }, other.session)).status, 400);
  const updated = await request('/users/me', 'PUT', { avatar: staged.key }, token);
  assert.equal(updated.status, 200);
  assert.equal(objects.has(firstAvatar), false);
  const avatarLink = await request('/users/me/avatar', 'GET', undefined, token);
  assert.equal(avatarLink.json.key, updated.json.avatar);
  assert.equal(new URL(avatarLink.json.url).pathname, '/' + updated.json.avatar);
  assert.equal((await request('/users/me/avatar', 'GET', undefined, other.session)).status, 404);
  assert.equal((await User.findOne(account)).avatar, null);
  assert.equal((await request('/users/me', 'PUT', { avatar: null }, token)).status, 200);
  assert.equal(objects.has(updated.json.avatar), false);

  const enforce = limit('test.budget', { account: 2, seconds: 900 });
  const dummyRequest = { user: { userId: 'local-audit-budget' } };
  const observe = async () => {
    let status = 200;
    const response = { set() { return this; }, status(value) { status = value; return this; }, json() {} };
    await enforce(dummyRequest, response, () => {});
    return status;
  };
  assert.deepEqual((await Promise.all([observe(), observe(), observe()])).sort(), [200, 200, 429]);
  assert.equal(await RateBucket.countDocuments() > 0, true);

  assert.equal((await request('/users/me', 'DELETE', { confirmation: 'DELETE', password: 'incorrect' }, token)).status, 403);
  const savedDelete = t.mock.method(mongoose.model('SavedFood'), 'deleteMany',
    async () => { throw new Error('Test forces a mid-transaction deletion failure'); });
  try {
    assert.equal((await request('/users/me', 'DELETE', { confirmation: 'DELETE', password: updatedPassword }, token)).status, 500);
    assert.equal((await request('/health-profiles', 'GET', undefined, token)).json.weight, 75);
  } finally {
    savedDelete.mock.restore();
    assert.ok(objects.has(stored.objectKey));
  }
  assert.equal((await request('/users/me', 'DELETE', { confirmation: 'DELETE', password: updatedPassword, reason: 'scan-accuracy' }, token)).status, 204);
  assert.equal((await request('/users/me', 'GET', undefined, token)).status, 401);
  assert.equal((await request('/users/me/deletion-summary', 'GET', undefined, token)).status, 401);
  assert.equal((await request('/users/me', 'GET', undefined, other.session)).status, 200);
  assert.equal(objects.has(stored.objectKey), false);
  for (const name of ['HealthProfile', 'MealPhoto', 'ConsumptionRecord', 'DailyIntake', 'SavedFood', 'Alert']) {
    assert.equal(await mongoose.model(name).countDocuments({ user_id: signup.json.user.user_id }), 0);
  }
  assert.equal(await mongoose.model('FoodProduct').countDocuments(), 2);
});
