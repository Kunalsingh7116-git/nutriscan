const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('production transport, browser policy, cookies and route protection', async t => {
  process.env.NODE_ENV = 'production';
  process.env.VERCEL = '1';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const app = require('./app');
  const { RateBucket, issueSession, clearSession } = require('./security');
  const origin = 'https://nutriscan-six-theta.vercel.app';
  const host = new URL(origin).host;
  const events = [];
  t.mock.method(console, 'warn', entry => events.push(JSON.parse(entry)));
  let count = 1;
  t.mock.method(RateBucket, 'findOneAndUpdate', async () => ({ count }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  // Node fetch may replace the Host header. Use http to simulate the trusted edge.
  function request(path, method = 'GET', headers = {}, body = '') {
    return new Promise((resolve, reject) => {
      const req = require('node:http').request({
        host: '127.0.0.1', port: server.address().port, path, method,
        headers: { Host: host, 'X-Forwarded-Proto': 'https', ...headers },
      }, res => {
        res.resume();
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
      });
      req.on('error', reject);
      req.end(body);
    });
  }

  const http = await request('/dashboard?a=1', 'GET', { 'X-Forwarded-Proto': 'http' });
  assert.equal(http.status, 308);
  assert.equal(http.headers.location, origin + '/dashboard?a=1');
  assert.equal((await request('/', 'GET', { Host: 'invalid.test', 'X-Forwarded-Proto': 'http' })).status, 400);
  const config = await request('/api/auth/google/config');
  assert.equal(config.status, 200);
  assert.match(config.headers['content-security-policy'], /script-src 'self';/);
  assert.match(config.headers['strict-transport-security'], /max-age=31536000/);
  assert.equal(config.headers['x-frame-options'], 'DENY');
  assert.equal(config.headers['x-content-type-options'], 'nosniff');
  assert.equal(config.headers['x-powered-by'], undefined);
  assert.equal(config.headers['cache-control'], 'no-store');

  const write = { Origin: origin, 'X-NutriScan': '1' };
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const bad of [{ Origin: origin }, { 'X-NutriScan': '1' }, { ...write, Origin: 'null' },
      { ...write, Origin: 'https://other.test' }, { ...write, 'Sec-Fetch-Site': 'same-site' }]) {
      const denied = await request('/api/users/me', method, bad);
      assert.equal(denied.status, 403);
      assert.equal(denied.headers['access-control-allow-origin'], undefined);
    }
  }
  assert.equal((await request('/api/auth/login', 'OPTIONS', { Origin: 'https://other.test' })).status, 403);
  for (const path of ['users/me', 'users/me/deletion-summary', 'health-profiles', 'daily-intake',
    'consumption', 'consumption/profile', 'food-products', 'nutrition/1', 'alerts', 'saved-foods',
    'meal-photos/1', 'push/key']) {
    assert.equal((await request('/api/' + path)).status, 401, path);
  }
  for (const path of ['meal-scan', 'meal-photos', 'auth/logout', 'consumption/meal', 'food-products']) {
    assert.equal((await request('/api/' + path, 'POST', write)).status, 401, path);
  }
  assert.equal((await request('/api/admin')).status, 404);
  assert.equal((await request('/api/users/me', 'GET', { Cookie: '__Host-ns_session=invalid' })).status, 401);
  assert.equal((await request('/api/auth/login', 'POST', write)).status, 400);
  assert.ok(events.some(e => e.event === 'login.rejected'));
  for (const [path, threshold] of [['auth/login', 60], ['auth/register/code', 20], ['auth/register', 40]]) {
    count = threshold + 1;
    const response = await request('/api/' + path, 'POST', write);
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers['retry-after']) > 0);
  }
  count = 361;
  assert.equal((await request('/api/auth/google/config')).status, 429);
  assert.ok(events.some(e => e.event === 'rate_limit.api'));

  const response = Object.create(require('express').response);
  const values = {};
  response.setHeader = (k, v) => { values[k] = v; };
  response.getHeader = k => values[k];
  response.app = app;
  response.req = {};
  issueSession(response, { user_id: 'synthetic' });
  clearSession(response);
  const [issued, expired] = values['Set-Cookie'];
  assert.match(issued, /^__Host-ns_session=.*Path=\/;.*HttpOnly; Secure; SameSite=Lax/);
  assert.doesNotMatch(issued, /Domain=/);
  assert.match(expired, /Expires=.*1970/);
});

test('production MongoDB connections require verified TLS', async t => {
  process.env.NODE_ENV = 'production';
  const mongoose = require('mongoose');
  const connect = t.mock.method(mongoose, 'connect', async () => undefined);
  await require('./database')();
  const options = connect.mock.calls[0].arguments[1];
  assert.equal(options.tls, true);
  assert.equal(options.tlsAllowInvalidCertificates, false);
  assert.equal(options.tlsAllowInvalidHostnames, false);
});
