const macroGoals = require('../client/src/utils/macroGoals');

const waterGoal = 2000;
const limits = [
  ['calories', 'Calories', 2000, 'kcal'],
  ['sugar', 'Sugar', 50, 'g'],
  ['sodium', 'Sodium', 2300, 'mg'],
  ['fat', 'Fat', 65, 'g'],
];

function targets(account) {
  const calories = account?.calorieGoal || 2000;
  const plan = account?.macroPlan && account.calorieGoal >= 100 ? macroGoals(calories) : null;
  return { calories, protein: plan?.protein ?? 50, fat: plan?.fat ?? 65 };
}

function milestones(totals, account, streak) {
  const goals = targets(account);
  const alerts = [];
  if (totals.protein >= goals.protein) {
    alerts.push(['Protein goal', '💪 Daily protein goal hit! You reached ' + goals.protein + ' g.']);
  }
  if (totals.calories >= goals.calories) {
    alerts.push(['Calorie goal', '🎯 You reached your daily target of ' + goals.calories + ' kcal.']);
  }
  if (totals.water_ml >= waterGoal) {
    alerts.push(['Water goal', '💧 Water goal hit! You logged ' + waterGoal.toLocaleString('en-US') + ' ml today.']);
  }
  if ([2, 3, 7, 14].includes(streak) || (streak > 0 && streak % 30 === 0)) {
    alerts.push(['Logging streak', '🔥 ' + streak + '-day streak unlocked!']);
  }
  for (const [key, label, reference, unit] of limits) {
    const value = goals[key] ?? reference;
    if (totals[key] <= value || !Number.isFinite(totals[key])) continue;
    const prefix = key === 'calories' ? 'Calorie limit exceeded. ' : '';
    alerts.push(['High ' + label, prefix + label + ' reached ' + Math.round(totals[key]) + ' ' + unit +
      ' (daily ' + (value === reference ? 'reference' : 'goal') + ' ' + value + ' ' + unit + ').']);
  }
  return alerts;
}

// Use a stable rotation per local calendar day, including days without a log.
function dailyTips(date, intake, profile, account, meal) {
  const index = Math.floor(Date.parse(date) / 86400000);
  const pick = options => options[index % options.length];
  const goals = profile?.wellness_goals || [];
  const protein = targets(account).protein;
  const foods = [meal?.meal_name, ...(meal?.meal_items || []).map(item => item.name)].join(' ');
  const logged = Math.round(intake?.total_protein || 0);
  let ideas;
  if (/\b(dal|daal|lentils?)\b/i.test(foods)) {
    ideas = ['Try dal with rice for a mix of plant proteins.', 'Log your dal and rice separately to see how much protein each adds.'];
  } else if (goals.includes('Muscle Gain')) {
    ideas = ['Compare protein across your meals to plan your next snack.', 'Save a protein-rich meal you enjoy so it’s easy to log after training.'];
  } else if (goals.includes('Weight Loss')) {
    ideas = ['Include sauces and cooking oil when logging your next meal.', 'Check your usual serving size against the portion you logged.'];
  } else if (intake?.total_sodium > 2300) {
    ideas = ['Compare sodium per serving on two favourite snacks.', 'Try herbs or lemon in place of added salt at your next meal.'];
  } else {
    ideas = ['Add a vegetable you enjoy to your next meal.', 'Compare the fibre in two of your usual breakfasts.',
      'Try a new colour of fruit or vegetable with your next snack.', 'Include a source of protein when planning your next meal.'];
  }
  const water = intake?.water_ml || 0;
  const hydration = water >= waterGoal
    ? ['You’ve met your water target. Review when you usually log drinks.', 'Water goal complete. Check how much your usual glass holds for easier tracking.']
    : ['Keep a glass of water nearby at your next meal.', 'Use the 250 ml shortcut after a glass of water.',
      'Refill your bottle before heading out.', 'Log your next drink while the amount is fresh in your mind.'];
  return [
    ['Nutrition tip', '💡 ' + (intake?.total_calories ? 'You’ve logged ' + logged + ' of ' + protein + ' g of protein. ' : '') + pick(ideas)],
    ['Hydration tip', '💧 ' + (water ? water + ' ml logged. ' : '') + pick(hydration)],
  ];
}

// Native alarms run outside Web Push. Only mirror slots scheduled after opt-in,
// never future slots or a claim that Android actually delivered a notification.
function localReminders(peaks, date, offset, since, now) {
  if (!since) return [];
  const entries = [];
  for (const { meal, time, message } of peaks) {
    const at = Date.parse(date + 'T' + time + ':00Z') + offset * 60000;
    if (at > since && at <= now) entries.push(['Meal reminder', message, { meal, time: new Date(at) }]);
  }
  return entries;
}

module.exports = { milestones, dailyTips, localReminders };
