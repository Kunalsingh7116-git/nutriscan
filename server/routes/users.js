const router = require('express').Router();
const bcrypt = require('bcryptjs');
const r2 = require('../r2');
const cleanup = require('../photoCleanup');
const auth = require('../middleware/auth');
const User = require('../models/User');
const { event, limit, clearSession } = require('../security');
const { text, phone } = require('../input');
const { withWrite, withUserWrite } = require('../transactions');
const { clearFor } = require('../emailChallenge');
const GoogleSignIn = require('../models/GoogleSignIn');
const publicUser = require('../userProfile');

const HealthProfile = require('../models/HealthProfile');
const ConsumptionRecord = require('../models/ConsumptionRecord');
const DailyIntake = require('../models/DailyIntake');
const Alert = require('../models/Alert');
const SavedFood = require('../models/SavedFood');
const MealPhoto = require('../models/MealPhoto');
const PushDevice = require('../models/PushDevice');
const personalModels = [PushDevice, HealthProfile, ConsumptionRecord, DailyIntake, Alert, SavedFood, MealPhoto];
const deletionReasons = new Set([
  'no-longer-tracking', 'meal-logging', 'scan-accuracy', 'missing-features', 'technical-issues', 'privacy', 'other',
]);

router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findOne({ user_id: req.user.userId, deletingAt: null }).select('+password');
    if (!user) return res.sendStatus(401);
    res.set('Cache-Control', 'no-store').json(publicUser(user));
  } catch {
    event('profile.read_failed');
    res.status(500).json({ message: 'Couldn’t load your account. Try again.' });
  }
});

async function activitySummary(model, filter, dateField) {
  const [count, latest] = await Promise.all([
    model.countDocuments(filter),
    model.findOne(filter).sort({ [dateField]: -1 }).select(dateField).lean(),
  ]);
  return { count, latest: latest?.[dateField] ?? null };
}

router.get('/me/deletion-summary', auth, auth.requireAccount, limit('account.deletion_summary', { ip: 80, account: 20, seconds: 60 }), async (req, res) => {
  try {
    const user = await User.findOne({ user_id: req.user.userId, deletingAt: null }).select('createdAt').lean();
    if (!user) return res.sendStatus(401);
    const filter = { user_id: req.user.userId };
    const [meals, savedFoods, photos, nutrition, health, alerts] = await Promise.all([
      activitySummary(ConsumptionRecord, filter, 'date'),
      activitySummary(SavedFood, filter, 'createdAt'),
      activitySummary(MealPhoto, filter, 'createdAt'),
      activitySummary(DailyIntake, filter, 'date'),
      HealthProfile.findOne(filter).select('updatedAt').lean(),
      activitySummary(Alert, filter, 'date'),
    ]);
    res.set('Cache-Control', 'no-store').json({ createdAt: user.createdAt ?? null, meals, savedFoods, photos,
      nutrition, health: { count: Number(Boolean(health)), latest: health?.updatedAt ?? null }, alerts });
  } catch {
    event('account.deletion_summary_failed');
    res.status(500).json({ message: 'Couldn’t load your account activity. Try again.' });
  }
});

const avatarNames = require('../../client/src/utils/avatarNames');

router.get('/me/avatar', auth, async (req, res) => {
  const owner = req.user.userId;
  try {
    const user = await User.findOne({ user_id: owner, deletingAt: null }).select('avatarKey').lean();
    if (!user?.avatarKey) return res.sendStatus(404);
    const url = await r2.download(user.avatarKey, owner, 'avatars');
    return res.json({ url, key: user.avatarKey });
  } catch {
    event('profile.avatar_read_failed');
    return res.sendStatus(503);
  }
});

