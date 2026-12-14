const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const User = require('./models/User');
const HealthProfile = require('./models/HealthProfile');
const Consumption = require('./models/ConsumptionRecord');
const Product = require('./models/FoodProduct');
const Details = require('./models/NutritionDetails');
const Intake = require('./models/DailyIntake');
const Alert = require('./models/Alert');
const { sessionFor, RevokedSession, RateBucket } = require('./security');

test('food log, hydration and reminder endpoints use the authenticated workspace', async t => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const user_id = 'fixture';
  const owner = { user_id, isGuest: true, hasCompletedOrSkippedHealthProfile: false };
  const date = '2026-03-01';
  const query = value => ({ select() { return this; }, session() { return this; }, lean: async () => value });
  t.mock.method(require('./transactions'), 'withUserWrite', (id, task) => {
    assert.equal(id, user_id);
    return task(null);
  });
  t.mock.method(User, 'findOne', () => query(owner));
  t.mock.method(RevokedSession, 'exists', async () => false);
  t.mock.method(RateBucket, 'findOneAndUpdate', async () => ({ count: 1 }));
  const server = require('./app').listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const headers = { 'X-NutriScan': '1', Cookie: 'ns_session=' + sessionFor(owner), 'Content-Type': 'application/json' };
  const api = (method, path, body) => fetch(base + path, { method, headers, body: JSON.stringify(body) });

  await t.test('only legacy accounts need a profile lookup before routing', async child => {
    const { forSession } = require('./userProfile');
    const lookup = child.mock.method(HealthProfile, 'exists', async filter => filter.user_id === user_id);
    assert.equal((await forSession(owner)).hasCompletedOrSkippedHealthProfile, false);
    assert.equal((await forSession({ ...owner, hasCompletedOrSkippedHealthProfile: true })).hasCompletedOrSkippedHealthProfile, true);
    assert.equal(lookup.mock.callCount(), 0);
    assert.equal((await forSession({ user_id })).hasCompletedOrSkippedHealthProfile, true);
    assert.equal((await forSession({ user_id: 'another' })).hasCompletedOrSkippedHealthProfile, false);
  });

  await t.test('skip marks only the session owner and preserves targets', async child => {
    const url = '/health-profiles/skip';
    assert.equal((await fetch(base + url, { method: 'PUT', headers: { 'X-NutriScan': '1' } })).status, 401);
    child.mock.method(User, 'findOneAndUpdate', (filter, update) => {
      assert.deepEqual(filter, { user_id, deletingAt: null });
      assert.deepEqual(update, { $set: { hasCompletedOrSkippedHealthProfile: true } });
      return { select: () => ({ ...owner, calorieGoal: 2150, ...update.$set }) };
    });
    const { user } = await (await api('PUT', url, { user_id: 'other', calorieGoal: 5000 })).json();
    assert.equal(user.hasCompletedOrSkippedHealthProfile, true);
    assert.equal(user.calorieGoal, 2150);
  });

  await t.test('skipping measurements saves goals without making up personal data', async child => {
    const url = '/health-profiles/setup';
    const profile = { wellness_goals: ['Muscle Gain'] };
    const payload = { profile, calories: null, partial: true };
    for (const height of [null, -1, '170']) {
      assert.equal((await api('PUT', url, { ...payload, profile: { ...profile, height } })).status, 400);
    }
    child.mock.method(HealthProfile, 'findOneAndUpdate', async (filter, update) => {
      assert.deepEqual(update.$set, profile);
      return new HealthProfile({ ...profile, user_id });
    });
    child.mock.method(User, 'findOneAndUpdate', (_, update) => ({ select: () => ({ ...owner, ...update.$set }) }));
    const result = await (await api('PUT', url, payload)).json();
    assert.equal(result.user.hasCompletedOrSkippedHealthProfile, true);
    assert.equal(result.profile.bmi, null);
    assert.equal(result.user.age, undefined);
    assert.deepEqual(result.profile.wellness_goals, profile.wellness_goals);
  });

  await t.test('guided setup validates the plan and writes only to the current user', async child => {
    const profile = { height: 170, weight: 65, target_weight: 66, lifestyle_type: 'Moderate',
      diet_preference: 'Jain', allergies: ['Milk'], medical_conditions: ['Thyroid'], wellness_goals: ['Muscle Gain'] };
    const url = '/health-profiles/setup';
    const payload = { profile, age: 25, calories: 2310 };
    assert.equal((await fetch(base + url, { method: 'PUT', headers: { 'X-NutriScan': '1' } })).status, 401);
    for (const invalid of [{ age: -1 }, { calories: '2100' }, { calories: -1 }, { profile: {} },
      { profile: { ...profile, diet_preference: 'bogus' } }, { profile: { ...profile, target_weight: -2 } },
      { profile: { ...profile, wellness_goals: ['Just Staying Fit', 'Muscle Gain'] } }]) {
      assert.equal((await api('PUT', url, { ...payload, ...invalid })).status, 400);
    }
    let written;
    child.mock.method(HealthProfile, 'findOneAndUpdate', async (filter, update, options) => {
      assert.deepEqual(filter, { user_id });
      assert.equal(options.upsert, true);
      assert.equal(options.runValidators, true);
      assert.deepEqual(update.$set, profile);
      return new HealthProfile({ ...update.$set, user_id });
    });
    child.mock.method(User, 'findOneAndUpdate', (filter, update) => {
      assert.deepEqual(filter, { user_id, deletingAt: null });
      written = update.$set;
      return { select: () => ({ ...owner, ...written, password: 'redacted' }) };
    });
    const response = await api('PUT', url, { ...payload, user_id: 'other', profile: { ...profile, user_id: 'other' } });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.profile.target_weight, 66);
    assert.deepEqual(result.profile.allergies, ['Milk']);
    assert.equal(result.user.password, undefined);
    assert.equal(result.user.age, 25);
    assert.deepEqual(result.user.macroGoals, { protein: 116, carbs: 289, fat: 77 });
    assert.deepEqual(written, { profileAge: 25, calorieGoal: 2310, macroPlan: true, hasCompletedOrSkippedHealthProfile: true });
    const cleared = await api('PUT', url, { profile, calories: null });
    assert.equal((await cleared.json()).user.macroGoals, null);
    assert.deepEqual(written, { calorieGoal: null, macroPlan: false, hasCompletedOrSkippedHealthProfile: true });
  });

  await t.test('daily tips and goals use the session, preserve read state and reject invalid offsets', async child => {
    assert.equal((await api('POST', '/alerts/daily', { offset: 950 })).status, 400);
    child.mock.method(Intake, 'findOne', () => query({ total_protein: 54, water_ml: 2000 }));
    child.mock.method(HealthProfile, 'findOne', () => query({ wellness_goals: ['Muscle Gain'] }));
    child.mock.method(Consumption, 'findOne', () => ({ ...query(null), sort() { return this; } }));
    const rows = new Map();
    child.mock.method(Alert, 'bulkWrite', async operations => {
      let upsertedCount = 0;
      for (const { updateOne: { filter, update, upsert } } of operations) {
        assert.equal(filter.user_id, user_id);
        assert.ok(upsert);
        assert.equal(update.$set?.status, undefined);
        assert.equal(update.$setOnInsert.status, 'Unread');
        if (!rows.has(filter.alert_type)) upsertedCount++;
        rows.set(filter.alert_type, update.$set?.message || update.$setOnInsert.message);
      }
      return { upsertedCount };
    });
    for (const created of [true, false]) {
      const result = await api('POST', '/alerts/daily', { user_id: 'other', offset: -330 });
      assert.deepEqual(await result.json(), { created });
    }
    assert.deepEqual([...rows.keys()].sort(), ['Hydration tip', 'Nutrition tip', 'Protein goal', 'Water goal']);
    assert.match(rows.get('Nutrition tip'), /protein/i);
  });

  await t.test('water changes preserve nutrients and reject invalid writes', async () => {
    assert.equal((await fetch(base + '/daily-intake/water', { method: 'PUT', headers: { 'X-NutriScan': '1' } })).status, 401);
    assert.equal((await api('PUT', '/daily-intake/water', { date, water_ml: -100 })).status, 400);
    t.mock.method(Intake, 'findOneAndUpdate', (filter, update) => {
      assert.deepEqual(filter, { user_id, date });
      assert.deepEqual(update.$set, { water_ml: 250 });
      return query({ date, water_ml: 250 });
    });
    const response = await api('PUT', '/daily-intake/water', { user_id: 'other', date, water_ml: 250 });
    assert.deepEqual(await response.json(), { date, water_ml: 250 });
  });

  await t.test('Quick Add retries reuse the record and recalculate totals and milestones', async () => {
    const product_id = 'paneer';
    const id = randomUUID();
    const records = new Map();
    const messages = new Set();
    t.mock.method(Product, 'exists', () => ({ session: async () => true }));
    t.mock.method(Details, 'find', () => query([{ product_id, protein: 50, carbs: 8 }]));
    t.mock.method(Consumption, 'findOneAndUpdate', (filter, update, options) => {
      assert.deepEqual(filter, { user_id, record_id: user_id + '-' + id, date, product_id });
      assert.equal(options.upsert, true);
      if (!records.has(filter.record_id)) records.set(filter.record_id, { ...filter, ...update.$setOnInsert });
      return records.get(filter.record_id);
    });
    t.mock.method(Consumption, 'find', () => query([...records.values()]));
    t.mock.method(Consumption, 'aggregate', () => ({ session: async () => [date, '2026-02-28', '2026-02-27'].map(_id => ({ _id })) }));
    t.mock.method(Intake, 'updateOne', async (filter, change) => {
      assert.deepEqual(filter, { user_id, date });
      assert.equal(change.$set.total_protein, 50);
      assert.equal(change.$set.total_carbs, 8);
      assert.equal(change.$set.water_ml, undefined);
    });
    t.mock.method(Alert, 'bulkWrite', async operations => {
      for (const { updateOne } of operations) {
        assert.deepEqual(updateOne.filter, { user_id, date, alert_type: updateOne.filter.alert_type });
        assert.ok(updateOne.upsert);
        messages.add(updateOne.filter.alert_type);
      }
      return { upsertedCount: messages.size };
    });
    for (let i = 0; i < 2; i++) {
      const result = await api('POST', '/consumption', { date, product_id, time: '09:35', id, quantity: 1 });
      assert.equal(result.status, 201);
      assert.equal((await result.json()).user_id, undefined);
    }
    assert.equal(records.size, 1);
    assert.deepEqual([...messages].sort(), ['Logging streak', 'Protein goal']);
  });

  await t.test('meal type validation and a private 30-day ranking', async () => {
    t.mock.method(Consumption, 'updateOne', async (filter, change) => {
      assert.deepEqual(filter, { user_id, record_id: 'demo' });
      assert.equal(change.$set.meal_type, 'Lunch');
      return { matchedCount: 1 };
    });
    assert.equal((await api('PATCH', '/consumption/demo/type', { meal_type: 'Other' })).status, 400);
    assert.equal((await api('PATCH', '/consumption/demo/type', { meal_type: 'Lunch' })).status, 200);
    t.mock.method(Consumption, 'aggregate', async stages => {
      assert.deepEqual(stages[0].$match, { user_id, date: { $gte: '2026-01-31', $lte: date } });
      return [{ _id: { product: 'p1' }, count: 4 }];
    });
    const trending = await api('GET', '/consumption/trending?date=' + date);
    assert.deepEqual(await trending.json(), [{ product: 'p1', count: 4 }]);
  });

  await t.test('calendar queries only the selected month for this account', async child => {
    child.mock.method(Consumption, 'distinct', async (field, filter) => {
      assert.equal(field, 'date');
      assert.deepEqual(filter, { user_id, date: { $gte: '2026-12-01', $lte: '2026-12-31' } });
      return ['2026-12-14'];
    });
    assert.equal((await api('GET', '/consumption/days?month=2026-13')).status, 400);
    assert.deepEqual(await (await api('GET', '/consumption/days?month=2026-12')).json(), ['2026-12-14']);
  });

  await t.test('avatars are restricted to the curated set or validated photos', async child => {
    child.mock.method(User, 'findOneAndUpdate', (_, update) => ({
      select: () => ({ ...owner, ...update.$set }),
    }));
    const names = Object.keys(require('../client/src/utils/avatarNames'));
    assert.equal(names.length, 6);
    for (const avatar of names) {
      const result = await api('PUT', '/users/me', { avatar });
      assert.equal((await result.json()).avatar, avatar);
    }
    for (const avatar of ['food:unknown', 'constructor', 'https://example.org/photo.jpg']) {
      assert.equal((await api('PUT', '/users/me', { avatar })).status, 400);
    }
  });

  await t.test('device opt-in validates the subscription, enqueues local time and cancels by owner', async child => {
    const push = require('./reminders');
    const Device = require('./models/PushDevice');
    const { createECDH } = require('node:crypto');
    const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
    const keys = { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: randomBytes(16).toString('base64url') };
    const body = { endpoint, keys, zone: 'Asia/Kolkata' };
    assert.equal((await fetch(base + '/push/key')).status, 401);
    for (const invalid of [{ zone: 'wrong' }, { keys: {} }, { endpoint: 'https://example.org/push' }]) {
      assert.equal((await api('PUT', '/push', { ...body, ...invalid })).status, 400);
    }
    const send = child.mock.method(push.queue, 'send', async () => ({ messageId: 'ok' }));
    child.mock.method(User, 'updateOne', async () => ({}));
    const save = child.mock.method(Device, 'updateOne', async () => ({}));
    const result = await api('PUT', '/push', body);
    assert.equal(result.status, 200);
    const [filter, change] = save.mock.calls[0].arguments;
    assert.equal(filter.user_id, user_id);
    const [topic, payload, options] = send.mock.calls[0].arguments;
    assert.equal(topic, 'nutriscan-meals');
    assert.deepEqual(payload, { due: change.$set.due, ticket: change.$set.ticket });
    assert.ok(options.delaySeconds > 0 && options.delaySeconds < options.retentionSeconds);
    assert.ok(['03:30', '08:00', '12:00', '15:30'].includes(new Date(payload.due).toISOString().slice(11, 16)));
    const remove = child.mock.method(Device, 'deleteOne', async () => ({}));
    assert.equal((await api('DELETE', '/push', { endpoint })).status, 204);
    assert.deepEqual(remove.mock.calls[0].arguments[0], filter);
    child.mock.method(Device, 'findOne', () => query(null));
    await push.deliver(payload);
    assert.equal(send.mock.callCount(), 1);
  });

  await t.test('four daily peaks sign individual pushes and reject duplicate deliveries', async child => {
    const push = require('./reminders');
    const Device = require('./models/PushDevice');
    const mongoose = require('mongoose');
    const webpush = require('web-push');
    const { createECDH } = require('node:crypto');
    const due = Date.parse('2026-12-14T03:30Z');
    let now = due + 1000;
    child.mock.method(Date, 'now', () => now);
    const device = { user_id, ticket: randomUUID(), due, zone: 'Asia/Kolkata', sessionVersion: 0,
      endpoint: 'https://fcm.googleapis.com/fcm/send/test',
      keys: { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: randomBytes(16).toString('base64url') } };
    child.mock.method(Device, 'findOne', filter => query(filter.due === device.due ? device : null));
    child.mock.method(Device, 'exists', async () => true);
    child.mock.method(Device, 'updateOne', async (_, update) => Object.assign(device, update.$set));
    child.mock.method(mongoose.model('PushCredentials'), 'findById', () => query(webpush.generateVAPIDKeys()));
    const send = child.mock.method(push.queue, 'send', async () => ({}));
    const notify = child.mock.method(webpush, 'sendNotification', async (sub, body, options) => {
      const request = webpush.generateRequestDetails(sub, body, options);
      assert.match(request.headers.Authorization, /^vapid /);
      assert.equal(request.headers['Content-Encoding'], 'aes128gcm');
      assert.ok(JSON.parse(body).message);
    });
    const record = child.mock.method(Alert, 'updateOne', async () => ({}));
    for (const [i, hour] of ['03:30','08:00','12:00','15:30'].entries()) {
      assert.equal(device.due, Date.parse('2026-12-14T' + hour + 'Z'));
      now = device.due + 1000;
      const job = { ticket: device.ticket, due: device.due };
      await push.deliver(job);
      await push.deliver(job);
      assert.equal(send.mock.calls[i].arguments[1].due, device.due);
      assert.equal(record.mock.calls[i].arguments[0].mealSlot, ['breakfast','lunch','snacks','dinner'][i]);
    }
    assert.equal(record.mock.callCount(), 4);
    assert.equal(notify.mock.callCount(), 4);
    assert.equal(send.mock.callCount(), 4);
    assert.equal(device.due, Date.parse('2026-12-15T03:30Z'));
    assert.equal(new Date(push.nextDue('America/New_York', Date.parse('2026-03-08T03:00Z'))).toISOString(),
      '2026-03-08T13:00:00.000Z');
  });

  await t.test('reminders require opt-in and use one daily upsert key', async () => {
    assert.equal((await api('PUT', '/users/me', { mealReminder: '25:30' })).status, 400);
    assert.equal((await api('POST', '/alerts/reminder', { offset: -1000 })).status, 400);
    assert.equal((await api('POST', '/alerts/reminder', { offset: 0 })).status, 204);
    t.mock.method(User, 'findOneAndUpdate', (filter, update) => ({
      select: () => Object.assign(owner, update.$set),
    }));
    const updated = await api('PUT', '/users/me', { mealReminder: '00:00' });
    assert.equal((await updated.json()).mealReminder, '00:00');
    let key;
    t.mock.method(Alert, 'updateOne', async (filter, update, options) => {
      assert.equal(filter.user_id, user_id);
      assert.equal(filter.alert_type, 'Meal reminder');
      assert.equal(options.upsert, true);
      assert.equal(update.$setOnInsert.status, 'Unread');
      if (key) { assert.deepEqual(filter, key); return { upsertedCount: 0 }; }
      key = filter;
      return { upsertedCount: 1 };
    });
    for (const created of [true, false]) {
      const response = await api('POST', '/alerts/reminder', { offset: 0 });
      const payload = await response.json();
      assert.equal(payload.created, created);
      assert.ok(payload.message);
    }
  });
});
