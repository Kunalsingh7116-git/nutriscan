const router = require('express').Router();
const { randomBytes, createHash } = require('node:crypto');
const { event, limit, issueSession } = require('../security');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const GoogleSignIn = require('../models/GoogleSignIn');
const auth = require('../middleware/auth');
const guestDevice = require('../guestDevice');
const publicUser = require('../userProfile');

const random = () => randomBytes(32).toString('base64url');
const hash = value => createHash('sha256').update(value).digest('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const googleClient = new OAuth2Client();

function config() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (!clientId || !secret || !redirect) return null;
  try {
    const url = new URL(redirect);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/api/auth/google/callback'
      || (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && local && url.protocol === 'http:'))) return null;
    return { clientId, secret, redirect, origin: url.origin };
  } catch { return null; }
}

router.use((req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  next();
});

router.get('/config', (req, res) => res.json({ origin: config()?.origin || null }));

const startLimit = limit('google.start', { ip: 60, seconds: 900 });
const finishLimit = limit('google.finish', { ip: 120, seconds: 900 });
const claimLimit = limit('google.claim', { ip: 180, seconds: 300 });

function authorizeUpgrade(req, res, next) {
  if (['upgrade', 'android', 'external'].some(key => req.body?.[key] !== undefined && typeof req.body[key] !== 'boolean')) return res.sendStatus(400);
  if (req.body?.upgrade !== true) return next();
  return auth(req, res, () => auth.requireGuest(req, res, next));
}

const conflictMessage = 'This Google account is already in use. Use a different email to keep your guest data with this account.';

function boundGuest(req) {
  return req.user?.isGuest ? { userId: req.user.userId, guestSessionId: req.user.sessionId } : {};
}

function verifiedGoogleAccount(identity) {
  if (identity?.email_verified !== true || typeof identity.sub !== 'string' || !identity.sub
    || typeof identity.email !== 'string' || !identity.email.trim()) return null;
  return { googleSubject: identity.sub, verifiedEmail: identity.email.trim().toLowerCase() };
}

function completeGuest(req, res, flow, identity) {
  return auth(req, res, async () => {
    if (!req.user.isGuest || req.user.userId !== flow.userId || req.user.sessionId !== flow.guestSessionId) {
      return res.status(403).json({ message: 'Return to the original guest session and try again.' });
    }
    if (!identity) return res.status(400).json({ message: 'Couldn’t verify this Google account.' });
    try {
      const account = await User.findOneAndUpdate({
        user_id: flow.userId, isGuest: true, deletingAt: null,
        sessionVersion: req.user.sessionVersion || { $in: [0, null] },
      }, {
        $set: { google_sub: identity.googleSubject, email: identity.verifiedEmail, isGuest: false },
        $unset: { guestRecoveryHash: '' },
        $inc: { sessionVersion: 1 },
      }, { new: true }).select('+sessionVersion');
      if (!account) return res.status(409).json({ message: 'This guest session has changed. Sign in to continue.' });
      guestDevice.forget(res);
      return await sendSession(res, account);
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ message: conflictMessage });
      return res.status(500).json({ message: 'Couldn’t complete account conversion. Your guest profile is saved.' });
    }
  });
}

router.post('/native/start', startLimit, authorizeUpgrade, async (req, res) => {
  const settings = config();
  if (!settings || req.get('origin') !== settings.origin || !settings.origin.startsWith('https:')) {
    return res.status(503).json({ message: 'Google sign-in requires the live NutriScan server.' });
  }
  try {
    const nonce = random();
    await GoogleSignIn.create({
      state: nonce, claimHash: hash(random()), status: 'native', ...boundGuest(req),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });
    res.json({ nonce, clientId: settings.clientId });
  } catch {
    res.status(500).json({ message: 'Couldn’t start Google sign-in. Try again.' });
  }
});

