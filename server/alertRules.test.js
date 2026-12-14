const { test } = require('node:test');
const assert = require('node:assert/strict');
const { milestones, dailyTips, localReminders } = require('./alertRules');

test('match Overview goals and distinguish reaching a goal from exceeding a limit', () => {
  const account = { calorieGoal: 1800, macroPlan: true };
  const names = (totals, streak) => milestones(totals, account, streak).map(([name]) => name);
  assert.deepEqual(names({ calories: 1799, protein: 89, water_ml: 1999, sodium: 2300, sugar: 50 }, 1), []);
  assert.deepEqual(names({ calories: 1800, protein: 90, water_ml: 2000 }, 2),
    ['Protein goal', 'Calorie goal', 'Water goal', 'Logging streak']);
  assert.deepEqual(names({ calories: 1801, sodium: 2301, sugar: 51, fat: 61 }, 7),
    ['Calorie goal', 'Logging streak', 'High Calories', 'High Sugar', 'High Sodium', 'High Fat']);
});

test('rotate both tips daily with and without meals, hydration and profile targets', () => {
  const today = '2026-12-14';
  const next = '2026-12-15';
  const args = [{ water_ml: 250, total_protein: 18, total_calories: 250 }, { wellness_goals: ['Muscle Gain'] },
    { macroPlan: true, calorieGoal: 1800 }];
  for (const input of [[], args]) {
    const tips = dailyTips(today, ...input);
    assert.equal(tips.length, 2);
    tips.forEach(([, message], i) => assert.notEqual(message, dailyTips(next, ...input)[i][1]));
  }
  const tips = dailyTips(today, ...args, { meal_items: [{ name: 'Dal fry' }] });
  assert.match(tips[0][1], /18 of 90 g.*dal/i);
  assert.match(tips[1][1], /250 ml/);
});

test('mirror only elapsed local slots since opt-in, including half-hour time zones', () => {
  const slots = ['09:00', '13:30', '17:30', '21:00'].map((time, meal) => ({ time, meal }));
  const now = Date.parse('2026-12-14T12:00Z');
  const read = since => localReminders(slots, '2026-12-14', -330, since, now).map(row => row[2].meal);
  assert.deepEqual(read(null), []);
  assert.deepEqual(read(Date.parse('2026-12-14T04:00Z')), [1, 2]);
  assert.deepEqual(read(now), []);
});
