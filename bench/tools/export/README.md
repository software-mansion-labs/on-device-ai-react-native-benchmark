# tools/export: model exports (C4)

Local exports of the vision models for tools that cannot use the published files: LiteRT (`.tflite`) for
react-native-fast-tflite (B5), and an opset 17 YOLO26n ONNX for a later NNAPI retry of onnxruntime-react-native
(B4). Host-only Python; nothing here runs on a phone. Session C4, 2026-11-06, macOS arm64 (M-series Mac).

| Script | Venv | What |
|---|---|---|
| `onnx_reference.py` | `.venv` (Python 3.13, onnxruntime 1.24.3, Ultralytics 8.4.38) | host ONNX reference (B4) |
| `rfdetr_static.py` | `.venv-litert` | RF-DETR ONNX → static 384 graph without 6-D Slices, input for onnx2tf |
| `litert_reference.py` | `.venv-litert` | host LiteRT reference + parity against `onnx_reference.py` |

All scripts are run with `-I` and explicit paths; they never import from `bench/data`. Exported files go to
`bench/data/models/files/<manifest id>/` (gitignored).

## Venv

TensorFlow is capped at 2.19.0 by Ultralytics 8.4.38 (`check_requirements("tensorflow>=2.0.0,<=2.19.0")`), and
TF 2.19 has no wheels for Python 3.13, so the export toolchain has its own Python 3.12 venv:

```sh
cd bench/tools/export
uv venv --python 3.12 .venv-litert
uv pip install --python .venv-litert/bin/python -r requirements-litert.txt   # ~30 s with a warm uv cache
```

Key pins (full freeze in `requirements-litert.txt`): ultralytics 8.4.38, torch 2.15.0, tensorflow 2.19.0,
tf-keras 2.19.0, onnx2tf 1.28.8, onnx 1.22.0, onnxslim 0.1.99, onnxruntime 1.24.3, ai-edge-litert 1.3.0,
sng4onnx 2.0.1, onnx-graphsurgeon 0.6.1, protobuf 5.29.6, numpy 2.1.3. These are the ranges Ultralytics' own
`export_saved_model` requests (onnx2tf `<1.29`, ai-edge-litert `<1.4` on macOS), installed up front so
Ultralytics' auto-install never runs.

Ultralytics side effects: it writes a settings file and downloads assets / datasets. Keep them out of the repo
and home directory with a work dir and a config dir that exists before the run (Ultralytics falls back to
`/tmp/Ultralytics` when `YOLO_CONFIG_DIR` does not exist):

```sh
W=/tmp/c4-work; mkdir -p $W/ycfg $W/yolo; export YOLO_CONFIG_DIR=$W/ycfg
E=$PWD/.venv-litert/bin
$E/yolo settings sync=False datasets_dir=$W/datasets
```

(In the C4 session the config dir did not exist, so the int8 run's `coco8` landed in `~/Documents/datasets`;
it was deleted afterwards.)

## YOLO26n 640 → LiteRT (Ultralytics)

```sh
cd $W/yolo   # yolo26n.pt is downloaded here from ultralytics/assets v8.4.0
$E/yolo export model=yolo26n.pt format=tflite imgsz=640              # ~60 s: fp32 + fp16
mkdir -p $W/yolo-int8 && cd $W/yolo-int8 && cp ../yolo/yolo26n.pt .
$E/yolo export model=yolo26n.pt format=tflite imgsz=640 int8=True    # ~60 s: + int8 variants (downloads coco8)
```

`yolo26n.pt`: 5 544 453 bytes, sha256 `9b09cc8bf347f0fc8a5f7657480587f25db09b34bf33b0652110fb03a8ad4fef`.
Ultralytics exports ONNX (opset 20, simplified, end2end) then runs `onnx2tf.convert` (TF SavedModel) and the TF
Lite converter. Outputs in `yolo26n_saved_model/`:

| File | Bytes | Verdict | Manifest id |
|---|---|---|---|
| `yolo26n_float32.tflite` | 10 343 257 | **ok**, identical to ONNX | `yolo26n-640-litert-fp32` |
| `yolo26n_float16.tflite` | 5 448 357 | **broken**: detections get a neighbouring candidate's box (see below) | — |
| `yolo26n_int8.tflite` (= onnx2tf `*_dynamic_range_quant`, renamed by Ultralytics) | 3 251 946 | **ok**: int8 weights, fp32 activations and I/O | `yolo26n-640-litert-int8` |
| `yolo26n_integer_quant.tflite` / `yolo26n_full_integer_quant.tflite` | 3 216 386 / 3 216 426 | **broken**: one output scale for boxes, scores and class ids; every row scores 0.9177 and boxes are on a 0.3-wide grid | — |