router.post('/native/finish', finishLimit, async (req, res) => {
  const settings = config();
  const { nonce, idToken } = req.body || {};
  if (!settings || req.get('origin') !== settings.origin || !settings.origin.startsWith('https:')
    || !validToken(nonce) || typeof idToken !== 'string' || !idToken || idToken.length > 10000) {
    return res.status(400).json({ message: 'Invalid Google sign-in request.' });
  }
  let identity;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: settings.clientId });
    identity = ticket.getPayload();
    if (identity?.nonce !== nonce) throw new Error('Nonce mismatch');
  } catch {
    event('google.login_rejected');
    return res.status(401).json({ message: 'Couldn’t verify your Google account. Try again.' });
  }
  try {
    const flow = await GoogleSignIn.findOneAndDelete({ state: nonce, status: 'native', expiresAt: { $gt: new Date() } });
    if (!flow) return res.status(410).json({ message: 'This Google sign-in has expired. Start again.' });
    if (flow.guestSessionId) return completeGuest(req, res, flow, verifiedGoogleAccount(identity));
    const account = await findGoogleUser(identity);
    if (!account) return res.status(400).json({
      message: 'Couldn’t use this Google account. If you already use this email, sign in with your password.',
    });
    return await sendSession(res, account);
  } catch {
    return res.status(500).json({ message: 'Couldn’t finish Google sign-in. Try again.' });
  }
});

// The external browser can only signal completion. Keep the one-time claim
// in the originating WebView, including when Android reclaims its process.
const returnCookie = () => process.env.NODE_ENV === 'production' ? '__Host-ns_google' : 'ns_google';
const cookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' });

router.post('/start', startLimit, authorizeUpgrade, async (req, res) => {
  const settings = config();
  if (!settings || req.get('origin') !== settings.origin) {
    return res.status(503).json({ message: 'Google sign-in isn’t available on this server address.' });
  }
  const state = random();
  const external = req.body?.external === true;
  const claim = random();
  const verifier = random();
  try {
    await GoogleSignIn.create({
      state, claimHash: hash(claim), verifier, android: external || req.body?.android === true, ...boundGuest(req),
      status: 'pending', expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    const params = new URLSearchParams({
      client_id: settings.clientId, redirect_uri: settings.redirect, response_type: 'code',
      scope: 'openid email profile', state, code_challenge: hash(verifier), code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
    if (external) {
      res.cookie(returnCookie(), claim, { ...cookieOptions(), maxAge: 600000 });
      return res.json({ state, url });
    }
    res.json({ claim, url });
  } catch (error) {
    console.error('Could not start Google sign-in:', error.name);
    res.status(500).json({ message: 'Couldn’t start Google sign-in. Try again.' });
  }
});

async function googleIdentity(code, verifier, settings) {
  const exchange = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code, code_verifier: verifier, grant_type: 'authorization_code',
      client_id: settings.clientId, client_secret: settings.secret, redirect_uri: settings.redirect,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!exchange.ok) throw new Error('Google code exchange failed');
  const { access_token: accessToken } = await exchange.json();
  if (!accessToken) throw new Error('Google access token missing');
  const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + accessToken },
    signal: AbortSignal.timeout(12000),
  });
  if (!identity.ok) throw new Error('Google identity unavailable');
  return identity.json();
}

async function findGoogleUser(identity) {
  if (identity.email_verified !== true || typeof identity.sub !== 'string' || !identity.sub
    || typeof identity.email !== 'string' || !identity.email.trim()) return null;
  const existing = await User.findOne({ google_sub: identity.sub, deletingAt: null }).select('+sessionVersion');
  if (existing) return existing;
  const email = identity.email.trim().toLowerCase();
  if (await User.exists({ email })) return null;
  try {
    return await User.create({
      google_sub: identity.sub, email,
      name: { first: identity.given_name?.trim() || identity.name?.trim() || 'Google', last: identity.family_name?.trim() || 'User' },
    });
  } catch (error) {
    if (error.code === 11000) return User.findOne({ google_sub: identity.sub, deletingAt: null }).select('+sessionVersion');
    throw error;
  }
}

