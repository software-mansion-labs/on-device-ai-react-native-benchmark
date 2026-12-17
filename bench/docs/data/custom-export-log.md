# Custom-model export log: what it costs to bring your own model

Date: 2026-12-16. Host only (Mac M4 Pro, 48 GB RAM, macOS 26); no phone was touched. Three files were also loaded in
the bench app on the iOS simulator (section 5). Scripts, patches and log tails: `bench/tools/export/custom-model/`.
Work files were in `/tmp/cx` (deleted after the session except small outputs and logs; hashes of every output are in
`bench/tools/export/custom-model/logs/sha256-outputs.txt`).

Question (review of the article, section "Ease of use"): how does the flow "I have a model in PyTorch / on Hugging
Face → I have a file the library loads and that gives the right result" compare between react-native-executorch,
ONNX, LiteRT and the others. Everything below was executed unless it says "not run".

Reference models are the ones in the D4 tables. No fine-tune was trained: the public base checkpoint stands in for
"your fine-tune", because it has the same format (Ultralytics `.pt`, Hugging Face safetensors). What a real fine-tune
would change is noted per path.

All durations are wall-clock from `time` on this host and include what the command itself downloads or installs.

## 1. Summary table

"Attempts" counts every run of the export command until a usable file came out, including the ones that failed
because of how I called it. "Correct" is the host check of section 4.

### Vision: YOLO26n 640 (`yolo26n.pt`, 5 544 453 bytes, sha256 `9b09cc8b…`)

| Package | Instruction | Commands after the tool is installed | Time | Attempts | Output | Correct on the host | Loaded in the app |
|---|---|---|---|---|---|---|---|
| react-native-executorch 1.0.0 | package README → docs page "Exporting Custom Models" → `executorch-export-recipes` README; complete for this model | 1 (`exporter export yolo26 --size n --backend xnnpack`) | 50.7 s including creating the environment (80 packages) | 1 | `.pte` XNNPACK fp32, 9 805 376 B | yes: 29 of 29 detections on 6 images, score and box identical to PyTorch | Core ML variant: yes, iOS simulator; XNNPACK fp32: no (no manifest entry) |
| onnxruntime-react-native 1.24.3 | package README has none; Ultralytics docs | 1 (`yolo export format=onnx`) | 2.9 s (export step 0.8 s) | 1 | `.onnx`, 9 941 957 B | yes: 29 of 29 identical | yes, iOS simulator |
| react-native-fast-tflite 3.0.1 | package README says "find a `.tflite` model"; Ultralytics docs | 1 (`yolo export format=tflite`) | 20.5 s | 1 for fp32 (fp16 and full int8 come out of the same command and are unusable, C4) | `.tflite` fp32, 10 343 257 B | yes: 29 of 29 identical | yes, iOS simulator |

Accelerator variants from the same react-native-executorch recipe (one command each): Core ML fp16 28.3 s (works),
Vulkan fp16 18.3 s (byte-identical to the published file), MLX fp16 9.0 s (file is written, fails in the host
runtime), QNN (stops: needs the Qualcomm SDK), XNNPACK int8 (not run: the recipe downloads COCO val2017 for
calibration). Details in section 2.1.

### LLM: Qwen3 1.7B (`Qwen/Qwen3-1.7B` @ `70d244cc`, safetensors)

