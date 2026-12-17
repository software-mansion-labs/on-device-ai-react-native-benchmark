# Benchmark report

Generated 2026-12-17T15:57:04+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-16-d3-llm`. 3770 results (390 warm-ups skipped, 79 non-result JSONs, 0 unreadable) in 39 groups (system x dataset). Quality: `../../results/runs/2026-11-16-d3-llm/scores.json`.

## Quality bars (plan section 6)

| Level | Rule | Flag id |
|---|---|---|
| Engine level | A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag | `engine-quality` |
| STT usability | WER on LibriSpeech test-clean <= 10 % | `stt-usable` |
| TTS usability | Intelligibility WER <= 5 % on the short LJ Speech sentences | `tts-usable` |
| Structured output | Schema-valid rate >= 90 % to be listed as "reliable" | `structured-reliable` |
| All tasks | Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed | – |

## Deviations

25 failed results in 4 systems (adapter x model x backend x phone), 1 plans not finished normally, 2 driver incidents, 0 thermal gate waits, 13 quality bars not met. Full list: [deviations.md](deviations.md).

## Developer level (plan section 4)

> Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the conclusion.

- android: [tables/developer-level-android.md](tables/developer-level-android.md) (13 tool(s))
- ios: [tables/developer-level-ios.md](tables/developer-level-ios.md) (14 tool(s))

Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).

## SM-S911B (android)

### LLM, short chat prompts (latency only)

x axis: median time to first token / word (ms); latency only

![chat-latency ](charts/android-sm-s911b__chat-latency.png) ([svg](charts/android-sm-s911b__chat-latency.svg))

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 90 | 0 | 506 [504, 508] | 777 | 185 | – | 1934 | 18.8 (e2e-ttft) | 3730 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 90 | 0 | 723 [714, 739] | 787 | 41.1 | – | 3096 | 9.97 (e2e-ttft) | 1952 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 90 | 0 | 947 [936, 961] | 1020 | 54.0 | – | 3276 | 9.87 (e2e-ttft) | 1949 |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 90 | 0 | 3290 [3181, 3350] | 3555 | 300 | – | 6498 | 7.08 (e2e-ttft) | 1300 |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 90 | 0 | 4507 [4139, 4525] | 4663 | 588 | – | 8285 | 4.89 (e2e-ttft) | 2057 |

### LLM, GSM8K (100) / all

x axis: median e2e (ms); y axis: `gsm8k` primary metric

![gsm8k all](charts/android-sm-s911b__gsm8k__all.png) ([svg](charts/android-sm-s911b__gsm8k__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 5764 [5240, 6251] | 10487 | 3506 | – | 11.7 (e2e-ttft) | 3730 | accuracy 64.0 % [54.0 %, 73.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 8874 [8433, 9462] | 14660 | 3806 | – | 7.48 (e2e-ttft) | 1892 | accuracy 60.0 % [50.0 %, 69.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 9236 [8634, 10284] | 14048 | 4480 | – | 7.29 (e2e-ttft) | 1943 | accuracy 66.0 % [56.0 %, 75.0 %] |  |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 19843 [18528, 21349] | 31627 | 6431 | – | 4.66 (e2e-ttft) | 1290 | accuracy 64.0 % [55.0 %, 73.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 21588 [19221, 27213] | 48260 | 16330 | – | 3.52 (e2e-ttft) | 2879 | accuracy 63.0 % [54.0 %, 72.0 %] |  |

### LLM, IFEval (100) / all

x axis: median e2e (ms); y axis: `ifeval` primary metric

![ifeval all](charts/android-sm-s911b__ifeval__all.png) ([svg](charts/android-sm-s911b__ifeval__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 4090 [3782, 5996] | 17066 | 6568 | – | 15.4 (e2e-ttft) | 3750 | promptStrict 60.0 % [50.0 %, 69.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 9561 [7794, 13599] | 43857 | 16811 | – | 9.19 (decodeMs/e2e-ttft) | 1925 | promptStrict 66.0 % [57.0 %, 75.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 10768 [7814, 12283] | 43970 | 15170 | – | 9.56 (e2e-ttft) | 1907 | promptStrict 64.0 % [54.0 %, 73.0 %] | engine-quality |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 17746 [15366, 20231] | 52999 | 17681 | – | 4.37 (e2e-ttft) | 2854 | promptStrict 55.0 % [45.0 %, 65.0 %] | engine-quality |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 18309 [15510, 22502] | 66648 | 29168 | – | 6.27 (e2e/e2e-ttft) | 1289 | promptStrict 62.0 % [53.0 %, 71.0 %] | engine-quality |

## iPhone 17 (ios)

### LLM, short chat prompts (latency only)

x axis: median time to first token / word (ms); latency only

![chat-latency ](charts/ios-iphone-17__chat-latency.png) ([svg](charts/ios-iphone-17__chat-latency.svg))

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 90 | 0 | 187 [185, 190] | 218 | 12.7 | – | 1263 | 22.5 (e2e-ttft) | 1632 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 90 | 0 | 234 [222, 250] | 293 | 42.0 | – | 890 | 36.1 (e2e-ttft) | 1054 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 90 | 0 | 296 [294, 300] | 327 | 20.5 | – | 1434 | 20.7 (e2e-ttft) | 1633 |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 90 | 0 | 317 [309, 328] | 360 | 25.3 | – | 975 | 68.7 (e2e-ttft) | 464 |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 90 | 0 | 372 [365, 385] | 426 | 37.5 | – | 1206 | 51.1 (e2e-ttft) | 42.0 |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 90 | 0 | 377 [366, 399] | 465 | 53.5 | – | 1240 | 49.4 (e2e-ttft) | 45.1 |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 90 | 0 | 392 [377, 398] | 448 | 37.4 | – | 1276 | 49.5 (e2e-ttft) | 46.3 |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 90 | 0 | 1556 [1552, 1560] | 1612 | 23.5 | – | 5487 | 4.45 (e2e-ttft) | 1173 |

### LLM, GSM8K (100) / all

x axis: median e2e (ms); y axis: `gsm8k` primary metric

![gsm8k all](charts/ios-iphone-17__gsm8k__all.png) ([svg](charts/ios-iphone-17__gsm8k__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 99 | 1.00 | 2022 [1878, 2213] | 2986 | 1156 | 6.55 | 53.5 (e2e-ttft) | 1467 | accuracy 63.0 % [54.0 %, 73.0 %] | engine-quality |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 99 | 1.00 | 2199 [2043, 2486] | 4433 | 1243 | 0.719 | 40.5 (e2e-ttft) | 16.3 | accuracy 68.0 % [59.0 %, 78.0 %] |  |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 99 | 1.00 | 2296 [2130, 2652] | 4053 | 1327 | 0.927 | 37.0 (e2e-ttft) | 17.7 | accuracy 60.0 % [50.0 %, 69.0 %] | engine-quality |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 99 | 1.00 | 2473 [2215, 2796] | 4544 | 1389 | 0.804 | 37.0 (e2e-ttft) | 21.8 (stale) | accuracy 68.0 % [59.0 %, 78.0 %] |  |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 2922 [2484, 3343] | 6420 | 2220 | – | 20.8 (e2e-ttft) | 1051 | accuracy 62.0 % [53.0 %, 71.0 %] | engine-quality |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 3550 [3171, 3838] | 5470 | 1610 | – | 16.2 (e2e-ttft) | 1629 | accuracy 61.0 % [51.0 %, 70.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 3678 [3416, 4124] | 5583 | 1877 | – | 16.2 (e2e-ttft) | 1635 | accuracy 67.0 % [57.0 %, 76.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 18886 [16541, 22315] | 35186 | 12175 | – | 3.51 (e2e-ttft) | 2202 | accuracy 63.0 % [54.0 %, 72.0 %] | engine-quality |

### LLM, IFEval (100) / all

x axis: median e2e (ms); y axis: `ifeval` primary metric

![ifeval all](charts/ios-iphone-17__ifeval__all.png) ([svg](charts/ios-iphone-17__ifeval__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 1838 [1509, 3206] | 10490 | 4918 | – | 30.0 (e2e-ttft) | 1051 | promptStrict 60.0 % [51.0 %, 69.0 %] | engine-quality |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 94 | 6.00 | 2849 [2378, 3325] | 4081 | 2060 | 7.40 | 55.7 (e2e-ttft) | 46.9 | promptStrict 55.0 % [46.0 %, 64.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 4065 [3086, 6320] | 17437 | 6861 | – | 20.8 (decodeMs/e2e-ttft) | 1636 | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 4122 [3052, 5460] | 17231 | 7651 | – | 22.1 (e2e-ttft) | 1633 | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 95 | 5.00 | 4138 [2924, 5169] | 8882 | 4725 | 0.713 | 45.5 (e2e-ttft) | 6.81 (stale) | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 95 | 5.00 | 4496 [3026, 5475] | 9043 | 4920 | 0.787 | 44.4 (e2e-ttft) | 5.98 (stale) | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 95 | 5.00 | 4784 [3287, 6329] | 9401 | 5510 | 0.951 | 41.5 (e2e-ttft) | 6.41 | promptStrict 62.0 % [52.0 %, 71.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 13653 [11241, 16021] | 46984 | 16689 | – | 4.55 (e2e-ttft) | 2205 | promptStrict 55.0 % [45.0 %, 65.0 %] | engine-quality |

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