router.get('/callback', finishLimit, async (req, res) => {
  const settings = config();
  if (!settings || !validToken(req.query.state)) return res.status(400).send('Invalid Google sign-in request.');
  try {
    const flow = await GoogleSignIn.findOneAndUpdate(
      { state: req.query.state, status: 'pending', expiresAt: { $gt: new Date() } },
      { $set: { status: 'processing' }, $unset: { verifier: '' } },
      { new: false }
    );
    if (!flow) return res.status(400).send('This sign-in has expired. Return to NutriScan and try again.');

    let result = req.query.error === 'access_denied'
      ? { status: 'failed', error: 'access_denied' }
      : { status: 'failed', error: 'Google couldn’t complete sign-in. Please try again.' };
    if (typeof req.query.code === 'string' && req.query.code.trim() && req.query.error === undefined) {
      try {
        const identity = await googleIdentity(req.query.code, flow.verifier, settings);
        if (flow.guestSessionId) {
          const verified = verifiedGoogleAccount(identity);
          result = verified ? { status: 'ready', ...verified } : {
            status: 'failed', error: 'Couldn’t verify this Google account.',
          };
        } else {
          const user = await findGoogleUser(identity);
          result = user ? { status: 'ready', userId: user.user_id } : {
            status: 'failed', error: 'Couldn’t use this Google account. If you already use this email, sign in with your password.',
          };
        }
      } catch (error) {
        console.error('Google sign-in failed:', error.name);
        result = { status: 'failed', error: 'Couldn’t verify your Google account. Try again.' };
      }
    }
    await GoogleSignIn.updateOne({ _id: flow._id }, { $set: result });
    if (!flow.android) return res.redirect(303, '/auth/google');
    // Keep provider codes and state out of the return page and custom scheme.
    res.redirect(303, '/api/auth/google/return');
  } catch (error) {
    console.error('Could not complete Google sign-in:', error.name);
    res.status(500).send('Couldn’t complete Google sign-in. Return to NutriScan and try again.');
  }
});

router.get('/return', (req, res) => {
  res.type('html').send(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Return to NutriScan</title>
    <style>body{font:16px/1.5 system-ui;background:#f6faf5;color:#163c2b;text-align:center;margin:18vh 24px}
    a{display:inline-block;padding:14px 24px;background:#0b4f32;color:white;border-radius:24px;text-decoration:none}</style>
    <main><h1>Return to NutriScan</h1><p>Go back to the app to finish signing in.</p>
    <a href="nutriscan-mobile://google-sign-in">Open NutriScan</a>
    <p>If the app doesn’t open, switch back to it manually.</p></main></html>`);
});

router.post('/claim', claimLimit, async (req, res) => {
  let { claim, externalState } = req.body || {};
  if (externalState !== undefined) {
    if (!validToken(externalState)) return res.sendStatus(400);
    const prefix = returnCookie() + '=';
    const cookies = (req.get('cookie') || '').split(';').map(s => s.trim()).filter(s => s.startsWith(prefix));
    claim = cookies.length === 1 && cookies[0].slice(prefix.length);
    if (!claim) return res.status(410).json({ message: 'Open NutriScan on the original device and try again.' });
  }
  if (!validToken(claim)) return res.status(400).json({ message: 'Invalid Google sign-in request.' });
  const query = { claimHash: hash(claim), expiresAt: { $gt: new Date() } };
  if (externalState) Object.assign(query, { state: externalState, android: true });
  try {
    const flow = await GoogleSignIn.findOneAndDelete({ ...query, status: { $in: ['ready', 'failed'] } });
    if (!flow) {
      if (await GoogleSignIn.exists(query)) return res.status(202).json({ pending: true });
      return res.status(410).json({ message: 'This Google sign-in has expired. Start again.' });
    }
    if (externalState) res.clearCookie(returnCookie(), cookieOptions());
    if (flow.status === 'failed' && flow.error === 'access_denied') {
      return res.status(400).json({ code: 'GOOGLE_DECLINED', message: 'Google sign-in wasn’t completed.' });
    }
    if (flow.status === 'failed') return res.status(400).json({ message: flow.error });
    if (flow.guestSessionId) return completeGuest(req, res, flow, flow.googleSubject ? flow : null);
    const account = await User.findOne({ user_id: flow.userId, deletingAt: null }).select('+sessionVersion');
    if (!account) return res.status(410).json({ message: 'This Google sign-in has expired. Start again.' });
    await sendSession(res, account);
  } catch (error) {
    console.error('Could not finish Google sign-in:', error.name);
    res.status(500).json({ message: 'Couldn’t finish Google sign-in. Try again.' });
  }
});

async function sendSession(res, account) {
  const user = await publicUser.forSession(account);
  return issueSession(res, account).json({ user });
}

module.exports = router;
