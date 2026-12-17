/**
 * COCO label sets used by the raw-output detectors (B4 onnxruntime-react-native, later B5 fast-tflite).
 *
 * - `COCO80_LABELS`: contiguous 0..79 class index, as in Ultralytics YOLO (`names` in the ONNX metadata).
 * - `COCO91_LABELS`: original COCO category ids 0..90 (0 and the 10 unused ids are ''), as in DETR-family heads
 *   (RF-DETR `logits` has 91 columns; HF `onnx-community/rfdetr_nano-ONNX` config.json `id2label`).
 */
export const COCO80_LABELS: readonly string[] = [
  'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat', 'traffic light',
  'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog', 'horse', 'sheep', 'cow',
  'elephant', 'bear', 'zebra', 'giraffe', 'backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee',
  'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard',
  'tennis racket', 'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple',
  'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch',
  'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone',
  'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear',
  'hair drier', 'toothbrush',
];

/** COCO category ids that have no class (the 2014 paper's 91 ids minus the 80 released ones, plus 0). */
export const COCO91_UNUSED_IDS: readonly number[] = [0, 12, 26, 29, 30, 45, 66, 68, 69, 71, 83];

export const COCO91_LABELS: readonly string[] = (() => {
  const out: string[] = [];
  let next = 0;
  for (let id = 0; id <= 90; id++) out.push(COCO91_UNUSED_IDS.includes(id) ? '' : COCO80_LABELS[next++]);
  return out;
})();

/** Label for a class index; '' or out of range gives `class<i>` so nothing is silently dropped. */
export function labelOf(labels: readonly string[], index: number): string {
  return labels[index] || `class${index}`;
}
