// Per-serving discovery filters. Never classify missing carbohydrate data as zero.
const indian = /\b(indian|paneer|dal|daal|roti|chapati|paratha|dosa|idli|poha|biryani|rajma|chole|khichdi|thali|samosa|upma|tikka|masala|naan|bhindi|sambar|lassi|tandoori|pav bhaji|aloo|chana|uttapam|dhokla)\b/i;

export function libraryFoods(products, saved, ranked) {
  const order = new Map(ranked.map((row, index) => [row.product ? 'p:' + row.product : 's:' + row.name, index]));
  const meals = saved.map(item => {
    const nutrition = {};
    for (const key of ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'saturatedFat']) {
      if (item.items.every(part => Number.isFinite(part[key]))) {
        nutrition[key] = item.items.reduce((sum, part) => sum + part[key], 0);
      }
    }
    return { ...item, id: item._id, name: item.title, saved: true, nutrition, category: 'Saved',
      subtitle: item.items.length + (item.items.length === 1 ? ' food' : ' foods') + ' · Saved portion' };
  });
  const catalog = products.map(item => ({ ...item, id: item.product_id, name: item.product_name,
    subtitle: [item.brand, item.serving_size].filter(Boolean).join(' · ') }));
  return [...meals, ...catalog].map(food => ({
    ...food, key: (food.saved ? 'saved:' : 'product:') + food.id,
    rank: order.get(food.saved ? 's:' + food.name : 'p:' + food.id),
    highProtein: food.nutrition?.protein >= 15,
    lowCarb: Number.isFinite(food.nutrition?.carbs) && food.nutrition.carbs <= 10,
    indian: indian.test(food.category + ' ' + food.name),
    searchText: [food.name, food.category, food.brand, ...(food.items || []).map(part => part.name)].join(' ').toLowerCase(),
  }));
}

export function filterFoods(foods, filter, query, category) {
  const search = query.trim().toLowerCase();
  const found = foods.filter(food => {
    if ((category && food.category !== category) || !food.searchText.includes(search)) return false;
    switch (filter) {
      case 'High Protein': return food.highProtein;
      case 'Indian Meals': return food.indian;
      case 'Low Carb': return food.lowCarb;
      case 'Trending': return food.rank != null;
      case 'Saved': return food.saved;
      default: return true;
    }
  });
  return filter === 'Trending' ? found.sort((a, b) => a.rank - b.rank) : found;
}
