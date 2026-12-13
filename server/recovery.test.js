const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const app = require('./app');
const User = require('./models/User');
const { RateBucket } = require('./security');
const Challenge = mongoose.model('EmailChallenge');

test('password recovery checks the account and only confirms accepted mail', async t => {
  const nativeFetch = global.fetch;
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/auth/password-reset';
  const post = (path, body) => nativeFetch(url + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  delete process.env.RESEND_API_KEY;
  const email = 'recover@example.test';
  let account = null;
  let record;
  let message;
  let accepted = false;
  t.mock.method(RateBucket, 'findOneAndUpdate', async () => ({ count: 1 }));
  t.mock.method(User, 'findOne', filter => {
    assert.equal(filter.email, email);
    return { select: () => ({ lean: async () => account }) };
  });
  t.mock.method(Challenge, 'updateOne', async (key, update) => { record = { ...key, ...update.$set }; });
  t.mock.method(Challenge, 'deleteOne', async () => { record = null; });
  t.mock.method(Challenge, 'findOneAndDelete', async filter => {
    if (!record || filter._id !== record._id || filter.codeHash !== record.codeHash || record.expiresAt <= filter.expiresAt.$gt) return null;
    const used = record;
    record = null;
    return used;
  });
  t.mock.method(global, 'fetch', async (target, options) => {
    assert.equal(target, 'https://api.resend.com/emails');
    message = JSON.parse(options.body);
    return Response.json({}, { status: accepted ? 200 : 403 });
  });
  const send = () => post('/code', { email: ' Recover@Example.test ' });
  assert.equal((await (await send()).json()).code, 'ACCOUNT_NOT_FOUND');
  account = { google_sub: 'test' };
  assert.equal((await (await send()).json()).code, 'GOOGLE_SIGN_IN');
  account = { password: 'hash' };
  assert.equal((await send()).status, 503);
  assert.equal(message, undefined);
  process.env.RESEND_API_KEY = 'test-key';
  process.env.ACCOUNT_EMAIL_FROM = 'sender@example.test';
  assert.equal((await send()).status, 503);
  assert.equal(record, null);
  accepted = true;
  const result = await send();
  assert.equal(result.status, 202);
  assert.deepEqual(message.to, [email]);
  const code = message.text.match(/\b\d{8}\b/)[0];
  assert.equal((await result.text()).includes(code), false);
  assert.notEqual(record.codeHash, code);
  const password = 'New synthetic password 27';
  const update = t.mock.method(User, 'updateOne', async (filter, changes) => {
    assert.equal(filter.email, email);
    assert.equal(changes.$inc.sessionVersion, 1);
    assert.ok(await require('bcryptjs').compare(password, changes.$set.password));
    return { matchedCount: 1 };
  });
  assert.equal((await post('', { email, password, code })).status, 204);
  assert.equal((await post('', { email, password, code })).status, 400);
  assert.equal(update.mock.callCount(), 1);
});
