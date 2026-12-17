# Results

Raw output of the bench app, one JSON file per timed call, plus what is needed to read it: the run plans, driver
logs, device logs and scores.

- `smoke/<device>/`: single smoke runs from adapter development (phases A and B in `../docs/PLAN.md`). They show that a
  path works; their numbers are not results.
- `runs/<date>-<name>/`: one directory per measurement run. The date is the day the run was planned; a run can hold
  plans executed on later days (the plan id carries its own date).

Result files follow `../packages/schema/result.schema.json`. The scorers in `../tools/scoring` and the report in
`../tools/report` read these directories; nothing here is edited by hand.

## Index

Three files are generated from everything below by `report.py index` (`make index` at the repository root); read them
before opening single result files. Columns and examples: `../docs/RESULTS-GUIDE.md`.

| File | Content |
|---|---|
| `summary.csv` | One row per run x system x dataset x subset: medians of the timing and memory metrics, failures, quality score with its CI |
| `plans.csv` | One row per run x device x plan: adapter, model, backend, options, results, errors, thermal state, per-plan scores |
| `index.json` | The list of runs, the description of every column, and the counts of inference runs |
| `article-runs.json` | The runs the article takes its numbers from (`inArticle` in the tables) |

## Layout of a run

| Path | Content |
|---|---|
| `plans/measure-*.json`, `plans/smoke-*.json` | Run plans pushed to the phone (`../packages/schema/runplan.schema.json`): adapter, model, backend, inputs, warm-ups and repeats. `order-*.txt` lists the order in which a queue ran them |
| `ios-iphone-17/`, `android-galaxy-s23/` | Result files of that phone, named `<planId>__<adapter>__<model>.<backend>__<input>__r<repeat>.json` |
| `<device>/driver-logs/*.jsonl` | Journal of the host driver: launches, thermal readings, stalls, app deaths |
| `<device>/thermal/<planId>/thermal.json` | Thermal readings during a plan |
| `device-logs/logcat-*.txt` | Android log of a plan, reduced to the lines of the bench app (`../tools/driver/logfilter.py`) |
| `device-logs/console-*.txt` | Console output of the app on the iPhone |
| `scores.json` | Output of `score.py all` for the run: per-item scores, aggregates, bootstrap CIs |
| `scores-by-plan.json` | Scores per plan (`../tools/phone-kit/score-by-plan.py`), for runs where plans differ only in load options |
| `report/` | Generated report (`../tools/report`), only in the runs up to 2026-11-20 |

Side files of some tasks stay out of git because of their size: synthesized audio (`<device>/tts-audio/`) and
embedding vectors (`<device>/vectors/`). `scores.json` keeps the per-item scores computed from them.

Naming of sibling directories:

- `<run>-checks`: the smoke and pilot plans run before the full plans of `<run>`.
- `<run>-failed`: results of plans that did not complete or were replaced, kept with the reason in the sub-directory
  name (for example `opencl-instead-of-htp`, `failed-app-died`).

Device ids, the Apple team id and local paths are replaced by placeholders (`GALAXY_S23_SERIAL`, `IPHONE_17_UDID`,
`/path/to/on-device-ai-comparison`, ...).

## Runs

This repository holds the results of the library versions the comparison is pinned to: react-native-executorch 1.0.0,
llama.rn 0.13.0-rc.9, `@react-native-ai/llama` 0.12.0, react-native-litert-lm 0.8.2, RunAnywhere 0.20.27, whisper.rn
0.7.4, react-native-sherpa-onnx 0.4.4, MediaPipe Tasks 1.2.2, onnxruntime-react-native 1.24.3,
react-native-fast-tflite 3.0.1, `@react-native-ai/apple` 0.12.0, expo-ai 0.1.2, expo-local-llm 0.8.1 and expo-ai-kit
0.18.2. Results measured on other versions of these packages (earlier react-native-executorch releases, newer
releases used as controls) were removed, together with their plans, logs and score entries; a run from before
2026-12-07 therefore has no react-native-executorch rows, and the tool logs (`../docs/tools/`) still describe some of
the removed runs. The version of each result is in its `toolVersion` field.

Counts are result files per phone. Findings and numbers of each run are in the tool logs (`../docs/tools/`).

### Pilot, engine level, task level (first pass)

