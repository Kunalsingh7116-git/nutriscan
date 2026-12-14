const macroGoals = require('../client/src/utils/macroGoals');

function profileFields(user) {
  return {
    user_id: user.user_id, name: user.name, displayName: user.displayName,
    macroGoals: user.macroPlan && user.calorieGoal >= 100 ? macroGoals(user.calorieGoal) : null,
    age: user.profileAge === undefined ? user.age : user.profileAge,
    mealReminder: user.mealReminder, calorieGoal: user.calorieGoal, motionPreference: user.motionPreference, avatar: user.avatarKey || user.avatar || null,
    ...(user.isGuest ? { isGuest: true } : {
      email: user.email, requires_password: Boolean(user.password),
      phone_number: user.phone_number, createdAt: user.createdAt,
    }),
  };
}

module.exports = profileFields;