router.put('/me', auth, async (req, res) => {
  const { first_name, last_name, phone_number, avatar, displayName, profileAge, calorieGoal, motionPreference, mealReminder } = req.body || {};
  if ((first_name !== undefined && !text(first_name, 80)) || (last_name !== undefined && !text(last_name, 80))
    || (phone_number !== undefined && phone_number !== '' && !phone(phone_number))
    || (displayName !== undefined && !text(displayName, 80))
    || (motionPreference !== undefined && !['full', 'reduced', 'system'].includes(motionPreference))
    || (mealReminder != null && (typeof mealReminder !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(mealReminder)))
    || (profileAge != null && (!Number.isInteger(profileAge) || profileAge < 0 || profileAge > 130))
    || (calorieGoal != null && (!Number.isInteger(calorieGoal) || calorieGoal < 1 || calorieGoal > 20000))) {
    return res.status(400).json({ message: 'Enter valid profile details.' });
  }
  const upload = r2.owns(avatar, req.user.userId, 'avatars', true);
  if (avatar != null && !upload && !(typeof avatar === 'string' && Object.hasOwn(avatarNames, avatar))) {
    return res.status(400).json({ message: 'Choose a valid profile photo and try again.' });
  }

  const update = {};
  if (first_name !== undefined) update['name.first'] = first_name.trim();
  if (last_name !== undefined) update['name.last'] = last_name.trim();
  if (phone_number !== undefined) update.phone_number = phone_number ? [phone_number.trim()] : [];
  if (avatar !== undefined) {
    update.avatar = upload ? null : avatar;
    update.avatarKey = null;
  }
  if (displayName !== undefined) update.displayName = displayName.trim();
  if (profileAge !== undefined) update.profileAge = profileAge;
  if (mealReminder !== undefined) update.mealReminder = mealReminder;
  if (calorieGoal !== undefined) update.calorieGoal = calorieGoal;
  if (motionPreference !== undefined) update.motionPreference = motionPreference;
  if (!Object.keys(update).length) return res.sendStatus(400);
  const userId = req.user.userId;

  try {
    if (upload) update.avatarKey = await cleanup.stageCopy(await r2.readUpload(avatar, userId, 'avatars'));
    const { user, obsolete } = await withUserWrite(userId, async session => {
      const filter = { user_id: userId, deletingAt: null, sessionVersion: req.user.sessionVersion || { $in: [0, null] } };
      const previous = avatar === undefined ? null : await User.findOne(filter).select('avatarKey').session(session).lean();
      const user = await User.findOneAndUpdate(filter, { $set: update }, { session, new: true, runValidators: true }).select('+password');
      if (!user) throw Object.assign(new Error('Account unavailable'), { status: 401 });
      if (upload) await cleanup.retain(update.avatarKey, session);
      const obsolete = previous?.avatarKey ? [previous.avatarKey] : [];
      await cleanup.enqueue(obsolete, session);
      return { user, obsolete };
    });
    if (upload) await r2.remove(avatar).catch(() => event('photo.staging_cleanup_pending'));
    await cleanup.drain(obsolete);
    res.set('Cache-Control', 'no-store').json(publicUser(user));
  } catch (error) {
    event('profile.update_failed');
    res.status([400, 401, 410, 503].includes(error.status) ? error.status : 500).json({ message: 'Couldn’t update your account. Try again.' });
  }
});

router.delete('/me', auth, auth.requireAccount, limit('account.delete', { ip: 16, account: 4, seconds: 900 }), async (req, res) => {
  const { confirmation, password, reason } = req.body || {};
  if (confirmation !== 'DELETE') return res.status(400).json({ message: 'Enter DELETE to confirm.' });
  if (reason !== undefined && !deletionReasons.has(reason)) {
    return res.status(400).json({ message: 'Choose a listed reason or select Prefer not to say.' });
  }

  const filter = { user_id: req.user.userId, deletingAt: null };
  try {
    const user = await User.findOne(filter).select('+password +sessionVersion');
    if (!user) return res.sendStatus(401);
    if (user.password) {
      if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72
        || !await bcrypt.compare(password, user.password)) {
        event('account.delete_rejected');
        return res.status(403).json({ message: 'Enter your current password.' });
      }
    } else if (Date.now() - req.user.issuedAt * 1000 > 10 * 60 * 1000) {
      return res.status(403).json({ message: 'Sign in again with Google, then return here to delete your account.' });
    }

    const obsolete = await withWrite(async session => {
      const locked = await User.findOneAndUpdate({ ...filter, sessionVersion: user.sessionVersion || { $in: [0, null] } },
        { $set: { deletingAt: new Date() } }, { session });
      if (!locked) throw Object.assign(new Error('Account unavailable'), { status: 401 });
      const photos = await MealPhoto.find({ user_id: filter.user_id }).select('objectKey').session(session).lean();
      const keys = [locked.avatarKey, ...photos.map(photo => photo.objectKey)].filter(Boolean);
      await cleanup.enqueue(keys, session);
      for (const model of personalModels) await model.deleteMany({ user_id: filter.user_id }, { session });
      await GoogleSignIn.deleteMany({ userId: filter.user_id }, { session });
      await clearFor(user.email, session);
      await User.deleteOne({ _id: user._id }, { session });
      return keys;
    }, { requireTransaction: true });
    clearSession(res);
    await cleanup.drain(obsolete);
    event('account.deleted');
    if (reason) event('account.deletion_reason.' + reason);
    res.sendStatus(204);
  } catch (error) {
    event('account.delete_failed');
    const status = [401, 503].includes(error.status) ? error.status : 500;
    res.status(status).json({ message: 'Couldn’t delete your account. Try again or contact support.' });
  }
});

module.exports = router;
