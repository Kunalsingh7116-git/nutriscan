const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { RevokedSession, event, limit, sessionFor } = require('../security');
const input = require('../input');
const challenge = require('../emailChallenge');
const guestDevice = require('../guestDevice');
const publicUser = require('../userProfile');
const { withWrite } = require('../transactions');

router.use('/google', require('./googleAuth'));

const emailIdentity = req => input.email(req.body?.email);
const sendLimit = limit('email.send', { ip: 20, account: 5, seconds: 3600, identity: emailIdentity });
const verifyLimit = limit('email.verify', { ip: 40, account: 10, seconds: 900, identity: emailIdentity });
const codeMessage = 'If this address is eligible, a code will arrive shortly.';
const codeError = { message: 'Enter a valid code or request a new one.' };
const emailUnavailable = {
  code: 'ACCOUNT_EMAIL_UNAVAILABLE',
  message: 'We couldn’t send an email code. Try again later or contact NutriScan support.',
};

function validPassword(password) {
  return typeof password === 'string' && password.trim().length >= 12 && Buffer.byteLength(password) <= 72;
}

function requestCode(purpose) {
  return async (req, res) => {
    const email = emailIdentity(req);
    if (!email) return res.status(400).json({ message: 'Enter a valid email address.' });
    res.set('Cache-Control', 'no-store');
    if (purpose === 'reset') {
      // Keep this lookup behind sendLimit. A password takes precedence for linked accounts.
      let account;
      try {
        account = await User.findOne({ email, isGuest: { $ne: true }, deletingAt: null })
          .select('password google_sub -_id').lean();
      } catch {
        event('password_reset.lookup_failed');
        return res.status(503).json({ message: 'We couldn’t check your account. Please try again shortly.' });
      }
      if (!account?.password) {
        if (account?.google_sub) return res.status(400).json({
          code: 'GOOGLE_SIGN_IN',
          message: 'This account uses Google Sign-In. Go back to sign-in and choose “Continue with Google”.',
        });
        return res.status(400).json({
          code: 'ACCOUNT_NOT_FOUND',
          message: 'No NutriScan account was found for this email. Check the address or register.',
        });
      }
    }
    if (!challenge.available()) {
      event('account_email.unconfigured');
      return res.status(503).json({
        ...emailUnavailable, message: 'Email delivery isn’t set up yet.',
      });
    }
    try {
      await challenge.send(purpose, email);
    } catch {
      event('account_email.failed');
      return res.status(503).json(emailUnavailable);
    }
    return res.status(202).json({ message: purpose === 'reset' ? 'Recovery code sent.' : codeMessage });
  };
}

router.post('/register/code', sendLimit, requestCode('signup'));
router.post('/password-reset/code', sendLimit, requestCode('reset'));
const loginLimit = limit('login', { ip: 60, account: 20, seconds: 900, identity: req => input.email(req.body?.email) });
const guestLimit = limit('guest.start', { ip: 12, seconds: 3600 });
const invalidCredentials = { message: 'Invalid credentials.' };
// Compare against a fixed synthetic hash when there is no password account.
const unusedPasswordHash = '$2a$10$X9rse9UpzTO.7P4vLahLHOZmmlor4dyUIvqC6WfzsTv14bsWYfp92';

router.post('/guest', guestLimit, async (req, res) => {
  if (['cross-site', 'same-site'].includes(req.get('sec-fetch-site'))) return res.sendStatus(403);
  res.set('Cache-Control', 'no-store');
  try {
    const saved = guestDevice.readCredential(req);
    if (saved) {
      const existing = await User.findOne({
        guestRecoveryHash: guestDevice.digest(saved), isGuest: true, deletingAt: null,
      }).select('+sessionVersion');
      if (existing) {
        guestDevice.remember(res, saved);
        return res.json({ token: sessionFor(existing), user: publicUser(existing) });
      }
      if (!req.body?.name) guestDevice.forget(res);
    }
    const { name, motionPreference } = req.body || {};
    if (name === undefined) return res.status(200).json({ needsName: true });
    if (!input.text(name, 80)) return res.status(400).json({ message: 'Enter a name with up to 80 characters.' });
    const credential = guestDevice.newCredential();
    const user = await User.create({
      isGuest: true, name: { first: name.trim() }, displayName: name.trim(),
      motionPreference: ['full', 'reduced', 'system'].includes(motionPreference) ? motionPreference : undefined,
      email: `${randomUUID()}@guest.invalid`,
      guestRecoveryHash: guestDevice.digest(credential),
    });
    guestDevice.remember(res, credential);
    res.status(201).json({ token: sessionFor(user), user: publicUser(user) });
  } catch {
    event('guest.start_failed');
    res.status(503).json({ message: 'Couldn’t start a guest session. Try again shortly.' });
  }
});