The end-to-end head is **kept** for TFLite (Ultralytics only disables `end2end` for rknn, ncnn, executorch,
paddle, imx, edgetpu; the `.tflite` metadata says `end2end: true`).

Reproducibility: a second export gave a byte-identical flatbuffer; only the `metadata.json` that Ultralytics
appends as a zip member (names, imgsz, args, a `date`) differs, so the sha256 changes on every export. The
manifest hash is that of the copied file.

### Tensor layout (YOLO26n LiteRT)

- Input `images` `[1, 640, 640, 3]` float32, **NHWC**, RGB, `/255`, letterbox 640 with pad 114 (same as ONNX, only
  the layout differs; `@bench/vision-pre-post` `imageToTensor(..., { layout: 'nhwc' })`).
- Output `Identity` `[1, 300, 6]` float32 = `x1, y1, x2, y2, score, classIndex`, already top-300, no NMS.
  **Boxes are normalised to the 640 letterbox (0..1)**, not letterbox pixels as in the ONNX export (Ultralytics
  normalises box outputs for `tflite` / `edgetpu`). `decodeYoloEnd2End` can be reused after multiplying the four
  box values by 640 (or passing a `TensorTransform` scaled by 1/640); everything else is unchanged.
- int8 (dynamic range) file: same float32 input and output.
- COCO80 names in the appended `metadata.json` (`zipfile.ZipFile(path).read('metadata.json')`).
- Ops (fp32): CONV_2D, MUL, LOGISTIC, ADD, CONCATENATION, TRANSPOSE, RESHAPE, STRIDED_SLICE, SPLIT,
  FULLY_CONNECTED, SOFTMAX, MAX_POOL_2D, RESIZE_NEAREST_NEIGHBOR, PAD, PACK, TILE, CAST, FLOOR_MOD, TOPK_V2,
  GATHER, GATHER_ND, REDUCE_MAX, LESS, SUB, DEPTHWISE_CONV_2D. No Flex ops.

### fp16 YOLO bug (why `yolo26n_float16.tflite` is not used)

The end2end head flattens `[300 anchors × 80 classes]`, takes the top 300 and recovers the anchor index as
`CAST(idx * (1/80))` (onnx2tf turned the ONNX integer `Div` by 80 into a float `MUL` by a constant, then a
truncating CAST). In the fp32 file the constant is `0.0125000002` (rounded up), so `80k · c ≥ k`; in the fp16
file the constant is stored as float16 `0.0124969` (rounded down), so for flat index `80k + class` the product
falls below `k` whenever `class < ~0.0195·k` (always for class 0, person) and the cast gives `k - 1`: the detection
gets the neighbouring candidate's box while keeping its own score and class. On the smoke image the fp16 file
returns the first person's box twice and loses the third. Same result with and without XNNPACK. Not patched in C4.
Caution for B5: a GPU delegate running the fp32 model in fp16 precision could hit the same truncation if the
MUL lands in a GPU partition (the TOPK / CAST / GATHER ops around it are not GPU ops, so it probably stays on CPU;
check on device).

### ONNX opset 17 (NNAPI retry, B4)

```sh
mkdir -p $W/yolo-op17 && cd $W/yolo-op17 && cp ../yolo/yolo26n.pt .
$E/yolo export model=yolo26n.pt format=onnx opset=17 imgsz=640      # < 1 s
```

All 12 Split nodes take the sizes as the second input (an initializer), e.g. `[16, 16]`, `[32, 32, 64]`,
`[4, 80]`; none has `num_outputs` (that attribute only exists from opset 18). The opset 20 asset used in B4 also
passes the sizes as an input; ORT 1.24.3's NNAPI Split builder reads `num_outputs` for opset ≥ 18 (B4 finding 1),
so with opset 17 it takes the input path. Two Splits are unequal (`[32, 32, 64]`), which NNAPI's SPLIT cannot
express, so those should fall back to CPU. Kept as `yolo26n-640-onnx-fp32-opset17` (9 941 944 bytes); host
detections are identical to the opset 20 asset. **Not run on a phone.**

## RF-DETR Nano 384 → LiteRT (onnx2tf)

