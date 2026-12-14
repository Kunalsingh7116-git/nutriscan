const router = require('express').Router();
const auth = require('../middleware/auth');
const HealthProfile = require('../models/HealthProfile');
const User = require('../models/User');
const publicUser = require('../userProfile');
const { randomUUID } = require('node:crypto');
const { text } = require('../input');
const { withUserWrite } = require('../transactions');

const requiredFields = ['weight', 'height', 'lifestyle_type'];
const editableFields = [...requiredFields, 'medical_conditions', 'allergies', 'target_weight', 'diet_preference', 'wellness_goals'];

function profileFields(body) {
  return Object.fromEntries(editableFields.filter(field => Object.hasOwn(body, field))
    .map(field => [field, body[field]]));
}

function profileResponse(profile) {
  if (!profile) return null;
  return { ...Object.fromEntries(editableFields.map(field => [field, profile[field]])), bmi: profile.bmi };
}

function validFields(fields) {
  return Object.entries(fields).every(([field, value]) => {
    if (field === 'weight' || field === 'height' || field === 'target_weight') {
      return value === null || (Number.isFinite(value) && value >= 0.1 && value <= 700);
    }
    if (field === 'diet_preference') return value === null || ['Veg', 'Non-Veg', 'Eggetarian', 'Vegan', 'Jain'].includes(value);
    if (field === 'wellness_goals') return Array.isArray(value) && value.length <= 2
      && value.every(item => ['Weight Loss', 'Muscle Gain', 'Just Staying Fit'].includes(item))
      && !(value.includes('Just Staying Fit') && value.length > 1);
    if (field === 'lifestyle_type') return ['Active', 'Sedentary', 'Moderate'].includes(value);
    return Array.isArray(value) && value.length <= 30 && value.every(item => text(item, 120));
  });
}

function profileError(res, error) {
  if (error.status === 401) return res.sendStatus(401);
  if (error.status === 503) return res.status(503).json({ message: 'Profile updates are temporarily unavailable.' });
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: 'Enter a positive height and weight and choose an activity level.' });
  }
  if (error.code === 11000) {
    return res.status(409).json({ message: 'This profile was saved in another request. Try again.' });
  }
  console.error('Could not save health profile:', error.name);
  return res.status(500).json({ message: 'Couldn’t save your profile. Try again.' });
}

router.get('/', auth, async (req, res) => {
  try {
    const profile = await HealthProfile.findOne({ user_id: req.user.userId });
    res.json(profileResponse(profile));
  } catch { res.status(500).json({ message: 'Couldn’t load your health profile. Try again.' }); }
});

router.post('/', auth, async (req, res) => {
  try {
    const fields = profileFields(req.body || {});
    if (!validFields(fields) || !requiredFields.every(field => fields[field] != null)) {
      return res.status(400).json({ message: 'Enter valid health profile details.' });
    }
    const userId = req.user.userId;
    const profile = await withUserWrite(userId, async session => {
      const record = new HealthProfile({ ...fields, user_id: userId });
      return record.save({ session });
    });
    res.status(201).json(profileResponse(profile));
  } catch (err) { profileError(res, err); }
});

// The dashboard already uses 2,000 kcal and 2,000 ml when no target is set.
// Only mark the decision. Repeated skips must never overwrite a saved plan.
router.put('/skip', auth, async (req, res) => {
  try {
    const account = await User.findOneAndUpdate(
      { user_id: req.user.userId, deletingAt: null },
      { $set: { hasCompletedOrSkippedHealthProfile: true } },
      { new: true }
    ).select('+password');
    if (!account) return res.sendStatus(401);
    res.json({ user: publicUser(account) });
  } catch (error) { profileError(res, error); }
});

// Keep the two records in the same account transaction. Never take an owner ID
// or account fields like email, roles or password from the setup payload.
router.put('/setup', auth, async (req, res) => {
  const { profile, age, calories, partial } = req.body || {};
  const fields = profileFields(profile || {});
  // Skipped steps omit measurements or activity. Never invent them for a partial plan.
  if (!validFields(fields) || !Object.keys(fields).length
    || !requiredFields.every(field => (partial === true && !Object.hasOwn(fields, field)) || fields[field] != null)
    || (age !== undefined && (!Number.isInteger(age) || age < 1 || age > 130))
    || (calories !== null && (!Number.isInteger(calories) || calories < 100 || calories > 20000))) {
    return res.status(400).json({ message: 'Check your measurements and daily goal.' });
  }
  const user_id = req.user.userId;
  try {
    const result = await withUserWrite(user_id, async session => {
      const health = await HealthProfile.findOneAndUpdate(
        { user_id }, { $set: fields, $setOnInsert: { profile_id: randomUUID() } },
        { session, new: true, upsert: true, runValidators: true }
      );
      const update = { hasCompletedOrSkippedHealthProfile: true, calorieGoal: calories, macroPlan: calories !== null };
      if (age !== undefined) update.profileAge = age;
      const account = await User.findOneAndUpdate(
        { user_id, deletingAt: null }, { $set: update }, { session, new: true, runValidators: true }
      ).select('+password');
      if (!account) throw Object.assign(new Error('Account unavailable'), { status: 401 });
      return { profile: profileResponse(health), user: publicUser(account) };
    });
    res.json(result);
  } catch (error) { profileError(res, error); }
});

router.put('/', auth, async (req, res) => {
  try {
    const fields = profileFields(req.body || {});
    if (!validFields(fields) || !Object.keys(fields).length) {
      return res.status(400).json({ message: 'Enter valid health profile details.' });
    }
    const update = { $set: fields, $setOnInsert: { profile_id: randomUUID() } };
    const userId = req.user.userId;
    const profile = await withUserWrite(userId, session => HealthProfile.findOneAndUpdate(
      { user_id: userId }, update, { session, new: true, upsert: true, runValidators: true }
    ));
    res.json(profileResponse(profile));
  } catch (err) { profileError(res, err); }
});

module.exports = router;
