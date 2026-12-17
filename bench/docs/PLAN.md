# Benchmark plan and work items

Docs, code comments and commit messages in this repository refer to a benchmark plan ("plan section 3.2") and to work
items ("B6", "C5", "D3"). This file is the reference for both. The full planning notes were working
documents and are not published.

## Benchmark plan

The numbering below is the one the docs cite.

### 1. Measurement protocol

| Rule | Value |
|---|---|
| Build | Release only, on the phone, no debugger attached |
| Warm-up | 3 runs, discarded |
| Timed runs | 20 per input (fewer for long tasks such as full speech sets) |
| Statistics | Median, p90 and IQR; bootstrap 95 % CI for quality scores |
| Device state | On a charger, battery saver off, background apps closed |
| Order | Tools interleaved in blocks, not all runs of one tool in a row |
| Timing source | Monotonic clock in the app layer around the public API call, the same in every adapter |
| Phones | iPhone 17 and Galaxy S23; results are compared within one phone only. Simulator and emulator runs are smoke checks, not results |

Common metrics: cold and warm load time, end-to-end time, engine time where the library reports it, memory (iOS
`phys_footprint`, Android PSS, minus the baseline of the app with no model), file and app size, failures, and the
backend actually used with its thread count.

### 2. Engine level: same model, different runtimes

One model, several runtimes, so the cost of the runtime is visible. Same prompts and chat template, greedy decoding,
256 new tokens, prompts of 128 and 1024 input tokens. Tokens per second is allowed here because the tokenizer is the
same. Each runtime runs on its best backend and once on CPU only.

### 3. Task level: same inputs, each tool's best option

Each tool uses its best model within a size class on its best backend; every result is a point on a quality versus
latency chart per task per phone. Speed of text generation is counted in words per second, because tokenizers differ.
Models must have a licence that allows commercial use.

| Section | Task | Datasets (`bench/data/datasets`) |
|---|---|---|
| 3.1 | LLM text generation | GSM8K 100, IFEval 100 |
| 3.2 | Structured output and tool calling | 100 own cases (`bench/data/structured-output`), BFCL |
| 3.3 | Speech-to-text | LibriSpeech test-clean / test-other, FLEURS, long recordings |
| 3.4 | Text-to-speech | LJ Speech sentences and passages |
| 3.5 | Embeddings and retrieval | SciFact |
| 3.6 | Image input (VLM) | TextVQA 200 |
| 3.7 | Vision and OCR | COCO 500, ObjectNet, Open Images faces, TextOCR, DocLayNet |

### 4. Developer level: readiness to ship

Per tool per platform, reported next to the charts and never folded into them.

- **4.1 Readiness metrics**, countable and re-checkable on a recorded snapshot date: ready models, bring your own
  model, conversion effort, features out of the box, backends ready after install, install steps, Expo compatibility,
  example app, model management, build time and app size, platform parity, maintenance, licence clarity.
- **4.2 Qualitative rubric**, scored 0 / 1 / 2: docs, types, errors, API shape.
- **4.3 Indicative development time** and **4.4 adaptation data**: how long the adapter for a package took with an
  AI assistant, one pass, indicative only.

Data: `bench/data/developer-level/`, protocol in `data/D4-protocol.md`, tables in `data/D4-tables-*.md`.

### 6. Quality bars, fixed before measuring

| Level | Rule |
|---|---|
| Engine level | A runtime's quantized model stays within 3 percentage points of the best runtime on GSM8K and IFEval for the same model, otherwise its speed carries a "lower quality" flag |
| Speech-to-text | WER on LibriSpeech test-clean of 10 % or less to count as usable |
| Text-to-speech | Intelligibility WER of 5 % or less on the short LJ Speech sentences |
| Structured output | Schema-valid rate of 90 % or more to be listed as reliable |
| All tasks | Results below a bar stay in the charts, marked, never removed |

## Fixed decisions

The ones cited as "decision N":

- **Decision 4. Pinned versions.** Package versions are pinned and not raised mid-way. A package that does not work at
  its pinned version is a result.
- **Decision 5. One result schema** from the first smoke test (`bench/packages/schema`), so a measurement is a change of
  run plan, not of adapter code.
- **Decision 6. The backend is a result.** Every adapter records what actually ran (CPU / GPU / NPU / ANE / Core ML,
  threads).
- **Decision 9. Models are downloaded at run time**, not bundled; SHA-256 of every file is in
  `bench/data/models/manifest.json`.
