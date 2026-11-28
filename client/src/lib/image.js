export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED = /^image\/(png|jpeg|webp)$/;

/**
 * Centre-crops and resizes an image to a small square JPEG in the browser.
 * Re-encoding through a canvas also strips EXIF metadata (including GPS
 * coordinates phones embed in photos) before anything is uploaded.
 */
export async function resizeImage(
  file,
  { size = 256, quality = 0.85, createBitmap = globalThis.createImageBitmap, doc = globalThis.document } = {},
) {
  if (!file || !ACCEPTED.test(file.type)) throw new Error('Please choose a PNG, JPEG or WebP image.');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Please choose an image smaller than 5 MB.');

  const bitmap = await createBitmap(file);
  const scale = Math.max(size / bitmap.width, size / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;

  const canvas = doc.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.getContext('2d').drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);
  bitmap.close?.();

  return canvas.toDataURL('image/jpeg', quality);
}
