// One calculation for the setup preview, saved targets and goal alerts.
// Percent of energy: 20% protein, 50% carbohydrate, 30% fat.
module.exports = function macroGoals(kcal) {
  return {
    protein: Math.round(kcal / 20),
    carbs: Math.round(kcal / 8),
    fat: Math.round(kcal / 30),
  };
};