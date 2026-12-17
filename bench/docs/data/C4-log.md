# C4 log: model exports to LiteRT

Date: 2026-11-06. Scope: `bench/tools/export/` per work item C4 (`bench/docs/PLAN.md`) (YOLO26n → LiteRT, RF-DETR Nano → LiteRT,
EfficientNetV2-S → ONNX). Host-only (macOS arm64); nothing was run on a phone. Recipe, tensor layouts and the full
parity table: `bench/tools/export/README.md`.

## Result

| Model | Status | Manifest id | File | Bytes | sha256 (prefix) |
|---|---|---|---|---|---|
| YOLO26n 640 LiteRT fp32 | **done**, host parity exact | `yolo26n-640-litert-fp32` | `yolo26n_float32.tflite` | 10 343 257 | `25a22c79…` |
| YOLO26n 640 LiteRT int8 (dynamic range) | **done**, Δscore ≤ 0.031 | `yolo26n-640-litert-int8` | `yolo26n_int8.tflite` | 3 251 946 | `f239f199…` |
| YOLO26n 640 LiteRT fp16 | **broken export**, not kept | — | — | — | — |
| YOLO26n 640 LiteRT full int8 | **broken export**, not kept | — | — | — | — |
| YOLO26n 640 ONNX opset 17 | **done** (for a later NNAPI retry, not run on a phone) | `yolo26n-640-onnx-fp32-opset17` | `yolo26n.onnx` | 9 941 944 | `cb5cde52…` |
| RF-DETR Nano 384 LiteRT fp32 | **done**, host parity exact | `rfdetr-nano-litert-fp32` | `rfdetr_nano_384_float32.tflite` | 110 208 036 | `15cab97c…` |
| RF-DETR Nano 384 LiteRT fp16 | **done**, Δscore ≤ 0.001 | `rfdetr-nano-litert-fp16` | `rfdetr_nano_384_float16.tflite` | 56 508 308 | `7b12ded0…` |
| EfficientNetV2-S → ONNX | **deferred** (licence Q3, decision 11 in `bench/docs/PLAN.md`) | — | — | — | — |

Host parity on the smoke image (ai-edge-litert 1.3.0 vs onnxruntime 1.24.3 CPU, same PIL preprocessing): YOLO
fp32 3 persons 0.9174 / 0.9065 / 0.8624, identical to the ONNX asset; RF-DETR fp32 3 persons 0.9337 / 0.9270 /
0.8917, identical to the ONNX file (4 decimals). Total export time: about 1 minute per Ultralytics run, about
1 minute for RF-DETR (onnxslim 2 s + onnx2tf 55–70 s).

## Deviations from the plan / decisions to record

1. **RF-DETR Nano → LiteRT is feasible** (the section 8 risk did not materialise): onnx2tf 1.28.8 converts the
   `onnx-community/rfdetr_nano-ONNX` file to a builtin-ops-only `.tflite` after two graph fixes, so B5 can run
   both detectors. It needed (a) a static 384 graph folded with onnxslim (otherwise onnx2tf fails at the
   runtime-shaped `embeddings/Reshape_1`) and (b) removing two Flex ops: 6-D Slices rewritten to 2-D in
   `rfdetr_static.py` (`FlexStridedSlice`) and `-rtpo Erf` (`FlexErf`, exact GELU). The PyTorch route
   (`rfdetr` + ai-edge-torch / litert-torch) was not tried. Error texts of the failed attempts are in the README
   attempt log.
2. **YOLO26 keeps its end-to-end head in TFLite** (`end2end: true` in the metadata, output `[1,300,6]`, no NMS),
   but the **boxes are normalised 0..1** (ONNX: letterbox pixels) and the input is **NHWC**. B5 can reuse
   `decodeYoloEnd2End` after scaling the box values by 640, and `imageToTensor` already has `layout: 'nhwc'`.
   RF-DETR's outputs lose their names (`Identity` = boxes `[1,300,4]`, `Identity_1` = logits `[1,300,91]`);
   `decodeDetr` works unchanged.
