import { toPixelRect } from './geometry';
import type { Box } from './types';

/** Interleaved 8-bit HWC pixels (structurally compatible with RNE's `cv.ImageBuffer`). */
export interface PixelBuffer {
  data: Uint8Array;
  width: number;
  height: number;
  format: 'rgb' | 'rgba' | 'bgr' | 'bgra' | 'gray';
  layout: 'hwc';
}

const CHANNELS = { rgb: 3, bgr: 3, rgba: 4, bgra: 4, gray: 1 } as const;

/**
 * Copies a region of interest (normalised box) out of an HWC buffer. Harness-side preprocessing for
 * models that expect a crop (Face Mesh takes one face, BlazeFace short-range expects a close face).
 */
export function cropImage<T extends PixelBuffer>(img: T, roi: Box): T {
  const c = CHANNELS[img.format];
  const [x, y, w, h] = toPixelRect(roi, img.width, img.height);
  const out = new Uint8Array(w * h * c);
  for (let row = 0; row < h; row++) {
    const src = ((y + row) * img.width + x) * c;
    out.set(img.data.subarray(src, src + w * c), row * w * c);
  }
  return { ...img, data: out, width: w, height: h };
}

/** Maps a normalised box inside `roi` back to the coordinates of the full image. */
export function uncropBox(b: Box, roi: Box): Box {
  const w = roi[2] - roi[0];
  const h = roi[3] - roi[1];
  return [roi[0] + b[0] * w, roi[1] + b[1] * h, roi[0] + b[2] * w, roi[1] + b[3] * h];
}
