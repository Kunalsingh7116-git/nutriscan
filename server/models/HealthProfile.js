const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const HealthProfileSchema = new mongoose.Schema({
  profile_id: { type: String, unique: true, default: () => randomUUID() },
  user_id: { type: String, required: true, unique: true },
  weight: { type: Number, min: 0.1 },
  height: { type: Number, min: 0.1 },
  lifestyle_type: { type: String, enum: ['Active', 'Sedentary', 'Moderate'] },
  target_weight: { type: Number, min: 0.1, max: 700 },
  diet_preference: { type: String, enum: ['Veg', 'Non-Veg', 'Eggetarian', 'Vegan', 'Jain'] },
  wellness_goals: [{ type: String, enum: ['Weight Loss', 'Muscle Gain', 'Just Staying Fit'] }],
  medical_conditions: [String],
  allergies: [String],
}, { timestamps: true });

// Virtual BMI
HealthProfileSchema.virtual('bmi').get(function () {
  if (!this.weight || !this.height) return null;
  return (this.weight / Math.pow(this.height / 100, 2)).toFixed(1);
});
HealthProfileSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('HealthProfile', HealthProfileSchema);
