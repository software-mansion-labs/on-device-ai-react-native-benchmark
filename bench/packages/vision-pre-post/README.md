# @bench/vision-pre-post

Tool-neutral vision output types and the small amount of pre/post-processing that adapters share.
Source of truth is TypeScript; Dart (Flutter) and Kotlin (KMP) ports follow the same shapes.

- `types.ts`: `Detection {label, score, box}`, `FaceDetection`, `Landmark`, `SegmentationSummary`,
  `OcrResult`. Boxes are `[x1, y1, x2, y2]` normalised to the source image (0..1).
- `geometry.ts`: `normalizeBox`, `hullBox`, `iou`, greedy `nms` (per-class or agnostic).
- `image.ts`: `cropImage` / `uncropBox` for models that take a region of interest (Face Mesh).

react-native-executorch (A10) decodes model outputs itself (box decoding in the JS worklet, NMS in
its native JSI `cv.nms`), so the RNE adapters only map RNE results into these types.

The decoders for adapters that get raw tensors (ONNX Runtime, TFLite) are here too: `src/decode.ts` (YOLO26 and
RF-DETR outputs), `src/tensor.ts` and `src/labels.ts`. EfficientNet classification post-processing is not implemented.

Tests: `npm --workspace bench/packages/vision-pre-post run test` (Node 20, `node:test` via tsx).
