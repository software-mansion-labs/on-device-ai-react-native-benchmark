# Benchmark report

Generated 2026-12-17T15:57:09+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-17-d3-structured-tools`. 1900 results (0 warm-ups skipped, 52 non-result JSONs, 0 unreadable) in 19 groups (system x dataset). Quality: `../../results/runs/2026-11-17-d3-structured-tools/scores.json`.

## Quality bars (plan section 6)

| Level | Rule | Flag id |
|---|---|---|
| Engine level | A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag | `engine-quality` |
| STT usability | WER on LibriSpeech test-clean <= 10 % | `stt-usable` |
| TTS usability | Intelligibility WER <= 5 % on the short LJ Speech sentences | `tts-usable` |
| Structured output | Schema-valid rate >= 90 % to be listed as "reliable" | `structured-reliable` |
| All tasks | Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed | – |

## Deviations

6 failed results in 4 systems (adapter x model x backend x phone), 0 plans not finished normally, 0 driver incidents, 0 thermal gate waits, 2 quality bars not met. Full list: [deviations.md](deviations.md).

## Developer level (plan section 4)

> Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the conclusion.

- android: [tables/developer-level-android.md](tables/developer-level-android.md) (13 tool(s))
- ios: [tables/developer-level-ios.md](tables/developer-level-ios.md) (14 tool(s))

Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).

## SM-S911B (android)

### Tool calling, BFCL simple + multiple / all

x axis: median e2e (ms); y axis: `bfcl` primary metric

![bfcl all](charts/android-sm-s911b__bfcl__all.png) ([svg](charts/android-sm-s911b__bfcl__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 3328 [3026, 3468] | 4147 | 993 | – | 0 (e2e-ttft) | 3855 | accuracy 32.0 % [23.0 %, 42.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 7974 [7166, 8491] | 12655 | 4094 | – | 0 (e2e-ttft) | 1926 | accuracy 93.0 % [88.0 %, 97.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 8203 [7526, 9178] | 12696 | 3756 | – | 0 (e2e-ttft) | 1948 | accuracy 94.0 % [89.0 %, 98.0 %] |  |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 98 | 2.00 | 36821 [35721, 38081] | 49997 | 10042 | 4230 | 0.449 (e2e) | 1300 | accuracy 85.0 % [77.0 %, 92.0 %] |  |

### Structured output (100 cases) / all

x axis: median e2e (ms); y axis: `structured` primary metric

![structured all](charts/android-sm-s911b__structured__all.png) ([svg](charts/android-sm-s911b__structured__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 5466 [5157, 6396] | 7671 | 2109 | – | 1.29 (e2e-ttft) | 3799 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 12626 [12290, 13209] | 16714 | 3550 | – | 0.864 (e2e-ttft) | 1942 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 13803 [13084, 14533] | 17794 | 5084 | – | 1644 (e2e-ttft) | 1969 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 55722 [48656, 61320] | 143610 | 62043 | – | 0.15 (e2e) | 2763 | schemaValidRate 76.0 % [68.0 %, 84.0 %] | structured-reliable |

## iPhone 17 (ios)

### Tool calling, BFCL simple + multiple / all

x axis: median e2e (ms); y axis: `bfcl` primary metric

![bfcl all](charts/ios-iphone-17__bfcl__all.png) ([svg](charts/ios-iphone-17__bfcl__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 1320 [1214, 1417] | 2426 | 558 | – | 0 (e2e/e2e-ttft) | 1052 | accuracy 89.0 % [82.0 %, 95.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 1498 [1421, 1593] | 2163 | 625 | – | 0 (e2e-ttft) | 1650 | accuracy 95.0 % [90.0 %, 99.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 2125 [2015, 2324] | 3235 | 811 | – | 0 (e2e-ttft) | 1658 | accuracy 93.0 % [88.0 %, 97.0 %] |  |

### Structured output (100 cases) / all

x axis: median e2e (ms); y axis: `structured` primary metric

![structured all](charts/ios-iphone-17__structured__all.png) ([svg](charts/ios-iphone-17__structured__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 99 | 1.00 | 1534 [1462, 1618] | 1947 | 376 | 0.683 | 15.6 (e2e) | 42.6 (stale) | schemaValidRate 99.0 % [97.0 %, 100.0 %] |  |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 99 | 1.00 | 1683 [1595, 1788] | 2229 | 586 | 1.65 | 23.3 (e2e-ttft) | 42.6 | schemaValidRate 99.0 % [97.0 %, 100.0 %] |  |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 100 | 0 | 1747 [1677, 1840] | 2173 | 503 | – | 3.20 (e2e) | 1401 | schemaValidRate 98.0 % [95.0 %, 100.0 %] |  |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 98 | 2.00 | 1869 [1757, 1947] | 2340 | 661 | 1.01 | 21.2 (e2e-ttft) | 32.5 | schemaValidRate 98.0 % [95.0 %, 100.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 3075 [2969, 3220] | 4462 | 881 | – | 2.40 (e2e-ttft) | 1652 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 3358 [3290, 3461] | 4225 | 760 | – | 2.73 (e2e-ttft) | 927 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 4051 [3830, 4236] | 5837 | 1484 | – | 5590 (e2e-ttft) | 1654 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 32408 [25109, 36617] | 95558 | 35928 | – | 0.294 (e2e) | 2147 | schemaValidRate 77.0 % [68.0 %, 85.0 %] | structured-reliable |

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
