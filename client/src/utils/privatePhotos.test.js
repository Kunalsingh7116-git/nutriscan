import api from './api';
import { uploadPhoto, prepareAvatar, mealBlob } from './privatePhotos';

jest.mock('./api', () => ({ get: jest.fn(), post: jest.fn() }));
const originalFetch = global.fetch;
const url = 'https://private.example.test/signed';
const headers = { 'Content-Type': 'image/jpeg', 'If-None-Match': '*' };

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
  api.post.mockResolvedValue({ data: { key: 'pending/key', url, headers } });
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.clearAllMocks();
});

test('PUTs the optimized blob directly and returns only the key', async () => {
  const blob = new Blob(['image'], { type: 'image/jpeg' });
  expect(await uploadPhoto(blob, 'scans')).toBe('pending/key');
  expect(api.post).toHaveBeenCalledWith('/meal-photos/presign',
    { kind: 'scans', size: 5, type: blob.type }, { signal: undefined });
  expect(global.fetch).toHaveBeenCalledWith(url, expect.objectContaining({
    method: 'PUT', body: blob, headers, credentials: 'omit',
  }));
  global.fetch.mockResolvedValueOnce({ ok: false });
  await expect(uploadPhoto(blob, 'scans')).rejects.toThrow();
});

test('preserves stickers and removal, uploads cropped JPEG previews only on save', async () => {
  expect(await prepareAvatar('food:ramen')).toBe('food:ramen');
  expect(await prepareAvatar(null)).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
  expect(await prepareAvatar('data:image/jpeg;base64,YWJj')).toBe('pending/key');
  expect(api.post.mock.calls[0][1]).toEqual({ kind: 'avatars', size: 3, type: 'image/jpeg' });
});

test('loads both legacy image responses and authenticated R2 links', async () => {
  const image = new Blob(['image'], { type: 'image/jpeg' });
  api.get.mockResolvedValueOnce({ data: image });
  expect(await mealBlob('legacy')).toBe(image);
  expect(global.fetch).not.toHaveBeenCalled();
  api.get.mockResolvedValueOnce({ data: { type: 'application/json', text: async () => JSON.stringify({ url }) } });
  global.fetch.mockResolvedValueOnce({ ok: true, blob: async () => image });
  expect(await mealBlob('saved')).toBe(image);
  expect(global.fetch).toHaveBeenCalledWith(url, expect.objectContaining({ credentials: 'omit' }));
});
