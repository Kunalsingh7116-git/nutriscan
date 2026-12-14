const mongoose = require('mongoose');

// One browser endpoint belongs to one workspace. Only an opaque ticket goes on the queue.
const schema = new mongoose.Schema({
  _id: String, user_id: { type: String, required: true, index: true },
  sessionId: String, sessionVersion: Number, ticket: { type: String, unique: true },
  endpoint: String, keys: { p256dh: String, auth: String },
  time: String, zone: String, due: Number, lastDate: String, lastSlot: String,
}, { timestamps: true });

module.exports = mongoose.model('PushDevice', schema);