| Package | Instruction | Commands | Time of the successful run | Attempts | Output | Correct on the host | Loaded in the app |
|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9, `@react-native-ai/llama` 0.12.0 (same file) | llama.rn README links the llama.cpp quantize README; complete | 2 (convert, quantize) after cloning and building llama.cpp and installing its Python requirements | convert 27.3 s + quantize 11.1 s; setup: build 1 min 6 s, `pip install` 1 min 52 s | 1 | GGUF Q4_0, 1 229 459 648 B (f16 intermediate 4 069 679 552 B) | yes: f16 134 of 134 next tokens equal to the source; Q4_0 114 of 134 (85.1 %), published Q4_0 file 120 of 134 (89.6 %) | no |
| react-native-executorch 1.0.0 | same as for vision; the documented command does not finish for this model | 1 command in the end, after a workaround for the environment and a 3-line patch of the recipe | 5 min 48 s | 5 | `.pte` XNNPACK 8da4w, 1 316 322 176 B | yes: 117 of 134 (87.3 %), the published file gives the same 117 of 134 | no |
| react-native-litert-lm 0.8.2, expo-ai-kit 0.18.2 (same file) | package README has none; Google's "LiteRT PyTorch GenAI" page (`litert-torch export_hf`) | 1 | not finished for 1.7B on this host; 88 s for Qwen3 0.6B | 1.7B: 1, stopped by me (memory); 0.6B: 2 | 1.7B: none; 0.6B: `.litertlm` 4-bit, 343 670 784 B | 0.6B: loads and answers in LiteRT-LM 0.18.1; first word equal to the source in 5 of 5 prompts, full continuation in 1 of 5 | no |

### Embeddings: `BAAI/bge-small-en-v1.5` @ `5c38ec7c` (safetensors)

| Package | Instruction | Commands | Time | Attempts | Output | Correct on the host | Loaded in the app |
|---|---|---|---|---|---|---|---|
| llama.rn, `@react-native-ai/llama` | as for the LLM | 1 (convert) | 3.1 s | 1 | GGUF f16, 67 582 720 B | yes: cosine to the source 1.00000 on 7 texts | no |
| react-native-executorch 1.0.0 | no recipe for this model; the closest recipe (all-MiniLM-L6-v2) copied and edited in 3 places | 1 after the edit | 2 min 5 s (both variants, including the environment) | 1 | `.pte` fp32 133 081 472 B; int8 33 949 056 B | yes: fp32 cosine 1.00000; int8 minimum cosine 0.99940 | no |

Not run in this session: speech-to-text, text-to-speech, vision-language models, sherpa-onnx, whisper.rn, MediaPipe,
RunAnywhere (section 7). System wrappers (`@react-native-ai/apple`, expo-ai, expo-local-llm) do not load user models
(D4 tables, "Bring your own model: not-supported"); expo-ai-kit loads a `.litertlm` through `registerModel` (D4
tables, not re-checked here).

## 2. react-native-executorch 1.0.0

