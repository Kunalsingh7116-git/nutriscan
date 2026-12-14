import { acceptedPhotos, optimizePhoto } from './photo';

test('no input byte gate, preserve portrait shape, reduce quality then dimensions, reuse JPEG', async () => {
  const originalImage = window.Image;
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = jest.fn(() => 'blob:photo');
  URL.revokeObjectURL = jest.fn();
  window.Image = class {
    naturalWidth = 3000;
    naturalHeight = 4000;
    decode() { return Promise.resolve(); }
  };
  const drawImage = jest.fn();
  const ctx = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, fillRect: jest.fn() });
  const attempts = [];
  const encode = jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (done, type, quality) {
    attempts.push([this.width, this.height, quality]);
    done({ type, size: attempts.length <= 5 ? 2_200_000 : 1_900_000 });
  });
  try {
    const result = await optimizePhoto({ size: 35_000_000, type: '', name: 'meal.heif' });
    expect(acceptedPhotos).toContain('image/*,.heic,.heif,.webp,.avif,.png,.jpg,.jpeg');
    expect(attempts).toEqual([
      [1200, 1600, .85], [1200, 1600, .8], [1200, 1600, .75], [1200, 1600, .7],
      [1200, 1600, .65], [960, 1280, .85],
    ]);
    expect(result.type).toBe('image/jpeg');
    expect(result.size).toBeLessThan(2_200_000);
    expect(await optimizePhoto(result)).toBe(result);
    expect(encode).toHaveBeenCalledTimes(6);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
  } finally {
    window.Image = originalImage;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    ctx.mockRestore();
    encode.mockRestore();
  }
});
