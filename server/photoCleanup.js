const mongoose = require('mongoose');
const r2 = require('./r2');
const MealPhoto = require('./models/MealPhoto');
const User = require('./models/User');
const { event } = require('./security');

// Persist cleanup intent across a serverless timeout or failed R2 deletion.
const Job = mongoose.model('PhotoCleanup', new mongoose.Schema({
  _id: String,
  due: { type: Date, index: true },
}, { versionKey: false }));

async function reserve(key) {
  await Job.create({ _id: key, due: new Date(Date.now() + 60 * 60 * 1000) });
}

async function retain(key, session) {
  const result = await Job.deleteOne({ _id: key }, { session });
  if (!result.deletedCount) throw new Error('Photo reservation unavailable');
}

async function enqueue(keys, session) {
  if (keys.length) await Job.insertMany(keys.map(_id => ({ _id, due: new Date() })), { session });
}

async function drain(keys) {
  try {
    const filter = { due: { $lte: new Date() } };
    if (keys) {
      if (!keys.length) return;
      filter._id = { $in: keys };
    }
    const jobs = await Job.find(filter).select('_id').lean();
    for (let i = 0; i < jobs.length; i += 8) {
      await Promise.all(jobs.slice(i, i + 8).map(async ({ _id }) => {
        // A standalone development database can stop between linking and retaining.
        // Check delayed jobs before removing an object that may still be referenced.
        if (!keys) {
          const linked = _id.includes('/avatars/')
            ? await User.exists({ avatarKey: _id })
            : await MealPhoto.exists({ objectKey: _id });
          if (linked) {
            await Job.deleteOne({ _id });
            return;
          }
        }
        await r2.remove(_id);
        await Job.deleteOne({ _id });
      }));
    }
    return true;
  } catch {
    event('photo.cleanup_pending');
    return false;
  }
}

async function stageCopy(upload) {
  const key = r2.destination(upload.owner, upload.kind, upload.mime);
  await reserve(key);
  await r2.promote(upload, key);
  return key;
}

module.exports = { reserve, retain, enqueue, drain, stageCopy };
