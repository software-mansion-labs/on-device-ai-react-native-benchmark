import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COCO80_LABELS, COCO91_LABELS, cxcywhToXyxy, decodeDetr, decodeYoloEnd2End, imageToTensor, IMAGENET_MEAN, IMAGENET_STD,
  labelOf, resizeTransform, sigmoid, softmax, tensorBoxToSource, type PixelBuffer,
} from '../src/index';

const close = (a: number, b: number, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const closeBox = (a: number[], b: number[], eps = 1e-4) => a.forEach((v, i) => close(v, b[i], eps));

test('COCO label sets: 80 contiguous, 91 with gaps, same names in the same order', () => {
  assert.equal(COCO80_LABELS.length, 80);
  assert.equal(COCO91_LABELS.length, 91);
  assert.equal(COCO91_LABELS[1], 'person');
  assert.equal(COCO91_LABELS[12], '');
  assert.equal(COCO91_LABELS[13], 'stop sign');
  assert.equal(COCO91_LABELS[90], 'toothbrush');
  assert.deepEqual(COCO91_LABELS.filter(Boolean), COCO80_LABELS);
  assert.equal(labelOf(COCO91_LABELS, 0), 'class0');
});

test('resizeTransform: letterbox keeps aspect and centres, stretch fills', () => {
  const lb = resizeTransform(1024, 685, 640, 640, 'letterbox');
  close(lb.scaleX, 0.625);
  assert.equal(lb.padX, 0);
  assert.equal(lb.padY, Math.floor((640 - Math.round(685 * 0.625)) / 2)); // 106
  const st = resizeTransform(1024, 685, 384, 384, 'stretch');
  close(st.scaleX, 384 / 1024);
  close(st.scaleY, 384 / 685);
  assert.equal(st.padX + st.padY, 0);
});

test('imageToTensor: NCHW planes, /255, letterbox pad 114, ImageNet normalisation', () => {
  // 2x1 image (wide): left pixel red, right pixel blue -> letterbox into 2x2 puts it in row 0 (padY = 0) or centre.
  const img: PixelBuffer = { data: Uint8Array.from([255, 0, 0, 0, 0, 255]), width: 2, height: 1, format: 'rgb', layout: 'hwc' };
  const t = imageToTensor(img, { width: 2, height: 2, mode: 'letterbox' });
  assert.deepEqual(t.dims, [1, 3, 2, 2]);
  assert.equal(t.transform.padY, 0);
  // row 0 = image, row 1 = pad
  close(t.data[0], 1); close(t.data[1], 0); // R plane: red, blue
  close(t.data[8 + 1], 1); // B plane, right pixel
  close(t.data[2], 114 / 255); close(t.data[4 + 3], 114 / 255); // pad in R and G planes
  const n = imageToTensor(img, { width: 2, height: 1, mode: 'stretch', mean: IMAGENET_MEAN, std: IMAGENET_STD });
  close(n.data[0], (1 - 0.485) / 0.229);
  close(n.data[2 + 0], (0 - 0.456) / 0.224); // G plane left
  // NHWC layout and BGR input give the same RGB values
  const bgr: PixelBuffer = { ...img, data: Uint8Array.from([0, 0, 255, 255, 0, 0]), format: 'bgr' };
  const h = imageToTensor(bgr, { width: 2, height: 1, mode: 'stretch', layout: 'nhwc' });
  assert.deepEqual(h.dims, [1, 1, 2, 3]);
  assert.deepEqual(Array.from(h.data), [1, 0, 0, 0, 0, 1]);
});

test('imageToTensor: bilinear 2x upscale interpolates between neighbours', () => {
  const img: PixelBuffer = { data: Uint8Array.from([0, 0, 0, 255, 255, 255]), width: 2, height: 1, format: 'rgb', layout: 'hwc' };
  const t = imageToTensor(img, { width: 4, height: 1, mode: 'stretch' });
  // half-pixel centres: x=0 -> src -0.25 (clamped 0), x=1 -> 0.25, x=2 -> 0.75, x=3 -> 1.25 (clamped 1)
  closeBox(Array.from(t.data.subarray(0, 4)), [0, 0.25, 0.75, 1]);
});

test('sigmoid, softmax, cxcywh', () => {
  close(sigmoid(0), 0.5);
  const p = softmax([1, 2, 3]);
  close(p[0] + p[1] + p[2], 1);
  assert.ok(p[2] > p[1] && p[1] > p[0]);
  assert.deepEqual(cxcywhToXyxy(0.5, 0.5, 0.2, 0.4), [0.4, 0.3, 0.6, 0.7]);
});

test('tensorBoxToSource undoes the letterbox', () => {
  const t = resizeTransform(1000, 500, 640, 640, 'letterbox'); // scale 0.64, padY 160
  closeBox(tensorBoxToSource(0, 160, 640, 480, t), [0, 0, 1, 1]);
  closeBox(tensorBoxToSource(64, 192, 320, 320, t), [0.1, 0.1, 0.5, 0.5]);
});

test('decodeYoloEnd2End: threshold, label, unletterbox, sort', () => {
  const t = resizeTransform(1000, 500, 640, 640, 'letterbox');
  const rows = Float32Array.from([
    64, 192, 320, 320, 0.6, 0, //  person 0.6
    320, 160, 640, 480, 0.9, 16, // dog 0.9
    0, 0, 10, 10, 0.1, 2, //       below threshold
  ]);
  const d = decodeYoloEnd2End(rows, 3, COCO80_LABELS, t, { scoreThreshold: 0.25 });
  assert.deepEqual(d.map((x) => x.label), ['dog', 'person']);
  closeBox(d[1].box, [0.1, 0.1, 0.5, 0.5]);
  closeBox(d[0].box, [0.5, 0, 1, 1]);
  close(d[0].score, 0.9);
});

test('decodeYoloEnd2End normalizedBoxes: LiteRT 0..1 boxes give the same result as tensor pixels (B5)', () => {
  const t = resizeTransform(1000, 500, 640, 640, 'letterbox');
  const px = Float32Array.from([64, 192, 320, 320, 0.6, 0, 320, 160, 640, 480, 0.9, 16]);
  const norm = Float32Array.from(px.map((v, i) => (i % 6 < 4 ? v / 640 : v)));
  const a = decodeYoloEnd2End(px, 2, COCO80_LABELS, t, { scoreThreshold: 0.25 });
  const b = decodeYoloEnd2End(norm, 2, COCO80_LABELS, t, { scoreThreshold: 0.25, normalizedBoxes: true });
  assert.deepEqual(b.map((x) => x.label), ['dog', 'person']);
  a.forEach((d, i) => closeBox(b[i].box, d.box));
  closeBox(b[1].box, [0.1, 0.1, 0.5, 0.5]);
});

test('decodeDetr sigmoid: per (query, class) scores, cxcywh normalised boxes, optional NMS', () => {
  const Q = 3, C = 4;
  const L = (p: number) => Math.log(p / (1 - p));
  const logits = new Float32Array(Q * C).fill(-10);
  logits[0 * C + 1] = L(0.9); // q0 class1
  logits[1 * C + 1] = L(0.8); // q1 class1, same box as q0
  logits[2 * C + 3] = L(0.6); // q2 class3
  logits[2 * C + 2] = L(0.4); // below 0.5
  const boxes = Float32Array.from([0.5, 0.5, 0.2, 0.2, 0.5, 0.5, 0.2, 0.2, 0.25, 0.25, 0.5, 0.5]);
  const labels = ['', 'person', 'bicycle', 'car'];
  const t = resizeTransform(800, 600, 384, 384, 'stretch');
  const d = decodeDetr(logits, boxes, Q, C, labels, t, { activation: 'sigmoid', scoreThreshold: 0.5 });
  assert.deepEqual(d.map((x) => [x.label, Math.round(x.score * 100)]), [['person', 90], ['person', 80], ['car', 60]]);
  closeBox(d[0].box, [0.4, 0.4, 0.6, 0.6]);
  closeBox(d[2].box, [0, 0, 0.5, 0.5]);
  const n = decodeDetr(logits, boxes, Q, C, labels, t, { activation: 'sigmoid', scoreThreshold: 0.5, nmsIouThreshold: 0.5 });
  assert.equal(n.length, 2);
  const k = decodeDetr(logits, boxes, Q, C, labels, t, { activation: 'sigmoid', scoreThreshold: 0.5, topK: 1 });
  assert.equal(k.length, 1);
});

test('decodeDetr softmax: last column is no-object, one class per query', () => {
  const logits = Float32Array.from([0, 5, 0, 0, /* q1: no-object wins */ 0, 0, 0, 5]);
  const boxes = Float32Array.from([0.5, 0.5, 1, 1, 0.5, 0.5, 1, 1]);
  const t = resizeTransform(100, 100, 100, 100, 'stretch');
  const d = decodeDetr(logits, boxes, 2, 4, ['', 'person', 'car', ''], t, { activation: 'softmax', scoreThreshold: 0.5 });
  assert.equal(d.length, 1);
  assert.equal(d[0].label, 'person');
  closeBox(d[0].box, [0, 0, 1, 1]);
});
