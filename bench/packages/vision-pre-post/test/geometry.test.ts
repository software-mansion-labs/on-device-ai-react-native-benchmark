import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cropImage, iou, nms, normalizeBox, uncropBox, type Detection, type PixelBuffer } from '../src/index';

test('normalizeBox orders corners and clamps to 0..1', () => {
  assert.deepEqual(normalizeBox(300, 50, 100, 150, 400, 200), [0.25, 0.25, 0.75, 0.75]);
  assert.deepEqual(normalizeBox(-10, -10, 500, 300, 400, 200), [0, 0, 1, 1]);
});

test('iou: identical, disjoint, half overlap', () => {
  assert.equal(iou([0, 0, 1, 1], [0, 0, 1, 1]), 1);
  assert.equal(iou([0, 0, 0.4, 0.4], [0.5, 0.5, 1, 1]), 0);
  assert.ok(Math.abs(iou([0, 0, 0.5, 1], [0.25, 0, 0.75, 1]) - 1 / 3) < 1e-9);
});

test('nms keeps the best box per cluster, per class by default', () => {
  const dets: Detection[] = [
    { label: 'person', score: 0.9, box: [0.1, 0.1, 0.5, 0.5] },
    { label: 'person', score: 0.8, box: [0.12, 0.1, 0.52, 0.5] },
    { label: 'dog', score: 0.7, box: [0.1, 0.1, 0.5, 0.5] },
    { label: 'person', score: 0.6, box: [0.6, 0.6, 0.9, 0.9] },
    { label: 'person', score: 0.1, box: [0.0, 0.6, 0.2, 0.9] },
  ];
  const kept = nms(dets, { iouThreshold: 0.5, scoreThreshold: 0.25 });
  assert.deepEqual(kept.map((d) => d.score), [0.9, 0.7, 0.6]);
  const agnostic = nms(dets, { iouThreshold: 0.5, scoreThreshold: 0.25, perClass: false });
  assert.deepEqual(agnostic.map((d) => d.score), [0.9, 0.6]);
});

test('cropImage copies the ROI rows and uncropBox maps back', () => {
  const img: PixelBuffer = { data: Uint8Array.from({ length: 4 * 4 * 3 }, (_, i) => i), width: 4, height: 4, format: 'rgb', layout: 'hwc' };
  const crop = cropImage(img, [0.5, 0.5, 1, 1]);
  assert.equal(crop.width, 2);
  assert.equal(crop.height, 2);
  assert.deepEqual(Array.from(crop.data.subarray(0, 3)), [30, 31, 32]); // pixel (2,2)
  assert.deepEqual(uncropBox([0, 0, 1, 1], [0.5, 0.5, 1, 1]), [0.5, 0.5, 1, 1]);
});