| Run | iPhone 17 | Galaxy S23 | What |
|---|---|---|---|
| `2026-11-10-premeasure`, `2026-11-10-genplan` | | | Checks of the measure mode and of the plan generator on the simulator and emulator |
| `2026-11-10-d1-pilot` | 434 | 494 | Pilot on Qwen3 1.7B: llama.rn, react-native-litert-lm |
| `2026-11-12-d2-engine` | 460 | 506 | Engine level: same model, different runtimes |
| `2026-11-16-d3-llm` | 2560 | 1600 | Text generation (GSM8K, IFEval) |
| `2026-11-17-d3-structured-tools` | 1100 | 800 | Structured output and tool calling |
| `2026-11-18-d3-stt` | 4290 | 3680 | Speech-to-text |
| `2026-11-19-d3-tts` | 480 | 480 | Text-to-speech |
| `2026-11-19-d3-embed` | 1032 | 688 | Embeddings and retrieval |
| `2026-11-19-d3-vlm` | 400 | 400 | Image input |
| `2026-11-20-d3-vision` | 8200 | 6700 | Vision and OCR |

### Accelerators and cool-phone reruns

| Run | iPhone 17 | Galaxy S23 | What |
|---|---|---|---|
| `2026-11-24-thermal-engine` | 480 | 624 | Engine level repeated on a cool phone |
| `2026-11-24-thermal-d3` | 18062 | 17053 | Task level repeated on a cool phone, in chunks; plans dated up to 2026-12-07 |
| `2026-11-24-accel-llama-hexagon` | | 1196 | llama.rn and `@react-native-ai/llama` on the Hexagon NPU |
| `2026-11-24-accel-ort-qnn` | | 1000 | onnxruntime-react-native with the QNN execution provider |
| `2026-11-24-accel-mediapipe-stt` | 1220 | 610 | MediaPipe speech-to-text on the GPU |

### Follow-up questions

| Run | iPhone 17 | Galaxy S23 | What |
|---|---|---|---|
| `2026-11-30-stt-decoding` | 1230 | 620 | whisper.rn with the temperature fallback off, against its default decoding |
| `2026-12-03-loci-ui` | | | The Loci app timed from its UI (not the bench harness; see its README) |

### react-native-executorch 1.0.0

| Run | iPhone 17 | Galaxy S23 | What |
|---|---|---|---|
| `2026-12-07-rne-100` (+ `-failed`) | 8700 | 8990 | The whole suite on 1.0.0 |
| `2026-12-08-mlx-memory-probe`, `2026-12-10-rne-mlx-prefill`, `2026-12-14-rne-mlx-1711` | 80, 36, 139 | | MLX memory and prefill probes |
| `2026-12-09-rne-mlxbase`, `2026-12-09-rne-mlxfix` (+ `-failed`) | 312, 1664 | | MLX backend before and after the memory fix |
| `2026-12-09-rne-whisper-dev` | 3080 | 3100 | Whisper re-export from the `v1.1.0-dev` files |
| `2026-12-09-rne-whisper-vulkan-check`, `2026-12-11-rne-whisper-vulkan` (+ `-smoke`), `-recheck` | | 5200, 620, 4800 | Whisper base.en on Vulkan: old file, re-exports, paired checks |
| `2026-12-09-cool-rest`, `2026-12-09-rne-cool-s23` | 800 | 100, 532 | Remaining cool-phone repeats |
| `2026-12-15-reverb-accel-s23` (+ `-checks`), `2026-12-15-reverb-accel-a16-checks` | | 360 | Reverb on XNNPACK, Vulkan and QNN; a cross-device check on a Galaxy A16 |
| `2026-12-16-rne-yolo-qnn-s23` (+ `-checks`) | | 1500 | YOLO26n on QNN, with XNNPACK and Vulkan in the same session |
| `2026-12-17-rne-engine-n20` (+ `-checks`) | 96 | 48 | Engine test of react-native-executorch 1.0.0 with 20 measured runs per prompt (4 rounds) |

### Coverage gaps

| Run | iPhone 17 | Galaxy S23 | What |
|---|---|---|---|
| `2026-12-11-mediapipe-embed` (+ `-checks`) | 172 | 172 | MediaPipe text embeddings |
| `2026-12-11-wrapper-tools` (+ `-checks`) | 800 | | Tool calling in expo-ai, expo-local-llm, `@react-native-ai/apple` |
| `2026-12-15-aikit018-tools` (+ `-checks`) | 200 | 100 | expo-ai-kit tool calling on 0.18.2 |
| `2026-12-14-llama-embed` (+ `-checks`) | 344 | 344 | Embeddings in the llama libraries |
| `2026-12-14-llama-tts` (+ `-checks`) | 480 | 480 | Text-to-speech in llama.rn rc.9 and `@react-native-ai/llama` 0.12.0 |
| `2026-12-14-runanywhere-ios`, `2026-12-14-runanywhere-gaps` (+ `-checks`) | 1198, 572 | 1372 | RunAnywhere on the iPhone and its missing tasks on both phones |
| `2026-12-14-mediapipe-detect` (+ `-checks`) | 2000 | 2000 | MediaPipe Object Detector |
