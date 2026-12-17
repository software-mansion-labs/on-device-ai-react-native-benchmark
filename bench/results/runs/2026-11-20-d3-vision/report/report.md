# Benchmark report

Generated 2026-12-17T15:57:40+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-20-d3-vision`. 14900 results (0 warm-ups skipped, 67 non-result JSONs, 0 unreadable) in 33 groups (system x dataset). Quality: `../../results/runs/2026-11-20-d3-vision/scores.json`.

## Quality bars (plan section 6)

| Level | Rule | Flag id |
|---|---|---|
| Engine level | A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag | `engine-quality` |
| STT usability | WER on LibriSpeech test-clean <= 10 % | `stt-usable` |
| TTS usability | Intelligibility WER <= 5 % on the short LJ Speech sentences | `tts-usable` |
| Structured output | Schema-valid rate >= 90 % to be listed as "reliable" | `structured-reliable` |
| All tasks | Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed | – |

## Deviations

0 failed results in 0 systems (adapter x model x backend x phone), 0 plans not finished normally, 0 driver incidents, 0 thermal gate waits, 0 quality bars not met. Full list: [deviations.md](deviations.md).

## Developer level (plan section 4)

> Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the conclusion.

- android: [tables/developer-level-android.md](tables/developer-level-android.md) (13 tool(s))
- ios: [tables/developer-level-ios.md](tables/developer-level-ios.md) (14 tool(s))

Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).

## SM-S911B (android)

### Vision, ObjectNet classification / all

x axis: median e2e (ms); y axis: `classification` primary metric

![classification all](charts/android-sm-s911b__classification__all.png) ([svg](charts/android-sm-s911b__classification__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · mlkit-image-labeling-bundled · system [native] | System | 1000 | 0 | 154 [153, 156] | 182 | 29.8 | – | 110 | top1 5.2 % [3.5 %, 6.8 %] |  |

### Vision, COCO detection / all

x axis: median e2e (ms); y axis: `detection` primary metric

![detection all](charts/android-sm-s911b__detection__all.png) ([svg](charts/android-sm-s911b__detection__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 164 [163, 165] | 176 | 12.8 | – | 449 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · xnnpack [onnx] | S | 500 | 0 | 230 [228, 234] | 284 | 37.2 | – | 476 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-int8 · cpu [onnx] | S | 500 | 0 | 234 [233, 236] | 252 | 17.0 | – | 388 | mAP 43.3 % [42.3 %, 47.2 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · cpu [onnx] | S | 500 | 0 | 249 [247, 250] | 263 | 13.9 | – | 417 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · gpu [onnx] | S | 500 | 0 | 256 [254, 258] | 272 | 23.2 | – | 461 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 513 [509, 517] | 572 | 56.4 | – | 557 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · xnnpack [onnx] | S | 500 | 0 | 897 [893, 902] | 968 | 75.3 | – | 756 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp16 · cpu [onnx] | S | 500 | 0 | 1771 [1768, 1775] | 1898 | 101 | – | 560 | mAP 41.9 % [40.5 %, 46.0 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp32 · cpu [onnx] | S | 500 | 0 | 1877 [1874, 1879] | 1936 | 44.7 | – | 519 | mAP 50.4 % [49.4 %, 54.2 %] |  |

### Vision, Open Images faces / all

x axis: median e2e (ms); y axis: `faces` primary metric

![faces all](charts/android-sm-s911b__faces__all.png) ([svg](charts/android-sm-s911b__faces__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · gpu [native] | S | 300 | 0 | 14.0 [13.4, 14.7] | 21.7 | 6.48 | – | 176 | AP50 42.1 % [35.7 %, 48.3 %] |  |
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · cpu [native] | S | 300 | 0 | 14.3 [13.7, 14.7] | 22.1 | 5.89 | – | 93.1 | AP50 39.0 % [33.1 %, 44.8 %] |  |
| expo-ai-kit 0.18.2 · mlkit-face-detection-bundled · system [native] | System | 300 | 0 | 59.9 [57.2, 62.1] | 80.5 | 21.5 | – | 92.5 | AP50 64.7 % [58.4 %, 71.1 %] |  |

### OCR, DocLayNet pages / document

x axis: median e2e (ms); y axis: `ocr` primary metric

![ocr-document document](charts/android-sm-s911b__ocr-document__document.png) ([svg](charts/android-sm-s911b__ocr-document__document.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · mlkit-text-recognition-v2-latin-system · system [native] | System | 150 | 0 | 315 [297, 334] | 547 | 177 | – | 140 | cer 19.9 % [16.0 %, 24.4 %] |  |

### OCR, TextOCR scene text / scene

x axis: median e2e (ms); y axis: `ocr` primary metric

![ocr-scene scene](charts/android-sm-s911b__ocr-scene__scene.png) ([svg](charts/android-sm-s911b__ocr-scene__scene.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · mlkit-text-recognition-v2-latin-system · system [native] | System | 150 | 0 | 69.0 [66.1, 72.4] | 105 | 22.6 | – | 131 | cer 45.5 % [38.9 %, 53.9 %] |  |

## iPhone 17 (ios)

### Vision, ObjectNet classification / all

x axis: median e2e (ms); y axis: `classification` primary metric

![classification all](charts/ios-iphone-17__classification__all.png) ([svg](charts/ios-iphone-17__classification__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-vision-classify-image-system · system [native] | System | 1000 | 0 | 22.0 [21.9, 22.3] | 41.2 | 8.04 | – | 126 | top1 1.2 % [0.5 %, 2.1 %] |  |

### Vision, COCO detection / all

x axis: median e2e (ms); y axis: `detection` primary metric

![detection all](charts/ios-iphone-17__detection__all.png) ([svg](charts/ios-iphone-17__detection__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · coreml [onnx] | S | 500 | 0 | 69.6 [69.2, 70.2] | 75.7 | 6.13 | – | 436 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · coreml [onnx] | S | 500 | 0 | 85.5 [85.1, 86.0] | 91.0 | 6.00 | – | 1369 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 99.0 [98.5, 99.6] | 107 | 6.73 | – | 441 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-int8 · cpu [onnx] | S | 500 | 0 | 109 [108, 109] | 115 | 7.51 | – | 405 | mAP 43.0 % [42.1 %, 47.0 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · cpu [onnx] | S | 500 | 0 | 147 [147, 148] | 154 | 7.43 | – | 405 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-int8 · coreml [onnx] | S | 500 | 0 | 159 [158, 160] | 175 | 14.9 | – | 940 | mAP 43.0 % [42.1 %, 47.0 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · coreml [onnx] | S | 500 | 0 | 203 [202, 204] | 214 | 13.3 | – | 947 | mAP 43.5 % [42.7 %, 47.5 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 224 [223, 224] | 232 | 10.1 | – | 460 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp16 · coreml [onnx] | S | 500 | 0 | 523 [522, 523] | 544 | 10.6 | – | 718 | mAP 42.9 % [41.3 %, 46.9 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp32 · coreml [onnx] | S | 500 | 0 | 524 [523, 525] | 544 | 10.4 | – | 673 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp16 · cpu [onnx] | S | 500 | 0 | 527 [526, 528] | 545 | 13.7 | – | 456 | mAP 44.0 % [42.6 %, 47.8 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp32 · cpu [onnx] | S | 500 | 0 | 530 [529, 530] | 546 | 11.8 | – | 409 | mAP 50.4 % [49.4 %, 54.2 %] |  |

### Vision, Open Images faces / all

x axis: median e2e (ms); y axis: `faces` primary metric

![faces all](charts/ios-iphone-17__faces__all.png) ([svg](charts/ios-iphone-17__faces__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · cpu [native] | S | 300 | 0 | 5.71 [5.56, 5.86] | 7.43 | 1.20 | – | 86.0 | AP50 38.1 % [32.5 %, 44.4 %] |  |
| expo-ai-kit 0.18.2 · apple-vision-face-rectangles-system · system [native] | System | 300 | 0 | 6.85 [6.67, 7.08] | 9.21 | 2.02 | – | 84.4 | AP50 54.1 % [47.5 %, 60.5 %] |  |
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · gpu [native] | S | 300 | 0 | 7.64 [7.55, 7.71] | 10.2 | 1.11 | – | 328 | AP50 41.3 % [35.5 %, 48.1 %] |  |

### OCR, DocLayNet pages / document

x axis: median e2e (ms); y axis: `ocr` primary metric

![ocr-document document](charts/ios-iphone-17__ocr-document__document.png) ([svg](charts/ios-iphone-17__ocr-document__document.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-vision-text-recognition-system · system [native] | System | 150 | 0 | 584 [521, 666] | 968 | 405 | – | 183 | cer 14.7 % [11.9 %, 17.8 %] |  |

### OCR, TextOCR scene text / scene

x axis: median e2e (ms); y axis: `ocr` primary metric

![ocr-scene scene](charts/ios-iphone-17__ocr-scene__scene.png) ([svg](charts/ios-iphone-17__ocr-scene__scene.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-vision-text-recognition-system · system [native] | System | 150 | 0 | 87.5 [82.6, 95.2] | 199 | 50.0 | – | 135 | cer 36.5 % [27.8 %, 47.7 %] |  |

## Formulas

- Latency statistics use runs without `error` (a sanity fail is still timed); warm-ups (`repeat.warmup`) are dropped.
- Median, p90 (linear interpolation) and IQR = p75 - p25 over all timed runs of a group; 95 % CI of the median: percentile bootstrap, 1000 resamples, numpy default_rng seed 0; the resampling unit is the input item when a group has >= 2 items (repeats of one input are correlated), else the run. No CI with fewer than 2 values.
- Failures % = runs with `error` or `sanity: fail` / all non-warm-up runs of the group.
- Words per second = whitespace words of the answer (`output.text`; structured `output.raw`; `<think>` removed) / generation time, generation time = e2eMs - ttftMs (harness clock) when ttftMs exists, else library decodeMs, else e2eMs; the basis is listed per group. Words, never tokens (plan 3).
- Token speeds (engine task only; tokens/s is fair there between rows of the same model, because those runtimes share the model and tokenizer, plan 2; across models the tokenizers differ): prefill tok/s = `tokens.in` / ttft s, else / library `prefillMs` when ttftMs is missing; decode tok/s = (`tokens.out` - 1) / (e2eMs - ttftMs) s, else / library `decodeMs` when ttftMs is missing (the first token belongs to the prefill); the basis is listed per group. Not computed when `tokens.source` is `estimate`, `tokens.in` is missing (prefill) or `tokens.out` < 2 (decode). `tokens in` / `tokens out` = recorded counts, median (min-max per input), so an output shorter than the planned 256 new tokens is visible; `< 256` marks an input where any run produced fewer.
- RTF = e2eMs / audio length (`input.durationMs`, else `output.audioDurationMs`; TTS: synthesised audio length).
- Sustained (column `sustained r1/r10`, CSV `sustained`) = e2e(run 1) / e2e(run 10) of one input with >= 10 timed repeats in `repeat.index` order, median over inputs (plan 1: speed of run 10 / run 1; < 1 = run 10 slower); shown when a group has such an input.
- Per input (latency-only tasks): the pooled row of a group mixes inputs; `tables/results.md` lists each input under the pooled table and `tables/results-by-input.csv` has every group x input, with the same statistics (one item: the CI resamples the runs). Charts stay pooled.
- Memory = loaded / peak / disposed minus `memory.baselineMb` of the same result (iOS phys_footprint, Android PSS). The `mem MB max(peak, loaded)` column (CSV `memPeakMb`) is max(peakMb, loadedMb) - baseline per result: the sampled `peakMb` is below `loadedMb` in many results (probe cadence misses the load spike; counted in deviations.md), so the raw peak understates memory; the raw value is CSV `memPeakRawMb`.
- Size class (plan 3): S <= 1B params (or <= 700 MB on disk), M <= 2.5B (<= 1.8 GB), L <= 4B (<= 3 GB), System = OS model; params from `bench/data/models/manifest.json`, file size when params are missing; > 4B is shown as `>L`.
- Quality = the scorer's primary metric with its bootstrap CI (`scores.json`); flags failing in any subset of the same scorer task mark the system in every chart of that task (hollow marker, `[!flag]` suffix).
- Pareto front: points not dominated in (lower latency, better quality), drawn as a step line; computed over all points including flagged ones.
