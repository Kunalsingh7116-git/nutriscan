const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { imageSize } = require('image-size');
const auth = require('../middleware/auth');
const User = require('../models/User');
const { event, limit, clearSession } = require('../security');
const { text, phone } = require('../input');
const { withWrite, withUserWrite } = require('../transactions');
const { clearFor } = require('../emailChallenge');
const GoogleSignIn = require('../models/GoogleSignIn');
const { inspectPhoto } = require('../imageInput');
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
    res.set('Cache-Control', 'no-store').json(await publicUser.forSession(user));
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
function validAvatar(value) {
  if (typeof value === 'string' && Object.hasOwn(avatarNames, value)) return true;
  const prefix = 'data:image/jpeg;base64,';
  if (typeof value !== 'string' || value.length > 48000 || !value.startsWith(prefix)) return false;
  const encoded = value.slice(prefix.length);
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || inspectPhoto(bytes) !== 'image/jpeg') return false;
  try {
    const { width, height } = imageSize(bytes);
    return width === 192 && height === 192;
  } catch { return false; }
}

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
  if (avatar != null && !validAvatar(avatar)) {
    return res.status(400).json({ message: 'Choose a valid profile photo and try again.' });
  }

  const update = {};
  if (first_name !== undefined) update['name.first'] = first_name.trim();
  if (last_name !== undefined) update['name.last'] = last_name.trim();
  if (phone_number !== undefined) update.phone_number = phone_number ? [phone_number.trim()] : [];
  if (avatar !== undefined) update.avatar = avatar;
  if (displayName !== undefined) update.displayName = displayName.trim();
  if (profileAge !== undefined) update.profileAge = profileAge;
  if (mealReminder !== undefined) update.mealReminder = mealReminder;
  if (calorieGoal !== undefined) update.calorieGoal = calorieGoal;
  if (motionPreference !== undefined) update.motionPreference = motionPreference;
  if (!Object.keys(update).length) return res.sendStatus(400);
  const userId = req.user.userId;

  try {
    const user = await withUserWrite(userId, session => User.findOneAndUpdate(
      { user_id: userId, deletingAt: null, sessionVersion: req.user.sessionVersion || { $in: [0, null] } }, { $set: update }, { session, new: true, runValidators: true }
    ).select('+password'));
    if (!user) return res.sendStatus(401);
    res.set('Cache-Control', 'no-store').json(await publicUser.forSession(user));
  } catch (error) {
    event('profile.update_failed');
    res.status(error.status === 401 ? 401 : 500).json({ message: 'Couldn’t update your account. Try again.' });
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

    await withWrite(async session => {
      const locked = await User.findOneAndUpdate({ ...filter, sessionVersion: user.sessionVersion || { $in: [0, null] } },
        { $set: { deletingAt: new Date() } }, { session });
      if (!locked) throw Object.assign(new Error('Account unavailable'), { status: 401 });
      for (const model of personalModels) await model.deleteMany({ user_id: filter.user_id }, { session });
      await GoogleSignIn.deleteMany({ userId: filter.user_id }, { session });
      await clearFor(user.email, session);
      await User.deleteOne({ _id: user._id }, { session });
    }, { requireTransaction: true });
    clearSession(res);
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