function upgradeAuth(req, res, next) {
  if (req.body?.upgrade !== true) return next();
  return auth(req, res, () => auth.requireGuest(req, res, next));
}

router.post('/register', verifyLimit, upgradeAuth, async (req, res) => {
  const { first_name, last_name, password, phone_number, date_of_birth, code } = req.body || {};
  const email = input.email(req.body?.email);
  if (!email || !input.text(first_name, 80) || !input.text(last_name, 80)
    || !validPassword(password)
    || (phone_number !== undefined && phone_number !== '' && !input.text(phone_number, 32))
    || !input.date(date_of_birth) || Date.parse(date_of_birth) > Date.now()) {
    return res.status(400).json({ message: 'Enter valid account details and a password with at least 12 characters.' });
  }
  try {
    if (req.user?.isGuest) {
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await withWrite(async session => {
        if (!await challenge.consume('signup', email, code, session)) return null;
        const upgraded = await User.findOneAndUpdate({
          user_id: req.user.userId, isGuest: true, deletingAt: null,
          sessionVersion: req.user.sessionVersion || { $in: [0, null] },
        }, {
          $set: {
            name: { first: first_name.trim(), last: last_name.trim() }, email,
            password: passwordHash, phone_number: phone_number ? [phone_number.trim()] : [],
            date_of_birth, isGuest: false,
          },
          $unset: { guestRecoveryHash: '' },
          $inc: { sessionVersion: 1 },
        }, { new: true, session }).select('+sessionVersion +password');
        if (!upgraded) throw Object.assign(new Error('Guest session unavailable'), { status: 409 });
        return upgraded;
      }, { requireTransaction: true });
      if (!user) return res.status(400).json(codeError);
      guestDevice.forget(res);
      return res.set('Cache-Control', 'no-store').status(201).json({ token: sessionFor(user), user: publicUser(user) });
    }
    if (!await challenge.consume('signup', email, code)) return res.status(400).json(codeError);
    const user = await User.create({
      name: { first: first_name.trim(), last: last_name.trim() },
      email, password, phone_number: phone_number ? [phone_number.trim()] : [], date_of_birth,
    });
    res.set('Cache-Control', 'no-store').status(201).json({ token: sessionFor(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ message: 'Couldn’t create this account. Check your details or sign in.' });
    if (error.status === 409) return res.status(409).json({ message: 'This guest session has changed. Sign in to continue.' });
    if (error.status === 503) return res.status(503).json({ message: 'Account conversion is temporarily unavailable. Your guest profile is saved.' });
    event('registration.failed');
    res.status(500).json({ message: 'Couldn’t create your account. Try again.' });
  }
});

router.post('/login', loginLimit, async (req, res) => {
  const email = input.email(req.body?.email);
  const password = req.body?.password;
  if (!email || typeof password !== 'string' || !password || Buffer.byteLength(password) > 4096) {
    event('login.rejected');
    return res.status(400).json(invalidCredentials);
  }

  try {
    const user = await User.findOne({ email, deletingAt: null }).select('+password +sessionVersion');
    const valid = await bcrypt.compare(password, user?.password || unusedPasswordHash);
    if (!user?.password || !valid) {
      event('login.rejected');
      return res.status(400).json(invalidCredentials);
    }
    res.set('Cache-Control', 'no-store').json({ token: sessionFor(user), user: publicUser(user) });
  } catch {
    event('login.failed');
    res.status(500).json({ message: 'Couldn’t sign in. Try again.' });
  }
});

router.post('/password-reset', verifyLimit, async (req, res) => {
  const email = emailIdentity(req);
  const { password, code } = req.body || {};
  if (!email || !validPassword(password)) {
    return res.status(400).json({ message: 'Enter a valid email and a password with at least 12 characters.' });
  }
  try {
    if (!await challenge.consume('reset', email, code)) return res.status(400).json(codeError);
    const result = await User.updateOne({ email, deletingAt: null, password: { $type: 'string' } }, {
      $set: { password: await bcrypt.hash(password, 10) },
      $inc: { sessionVersion: 1 },
    });
    if (result.matchedCount !== 1) return res.status(400).json(codeError);
    res.sendStatus(204);
  } catch {
    event('password_reset.failed');
    res.status(500).json({ message: 'Couldn’t reset your password. Try again.' });
  }
});

router.post('/logout', auth, async (req, res) => {
  try {
    if (req.user.isGuest) await guestDevice.enrollLegacy(req, res);
    await RevokedSession.updateOne(
      { _id: req.user.sessionId },
      { $setOnInsert: { expiresAt: new Date(req.user.expiresAt * 1000) } },
      { upsert: true }
    );
    await require('../models/PushDevice').deleteMany({ user_id: req.user.userId, sessionId: req.user.sessionId });
    res.sendStatus(204);
  } catch {
    event('logout.failed');
    res.status(503).json({ message: 'Couldn’t end this session. Try again.' });
  }
});

module.exports = router;
