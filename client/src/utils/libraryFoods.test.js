import { filterFoods, libraryFoods } from './libraryFoods';
import { logDate } from './mealDate';

const foods = libraryFoods([
  { product_id: 'a', product_name: 'Yogurt', brand: 'Green', nutrition: { protein: 15 } },
  { product_id: 'b', product_name: 'Paneer tikka', nutrition: { carbs: 10 } },
  { product_id: 'c', product_name: 'Milk', nutrition: { carbs: null } },
], [
  { _id: 'd', title: 'Breakfast', items: [{ name: 'Berries', protein: 2, carbs: 6 }, { name: 'Curd', protein: 16, carbs: 8 }] },
], [{ product: 'b' }, { name: 'Breakfast' }, { product: 'a' }]);

const ids = (filter, search = '') => filterFoods(foods, filter, search, '').map(food => food.id);
test('combines saved portions and catalog foods without interpreting unknown carbs as zero', () => {
  expect(ids('Low Carb')).toEqual(['b']);
  expect(ids('High Protein')).toEqual(['d', 'a']);
  expect(ids('Indian Meals')).toEqual(['b']);
  expect(ids('Saved', ' curD ')).toEqual(['d']);
  expect(ids('All', 'green')).toEqual(['a']);
  expect(ids('Trending')).toEqual(['b', 'd', 'a']);
});
test('invalid or future food log links fall back to the local day', () => {
  const today = '2026-03-01';
  expect(logDate('2026-02-28', today)).toBe('2026-02-28');
  for (const date of ['2026-02-29', '2027-02-28', null, 'bad']) expect(logDate(date, today)).toBe(today);
});