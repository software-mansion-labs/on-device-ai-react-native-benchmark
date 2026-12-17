import { nms, normalizeBox } from './geometry';
import { labelOf } from './labels';
import type { TensorTransform } from './tensor';
import type { Box, Detection } from './types';

/**
 * Raw detector heads -> tool-neutral `Detection[]` (boxes normalised to the source image, sorted by score).
 * Pure functions over flat Float32Arrays, so ONNX Runtime, TFLite and MediaPipe adapters share them.
 */

export const sigmoid = (v: number) => 1 / (1 + Math.exp(-v));

/** Softmax of one row (numerically stable), returned as a new array. */
export function softmax(row: ArrayLike<number>): Float32Array {
  let max = -Infinity;
  for (let i = 0; i < row.length; i++) if (row[i] > max) max = row[i];
  const out = new Float32Array(row.length);
  let sum = 0;
  for (let i = 0; i < row.length; i++) { out[i] = Math.exp(row[i] - max); sum += out[i]; }
  for (let i = 0; i < row.length; i++) out[i] /= sum;
  return out;
}

/** [cx, cy, w, h] -> [x1, y1, x2, y2] in the same unit. */
export function cxcywhToXyxy(cx: number, cy: number, w: number, h: number): Box {
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
}

/** A box in tensor pixels (after letterbox / stretch) -> normalised box of the source image. */
export function tensorBoxToSource(x1: number, y1: number, x2: number, y2: number, t: TensorTransform): Box {
  return normalizeBox(
    (x1 - t.padX) / t.scaleX, (y1 - t.padY) / t.scaleY,
    (x2 - t.padX) / t.scaleX, (y2 - t.padY) / t.scaleY,
    t.srcWidth, t.srcHeight,
  );
}

export interface PostprocessOptions {
  scoreThreshold: number;
  /**
   * B5: the box values are normalised to the tensor (0..1, e.g. YOLO26 exported to LiteRT) instead of tensor pixels
   * (ONNX); they are multiplied by the tensor width / height before the letterbox is undone. Only decodeYoloEnd2End.
   */
  normalizedBoxes?: boolean;
  /** Optional NMS after decoding (per class); omitted = none (both heads below are NMS-free by design). */
  nmsIouThreshold?: number | null;
  maxDetections?: number;
}

function finish(dets: Detection[], opts: PostprocessOptions): Detection[] {
  const sorted = dets.sort((a, b) => b.score - a.score);
  const kept = opts.nmsIouThreshold != null ? nms(sorted, { iouThreshold: opts.nmsIouThreshold, perClass: true }) : sorted;
  return kept.slice(0, opts.maxDetections ?? kept.length);
}

/**
 * Ultralytics end-to-end (NMS-free) detection head, as exported for YOLO26 (`end2end: True` in the ONNX metadata):
 * output `[1, N, 6]` rows of `[x1, y1, x2, y2, score, classIndex]` in tensor pixels (N = 300, already top-k), or in
 * 0..1 of the tensor with `normalizedBoxes` (the LiteRT export, C4).
 */
export function decodeYoloEnd2End(
  output: ArrayLike<number>,
  numRows: number,
  labels: readonly string[],
  t: TensorTransform,
  opts: PostprocessOptions,
): Detection[] {
  const sx = opts.normalizedBoxes ? t.dstWidth : 1;
  const sy = opts.normalizedBoxes ? t.dstHeight : 1;
  const dets: Detection[] = [];
  for (let i = 0; i < numRows; i++) {
    const o = i * 6;
    const score = output[o + 4];
    if (!(score >= opts.scoreThreshold)) continue;
    dets.push({ label: labelOf(labels, Math.round(output[o + 5])), score, box: tensorBoxToSource(output[o] * sx, output[o + 1] * sy, output[o + 2] * sx, output[o + 3] * sy, t) });
  }
  return finish(dets, opts);
}

export interface DetrOptions extends PostprocessOptions {
  /**
   * 'sigmoid' (RF-DETR, Deformable/RT-DETR: focal loss, every class independent, no background column; top-k over
   * queries x classes like RF-DETR's PostProcess) or 'softmax' (original DETR: last column is "no object", one class
   * per query).
   */
  activation: 'sigmoid' | 'softmax';
  /** How many (query, class) pairs to keep before the threshold in sigmoid mode (RF-DETR: num_select = 300). */
  topK?: number;
}

/**
 * DETR-family head: `logits [1, Q, C]` and `pred_boxes [1, Q, 4]` (cx, cy, w, h normalised to the tensor).
 * Boxes are mapped back through the transform, so letterboxed inputs also work.
 */
export function decodeDetr(
  logits: ArrayLike<number>,
  boxes: ArrayLike<number>,
  numQueries: number,
  numClasses: number,
  labels: readonly string[],
  t: TensorTransform,
  opts: DetrOptions,
): Detection[] {
  const toBox = (q: number): Box => {
    const [x1, y1, x2, y2] = cxcywhToXyxy(boxes[q * 4], boxes[q * 4 + 1], boxes[q * 4 + 2], boxes[q * 4 + 3]);
    return tensorBoxToSource(x1 * t.dstWidth, y1 * t.dstHeight, x2 * t.dstWidth, y2 * t.dstHeight, t);
  };
  const dets: Detection[] = [];
  if (opts.activation === 'softmax') {
    for (let q = 0; q < numQueries; q++) {
      const p = softmax(Array.prototype.slice.call(logits, q * numClasses, (q + 1) * numClasses) as number[]);
      let best = 0;
      for (let c = 1; c < numClasses - 1; c++) if (p[c] > p[best]) best = c;
      if (p[best] >= opts.scoreThreshold) dets.push({ label: labelOf(labels, best), score: p[best], box: toBox(q) });
    }
    return finish(dets, opts);
  }
  // Sigmoid: threshold first (cheap), then top-k of the survivors (same result as top-k then threshold).
  const cand: Array<{ q: number; c: number; s: number }> = [];
  const logitThr = Math.log(opts.scoreThreshold / (1 - opts.scoreThreshold));
  const n = numQueries * numClasses;
  for (let i = 0; i < n; i++) {
    if (logits[i] >= logitThr) cand.push({ q: Math.floor(i / numClasses), c: i % numClasses, s: sigmoid(logits[i]) });
  }
  cand.sort((a, b) => b.s - a.s);
  for (const k of cand.slice(0, opts.topK ?? 300)) dets.push({ label: labelOf(labels, k.c), score: k.s, box: toBox(k.q) });
  return finish(dets, opts);
}