- **Decision 10. Phones.** iPhone 17 and Galaxy S23, compared within one phone only.
- **Decision 11. Licences.** Models and packages with an open licence question (Q1 Cactus, Q2 LFM2.5, Q3 Hammer 2.1 and
  EfficientNetV2-S) are implemented last in their group and dropped if the answer is negative.

## Work items

### Phase A: react-native-executorch baseline

| Item | What |
|---|---|
| A1 | App skeleton `bench/apps/rn` (Expo prebuild, build variants, New Architecture) |
| A2 | `packages/schema` and `packages/harness-ts` (timer, result JSON, run plan, downloader with hashes) |
| A3 | Memory bridge (iOS `phys_footprint`, Android PSS) |
| A4 | LLM with streaming |
| A5 | Structured output and tool calling |
| A6 | Image input (VLM) |
| A7 | Speech-to-text, file and live |
| A8 | Text-to-speech |
| A9 | Embeddings |
| A10 | Vision models |
| A11 | Model manifest with hashes |
| A12 | Tool log `tools/react-native-executorch.md` |

### Phase B: adapters for the other packages

Scope: the package works in the app, no measurements yet. Each package has a tool log under `tools/`.

| Item | Package | Build variant |
|---|---|---|
| B1 | `@react-native-ai/apple` | `main` |
| B2 | whisper.rn | `main` |
| B3 | llama.rn | `main` |
| B4 | onnxruntime-react-native | `onnx` |
| B5 | react-native-fast-tflite | `onnx` |
| B6 | react-native-sherpa-onnx | `onnx` |
| B7 | expo-ai-kit | `native` |
| B8 | expo-local-llm | `main` |
| B9 | `@react-native-ai/llama` | `main` (planned as its own `callstack` variant, merged) |
| B10 | react-native-litert-lm | `main` |
| B11 | expo-ai | `main` |
| B12 | RunAnywhere | `main` on Android, `ra` on iOS |
| B13 | MediaPipe Tasks through `bench/native/mediapipe-bridge` | `native` |
| B14 | Cactus | not done |

**Definition of Done for one package** (the checklist at the top of each tool log):

- installed at the pinned version in its variant; the variant builds in release on iOS and Android, or the reason why
  not is recorded;
- model files from the manifest load;
- an adapter per task family passes the smoke input;
- the result JSON validates against the schema and the recorded backend matches what the package declares;
- simulator / emulator status is recorded;
- install log: steps from the official guide, edits outside app code, every blocker with its error text and fix;
- adaptation log: session time, turns, native builds, look-ups in docs and in package source, calls to APIs that do
  not exist, human interventions;
- known limits are written down.

**Build variants.** Packages that cannot share a binary are split into variants of the app (`main`, `onnx`, `native`,
`ra`); see `bench/apps/rn/variants.json` and `bench/README.md`. Citations of "plan 1.2" refer to this split.

### Phase C: datasets and tooling

| Item | What | Where |
|---|---|---|
| C1 | Dataset manifests with fixed ids, hashes and licences | `bench/data/datasets`, `data/C1-log.md` |
| C2 | 100 own structured-output cases | `bench/data/structured-output`, `data/C2-log.md` |
| C3 | 10 long recordings from LibriSpeech chapters | `bench/data/datasets`, `data/C3-log.md` |
| C4 | Model exports (YOLO26n and RF-DETR Nano to LiteRT, ONNX references) | `bench/tools/export`, `data/C4-log.md` |
| C5 | Scorers | `bench/tools/scoring`, `data/C5-log.md` |
| C6 | Report: bootstrap CI, Pareto charts, developer-level table | `bench/tools/report`, `data/C6-log.md` |
| C7 | Host driver: install, push a run plan, pull results, thermal readings | `bench/tools/driver` |

### Phase D: measurements

| Item | What | Results |
|---|---|---|
| D0 | Measure-plan generator | `bench/tools/plans` |
| D1 | Pilot on Qwen3 1.7B | `bench/results/runs/2026-11-10-d1-pilot` |
| D2 | Engine level (plan section 2) | `bench/results/runs/2026-11-12-d2-engine` |
| D3 | Task level (plan sections 3.1 to 3.7) | `bench/results/runs/2026-11-16-d3-llm` to `2026-11-20-d3-vision`, later runs listed in `bench/results/README.md` |
| D4 | Developer level (plan section 4) | `bench/data/developer-level`, `data/D4-*.md` |
| D5 | Repeat of the pilot and one sample per task on another day | not done |
