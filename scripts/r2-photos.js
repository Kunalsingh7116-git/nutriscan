// Usage: node scripts/r2-photos.js [--apply | --cleanup]
const mongoose = require('mongoose');
const { PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { createHash } = require('node:crypto');
const { inspectPhoto } = require('../server/imageInput');
const r2 = require('../server/r2');
const cleanup = require('../server/photoCleanup');
const { withUserWrite } = require('../server/transactions');
const MealPhoto = require('../server/models/MealPhoto');
const User = require('../server/models/User');

async function migrate(record, avatar, apply) {
  const bytes = avatar ? Buffer.from(record.avatar.split(',')[1], 'base64') : Buffer.from(record.data);
  const mime = inspectPhoto(bytes);
  if (!mime || (avatar ? mime !== 'image/jpeg' : createHash('sha256').update(bytes).digest('hex') !== record.digest)) {
    return 'invalid';
  }
  if (!apply) return 'eligible';
  const { client, Bucket } = r2.config();
  const Key = r2.destination(record.user_id, avatar ? 'avatars' : 'scans', mime);
  await cleanup.reserve(Key);
  await client.send(new PutObjectCommand({
    Bucket, Key, Body: bytes, ContentType: mime, CacheControl: 'private, no-store', IfNoneMatch: '*',
  }));
  const result = await client.send(new GetObjectCommand({ Bucket, Key }));
  if (!bytes.equals(Buffer.from(await result.Body.transformToByteArray()))) throw new Error('Read-back failed');

  return withUserWrite(record.user_id, async session => {
    const match = { _id: record._id, user_id: record.user_id };
    const options = { session, timestamps: false };
    const change = avatar
      ? await User.updateOne({ ...match, avatar: record.avatar, avatarKey: null, deletingAt: null },
        { $set: { avatarKey: Key }, $unset: { avatar: 1 } }, options)
      : await MealPhoto.updateOne({ ...match, digest: record.digest, data: { $exists: true }, objectKey: null },
        { $set: { objectKey: Key }, $unset: { data: 1 } }, options);
    if (!change.matchedCount) return 'changed';
    await cleanup.retain(Key, session);
    return 'migrated';
  });
}

async function run(mode) {
  if (mode === '--cleanup') {
    if (!await cleanup.drain()) throw new Error('Retry cleanup');
    return;
  }
  if (mode && mode !== '--apply') throw new Error('Invalid mode');
  if (mode) r2.config();
  const counts = { eligible: 0, migrated: 0, changed: 0, invalid: 0, failed: 0 };
  for (const avatar of [false, true]) {
    const query = avatar
      ? User.find({ avatar: /^data:image\/jpeg;base64,/, avatarKey: null, deletingAt: null }).select('user_id avatar')
      : MealPhoto.find({ data: { $type: 'binData' }, objectKey: null }).select('user_id digest +data');
    for await (const record of query.cursor({ batchSize: 2 })) {
      try { counts[await migrate(record, avatar, mode === '--apply')]++; }
      catch { counts.failed++; }
    }
  }
  console.log(mode ? 'Migration' : 'Dry run', counts);
  if (counts.failed || counts.invalid) process.exitCode = 1;
}

if (require.main === module) {
  require('dotenv').config();
  mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false })
    .then(() => run(process.argv[2]))
    .catch(() => { console.error('Photo maintenance failed. Check configuration and connectivity.'); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}

module.exports = { migrate };
