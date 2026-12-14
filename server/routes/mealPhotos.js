const express = require('express');
const { createHash, randomUUID } = require('node:crypto');
const auth = require('../middleware/auth');
const MealPhoto = require('../models/MealPhoto');
const { event, limit } = require('../security');
const { resourceId } = require('../input');
const { withUserWrite } = require('../transactions');
const r2 = require('../r2');
const cleanup = require('../photoCleanup');

const router = express.Router();
const uploadLimit = limit('photo.upload', { ip: 120, account: 30, seconds: 86400 });
const signingLimit = limit('photo.sign', { ip: 240, account: 60, seconds: 86400 });
const storageLimit = 300;
const json = [express.json({ limit: '2kb', inflate: false }), require('../httpSecurity').validateBody];

function failure(res, error) {
  if (error.status === 401) return res.sendStatus(401);
  if (error.status === 400 || error.status === 410) {
    return res.status(error.status).json({ message: 'Choose a valid image and try again.' });
  }
  if (error.status === 409) return res.status(409).json({ message: 'Your account has reached its photo storage limit.' });
  event('photo.storage_failed');
  return res.status(503).json({ message: 'Photo storage is unavailable. Please try again.' });
}

router.post('/presign', auth, signingLimit, json, async (req, res) => {
  try {
    return res.json(await r2.presign(req.user.userId, req.body || {}));
  } catch (error) { return failure(res, error); }
});

function sendPhotoId(res, photo) {
  return res.status(201).json({ id: photo.public_id || photo._id });
}

router.post('/', auth, uploadLimit, json, async (req, res) => {
  const { key } = req.body || {};
  const userId = req.user.userId;
  let filter;
  try {
    const upload = await r2.readUpload(key, userId, r2.mealKind(key, userId, true));
    filter = { user_id: userId, digest: createHash('sha256').update(upload.bytes).digest('hex') };
    let photo = await MealPhoto.findOne(filter).select('public_id').lean();
    if (!photo) {
      const objectKey = await cleanup.stageCopy(upload);
      photo = await withUserWrite(userId, async session => {
        const existing = await MealPhoto.findOne(filter).select('public_id').session(session).lean();
        if (existing) return existing;
        if (await MealPhoto.countDocuments({ user_id: userId }).session(session) >= storageLimit) {
          throw Object.assign(new Error('Storage limit'), { status: 409 });
        }
        const record = new MealPhoto({ ...filter, public_id: randomUUID(), mime: upload.mime, objectKey });
        await record.save({ session });
        await cleanup.retain(objectKey, session);
        return record;
      });
    }
    await r2.remove(key).catch(() => event('photo.staging_cleanup_pending'));
    return sendPhotoId(res, photo);
  } catch (error) {
    if (filter && error.code === 11000) {
      const existing = await MealPhoto.findOne(filter).select('public_id').lean().catch(() => null);
      if (existing) return sendPhotoId(res, existing);
    }
    return failure(res, error);
  }
});

router.get('/:id', auth, async (req, res) => {
  const photoId = resourceId(req.params.id);
  if (!photoId) return res.sendStatus(404);
  const owner = req.user.userId;
  try {
    const photo = await MealPhoto.findOne({ ...photoId, user_id: owner }).select('objectKey mime +data');
    if (!photo) return res.sendStatus(404);
    res.set('X-Content-Type-Options', 'nosniff');
    if (photo.objectKey) {
      const url = await r2.download(photo.objectKey, owner, r2.mealKind(photo.objectKey, owner));
      return req.query.url === '1' ? res.json({ url }) : res.redirect(302, url);
    }
    if (!photo.data) return res.sendStatus(404);
    return res.type(photo.mime).send(Buffer.from(photo.data));
  } catch (error) { return failure(res, error); }
});

module.exports = router;
