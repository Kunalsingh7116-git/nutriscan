const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const GoogleSignIn = require('./models/GoogleSignIn');
const User = require('./models/User');
const { RateBucket } = require('./security');

test('Google redirects preserve PKCE, isolate external claims and distinguish denial from errors', async t => {
  const origin = 'https://nutriscan-six-theta.vercel.app';
  const redirect = origin + '/api/auth/google/callback';
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: 'example', GOOGLE_CLIENT_SECRET: 'fixture', GOOGLE_REDIRECT_URI: redirect,
    JWT_SECRET: 'temporary-test-secret',
  });
  const app = express();
  app.use(express.json(), require('./routes/googleAuth'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const http = global.fetch;
  const post = (path, body, cookie = '') => http(base + path, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(body),
  });
  let flow;
  t.mock.method(RateBucket, 'findOneAndUpdate', async () => ({ count: 1 }));
  t.mock.method(GoogleSignIn, 'create', async value => { flow = value; });
  t.mock.method(GoogleSignIn, 'findOneAndUpdate', async query => {
    if (flow?.state !== query.state || flow.status !== query.status) return null;
    flow.status = 'processing';
    return flow;
  });
  t.mock.method(GoogleSignIn, 'updateOne', async (_, update) => Object.assign(flow, update.$set));
  const matches = q => flow && q.claimHash === flow.claimHash && (!q.state || (q.state === flow.state && q.android === flow.android));
  t.mock.method(GoogleSignIn, 'exists', async q => matches(q));
  t.mock.method(GoogleSignIn, 'findOneAndDelete', async q => {
    if (!matches(q) || !q.status.$in.includes(flow.status)) return null;
    const result = flow;
    flow = null;
    return result;
  });
  const account = { user_id: 'test', hasCompletedOrSkippedHealthProfile: false };
  t.mock.method(User, 'findOne', () => ({ select: async () => account }));
  t.mock.method(global, 'fetch', async (url, params) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(params.body.get('code_verifier'), flow.verifier);
      assert.equal(params.body.get('redirect_uri'), redirect);
      return Response.json({ access_token: 'fixture' });
    }
    assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo');
    return Response.json({ sub: 'test', email_verified: true, email: 'test@example.test' });
  });

  for (const external of [false, true]) {
    for (const suffix of ['&code=ok', '&error=access_denied', '&error=server_error', '']) {
      const start = await post('/start', { external });
      const data = await start.json();
      const params = new URL(data.url).searchParams;
      assert.equal(params.get('redirect_uri'), redirect);
      assert.equal(params.get('code_challenge_method'), 'S256');
      const state = params.get('state');
      const cookie = start.headers.get('set-cookie')?.split(';')[0];
      const body = external ? { externalState: state } : { claim: data.claim };
      if (external) {
        assert.equal(data.claim, undefined);
        assert.match(start.headers.get('set-cookie'), /HttpOnly/);
        assert.equal((await post('/claim', body)).status, 410);
      }
      assert.equal((await post('/claim', body, cookie)).status, 202);
      const result = await http(base + '/callback?state=' + state + suffix, { redirect: 'manual' });
      assert.equal(result.status, 303);
      assert.equal(result.headers.get('location'), external ? '/api/auth/google/return' : '/auth/google');
      const response = await post('/claim', body, cookie);
      const value = await response.json();
      if (suffix === '&code=ok') {
        assert.equal(response.status, 200);
        assert.equal(value.user.user_id, 'test');
        assert.equal(value.user.hasCompletedOrSkippedHealthProfile, account.hasCompletedOrSkippedHealthProfile);
        account.hasCompletedOrSkippedHealthProfile = true;
        assert.match(response.headers.get('set-cookie'), /ns_session=/);
      } else {
        assert.equal(response.status, 400);
        assert.equal(value.code === 'GOOGLE_DECLINED', suffix === '&error=access_denied');
      }
      assert.equal((await post('/claim', body, cookie)).status, 410);
    }
  }
});
