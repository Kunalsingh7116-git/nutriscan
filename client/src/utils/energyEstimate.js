// Health Canada, Dietary Reference Intakes, EER equations for adults 19+.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
// NutriScan's three activity choices map to inactive, low active and active.
const coefficients = {
  Female: { Sedentary: [584.90, 7.01, 5.72, 11.71], Moderate: [575.77, 7.01, 6.60, 12.14], Active: [710.25, 7.01, 6.54, 12.34] },
  Male: { Sedentary: [753.07, 10.83, 6.50, 14.10], Moderate: [581.47, 10.83, 8.30, 14.94], Active: [1004.82, 10.83, 6.52, 15.91] },
};

export function maintenance({ age, weight, height, lifestyle_type }, equation) {
  const row = coefficients[equation]?.[lifestyle_type];
  if (!row || !Number.isInteger(age) || age < 19 || age > 130 ||
      !Number.isFinite(weight) || weight <= 0 || !Number.isFinite(height) || height <= 0) return null;
  const [base, years, cm, kg] = row;
  const estimate = Math.round((base - years * age + cm * height + kg * weight) / 10) * 10;
  return estimate >= 1000 && estimate <= 6000 ? estimate : null;
}
