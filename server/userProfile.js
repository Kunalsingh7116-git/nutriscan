const HealthProfile = require('./models/HealthProfile');
const macroGoals = require('../client/src/utils/macroGoals');

function profileFields(user) {
  return {
    user_id: user.user_id, name: user.name, displayName: user.displayName,
    hasCompletedOrSkippedHealthProfile: user.hasCompletedOrSkippedHealthProfile,
    macroGoals: user.macroPlan && user.calorieGoal >= 100 ? macroGoals(user.calorieGoal) : null,
    age: user.profileAge === undefined ? user.age : user.profileAge,
    mealReminder: user.mealReminder, calorieGoal: user.calorieGoal, motionPreference: user.motionPreference, avatar: user.avatar,
    ...(user.isGuest ? { isGuest: true } : {
      email: user.email, requires_password: Boolean(user.password),
      phone_number: user.phone_number, createdAt: user.createdAt,
    }),
  };
}

module.exports = profileFields;

// Newly created accounts carry an explicit false. Only older accounts need a lookup.
module.exports.forSession = async user => {
  const fields = profileFields(user);
  if (fields.hasCompletedOrSkippedHealthProfile == null) {
    fields.hasCompletedOrSkippedHealthProfile = Boolean(await HealthProfile.exists({ user_id: user.user_id }));
  }
  return fields;
};