Where the instruction is: `node_modules/react-native-executorch/README.md` ("To export your own PyTorch models to
`.pte`, use ExecuTorch Export Recipes") and the docs page
`https://docs.swmansion.com/react-native-executorch/docs/core-and-advanced/exporting-custom-models` (version 1.0.x).
The page describes the contract (methods, shapes, `get_model_schema`, `inspectModel`) and sends the reader to the
recipes repository for the export itself; it gives no ExecuTorch version number, only that the export must be
compatible with the native runtime of the installed package.

Repository: `software-mansion-labs/executorch-export-recipes` @ `4536709d` (2026-12-15). Tools: `uv`, Python 3.10
(pinned by the repo), Git. Every recipe has its own locked environment.

Version of the runtime: react-native-executorch 1.0.0 ships ExecuTorch 1.6.0
(`third-party/include/executorch/runtime/core/version.h`). The recipes used here pin ExecuTorch **1.4.1**. Of the 70
recipe environments, 53 pin the PyPI wheel 1.4.1, 12 a 1.4.1 branch of the Software Mansion fork, 3 a 1.6.0 branch
of the fork, 1 the PyPI wheel 1.6.0 and 1 the wheel 1.3.1. The XNNPACK and Core ML
files exported with 1.4.1 loaded and gave the same results in the ExecuTorch 1.6.0 Python runtime (`executorch==1.6.0`
from PyPI). MLX files are version-bound (tool log, "Version 1.0.0" item 5); not tested here beyond section 2.1.

### 2.1 YOLO26n

```sh
git clone https://github.com/software-mansion-labs/executorch-export-recipes.git && cd executorch-export-recipes
uv run --locked exporter list --json                                  # creates the harness venv
uv run --locked exporter describe yolo26 --backend xnnpack --size n
uv run --locked --project exporter_models/yolo26 \
  exporter export yolo26 --size n --backend xnnpack --output-dir /tmp/cx/out/rne-yolo26n      # 50.7 s
```

Stack installed by the lock: torch 2.14.0.dev20260702, executorch 1.4.1, torchao 0.18.0, ultralytics 8.4.107,
coremltools 9.0. Output `yolo26n_640_xnnpack_fp32.pte`, 9 805 376 bytes, sha256 `c25e644c5337…`. The graph returns
`(boxes[300,4], scores[300], labels[300])`, the contract of the built-in object-detection pipeline.

For your own weights: the script loads `YOLO(f"yolo26{size}.pt")` from the working directory and downloads the
public file when it is missing (seen: `yolo26n.pt` appeared in the repo root). A fine-tune saved under that name in
the working directory is what the script would pick up; not tested with a real fine-tune.

Other backends, same command with `--backend`:

| Backend | Time | Result |
|---|---|---|
| `coreml` | 28.3 s | `yolo26n_640_coreml_fp16.pte`, 5 673 214 B (same size as the published file, different hash). Host: same detections as the published Core ML file; against PyTorch 29 of 29 matched, largest score difference 0.23, 28 detections above 0.25 instead of 29. Loaded in the app on the iOS simulator (section 5) |
| `vulkan` | 18.3 s | `yolo26n_640_vulkan_fp16.pte`, 4 986 756 B, sha256 `05f0bbad8a70…`: **byte-identical to the published file** (`yolo26n-640-rne-vulkan-fp16` in the manifest). Cannot run on the Mac |
| `mlx` | 9.0 s | `yolo26n_640_mlx_fp16.pte`, 5 117 064 B is written, but the host runtime fails on the first execution: `MLX execute failed: [gather] Got indices with invalid dtype. Indices must be integral.; CALL_DELEGATE execute failed at instruction 8: 0x1` (ExecuTorch 1.6.0; 1.4.1 reports `method->execute() failed with error 0x1`). The 1.0.0 registry has no MLX variant of YOLO26n. Not tried on a phone |
| `qnn` | 0.6 s | stops: `error[export_failed]: … QNN_SDK_ROOT is not set -- the QNN AOT compiler needs the Qualcomm AI Engine Direct SDK (see skills/backends/qnn).` Not pursued |
| `xnnpack` int8 | not run | the recipe calibrates on 300 COCO val2017 images and downloads the whole `val2017.zip` into `datasets/coco` of the working directory; skipped for disk space. The published int8 file was checked on the host instead: 29 of 29 matched, largest score difference 0.29, largest box difference 33 px |

### 2.2 Qwen3 1.7B

Five attempts. The first and the third are my mistakes in calling the tool; they are listed because nothing in
`--help` prevents them.

| # | Command (all in the repo root, `--size 1_7b --backend xnnpack --output-dir …`) | Result |
|---|---|---|
| 1 | `uv run --locked --project exporter_models/qwen3 exporter export qwen3 …` | started the default variant, which for this size is `bf16` (3.4 GB class), not the 4-bit file of the registry; stopped by me after a few seconds. `exporter describe` shows the default (`qwen_3_1_7b_xnnpack_bf16.pte`) |
| 2 | same + `--variant qwen_3_1_7b_xnnpack_8da4w.pte` | **environment does not build**, 4 min 42 s: the recipe pins ExecuTorch to a Git branch of the Software Mansion fork and `uv` builds it from source: `CMake Error at CMakeLists.txt:456 (message): The ExecuTorch repo must be cloned into a directory named exactly 'executorch'; found '226b47146'.` The checkout took 7.2 GB in the `uv` cache. The repo knows this for the Vulkan recipes (`skills/backends/vulkan/SKILL.md`, "the fork pin is not uv-buildable": build the fork by hand in a directory named `executorch`); the README does not say it also applies to the 15 recipes whose main environment pins the fork (all the LLM families, among them `qwen3`) |
| 3 | workaround: run the Qwen3 recipe in the environment of a recipe that uses the PyPI wheel of the same versions (`--project exporter_models/yolo26`; `docs/executorch-1.4.1-bump.md` states that the fork does not change XNNPACK lowering); `--variant qwen_3_1_7b_xnnpack_8da4w.pte` | `error[spec_invalid]: no variant with precision 'qwen_3_1_7b_xnnpack_8da4w.pte' in 'qwen_3' (have: bf16, 8da4w)`: `--variant` takes the precision, while `describe` lists variants by file name |
| 4 | same, `--variant 8da4w` | fails after 42.7 s in `torch.export`: `error[export_failed]: … Detected mismatch between the structure of 'inputs' and 'dynamic_shapes': 'inputs' has 1 elements, but 'dynamic_shapes' has 2 elements`. Before that it downloaded the checkpoint and wrote a 4.06 GB converted copy to `~/.cache/exporter_meta_checkpoints/` |
| 5 | same, after `rne-qwen3-wrapper.patch` (3 lines: `functools.wraps` on the wrapper the recipe puts around `Transformer.forward`, so that `torch.export` still sees the original signature) | **ok**, 5 min 48 s, `qwen_3_1_7b_xnnpack_8da4w.pte`, 1 316 322 176 B, sha256 `ec7eefd3af72…` (published file: 1 307 933 568 B) |

So the published recipe was not reproducible as documented on this host; whether the hand-built fork (the documented
recovery for Vulkan) would have avoided the error of attempt 4 was not tested. The export process had about 11 GB resident at the
moments I sampled it.

For your own fine-tune: the source is a Hugging Face repo id hard-coded per size in `exporter_models/qwen3/_params.py`
(`"source": "Qwen/Qwen3-1.7B"`) and fetched with `snapshot_download`; a local checkpoint or another repo needs an edit
of that file. The app also needs `tokenizer.json` and `tokenizer_config.json` next to the `.pte` (as in the manifest
entry of the published model). Not tested with a real fine-tune.

Earlier exports of the same model in this repo (ExecuTorch's own `export_llm` with a YAML config, not the recipes
repo): Vulkan 8da4w on 2026-11-25 (first file did not load on the phone, second did) and XNNPACK 8da8w on 2026-12-01,
`bench/tools/export/README.md`.

### 2.3 bge-small-en-v1.5

There is no recipe for this model. I copied `exporter_models/all_minilm_l6_v2` to a new directory and changed three
things (`rne-bge-from-minilm.diff`): the source id, the pooling (bge uses the `[CLS]` vector, MiniLM the mean) and
the names and token limit (510) in `config.json` / `schema.json`. Then:

```sh
uv run --locked --project exporter_models/bge_small_en_v1_5 \
  exporter export bge_small_en_v1_5 --backend xnnpack --all-variants --output-dir /tmp/cx/out/rne-bge   # 2 min 5 s
```

First attempt worked. What had to be known and is not in the docs page: the text-embedding pipeline passes token ids
without `[CLS]` / `[SEP]` (the graph adds them) and expects pooling and L2 normalisation inside the graph; I read it
from the MiniLM recipe. The int8 file needs the `quantized_decomposed::embedding_byte` kernel; the plain Python
runtime does not have it (`Failed to load method forward, error: 0x14: kernel
'quantized_decomposed::embedding_byte.dtype_out' not found`) until `executorch.kernels.quantized` is imported; the
recipe comments say the kernel is linked into the React Native runtime (not checked in the app).

## 3. The other formats

### 3.1 ONNX (onnxruntime-react-native 1.24.3)

`node_modules/onnxruntime-react-native/README.md` has no word on getting a model. Command from the Ultralytics docs,
environment `bench/tools/export/.venv-litert` (ultralytics 8.4.38, torch 2.15.0, onnx 1.22.0, onnxslim 0.1.99):

```sh
yolo export model=yolo26n.pt format=onnx imgsz=640      # 2.9 s; "ONNX: export success 0.8s", opset 20
```

`yolo26n.onnx`, 9 941 957 bytes (same size as the manifest file, different hash). No accelerator-specific export:
the execution provider is chosen at load time; which providers accept this graph is in the tool log (NNAPI Split
bug, C4 item 5).

### 3.2 LiteRT (react-native-fast-tflite 3.0.1)

README: "Find a TensorFlow Lite (`.tflite`) model" on tfhub.dev; nothing on conversion. Same environment
(tensorflow 2.19.0, onnx2tf 1.28.8, ai-edge-litert 1.3.0; the environment needs Python 3.12 because of the
TensorFlow cap, see `bench/tools/export/README.md`):

```sh
yolo export model=yolo26n.pt format=tflite imgsz=640    # 20.5 s (C4 measured about 60 s with a cold start)
```

`yolo26n_float32.tflite`, 10 343 257 bytes. The same command also writes `yolo26n_float16.tflite`, which C4 found
wrong (boxes of a neighbouring candidate), and with `int8=True` the full-integer files, which are unusable; only fp32
and the dynamic-range int8 file are usable (C4 log items 3 and 4). RF-DETR Nano needed 3 attempts and a graph rewrite
(C4). GPU / Core ML delegates are chosen at load time.

### 3.3 GGUF (llama.rn 0.13.0-rc.9, `@react-native-ai/llama` 0.12.0, RunAnywhere)

llama.rn README: "For get a GGUF model or quantize manually, see `quantize` documentation in llama.cpp." llama.cpp @
`7b923e60` (2026-12-16; the converter is newer than the llama.cpp inside llama.rn rc.9, which was not a problem on
the host; not checked in the app).

```sh
git clone --depth 1 https://github.com/ggml-org/llama.cpp && cd llama.cpp
cmake -B build -DLLAMA_CURL=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build build -j 10 --target llama-quantize llama-cli llama-completion llama-embedding      # clone + build 1 min 6 s
uv venv --python 3.12 venv && uv pip install --python venv/bin/python -r requirements/requirements-convert_hf_to_gguf.txt   # 1 min 52 s (torch 2.11.0, transformers 4.57.6)
venv/bin/python convert_hf_to_gguf.py <hf snapshot dir> --outfile qwen3-1.7b-f16.gguf --outtype f16   # 27.3 s
build/bin/llama-quantize qwen3-1.7b-f16.gguf qwen3-1.7b-q4_0.gguf Q4_0                                # 11.1 s
```

The input is a local directory with the safetensors, so a fine-tune goes in the same way. The chat template travels
inside the GGUF. Accelerators (Metal, OpenCL, Hexagon) are chosen at load time, nothing is baked into the file.
Embedding model, one command: `convert_hf_to_gguf.py <bge dir> --outfile bge-small-en-v1.5-f16.gguf --outtype f16`,
3.1 s.

### 3.4 `.litertlm` (react-native-litert-lm 0.8.2 = LiteRT-LM 0.18.1; expo-ai-kit `registerModel`)

The package README lists ready bundles and litert-community; no conversion instruction. Google's page "LiteRT
PyTorch GenAI" documents `litert-torch export_hf`; Qwen 3 is on its list of verified architectures. Environment:
Python 3.11, `pip install litert-torch torchvision ai-edge-litert` (14 s with a warm cache; litert-torch 0.11.1,
torch 2.14.1, transformers 5.27.1, ai-edge-litert 2.4.1, litert-quantizer 0.12.0, litert-lm-builder 0.20.1). The
litert-torch README lists Linux as the supported system; the tool ran on macOS.

```sh
litert-torch export_hf --model=<hf snapshot dir> --output_dir=<dir> --quantization_recipe=dynamic_wi4b32_afp32
```

- The docs page says the default quantisation is `dynamic_wi8_afp32`; in 0.11.1 the plan for Qwen3 (`--dry_run=True`)
  shows `dynamic_wi4b32_afp32` as the default set by the model extension, and the file has the 4-bit size with or
  without the flag.
- The plan also shows `cache_length 32771`, `prefill_lengths [128, 1024]`, `litert_lm_llm_metadata_override 'qwen3'`.
  The help text warns that the built-in metadata and chat template "may be wrong for custom fine-tunes" and names
  the flags to override them. Tokenizer and metadata are packed into the bundle by the same command.
- **Qwen3 1.7B, attempt 1: not finished.** After about 2.5 minutes (stage "Run LiteRT Converter Passes") the system
  had 11.8 GB of swap in use and 240 MB of free disk; I stopped the process. The machine had about 9 GB of free disk
  at the start and other work running. Not retried: the disk did not recover during the session.
- **Qwen3 0.6B (`Qwen/Qwen3-0.6B`), same command**, run under a watchdog (`guard.sh`): attempt 1 was stopped by the
  watchdog at the write stage (free disk under 1.2 GB; process at 24 GB of memory after 79 s); attempt 2 with 5 GB
  of free disk: **ok**, 88 s, `model.litertlm`, 343 670 784 bytes, peak process memory about 24 GB (`top`). A third
  run with `dynamic_wi8_afp32` was stopped by the watchdog for disk space again.

The Generative API README of litert-torch says conversion needs at least 32 GB of RAM; 24 GB for a 0.6B model and
the failed 1.7B run are consistent with that.

## 4. Host checks

Scripts in `bench/tools/export/custom-model/`; each runtime runs in the environment that has it.

**Detection (`yolo_parity.py`).** 6 images (the smoke image and the first 5 COCO val2017 files), letterbox 640, same
tensor for every runtime. Reference: the PyTorch model. Detections with score ≥ 0.25 are matched by class and
IoU ≥ 0.5.

| File | Runtime | Detections ≥ 0.25 (reference 29) | Matched | max \|Δscore\| | max \|Δbox\| |
|---|---|---|---|---|---|
| new `.pte` XNNPACK fp32 | ExecuTorch 1.4.1 and 1.6.0 (Python) | 29 | 29 | 0.0000 | 0.000 px |
| new `.onnx` / manifest `.onnx` | onnxruntime 1.24.3 | 29 | 29 | 0.0000 | 0.000 px |
| new `.tflite` fp32 / manifest file | ai-edge-litert 1.3.0 | 29 | 29 | 0.0000 | 0.000 px |
| new `.pte` Core ML fp16 | ExecuTorch 1.4.1 and 1.6.0 | 28 | 29 | 0.2299 | 2.1 px |
| published `.pte` Core ML fp16 | ExecuTorch 1.6.0 | 28 | 29 | 0.2299 | 2.1 px |
| published `.pte` XNNPACK int8 | ExecuTorch 1.6.0 | 28 | 29 | 0.2909 | 33.4 px |

Rows below the threshold come out in a different order in each runtime (ties in the top-300 selection), so the raw
tensors are not compared.

**LLM (`llm_parity.py`).** 5 chat prompts, thinking off, 32 new tokens from the source model (transformers, fp32,
greedy); the exported file gets the same token sequence and its top-1 next token is compared at each of the 134
positions.

| File | Runtime | Top-1 equal to the source | First new token equal |
|---|---|---|---|
| new GGUF f16 | llama-cpp-python 0.3.38 | 134 of 134 | 5 of 5 |
| new GGUF Q4_0 | same | 114 of 134 (85.1 %) | 4 of 5 |
| published GGUF Q4_0 (`qwen3-1.7b-gguf-q4_0`) | same | 120 of 134 (89.6 %) | 4 of 5 |
| new `.pte` 8da4w | ExecuTorch 1.4.1 / 1.6.0 | 116 / 117 of 134 (86.6 / 87.3 %) | 4 of 5 |
| published `.pte` 8da4w | ExecuTorch 1.6.0 | 117 of 134 (87.3 %) | 4 of 5 |

With 134 positions the differences between the 4-bit files are within noise. The published GGUF is 173 MB smaller
than mine, so it was quantised with other settings.

**`.litertlm` (`litertlm_check.py`).** LiteRT-LM's Python API (0.18.1, the runtime version of
react-native-litert-lm 0.8.2) gives no per-position scores, so this is a weaker check: free greedy generation of 32
tokens from the same prompt text, compared with the source's text.

