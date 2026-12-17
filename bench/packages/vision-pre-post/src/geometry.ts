import type { Box, Detection } from './types';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Pixel xyxy box -> normalised [x1,y1,x2,y2] in 0..1 (clamped, corners ordered). */
export function normalizeBox(x1: number, y1: number, x2: number, y2: number, width: number, height: number): Box {
  const a = clamp01(Math.min(x1, x2) / width);
  const b = clamp01(Math.min(y1, y2) / height);
  const c = clamp01(Math.max(x1, x2) / width);
  const d = clamp01(Math.max(y1, y2) / height);
  return [a, b, c, d];
}

/** Axis-aligned hull of a list of points in pixels, normalised. */
export function hullBox(points: ReadonlyArray<{ x: number; y: number }>, width: number, height: number): Box {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of points) {
    if (p.x < x1) x1 = p.x;
    if (p.y < y1) y1 = p.y;
    if (p.x > x2) x2 = p.x;
    if (p.y > y2) y2 = p.y;
  }
  return points.length ? normalizeBox(x1, y1, x2, y2, width, height) : [0, 0, 0, 0];
}

export function area(b: Box): number {
  return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
}

/** Intersection over union of two xyxy boxes (any common unit). */
export function iou(a: Box, b: Box): number {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  const union = area(a) + area(b) - inter;
  return union > 0 ? inter / union : 0;
}

export interface NmsOptions {
  iouThreshold: number;
  scoreThreshold?: number;
  /** true = suppress only within the same label (per-class NMS, the YOLO default). */
  perClass?: boolean;
  maxDetections?: number;
}

/**
 * Greedy hard NMS. Used by the raw-output decoders (ONNX / TFLite, phase B); RNE does NMS natively.
 * Returns kept detections sorted by score, descending.
 */
export function nms<D extends Detection>(dets: readonly D[], opts: NmsOptions): D[] {
  const { iouThreshold, scoreThreshold = 0, perClass = true, maxDetections = Infinity } = opts;
  const sorted = dets.filter((d) => d.score >= scoreThreshold).sort((a, b) => b.score - a.score);
  const kept: D[] = [];
  for (const d of sorted) {
    if (kept.length >= maxDetections) break;
    const clash = kept.some((k) => (!perClass || k.label === d.label) && iou(k.box, d.box) > iouThreshold);
    if (!clash) kept.push(d);
  }
  return kept;
}

/** Normalised box -> integer pixel rect [x, y, w, h] inside a width x height image. */
export function toPixelRect(b: Box, width: number, height: number): [number, number, number, number] {
  const x = Math.max(0, Math.floor(b[0] * width));
  const y = Math.max(0, Math.floor(b[1] * height));
  const x2 = Math.min(width, Math.ceil(b[2] * width));
  const y2 = Math.min(height, Math.ceil(b[3] * height));
  return [x, y, Math.max(1, x2 - x), Math.max(1, y2 - y)];
}
