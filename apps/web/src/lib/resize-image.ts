import { IMAGE_TYPES, MAX_IMAGE_BYTES } from '@nextzen/shared';

const MAX_SIDE = 1200;

/**
 * Phone photos are 3–10 MB. Redraws them at most 1200 px wide as JPEG (~150 KB), which also
 * removes hidden data such as the GPS position of the seller's home.
 */
export async function resizeImage(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.fillStyle = '#fff'; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, IMAGE_TYPES[0], 0.85));
  if (!blob || blob.size > MAX_IMAGE_BYTES) throw new Error('too large');
  return blob;
}