Source: `rfdetr-nano-onnx-fp32` (`onnx-community/rfdetr_nano-ONNX` @ `eae21cee`, `onnx/model.onnx`, opset 17).

```sh
mkdir -p $W/rfdetr && cd $W/rfdetr
cp $W/yolo/calibration_image_sample_data_20x128x128x3_float32.npy .   # onnx2tf looks for it in the cwd
$E/python -I <repo>/bench/tools/export/rfdetr_static.py \
  <repo>/bench/data/models/files/rfdetr-nano-onnx-fp32/model.onnx static-fixed.onnx          # ~2 s
$E/onnx2tf -i static-fixed.onnx -o out -osd -nuo -rtpo Erf                                     # ~55-70 s
# out/static-fixed_float32.tflite -> rfdetr-nano-litert-fp32/rfdetr_nano_384_float32.tflite
# out/static-fixed_float16.tflite -> rfdetr-nano-litert-fp16/rfdetr_nano_384_float16.tflite
```

`rfdetr_static.py`: (1) onnxslim with `pixel_values:1,3,384,384` folds the 70 Shape ops, the position-embedding
Resize and the runtime-shaped Reshapes (1456 → 815 nodes); (2) rewrites the two 6-D Slices in decoder layer 0's
deformable cross-attention (`[1,300,1,1,1,4]` sliced `[0:2]` / `[2:4]` on the last axis) as Reshape to 2-D → Slice
→ Reshape back. onnx2tf flags: `-osd` signature defs, `-nuo` skip onnxsim (already simplified; onnxsim is not
installed), `-rtpo Erf` replaces the 12 exact-GELU `Erf` nodes with onnx2tf's builtin-op approximation.
`static-fixed.onnx` sha256 `2e3ff8b5…09a7aa` (107 845 064 bytes). A second full run gave byte-identical
`static-fixed.onnx` and `.tflite` files.

Attempt log (about 15 minutes of the 60–90 min time box; `ai-edge-torch` / litert-torch was not needed):

