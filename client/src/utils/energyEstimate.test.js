import { maintenance } from './energyEstimate';
import macroGoals from './macroGoals';

const profile = { age: 25, height: 170, weight: 65, lifestyle_type: 'Moderate' };

test('adult estimates use current measurements and exclude sensitive selections', () => {
  expect(maintenance(profile, 'Female')).toBe(2310);
  expect(maintenance(profile, 'Male')).toBe(2690);
  expect(maintenance({ ...profile, medical_conditions: ['Thyroid'], target_weight: 45 }, 'Female')).toBe(2310);
  expect(maintenance({ ...profile, age: 18 }, 'Female')).toBeNull();
  expect(maintenance({ ...profile, weight: 0 }, 'Male')).toBeNull();
  expect(maintenance(profile, 'Reference')).toBeNull();
  expect(macroGoals(2310)).toEqual({ protein: 116, carbs: 289, fat: 77 });
});