| File | Loads | First word equal | Whole continuation equal |
|---|---|---|---|
| new Qwen3 0.6B 4-bit (against the 0.6B source) | yes, 0.3 s | 5 of 5 | 1 of 5; one answer is factually wrong ("The capital of France is **Bordeaux**") |
| published Qwen3 1.7B wi4b32 (against the 1.7B source), control | yes, 2.9 s | 4 of 5 | 0 of 5 |

This shows that the bundle loads, uses the right template and generates sensible text; it does not separate export
errors from the effect of 4-bit weights.

**Embeddings (`embed_parity.py`).** 7 texts; reference: transformers, `[CLS]` pooling, L2 norm.

| File | Runtime | Minimum cosine to the source | Largest difference in the 7×7 similarity matrix |
|---|---|---|---|
| new GGUF f16 | llama-cpp-python 0.3.38 | 1.00000 | 0.00062 |
| new `.pte` fp32 | ExecuTorch 1.4.1 | 1.00000 | 0.00000 |
| new `.pte` int8 | ExecuTorch 1.4.1 + quantized kernels | 0.99940 | 0.00779 |

## 5. Loaded in the app (iOS simulator only)

The bench app deletes a model file whose size differs from its bundled manifest, so without a new build only a file
with the size of an existing manifest entry can be tried. Three exports qualify. Smoke image, expected result "3
persons":

