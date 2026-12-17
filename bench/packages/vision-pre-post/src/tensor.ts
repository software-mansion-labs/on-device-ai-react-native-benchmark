import type { PixelBuffer } from './image';

/**
 * Image -> model input tensor (float32, NCHW, RGB), in plain TypeScript so every runtime (onnxruntime-react-native,
 * fast-tflite, ...) gets the same pixels. Bilinear sampling with half-pixel centres (like OpenCV INTER_LINEAR /
 * PIL BILINEAR without antialiasing), so a downscale by more than 2x is a little sharper than PIL's.
 */

export type ResizeMode = 'letterbox' | 'stretch';

export interface TensorPrepOptions {
  width: number;
  height: number;
  mode: ResizeMode;
  /** Letterbox border value in 0..255 (Ultralytics uses 114). */
  padValue?: number;
  /** Multiplied with the 0..255 value before mean/std (default 1/255). */
  scale?: number;
  /** Per-channel mean and std in the scaled range (ImageNet: [0.485,0.456,0.406] / [0.229,0.224,0.225]). */
  mean?: readonly [number, number, number];
  std?: readonly [number, number, number];
  /** 'nchw' (default, ONNX) or 'nhwc' (TFLite). */
  layout?: 'nchw' | 'nhwc';
}

/** How a source pixel maps into the tensor: tensor = source * scale + pad (per axis). */
export interface TensorTransform {
  srcWidth: number;
  srcHeight: number;
  dstWidth: number;
  dstHeight: number;
  scaleX: number;
  scaleY: number;
  padX: number;
  padY: number;
}

export interface PreparedTensor {
  data: Float32Array;
  dims: [number, number, number, number];
  transform: TensorTransform;
}

const CH = { rgb: 3, bgr: 3, rgba: 4, bgra: 4, gray: 1 } as const;

export const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
export const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

/** Geometry of a letterbox or stretch resize, without touching pixels. */
export function resizeTransform(srcWidth: number, srcHeight: number, dstWidth: number, dstHeight: number, mode: ResizeMode): TensorTransform {
  if (mode === 'stretch') {
    return { srcWidth, srcHeight, dstWidth, dstHeight, scaleX: dstWidth / srcWidth, scaleY: dstHeight / srcHeight, padX: 0, padY: 0 };
  }
  const s = Math.min(dstWidth / srcWidth, dstHeight / srcHeight);
  const nw = Math.round(srcWidth * s);
  const nh = Math.round(srcHeight * s);
  return { srcWidth, srcHeight, dstWidth, dstHeight, scaleX: s, scaleY: s, padX: Math.floor((dstWidth - nw) / 2), padY: Math.floor((dstHeight - nh) / 2) };
}

export function imageToTensor(img: PixelBuffer, opts: TensorPrepOptions): PreparedTensor {
  const { width: W, height: H, mode, padValue = 114, scale = 1 / 255, layout = 'nchw' } = opts;
  const mean = opts.mean ?? [0, 0, 0];
  const std = opts.std ?? [1, 1, 1];
  const t = resizeTransform(img.width, img.height, W, H, mode);
  const c = CH[img.format];
  const bgr = img.format === 'bgr' || img.format === 'bgra';
  const ri = c === 1 ? 0 : bgr ? 2 : 0;
  const gi = c === 1 ? 0 : 1;
  const bi = c === 1 ? 0 : bgr ? 0 : 2;
  // Per-channel affine: out = v * mul + add, with v in 0..255.
  const mul = [scale / std[0], scale / std[1], scale / std[2]];
  const add = [-mean[0] / std[0], -mean[1] / std[1], -mean[2] / std[2]];
  const padOut = [padValue * mul[0] + add[0], padValue * mul[1] + add[1], padValue * mul[2] + add[2]];
  const data = new Float32Array(3 * W * H);
  const plane = W * H;
  const nw = Math.round(img.width * t.scaleX);
  const nh = Math.round(img.height * t.scaleY);
  const sw = img.width, sh = img.height, src = img.data;
  // Precompute horizontal sample positions.
  const x0s = new Int32Array(W), x1s = new Int32Array(W), fxs = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const sx = Math.min(Math.max((x - t.padX + 0.5) / t.scaleX - 0.5, 0), sw - 1);
    const x0 = Math.floor(sx);
    x0s[x] = x0 * c; x1s[x] = Math.min(x0 + 1, sw - 1) * c; fxs[x] = sx - x0;
  }
  for (let y = 0; y < H; y++) {
    const inY = y >= t.padY && y < t.padY + nh;
    const sy = Math.min(Math.max((y - t.padY + 0.5) / t.scaleY - 0.5, 0), sh - 1);
    const y0 = Math.floor(sy);
    const fy = sy - y0;
    const r0 = y0 * sw * c, r1 = Math.min(y0 + 1, sh - 1) * sw * c;
    for (let x = 0; x < W; x++) {
      const o = y * W + x;
      let v0: number, v1: number, v2: number;
      if (!inY || x < t.padX || x >= t.padX + nw) {
        v0 = padOut[0]; v1 = padOut[1]; v2 = padOut[2];
      } else {
        const a = r0 + x0s[x], b = r0 + x1s[x], cc = r1 + x0s[x], d = r1 + x1s[x], fx = fxs[x];
        const w00 = (1 - fx) * (1 - fy), w01 = fx * (1 - fy), w10 = (1 - fx) * fy, w11 = fx * fy;
        v0 = (src[a + ri] * w00 + src[b + ri] * w01 + src[cc + ri] * w10 + src[d + ri] * w11) * mul[0] + add[0];
        v1 = (src[a + gi] * w00 + src[b + gi] * w01 + src[cc + gi] * w10 + src[d + gi] * w11) * mul[1] + add[1];
        v2 = (src[a + bi] * w00 + src[b + bi] * w01 + src[cc + bi] * w10 + src[d + bi] * w11) * mul[2] + add[2];
      }
      if (layout === 'nchw') {
        data[o] = v0; data[plane + o] = v1; data[2 * plane + o] = v2;
      } else {
        data[o * 3] = v0; data[o * 3 + 1] = v1; data[o * 3 + 2] = v2;
      }
    }
  }
  const dims: [number, number, number, number] = layout === 'nchw' ? [1, 3, H, W] : [1, H, W, 3];
  return { data, dims, transform: t };
}
