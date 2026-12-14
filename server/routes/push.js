const router = require('express').Router();
const { randomUUID } = require('node:crypto');
const auth = require('../middleware/auth');
const { limit, hash } = require('../security');
const { withUserWrite } = require('../transactions');
const User = require('../models/User');
const Device = require('../models/PushDevice');
const push = require('../reminders');

router.use(auth, limit('push.preferences', { account: 30, ip: 90, seconds: 60 }));

router.get('/key', async (req, res) => {
  try {
    const { publicKey } = await push.credentials();
    res.json({ publicKey });
  } catch { res.sendStatus(503); }
});

function identify(req, res, next) {
  const endpoint = req.body?.endpoint;
  if (!push.validEndpoint(endpoint)) return res.sendStatus(400);
  req.device = { _id: hash('push:' + endpoint), user_id: req.user.userId };
  next();
}

router.post('/status', identify, async (req, res) => {
  try {
    const device = await Device.findOne({ ...req.device, sessionVersion: req.user.sessionVersion }).select('time zone -_id').lean();
    res.json(device ? { enabled: true, zone: device.zone, legacy: Boolean(device.time) } : { enabled: false });
  } catch { res.sendStatus(503); }
});

router.put('/', limit('push.save', { account: 10, seconds: 60 }), identify, async (req, res) => {
  const { zone, endpoint, keys } = req.body;
  if (!push.validSubscription({ endpoint, keys })) return res.sendStatus(400);
  let due;
  try { due = push.nextDue(zone); } catch { return res.sendStatus(400); }
  const { userId, sessionId, sessionVersion } = req.user;
  const ticket = randomUUID();
  try {
    // If scheduling fails, leave the previous working schedule intact.
    await push.schedule(ticket, due);
    await withUserWrite(userId, async session => {
      await Device.updateOne(req.device, { $set: {
        sessionId, sessionVersion, ticket, zone, due, endpoint,
        keys: { auth: keys.auth, p256dh: keys.p256dh },
      }, $unset: { time: 1, lastDate: 1 } }, { session, upsert: true });
      await User.updateOne({ user_id: userId }, { $unset: { mealReminder: 1 } }, { session });
    });
    return res.json({ enabled: true, zone, due });
  } catch (err) {
    return res.sendStatus(err.code === 11000 ? 409 : 503);
  }
});

router.delete('/', identify, async (req, res) => {
  try {
    await Device.deleteOne(req.device);
    res.sendStatus(204);
  } catch { res.sendStatus(503); }
});

router.post('/test', limit('push.test', { account: 3, ip: 10, seconds: 60 }), identify, async (req, res) => {
  try {
    const device = await Device.findOne({ ...req.device, sessionVersion: req.user.sessionVersion }).lean();
    if (!device) return res.sendStatus(404);
    await push.notify(device, 'Chai ready? ☕ Your NutriScan reminders are working!', 'meal-test');
    return res.sendStatus(204);
  } catch { return res.sendStatus(503); }
});

module.exports = router;