| Export | App on the simulator | Result |
|---|---|---|
| new `yolo26n.onnx` in place of `yolo26n-640-onnx-fp32` | `onnx` variant (debug), onnxruntime-react-native 1.24.3 | pass: 3 persons, 0.92 / 0.91 / 0.88, load 65 ms, e2e 136 ms |
| new `yolo26n_float32.tflite` in place of `yolo26n-640-litert-fp32` | same app, react-native-fast-tflite 3.0.1 | pass: 3 persons, 0.92 / 0.91 / 0.88, load 8 ms, e2e 149 ms |
| new `yolo26n_640_coreml_fp16.pte` as `yolo26n-640-rne-coreml-fp16` | `main` variant (release); **the build on the simulator is react-native-executorch 0.11.1**, not 1.0.0 | pass: 3 persons, 0.92 / 0.91 / 0.88, backend `coreml`, load 787 ms, e2e 43 ms |

The simulator's own files were restored afterwards (hashes checked) and the temporary Core ML folder removed. Plans
and results: `/tmp/cx/plans`, `/tmp/cx/simrun` (temporary). Not loaded in any app: the XNNPACK `.pte` files, both
GGUF files, the `.litertlm`, the bge files. They need manifest entries and a new build of `main`, which this session
did not do because the build tree is shared with the measurement sessions. The Android emulator was not started.

