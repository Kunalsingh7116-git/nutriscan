const { randomUUID } = require('node:crypto');
const { S3Client, PutObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { imageSize } = require('image-size');
const { inspectPhoto } = require('./imageInput');

const limits = { scans: 2_200_000, labels: 2_200_000, avatars: 36_000 };
const types = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const invalid = () => Object.assign(new Error('Invalid upload'), { status: 400 });

let storage;
function config() {
  if (storage) return storage;
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET_NAME: Bucket } = process.env;
  if (!/^[a-f0-9]{32}$/i.test(account || '') || !accessKeyId || !secretAccessKey || !Bucket) {
    throw Object.assign(new Error('R2 configuration missing'), { status: 503 });
  }
  const client = new S3Client({
    region: 'auto', endpoint: 'https://' + account + '.r2.cloudflarestorage.com',
    credentials: { accessKeyId, secretAccessKey }, requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED', maxAttempts: 2,
  });
  storage = { client, Bucket };
  return storage;
}

function prefix(owner, kind, pending) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(owner) || !Object.hasOwn(limits, kind)) throw invalid();
  return (pending ? 'pending/' : 'users/') + owner + '/' + kind + '/';
}

function owns(key, owner, kind, pending = false) {
  const start = prefix(owner, kind, pending);
  return typeof key === 'string' && key.startsWith(start)
    && /^[0-9a-f-]{36}\.(jpg|png|webp|heic|heif)$/.test(key.slice(start.length));
}

function mealKind(key, owner, pending) {
  return ['scans', 'labels'].find(kind => owns(key, owner, kind, pending));
}

async function presign(owner, { kind, size, type }) {
  if (typeof kind !== 'string' || !Object.hasOwn(limits, kind) || !Number.isSafeInteger(size)
      || size < 24 || size > limits[kind] || typeof type !== 'string' || !Object.hasOwn(types, type)
      || (kind === 'avatars' && type !== 'image/jpeg')) throw invalid();
  const key = prefix(owner, kind, true) + randomUUID() + '.' + types[type];
  const { client, Bucket } = config();
  const url = await getSignedUrl(client, new PutObjectCommand({
    Bucket, Key: key, ContentType: type, ContentLength: size, IfNoneMatch: '*',
  }), { expiresIn: 300, signableHeaders: new Set(['content-type', 'content-length', 'if-none-match']) });
  return { key, url, headers: { 'Content-Type': type, 'If-None-Match': '*' } };
}

async function readUpload(key, owner, kind) {
  if (!kind || !owns(key, owner, kind, true)) throw invalid();
  const { client, Bucket } = config();
  let result;
  try {
    result = await client.send(new GetObjectCommand({ Bucket, Key: key }));
  } catch (error) {
    if (error.name === 'NoSuchKey') throw Object.assign(invalid(), { status: 410 });
    throw error;
  }
  const { Body, ContentLength, ContentType, ETag } = result;
  if (!ETag || !Number.isSafeInteger(ContentLength) || ContentLength < 24 || ContentLength > limits[kind]) {
    Body?.destroy?.();
    throw invalid();
  }
  const bytes = Buffer.from(await Body.transformToByteArray());
  const mime = inspectPhoto(bytes);
  if (bytes.length !== ContentLength || !mime || mime !== ContentType || !key.endsWith('.' + types[mime])) throw invalid();
  if (kind === 'avatars') {
    const { width, height } = imageSize(bytes);
    if (mime !== 'image/jpeg' || width !== 192 || height !== 192) throw invalid();
  }
  return { key, bytes, mime, ETag, owner, kind };
}

function destination(owner, kind, mime) {
  const ext = types[mime] || ({ 'image/heic': 'heic', 'image/heif': 'heif' })[mime];
  if (!ext) throw invalid();
  return prefix(owner, kind, false) + randomUUID() + '.' + ext;
}

// A browser PUT can only address staging. Copy exactly the version we inspected.
async function promote(upload, Key) {
  const { client, Bucket } = config();
  await client.send(new CopyObjectCommand({
    Bucket, Key, CopySource: Bucket + '/' + upload.key, CopySourceIfMatch: upload.ETag,
    MetadataDirective: 'REPLACE', ContentType: upload.mime, CacheControl: 'private, no-store',
  }));
}

async function download(key, owner, kind) {
  if (!kind || !owns(key, owner, kind)) throw invalid();
  const { client, Bucket } = config();
  return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: 300 });
}

async function remove(Key) {
  const { client, Bucket } = config();
  await client.send(new DeleteObjectCommand({ Bucket, Key }));
}

module.exports = { config, owns, mealKind, presign, readUpload, destination, promote, download, remove };