| # | Input | Result |
|---|---|---|
| 1 | original ONNX, `onnx2tf -ois pixel_values:1,3,384,384 -osd` | **fail**: `ValueError: Output tensors of a Functional model must be the output of a TensorFlow Layer` at `wa/backbone/backbone.0/encoder/encoder/embeddings/Reshape_1` (target shape from Shape ops, output `['unk__4'..'unk__7']`); before that ORT shape estimation errored at `.../embeddings/Resize` `ScalesValidation Scale value should be greater than 0`. `-ois` alone does not fold the shape subgraphs (onnx2tf's onnxsim step: `No such file or directory: 'onnxsim'`) |
| 2 | onnxslim static 384, `onnx2tf -osd` | converts, but `allocate_tensors` fails: `Select TensorFlow op(s) ... not supported by this interpreter. Make sure you apply/link the Flex delegate`. Flex ops: `FlexErf` (12 exact GELU), `FlexStridedSlice` (6-D Slice, TFLite STRIDED_SLICE ≤ 5-D) |
| 3 | `rfdetr_static.py` (static + 6-D Slice rewrite), `onnx2tf -osd -nuo -rtpo Erf` | **ok**: builtin ops only, parity below |

### Tensor layout (RF-DETR Nano LiteRT)

- Input `pixel_values` `[1, 384, 384, 3]` float32 **NHWC**, stretch resize to 384, `/255` then ImageNet mean/std
  (same as the ONNX entry).
- Outputs (onnx2tf drops the ONNX names; select by shape): `Identity` `[1, 300, 4]` = `pred_boxes` (cxcywh,
  normalised 0..1), `Identity_1` `[1, 300, 91]` = `logits` (sigmoid, COCO91 category ids). `decodeDetr` can be
  reused unchanged (`numQueries 300`, `numClasses 91`).
- Ops: FULLY_CONNECTED, BATCH_MATMUL, MUL, ADD, SUB, DIV, MEAN, RSQRT, SQUARED_DIFFERENCE, SOFTMAX, TRANSPOSE,
  RESHAPE, STRIDED_SLICE, GATHER, GATHER_ND, SELECT_V2, CONV_2D, LOGISTIC, EXP, ABS, NEG, SIN, COS, FLOOR,
  FLOOR_MOD, TOPK_V2, TILE, PAD, SPLIT, SUM, REDUCE_MAX, GREATER, LESS, CAST, CONCATENATION (+ DEQUANTIZE in fp16).
  No Flex ops.

## Parity (host, smoke image `bench/data/smoke/person-text-09633b5033c39b07.jpg`)

```sh
F=<repo>/bench/data/models/files
$E/python -I litert_reference.py <repo>/bench/data/smoke/person-text-09633b5033c39b07.jpg \
  --yolo $F/yolo26n-640-litert-fp32/yolo26n_float32.tflite --onnx-yolo $F/yolo26n-640-onnx-fp32/yolo26n.onnx \
  --rfdetr $F/rfdetr-nano-litert-fp32/rfdetr_nano_384_float32.tflite --onnx-rfdetr $F/rfdetr-nano-onnx-fp32/model.onnx \
  [--rfdetr-config /tmp/rfdetr-nano-config.json] [--delegate xnnpack|none] [--threads 4]
```

`--rfdetr-config` is the repo's `config.json` at the pinned revision (id2label; sha256 `246ba9f5…21faac`), as in
`onnx_reference.py`. Reference = `onnx_reference.py` (onnxruntime 1.24.3 CPU, same PIL preprocessing). Deltas
are over IoU-matched detections (score ≥ 0.25 YOLO, ≥ 0.5 RF-DETR), boxes normalised to the source image.

| File | Persons | Scores | max \|Δscore\| | max \|Δbox\| | invoke ms (Mac CPU, 4 thr, XNNPACK / builtin) |
|---|---|---|---|---|---|
| ONNX `yolo26n-640-onnx-fp32` (reference) | 3 | 0.9174 / 0.9065 / 0.8624 | — | — | — |
| `yolo26n-640-litert-fp32` | 3 | 0.9174 / 0.9065 / 0.8624 | 0.0000 (raw < 5e-7) | 0.0000 (raw < 1e-4 px) | 26 / 37 |
| `yolo26n-640-litert-int8` (dynamic range) | 3 | 0.9271 / 0.9220 / 0.8819 (XNNPACK); 0.9377 / 0.9275 / 0.8703 (builtin) | 0.020 / 0.031 | 0.004 | 18 / 47 |
| `yolo26n_float16.tflite` (not kept) | 2 of 3 matched | 0.9174 / 0.9066 / 0.8626 | — | box/score mis-paired | 26 / 39 |
| `yolo26n_(full_)integer_quant.tflite` (not kept) | 1 of 3 matched | 0.9177 × 3 | — | 0.081 | 14 / 21 |
| ONNX `yolo26n-640-onnx-fp32-opset17` | 3 | identical to the opset 20 asset | 0.0000 | 0.0000 | — |
| ONNX `rfdetr-nano-onnx-fp32` (reference) | 3 | 0.9337 / 0.9270 / 0.8917 | — | — | — |
| `rfdetr-nano-litert-fp32` | 3 | 0.9337 / 0.9270 / 0.8917 | 0.0000 | 0.0000 | 139 / 556 |
| `rfdetr-nano-litert-fp16` | 3 | 0.9337 / 0.9269 / 0.8907 | 0.0010 | 0.0002 | 142 / 562 |

Raw RF-DETR tensors: queries with an ONNX score > 0.1 (12 of 300) agree within 0.0004 (fp32) / 0.0024 (fp16);
a few low-score queries differ more (fp32: 1 query > 0.01, max logit delta 1.7; fp16: 34 queries), consistent
with the graph's internal two-stage top-k picking a different low-confidence proposal on near-ties. The detections
above the 0.5 threshold are unaffected.

These are host numbers with PIL bilinear resize. B4's on-device scores (YOLO 0.9193 / 0.9080 / 0.8783, RF-DETR
0.9334 / 0.9307 / 0.8925) differ from both host columns because the JS `imageToTensor` resizes differently; B5
should compare against the B4 device runs (same JS preprocessing), not against this table.

## Qwen3 1.7B → ExecuTorch Vulkan 8da4w (2026-11-25)

The RNE 0.11.0 registry has no Vulkan variant of Qwen3 1.7B (`XNNPACK_8DA4W` and `MLX_INT4` only), so
`qwen3-1.7b-rne-vulkan-8da4w` is a local export. ExecuTorch 1.4.1 from pip, the runtime version RNE 0.11.0 bundles
(`third-party/include/executorch/runtime/core/version.h`). Settings mirror the published XNNPACK `.pte` (read from its
constant methods: max_seq_len 2048, max_context_len 4096, dynamic shape, kv cache + sdpa_with_kv_cache, eos
[151645, 151643], `get_model_schema`); only the backend differs.

