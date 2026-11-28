import { describe, expect, it, vi } from 'vitest';
import { MAX_UPLOAD_BYTES, resizeImage } from './image.js';

describe('resizeImage', () => {
  const file = (type = 'image/jpeg', size = 1000) => ({ type, size });

  it('rejects unsupported or oversized files', async () => {
    await expect(resizeImage(file('image/gif'))).rejects.toThrow(/PNG, JPEG or WebP/);
    await expect(resizeImage(null)).rejects.toThrow(/PNG, JPEG or WebP/);
    await expect(resizeImage(file('image/png', MAX_UPLOAD_BYTES + 1))).rejects.toThrow(/5 MB/);
  });

  it('centre-crops to a square JPEG via canvas (stripping metadata)', async () => {
    const drawImage = vi.fn();
    const canvas = { getContext: () => ({ drawImage }), toDataURL: vi.fn(() => 'data:image/jpeg;base64,AAA') };
    const doc = { createElement: vi.fn(() => canvas) };
    const close = vi.fn();
    const createBitmap = vi.fn(async () => ({ width: 1000, height: 500, close }));

    const result = await resizeImage(file(), { size: 100, createBitmap, doc });

    expect(result).toBe('data:image/jpeg;base64,AAA');
    expect(canvas.width).toBe(100);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), -50, 0, 200, 100);
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.85);
    expect(close).toHaveBeenCalled();
  });
});
