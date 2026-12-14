# Private photos in NutriScan

## Configure before deployment

1. Create a private R2 bucket. Keep the public development URL (r2.dev) disabled and leave public custom domains disconnected. Give a Cloudflare R2 API token **Object Read & Write** access to this bucket only.
2. Add the four values below to the server's root `.env` and the appropriate Vercel environment. Use the S3 credentials generated for the token. Keep them out of `client/`, `REACT_APP_*`, logs and source control. Use separate buckets for tests and production.
3. In the bucket settings, configure CORS for the exact app origins. The production example below assumes the current NutriScan domain. For a test bucket, replace the origin with the preview's exact origin or `http://localhost:3000`.
4. In **Object lifecycle rules**, expire objects with prefix `pending/` after one day. Leave `users/` untouched. This removes abandoned scans, interrupted uploads and temporary objects that could not be deleted immediately.
5. Run `node scripts/r2-photos.js --cleanup` hourly from a trusted scheduled job with the same database and bucket credentials. Deletion runs immediately after a committed profile change or account deletion. The command retries failed deletions and removes abandoned permanent copies after an hour. Monitor nonzero exits and the `photo.cleanup_pending` event.
6. Deploy the server and client together. Verify with a test account before production. New uploads fail closed if configuration is missing. Existing MongoDB photos, stickers and the example scan remain available.

### Server environment

```dotenv
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
```

The SDK uses region `auto` and endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`. The app's existing MongoDB, JWT and vision provider settings still apply.

### Bucket CORS

```json
[
  {
    "AllowedOrigins": ["https://nutriscan-six-theta.vercel.app"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type", "If-None-Match", "Content-Length"],
    "MaxAgeSeconds": 3600
  }
]
```

Use [Cloudflare's presigned URL guide](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [CORS settings](https://developers.cloudflare.com/r2/buckets/cors/) and [lifecycle settings](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) for dashboard details. A signed URL grants its holder temporary access. Avoid logging query strings.

## Request flow

- The existing camera and picker convert images to a JPEG under 2.2 MB. The profile editor crops its preview to 192 × 192. A preview stays on-device until the user requests analysis or saves the avatar.
- Authenticated `POST /api/meal-photos/presign` accepts `{kind, size, type}`. Kinds are `scans`, `labels` and `avatars`. NutriScan has one scan picker and no separate label screen. Label photos selected there use the same scan flow. A dedicated label client can use `labels` with the same API.
- The browser sends the blob to the five-minute PUT URL using the returned headers. The browser supplies Content-Length. The signature binds the type, length, object and If-None-Match. Session cookies stay on the app origin. The content security policy allows HTTPS connections and images on R2 S3 endpoints. For a fixed deployment you can narrow the two R2 rules in `vercel.json` to the exact bucket hostname.
- `POST /api/meal-scan` accepts `{key}`, checks the owner and file content, then sends the image to the configured AI provider in memory. The AI provider never receives bucket credentials or a signed URL.
- `POST /api/meal-photos` accepts the same key on save. The server validates the image, checks the digest, and uses an ETag-conditional R2 copy to a new private key. MongoDB stores the key and metadata. The existing photo ID still links meals and Food Library entries. `PUT /api/users/me` accepts a staged avatar key in `avatar`, a built-in avatar name, or null.
- `GET /api/meal-photos/:id?url=1` returns a five-minute GET URL or the legacy image bytes. The original binary endpoint redirects for R2 images. `GET /api/users/me/avatar` signs the current account's saved avatar. The app obtains links on demand and never persists them.

## Existing data

No bulk write is needed for compatibility. This repository used MongoDB buffers and JPEG data URIs. No disk-backed image model or Multer route was found. The optional backfill preserves IDs and only replaces verified image data. Back up MongoDB first. Test with a disposable replica set and bucket, then run from the repository root.

```sh
node scripts/r2-photos.js
node scripts/r2-photos.js --apply
node scripts/r2-photos.js
```

The first command only checks eligibility. Apply uploads one image at a time, verifies byte-for-byte read-back and conditionally replaces the old field. Invalid, failed and concurrently changed records are counted separately. Investigate invalid records before retrying. The final dry run should show zero eligible records. Keep the R2-aware reader deployed once new records exist. Reverting to a pre-R2 build would hide those images.

## Verify

Run `npm ci`, `npm ci --prefix client`, `node --test server/*.test.js`, `npm --prefix client test -- --watchAll=false --runInBand` and `npm run build:vercel`. Set `NUTRISCAN_AUDIT_MONGO_PORT` to a disposable local replica set port to enable the database integration test. Storage tests use simulated R2 operations and the real SDK signer.

On the configured test deployment, upload a meal, confirm one PUT, save to the Food Library, reopen history, and change the avatar. Check that the records hold object keys without bytes or query strings. Confirm that another account cannot request those links, an unsigned object request fails, and account deletion removes the saved objects.

## File-by-file changes

| File | Change |
| --- | --- |
| `package.json` | Pin the AWS SDK v3 S3 client and presigner. |
| `package-lock.json` | Lock their dependency tree for npm ci. |
| `.env.example` | Add four server-only R2 settings. |
| `server/r2.js` | Configure the private client, issue signed links, validate owner, size, format and dimensions, and copy verified objects. |
| `server/photoCleanup.js` | Track pending deletions and uncommitted copies in MongoDB. |
| `server/models/MealPhoto.js` | Add objectKey and retain legacy data for explicit reads. |
| `server/models/User.js` | Add avatarKey alongside built-in and legacy avatar values. |
| `server/userProfile.js` | Return the current key, sticker, old preview or null. |
| `server/routes/mealPhotos.js` | Sign uploads, commit validated keys, deduplicate and authorize reads. |
| `server/routes/mealScan.js` | Analyze the staged object by key. |
| `server/routes/users.js` | Validate avatar updates, sign avatar reads and queue deletions after replacement or account removal. |
| `scripts/r2-photos.js` | Offer dry-run, verified backfill and cleanup modes. |
| `client/src/utils/privatePhotos.js` | Upload directly, convert cropped previews, resolve signed and legacy images. |
| `client/src/utils/photo.js` | Update the comment explaining the existing compression limit. |
| `client/src/pages/PhotoLog.js` | Reuse one upload for analysis and save, recover expired staging keys. |
| `client/src/pages/Profile.js` | Upload edited photos on immediate save. |
| `client/src/pages/EditProfile.js` | Upload edited photos on form submission. |
| `client/src/components/ProfileIdentity.js` | Resolve private avatars on demand with a retry and fallback. |
| `client/src/components/StoredMealPhoto.js` | Load signed photos and old binary responses in the existing lazy renderer. |
| `server/test/fakeR2.js` | Simulate storage calls in tests. |
| `server/r2.test.js` | Check real signatures, format validation and owner restrictions. |
| `server/mealScan.test.js` | Test provider behavior with staged keys. |
| `server/security.test.js` | Cover guest access, isolation, migration, replacement, deduplication and rollback. |
| `client/src/utils/privatePhotos.test.js` | Cover direct PUT, avatar choices and both retrieval paths. |
| `scripts/check-profile.cjs` | Exercise avatar upload and retrieval with a simulated private origin. |
| `vercel.json` | Permit R2 HTTPS requests and avatar images in the content security policy. |
| `client/public/privacy.html` | Explain private storage, temporary links and retention. |
| `README.md` | Update setup and architecture. |
| `docs/development.md` | Update deployment and troubleshooting. |
| `docs/r2-photos.md` | Document configuration, migration, verification and this file map. |
