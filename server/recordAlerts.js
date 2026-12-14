const { randomUUID } = require('node:crypto');
const Alert = require('./models/Alert');

// Called under withUserWrite. Repeated visits and edits must preserve the original
// timestamp and read state, even when a daily tip becomes more specific.
async function recordAlerts(user_id, date, entries, session) {
  if (!entries.length) return false;
  const result = await Alert.bulkWrite(entries.map(([alert_type, message, slot]) => {
    const tip = alert_type.endsWith(' tip');
    const now = slot?.time || new Date();
    return { updateOne: {
      filter: { user_id, date, alert_type, ...(slot && { mealSlot: slot.meal }) },
      update: {
        $setOnInsert: { alert_id: randomUUID(), status: 'Unread', createdAt: now, updatedAt: now,
          ...(!tip && { message }) },
        ...(tip && { $set: { message } }),
      },
      timestamps: false, upsert: true,
    } };
  }), { session });
  return result.upsertedCount > 0;
}

module.exports = recordAlerts;
