# Benchmark report

Generated 2026-12-17T15:57:24+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-19-d3-tts`. 960 results (0 warm-ups skipped, 17 non-result JSONs, 0 unreadable) in 8 groups (system x dataset). Quality: `../../results/runs/2026-11-19-d3-tts/scores.json`.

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

### TTS, LJ Speech text / passage

x axis: median real-time factor (e2e / audio length); y axis: `tts` primary metric

![tts passage](charts/android-sm-s911b__tts__passage.png) ([svg](charts/android-sm-s911b__tts__passage.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| runanywhere 0.20.27 · piper-en_US-lessac-medium-sherpa · cpu | S | 120 | 0 | 0.188 [0.183, 0.195] | 0.214 | 0.0288 | – | 948 | 317 | intelligibilityWer 1.0 % [0.4 %, 1.5 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.199 [0.193, 0.204] | 0.267 | 0.0506 | – | 1198 | 554 | intelligibilityWer 1.5 % [0.7 %, 2.5 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 1.37 [1.31, 1.42] | 1.82 | 0.372 | – | 7567 | 761 | intelligibilityWer 0.7 % [0.2 %, 1.2 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 1.50 [1.41, 1.55] | 1.98 | 0.457 | – | 8116 | 819 | intelligibilityWer 1.4 % [0.6 %, 2.4 %] |  |

### TTS, LJ Speech text / short

x axis: median real-time factor (e2e / audio length); y axis: `tts` primary metric

![tts short](charts/android-sm-s911b__tts__short.png) ([svg](charts/android-sm-s911b__tts__short.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| runanywhere 0.20.27 · piper-en_US-lessac-medium-sherpa · cpu | S | 120 | 0 | 0.188 [0.183, 0.195] | 0.214 | 0.0288 | – | 948 | 317 | intelligibilityWer 2.3 % [1.3 %, 3.6 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.199 [0.193, 0.204] | 0.267 | 0.0506 | – | 1198 | 554 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 1.37 [1.31, 1.42] | 1.82 | 0.372 | – | 7567 | 761 | intelligibilityWer 1.5 % [0.7 %, 2.5 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 1.50 [1.41, 1.55] | 1.98 | 0.457 | – | 8116 | 819 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |

## iPhone 17 (ios)

### TTS, LJ Speech text / passage

x axis: median real-time factor (e2e / audio length); y axis: `tts` primary metric

![tts passage](charts/ios-iphone-17__tts__passage.png) ([svg](charts/ios-iphone-17__tts__passage.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-avspeechsynthesizer-system · system | System | 120 | 0 | 0.0141 [0.0138, 0.0146] | 0.0379 | 0.00232 | – | 78.3 | 32.8 | intelligibilityWer 1.6 % [0.6 %, 3.1 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.127 [0.121, 0.134] | 0.167 | 0.0417 | – | 751 | 273 | intelligibilityWer 1.7 % [0.9 %, 2.7 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 0.237 [0.221, 0.251] | 0.317 | 0.0767 | – | 1385 | 573 | intelligibilityWer 1.4 % [0.6 %, 2.4 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 0.519 [0.512, 0.527] | 0.562 | 0.0393 | – | 2653 | 866 | intelligibilityWer 0.7 % [0.2 %, 1.2 %] |  |

### TTS, LJ Speech text / short

x axis: median real-time factor (e2e / audio length); y axis: `tts` primary metric

![tts short](charts/ios-iphone-17__tts__short.png) ([svg](charts/ios-iphone-17__tts__short.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-avspeechsynthesizer-system · system | System | 120 | 0 | 0.0141 [0.0138, 0.0146] | 0.0379 | 0.00232 | – | 78.3 | 32.8 | intelligibilityWer 1.7 % [0.9 %, 2.8 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.127 [0.121, 0.134] | 0.167 | 0.0417 | – | 751 | 273 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 0.237 [0.221, 0.251] | 0.317 | 0.0767 | – | 1385 | 573 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 0.519 [0.512, 0.527] | 0.562 | 0.0393 | – | 2653 | 866 | intelligibilityWer 1.5 % [0.7 %, 2.5 %] |  |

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