3. **fp16 YOLO26n export from Ultralytics/onnx2tf is wrong**: the head recovers the candidate index as
   `CAST(idx · 1/80)`, and the float16 constant `0.0124969` truncates to `k − 1`, so detections take a
   neighbouring candidate's box (smoke image: person 1's box twice, person 3 lost). Not in the manifest. Same
   arithmetic is a risk for fp16 GPU execution of the fp32 file if that MUL is delegated; check in B5.
4. **Full int8 YOLO26n (onnx2tf `integer_quant` / `full_integer_quant`) is unusable**: boxes, scores and class
   ids share one output tensor and one quantisation scale. Only the dynamic-range file (Ultralytics names it
   `_int8`) is kept; it is int8 weights with fp32 activations, so it is not comparable with RNE's int8 `.pte`
   as a "same quantisation" pair, and GPU / Core ML delegates will not take it.
5. **Opset 17 YOLO26n ONNX should avoid the B4 NNAPI Split bug**: every Split carries its sizes as an input and
   none has `num_outputs`; ORT's opset ≥ 18 path that reads `num_outputs` is not taken. Unverified on device.
6. **Manifest convention for local exports**: `url` = `bench://data/models/files/<id>/<file>` (repo-relative
   path under `bench/` that the file must be pre-seeded from; ajv's `uri` format accepts the custom scheme, a
   bare path fails it), `notes` says "Local export, no public URL … Recipe: tools/export/README.md (C4)". No
   schema change. The runtime downloader skips files that already exist with the right size, so pre-seeded
   files work; a missing one fails at `download()` (no fallback).
7. **Reproducibility**: the RF-DETR files are byte-reproducible (second run, identical sha256). The Ultralytics
   `.tflite` files are not: the flatbuffer is identical, but the appended `metadata.json` carries an export
   `date`, so every export has a new sha256 (manifest hashes are those of the files in `data/models/files`).
8. **Separate venv**: Ultralytics 8.4.38 caps TensorFlow at 2.19.0, which needs Python ≤ 3.12, so the export
   toolchain is `.venv-litert` (uv, Python 3.12.13, `requirements-litert.txt` full freeze); the B4 `.venv`
   (Python 3.13) is unchanged. The fp32 ONNX exports used by onnx2tf are Ultralytics' own (opset 20) and the HF
   file for RF-DETR, not re-exported from PyTorch.
9. **Side effects outside the repo**: Ultralytics wrote a settings file (`/tmp/Ultralytics`,
   `~/Library/Application Support/Ultralytics`) and downloaded `coco8` for the int8 export to
   `~/Documents/datasets`; all three were deleted. The README recipe sets `YOLO_CONFIG_DIR` and `datasets_dir`
   to a work dir.
10. **Host numbers are not device numbers**: host scores (PIL resize) differ from B4's on-device scores (JS
    `imageToTensor` resize) by up to 0.016; B5 parity should be checked against the B4 device results.

## Negative results

- YOLO26n fp16 LiteRT: box/score mis-pairing (item 3).
- YOLO26n full-integer int8 LiteRT: one shared output scale, all scores 0.9177 (item 4).
- RF-DETR: plain onnx2tf on the dynamic HF ONNX fails (`ValueError: Output tensors of a Functional model must be
  the output of a TensorFlow Layer` at `wa/backbone/backbone.0/encoder/encoder/embeddings/Reshape_1`); static
  graph without the fixes needs the Flex delegate (`FlexErf`, `FlexStridedSlice`), which fast-tflite does not
  link by default.

## Open

- B5: run `yolo26n-640-litert-{fp32,int8}` and `rfdetr-nano-litert-{fp32,fp16}` with fast-tflite (CPU/XNNPACK,
  Core ML delegate on iOS, GPU delegate on Android); watch item 3 on the GPU delegate.
- B4 retry: `yolo26n-640-onnx-fp32-opset17` with NNAPI on the emulator / S23.
- EfficientNetV2-S → ONNX after Q3.
