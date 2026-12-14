const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const r2 = require('./r2');

test('R2 signs one owner-scoped object and validates it before promotion', async t => {
  const objects = require('./test/fakeR2')(t);
  const bytes = readFileSync(path.join(__dirname, '../client/src/assets/meal-bowl.webp'));
  const type = 'image/webp';
  const input = { kind: 'scans', size: bytes.length, type };
  for (const change of [{ kind: '../other' }, { type: 'image/svg+xml' }, { size: 2_200_001 },
    { size: -1 }, { kind: 'avatars' }]) {
    await assert.rejects(r2.presign('alice', { ...input, ...change }), { status: 400 });
  }
  const { key, url, headers } = await r2.presign('alice', input);
  const put = new URL(url);
  assert.equal(put.hostname, 'private-test.' + 'a'.repeat(32) + '.r2.cloudflarestorage.com');
  assert.equal(put.pathname, '/' + key);
  assert.match(key, /^pending\/alice\/scans\//);
  assert.equal(put.searchParams.get('X-Amz-Expires'), '300');
  assert.equal(put.searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host;if-none-match');
  assert.deepEqual(headers, { 'If-None-Match': '*', 'Content-Type': type });
  await assert.rejects(r2.readUpload(key, 'bob', 'scans'), { status: 400 });
  await assert.rejects(r2.readUpload(key, 'alice', 'labels'), { status: 400 });
  await assert.rejects(r2.readUpload(key, 'alice', 'scans'), { status: 410 });
  objects.set(key, { bytes: Buffer.alloc(128), type });
  await assert.rejects(r2.readUpload(key, 'alice', 'scans'), { status: 400 });
  objects.set(key, { bytes, type });
  const upload = await r2.readUpload(key, 'alice', 'scans');
  const saved = r2.destination('alice', 'scans', upload.mime);
  await r2.promote(upload, saved);
  assert.deepEqual(objects.get(saved).bytes, bytes);
  await assert.rejects(r2.download(key, 'alice', 'scans'), { status: 400 });
  await assert.rejects(r2.download(saved, 'bob', 'scans'), { status: 400 });
  const get = new URL(await r2.download(saved, 'alice', 'scans'));
  assert.equal(get.pathname, '/' + saved);
  assert.equal(get.searchParams.get('X-Amz-Expires'), '300');
  assert.ok(get.searchParams.get('X-Amz-Signature'));
});
