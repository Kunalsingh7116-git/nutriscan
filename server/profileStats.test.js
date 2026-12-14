const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dayStreak } = require('./profileStats');

test('streak counts distinct calendar dates across gaps, leap days and year boundaries', () => {
  assert.equal(dayStreak([], '2026-01-01'), 0);
  assert.equal(dayStreak(['2025-12-30', '2026-01-02'], '2026-01-01'), 0);
  assert.equal(dayStreak(['2025-12-31', '2026-01-01', '2026-01-01'], '2026-01-01'), 2);
  assert.equal(dayStreak(['2024-02-29', '2024-02-28', '2024-02-26'], '2024-03-01'), 2);
});

test('meal summaries require auth and only return the owner’s public photo references', async t => {
  const app = require('./app');
  const User = require('./models/User');
  const Consumption = require('./models/ConsumptionRecord');
  const DailyIntake = require('./models/DailyIntake');
  const MealPhoto = require('./models/MealPhoto');
  const { sessionFor, RevokedSession, RateBucket } = require('./security');
  const { randomBytes } = require('node:crypto');
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.mock.method(RateBucket, 'findOneAndUpdate', async () => ({ count: 1 }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/consumption/profile';
  assert.equal((await fetch(url)).status, 401);
  const owner = { user_id: 'test-user', isGuest: true };
  const date = '2026-12-13';
  const headers = { Cookie: 'ns_session=' + sessionFor(owner) };
  function query(result) {
    return { select() { return this; }, sort() { return this; }, limit(n) { assert.equal(n, 3); return this; }, lean: async () => result };
  }
  t.mock.method(User, 'findOne', () => query(owner));
  t.mock.method(RevokedSession, 'exists', async () => false);
  t.mock.method(Consumption, 'countDocuments', async filter => {
    assert.deepEqual(filter, { user_id: owner.user_id, date: { $lte: date } });
    return 4;
  });
  t.mock.method(Consumption, 'distinct', async () => [date, '2026-12-12']);
  t.mock.method(DailyIntake, 'findOne', filter => {
    assert.deepEqual(filter, { user_id: owner.user_id, date });
    return query({ total_calories: 640, total_protein: 23 });
  });
  t.mock.method(Consumption, 'find', filter => {
    assert.equal(filter.user_id, owner.user_id);
    assert.equal(filter.date, date);
    return query([{ photo_id: 'internal', record_id: 'r1', meal_name: 'Toast', time: '08:30' },
      { photo_id: 'unavailable', record_id: 'r2' }]);
  });
  t.mock.method(MealPhoto, 'find', filter => {
    assert.equal(filter.user_id, owner.user_id);
    return query([{ _id: 'internal', public_id: 'public' }]);
  });
  assert.equal((await fetch(url + '?date=invalid', { headers })).status, 400);
  const response = await fetch(url + '?date=' + date + '&user_id=ignored', { headers });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    total: 4, streak: 2, calories: 640, protein: 23,
    photos: [{ record_id: 'r1', photo_id: 'public', meal_name: 'Toast', time: '08:30' }],
  });
});