Indirect evidence for phones: the Vulkan export is byte-identical to the published file that the S23 measurements
used, and the LiteRT YOLO files measured on both phones are themselves exports made in this repo (C4).

## 6. What can be said, and what cannot

- For the vision model all three flows are one command and give a file that matches PyTorch exactly at fp32. ONNX
  is the fastest (3 s), LiteRT 21 s, react-native-executorch 51 s including its environment. The LiteRT command
  also emits two quantised files that are wrong; the react-native-executorch recipe has a tested int8 and
  accelerator variants, but they exist because the maintainers wrote a recipe for this exact architecture.
- For the LLM, GGUF worked on the first attempt with two commands. The react-native-executorch recipe needed five
  attempts, a workaround for its environment and a patch. `litert-torch` is one command but needs far more memory
  (24 GB for a 0.6B model) and did not finish for the 1.7B model on this machine.
- In react-native-executorch the accelerator is fixed in the file at export time (one export per backend), and the
  file is tied to the ExecuTorch version for MLX. In ONNX, LiteRT and GGUF one file serves every backend and the
  choice happens at load time. `.litertlm` is exported per target preset (`cpu_gpu` or `npu`).
- A model without a recipe (bge-small) went through in react-native-executorch after copying the nearest recipe and
  three edits; this worked because the architecture is the same family. Nothing here measures a model whose
  operators are not covered.
