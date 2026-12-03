const { randomBytes, createHash } = require('node:crypto');
const User = require('./models/User');

const digest = token => createHash('sha256').update(token).digest('hex');
const cookieName = () => process.env.NODE_ENV === 'production' ? '__Host-ns_guest' : 'ns_guest';
const options = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' });
const newCredential = () => randomBytes(32).toString('base64url');

function readCredential(req) {
  const prefix = cookieName() + '=';
  const value = (req.get('cookie') || '').split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(prefix))?.slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(value || '') ? value : null;
}

function remember(res, credential) {
  res.cookie(cookieName(), credential, { ...options(), maxAge: 365 * 24 * 60 * 60 * 1000 });
}

function forget(res) {
  res.clearCookie(cookieName(), options());
}

async function enrollLegacy(req, res) {
  const credential = newCredential();
  const updated = await User.updateOne({
    user_id: req.user.userId, isGuest: true, deletingAt: null, guestRecoveryHash: { $exists: false },
  }, { $set: { guestRecoveryHash: digest(credential) } });
  if (updated.modifiedCount) remember(res, credential);
}

module.exports = { digest, newCredential, readCredential, remember, forget, enrollLegacy };
