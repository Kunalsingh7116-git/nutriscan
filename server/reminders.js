const { Temporal } = require('@js-temporal/polyfill');
const { randomUUID, ECDH } = require('node:crypto');
const { Queue } = require('@vercel/queue');
const webpush = require('web-push');
const mongoose = require('mongoose');
const Alert = require('./models/Alert');
const User = require('./models/User');
const Device = require('./models/PushDevice');
const { withUserWrite } = require('./transactions');

const queue = new Queue({ region: process.env.VERCEL_REGION || 'iad1' });
const topic = 'nutriscan-meals';
const Credentials = mongoose.model('PushCredentials', new mongoose.Schema({
  _id: String, publicKey: String, privateKey: { type: String, select: false },
}));

// Atomic first use across cold starts. Do not send the private key to a browser or queue.
async function credentials() {
  const id = process.env.VERCEL_ENV || 'development';
  const keys = await Credentials.findById(id).select('+privateKey').lean();
  if (keys) return keys;
  return Credentials.findOneAndUpdate({ _id: id }, { $setOnInsert: webpush.generateVAPIDKeys() },
    { upsert: true, new: true }).select('+privateKey').lean();
}

function validEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048 || !endpoint.startsWith('https://')) return false;
  try {
    const url = new URL(endpoint);
    const allowed = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
    return url.href === endpoint && !url.username && !url.password && !url.port && !url.hash && url.pathname.length > 1 &&
      (allowed.includes(url.hostname) || /^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname));
  } catch { return false; }
}

function validSubscription(sub) {
  if (!validEndpoint(sub?.endpoint) || typeof sub.keys?.auth !== 'string' || typeof sub.keys.p256dh !== 'string'
    || !/^[\w-]{22}$/.test(sub.keys.auth) || !/^[\w-]{87}$/.test(sub.keys.p256dh)) return false;
  try {
    const key = Buffer.from(sub.keys.p256dh, 'base64url');
    return key[0] === 4 && ECDH.convertKey(key, 'prime256v1').equals(key);
  } catch { return false; }
}

const peaks = [
  { time: '09:00', meal: 'breakfast', message: 'Subah ka nashta ho gaya? 🥞 Snap your breakfast before the day gets busy!' },
  { time: '13:30', meal: 'lunch', message: 'Pet mein chuhe daud rahe hain? 🐭 Lunch ki photo lo, calories hum sambhal lenge!' },
  { time: '17:30', meal: 'snacks', message: 'Chai ke saath kuch chatpata? ☕ Tap to scan your evening snack!' },
  { time: '21:00', meal: 'dinner', message: 'Dinner time! 🍛 Log your last meal and keep your NutriScan streak shining.' },
];

function nextDue(zone, now = Date.now()) {
  if (typeof zone !== 'string' || !zone || zone.length > 80) throw new RangeError('Invalid time zone');
  const local = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(zone);
  const date = local.toPlainDate();
  for (const { time } of peaks) {
    const next = date.toZonedDateTime({ timeZone: zone, plainTime: time });
    if (next.epochMilliseconds > now) return next.epochMilliseconds;
  }
  return date.add({ days: 1 }).toZonedDateTime({ timeZone: zone, plainTime: peaks[0].time }).epochMilliseconds;
}

function copy(date, time) {
  const hour = Number(time.slice(0, 2));
  const lines = [
    'Aaj kya bana hai? 📸 Ek photo lo aur apna meal log karo!',
    'Pet mein chuhe daud rahe hain? 🐭 Snap your meal before the cravings win!',
    hour < 11 ? 'Nashta ho gaya? ☀️ Snap your breakfast for the food log!' :
      hour < 16 ? 'Roti, rice ya dono? 🍛 Give your lunch a spot in today’s log.' :
      hour < 19 ? 'Chai-nashta ho gaya? ☕ Tap to scan your snack!' :
      'Dinner ki photo toh banti hai! 🌙 Snap your plate before the last bite.',
    'Ek photo aur ho gaya! 🔥 Log your meal to keep the streak going.',
  ];
  return lines[Math.floor(Date.parse(date) / 86400000) % lines.length];
}

async function schedule(ticket, due) {
  await queue.send(topic, { ticket, due }, {
    delaySeconds: Math.max(2, Math.ceil((due - Date.now()) / 1000)),
    retentionSeconds: 3 * 86400, idempotencyKey: ticket + '-' + due,
  });
}

async function notify(device, message, tag, ttl = 1800) {
  const { publicKey, privateKey } = await credentials();
  return webpush.sendNotification({ endpoint: device.endpoint, keys: device.keys },
    JSON.stringify({ message, tag }), {
      vapidDetails: { subject: 'https://nutriscan-six-theta.vercel.app/about', publicKey, privateKey },
      TTL: ttl, urgency: 'high', timeout: 10000,
    });
}

async function deliver({ ticket, due }) {
  if (typeof ticket !== 'string' || !Number.isSafeInteger(due)) return;
  const match = { ticket, due };
  const device = await Device.findOne(match).lean();
  if (!device) return; // cancelled, changed or already delivered
  const { user_id, zone } = device;
  const user = await User.findOne({ user_id, deletingAt: null }).select('+sessionVersion').lean();
  if (!user || (user.sessionVersion || 0) !== device.sessionVersion) return Device.deleteOne(match);
  const now = Date.now();
  if (now < due) throw new Error('Reminder is not due yet');
  const local = Temporal.Instant.fromEpochMilliseconds(due).toZonedDateTimeISO(zone);
  const date = local.toPlainDate().toString();
  const peak = peaks.find(slot => slot.time === local.toPlainTime().toString({ smallestUnit: 'minute' }));
  const next = nextDue(zone, now);
  const ttl = Math.floor((due + 30 * 60000 - now) / 1000);
  const slot = peak && date + '-' + peak.meal;
  // A retry can safely repeat the enqueue. A stale ticket can never send a new notification.
  await schedule(ticket, next);
  // A queued legacy time outside our four slots advances without sending.
  if (peak && ttl > 0 && device.lastSlot !== slot) {
    const { message } = peak;
    await withUserWrite(user_id, session => Alert.updateOne(
      { user_id, date, alert_type: 'Meal reminder', mealSlot: peak.meal },
      { $setOnInsert: { alert_id: randomUUID(), createdAt: new Date(), updatedAt: new Date(), status: 'Unread', message } },
      { session, upsert: true, timestamps: false, setDefaultsOnInsert: true }
    ));
    if (!await Device.exists(match)) return;
    try {
      await notify(device, message, 'meal-' + slot, ttl);
    } catch (err) {
      if ([404, 410].includes(err.statusCode)) return Device.deleteOne(match);
      throw new Error('Push delivery unavailable');
    }
  }
  await Device.updateOne(match, {
    $set: { due: next, ...(slot ? { lastSlot: slot } : {}) }, $unset: { time: 1, lastDate: 1 },
  });
}

module.exports = { peaks, credentials, validEndpoint, validSubscription, nextDue, copy, schedule, notify, deliver, queue };