- Not covered by data: a real fine-tune, on-phone loading of the new LLM and embedding files, QNN, int8 calibration,
  any speech or vision-language model, sherpa-onnx, whisper.rn, MediaPipe, RunAnywhere.

## 7. Not run: plan and estimate

Estimates assume about 15 GB of free disk and no other heavy job on the Mac (this session had 9 to 19 GB and ran
out once).

| Item | What to run | Estimate |
|---|---|---|
| `.litertlm` for Qwen3 1.7B | same command on a host with free memory and disk; if it still fails, try `--cache_length=4096` (the published file's context) and record memory | 0.5 h |
| react-native-executorch Qwen3 with the hand-built fork | the documented recovery (`skills/backends/vulkan/SKILL.md`), to see whether attempt 4's error is specific to the PyPI wheel | 1 to 1.5 h (source build, 7 GB) |
| App load of the new LLM / embedding files | manifest entries + `main` build for simulator and emulator, smoke plans | 1.5 to 2 h, needs the build tree |
| YOLO26n XNNPACK int8 and QNN in react-native-executorch | int8: 1 command + COCO val2017 download; QNN: Qualcomm AI Engine Direct SDK on the Mac | 0.5 h + SDK setup |
| Speech-to-text, Whisper small fine-tune | whisper.rn: `whisper.cpp/models/convert-h5-to-ggml.py` (+ optional Core ML encoder); sherpa-onnx: `scripts/whisper/export-onnx.py`; react-native-executorch: `whisper` recipe; check WER on a few LibriSpeech files against transformers | 2 to 3 h |
| MediaPipe Tasks 1.2.2 | which tasks accept a custom `.tflite` / `.task` (object detector needs TFLite metadata; LLM Inference `.task` / `.litertlm`); export YOLO26n is not expected to fit the detector contract, to be confirmed | 1.5 to 2 h |
| sherpa-onnx TTS (Piper voice), RunAnywhere (GGUF over https, archives) | D4 lists the steps; run them once | 2 h |
| Vision-language (Gemma 4 E2B): GGUF + mmproj, `export_hf --task=image_text_to_text`, `gemma4_omni` recipe | large downloads and memory | 3 to 4 h |
| bge-small for ONNX and LiteRT | `optimum-cli export onnx`, `litert-torch` convert; same parity script | 0.5 h |

## 8. Side effects and housekeeping

- `uv cache prune` was run when the disk filled up (removed 435 MB of unused entries). Today's failed source checkout
  of the ExecuTorch fork (7.2 GB in `~/.cache/uv/git-v0`) and `~/.cache/exporter_meta_checkpoints/` (4.06 GB) were
  deleted. Two older fork checkouts from October in the same cache (4.8 GB) are not mine and were left.
- The `litert-torch` run pushed about 9 GB of other processes into swap; macOS had not released the swap files by
  the end of the session.
- Nothing in `node_modules`, the app, the manifest or the article was changed. Downloads went to a temporary
  Hugging Face cache (`HF_HOME=/tmp/cx/hf`, deleted). The user's own cache already holds Qwen3 1.7B from 2026-11-25
  (`~/.cache/huggingface/hub`, 3.8 GB, untouched), so a retry does not need to download it.