```sh
W=/tmp/qwen3-vk; mkdir -p $W && cd $W
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python executorch==1.4.1 huggingface_hub safetensors transformers
cp <repo>/bench/tools/export/qwen3-vulkan/{qwen3_vulkan_8da4w.yaml,1_7b_config.json} .
.venv/bin/python -m executorch.extension.llm.export.export_llm --config qwen3_vulkan_8da4w.yaml   # ~2 min + 4 GB download
```

`1_7b_config.json` (model args) is not in the pip wheel; it is written from `Qwen/Qwen3-1.7B` `config.json`
(revision 70d244cc). Output `qwen_3_1_7b_vulkan_8da4w.pte`, 1 305 568 000 bytes, sha256 `bb6a05fd…a454`: one Vulkan
partition; `quantized_decomposed.embedding_byte` is the only operator left on CPU ("no operator implementation").

**This first export does not load on the phone** (2026-11-26, Galaxy S23): `build_graph() assert failed
(VK_HAS_OP(op_name)): Missing operator: et_vk.rms_norm.default`. The Vulkan runtime inside the RNE 0.11.0 APK
registers every operator the file uses except the fused RMSNorm (it has `aten.rms_norm`, `mean.dim`, `rsqrt`).

### Re-export without the RMSNorm fusion (2026-11-26, the file in the manifest)

```sh
cp <repo>/bench/tools/export/qwen3-vulkan/{export_nofuse.py,qwen3_vulkan_8da4w_nofuse.yaml} .
.venv/bin/python export_nofuse.py                                    # ~1.5 min
# qwen_3_1_7b_vulkan_8da4w_nofuse.pte -> bench/data/models/files/qwen3-1.7b-rne-vulkan-8da4w/qwen_3_1_7b_vulkan_8da4w.pte
```

`export_nofuse.py` removes `rms_norm` from `executorch.backends.vulkan.patterns.pattern_registry.fusable_patterns`
before calling `export_llm.main()`, so RMSNorm stays as mean / rsqrt / mul. Output 1 305 674 884 bytes, sha256
`a6204a3d…f2c9` (manifest entry `qwen3-1.7b-rne-vulkan-8da4w`). The app deletes a model file whose size differs from
its bundled manifest, so the APK must be built after the manifest entry changes.

Measured on the Galaxy S23 on 2026-11-28 (run `2026-11-25-qwen3-vulkan`: engine prompts 128 / 1024, 256 new tokens,
1 warm-up + 5 repeats, 3 rounds alternating with the XNNPACK file, cool phone, 30 runs each, 0 errors), medians:

| | Vulkan (this export) | XNNPACK (registry file) |
|---|---|---|
| prefill | 193 tok/s | 90 tok/s |
| decode | 14.9 tok/s | 12.7 tok/s |
| time to first token | 2.7 s | 5.2 s |
| cold load | 6.3 s | 4.5 s |
| memory with the model loaded | 3161 MB | 2119 MB |

## Qwen3 1.7B → ExecuTorch XNNPACK 8da8w (2026-12-01)

A second local export, `qwen3-1.7b-rne-xnnpack-8da8w`, to test tool calling against quantization: the recipe of the
catalogue's XNNPACK file with 8-bit per-channel weights (`qmode: 8da8w`, `group_size: 0`). ExecuTorch 1.4.1 rejects
`8da8w` in its config validation although the quantizer supports it, and rejects `torchao:8da8w` together with the
XNNPACK partitioner, so `qwen3-vulkan/export_8da8w.py` adds the mode to the allowed list before it calls `export_llm`.

```sh
W=/tmp/qwen3-q8; mkdir -p $W && cd $W
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python executorch==1.4.1 huggingface_hub safetensors transformers
cp <repo>/bench/tools/export/qwen3-vulkan/{export_8da8w.py,qwen3_xnnpack_8da8w.yaml,1_7b_config.json} .
.venv/bin/python export_8da8w.py     # 3.5 min; set `params:` in the yaml to this directory's 1_7b_config.json
```

Output `qwen_3_1_7b_xnnpack_8da8w.pte`, 2 044 685 184 bytes. Result: BFCL on the iPhone 92 % against 85 % for the
catalogue 8da4w file (RNE tool log, finding T9).
