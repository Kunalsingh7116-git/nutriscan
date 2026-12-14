export const acceptedPhotos = 'image/*,.heic,.heif,.webp,.avif,.png,.jpg,.jpeg';
// /meal-scan accepts 3 MiB of JSON, including base64 expansion and the data URI.
const maxBytes = 2_200_000;
const optimized = new WeakSet();

export async function openPhoto(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decode(file) {
  // Browsers apply EXIF orientation during decode. Never rotate those pixels twice.
  try {
    return await openPhoto(file);
  } catch (error) {
    // Some pickers report an empty type or application/octet-stream.
    const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const brands = String.fromCharCode(...header);
    if (!/\.(heic|heif|avif)$/i.test(file.name || '') &&
        !/^image\/(heic|heif|avif)/i.test(file.type) &&
        !(brands.slice(4, 8) === 'ftyp' && /heic|heix|hevc|hevx|mif1|msf1|avif|avis/.test(brands))) throw error;
    // libheif applies container rotation/mirroring. Encode only once, after resizing.
    const { heicTo } = await import('heic-to/csp');
    return heicTo({ blob: file, type: 'bitmap' });
  }
}

function jpeg(canvas, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.type === 'image/jpeg' && blob.size) resolve(blob);
    else reject(new Error('JPEG encoding failed'));
  }, 'image/jpeg', quality));
}

export async function optimizePhoto(file) {
  // The camera sheet may already have optimized the image for review.
  if (optimized.has(file)) return file;
  const source = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    if (!width || !height) throw new Error('Invalid dimensions');
    for (let edge = Math.min(1600, Math.max(width, height)); edge > 0; edge = Math.floor(edge * .8)) {
      const scale = edge / Math.max(width, height);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      for (const quality of [.85, .8, .75, .7, .65]) {
        const blob = await jpeg(canvas, quality);
        if (blob.size < maxBytes) {
          optimized.add(blob);
          return blob;
        }
      }
    }
    throw new Error('Photo encoding failed');
  } finally {
    source.close?.();
    canvas.width = canvas.height = 0;
  }
}

export function asDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
