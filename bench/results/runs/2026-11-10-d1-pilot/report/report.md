# Benchmark report

Generated 2026-12-17T15:56:52+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-10-d1-pilot`. 645 results (283 warm-ups skipped, 11 non-result JSONs, 0 unreadable) in 16 groups (system x dataset). Quality: `../../results/runs/2026-11-10-d1-pilot/scores.json`.

## Quality bars (plan section 6)

| Level | Rule | Flag id |
|---|---|---|
| Engine level | A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag | `engine-quality` |
| STT usability | WER on LibriSpeech test-clean <= 10 % | `stt-usable` |
| TTS usability | Intelligibility WER <= 5 % on the short LJ Speech sentences | `tts-usable` |
| Structured output | Schema-valid rate >= 90 % to be listed as "reliable" | `structured-reliable` |
| All tasks | Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed | – |

## Deviations

57 failed results in 3 systems (adapter x model x backend x phone), 7 plans not finished normally, 9 driver incidents, 5 thermal gate waits, 8 quality bars not met. Full list: [deviations.md](deviations.md).

## Developer level (plan section 4)

> Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the conclusion.

- android: [tables/developer-level-android.md](tables/developer-level-android.md) (13 tool(s))
- ios: [tables/developer-level-ios.md](tables/developer-level-ios.md) (14 tool(s))

Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).

## SM-S911B (android)

### LLM, short chat prompts (latency only)

x axis: median time to first token / word (ms); latency only

![chat-latency ](charts/android-sm-s911b__chat-latency.png) ([svg](charts/android-sm-s911b__chat-latency.svg))

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 62 | 0 | 425 [414, 443] | 474 | 59.3 | 4996 | 15160 | 9.75 (e2e-ttft) | 0.716 (3 inputs) | 1506 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 60 | 0 | 719 [717, 720] | 861 | 166 | – | 6934 | 15.2 (e2e-ttft) | 0.801 (3 inputs) | 3758 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | M | 60 | 0 | 1062 [1011, 1083] | 1350 | 140 | 10644 | 14571 | 9.88 (e2e-ttft) | 1.09 (3 inputs) | 1595 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 60 | 0 | 4905 [4901, 4908] | 4972 | 15.1 | – | 33264 | 4.19 (e2e-ttft) | 0.907 (3 inputs) | 2175 |

### LLM, GSM8K (100) / all

x axis: median e2e (ms); y axis: `gsm8k` primary metric

![gsm8k all](charts/android-sm-s911b__gsm8k__all.png) ([svg](charts/android-sm-s911b__gsm8k__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 20 | 0 | 9392 [9281, 10271] | 11236 | 1447 | – | 10.7 (e2e-ttft) | 0.808 (1 input) | 3758 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | M | 20 | 0 | 11940 [11561, 12387] | 12844 | 949 | 10644 | 8.90 (e2e-ttft) | 0.987 (1 input) | 1598 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 20 | 0 | 12869 [12740, 12911] | 13068 | 250 | 4941 | 8.41 (e2e-ttft) | 0.825 (1 input) | 1511 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 20 | 0 | 39071 [38964, 39579] | 40791 | 740 | – | 3.20 (e2e-ttft) | 0.907 (1 input) | 2175 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |

## iPhone 17 (ios)

### LLM, short chat prompts (latency only)

x axis: median time to first token / word (ms); latency only

![chat-latency ](charts/ios-iphone-17__chat-latency.png) ([svg](charts/ios-iphone-17__chat-latency.svg))

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 42 | 30.0 | 80.0 [76.1, 170] | 171 | 86.3 | 593 | 5583 | 23.2 (e2e-ttft) | 0.912 (3 inputs) | 2099 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 60 | 0 | 301 [228, 787] | 788 | 238 | 2201 | 4133 | 29.7 (e2e-ttft) | 0.939 (3 inputs) | 1008 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 45 | 28.6 | 610 [488, 684] | 685 | 187 | 900 | 10115 | 13.9 (e2e-ttft) | 0.89 (3 inputs) | 1733 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 60 | 0 | 1847 [1691, 3101] | 3166 | 366 | 1185 | 24967 | 4.84 (e2e-ttft) | 0.971 (3 inputs) | 2618 |

### LLM, GSM8K (100) / all

x axis: median e2e (ms); y axis: `gsm8k` primary metric

![gsm8k all](charts/ios-iphone-17__gsm8k__all.png) ([svg](charts/ios-iphone-17__gsm8k__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 20 | 0 | 4820 [4782, 4866] | 4879 | 102 | 2201 | 20.4 (e2e-ttft) | 0.938 (1 input) | 1008 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 14 | 30.0 | 4963 [4807, 5079] | 5115 | 290 | 593 | 19.8 (e2e-ttft) | 0.774 (1 input) | 2096 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 14 | 30.0 | 8804 [8595, 8865] | 8942 | 268 | 901 | 12.6 (e2e-ttft) | 0.971 (1 input) | 1733 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 20 | 0 | 36880 [36246, 38703] | 39948 | 3833 | 1185 | 3.64 (e2e-ttft) | 0.892 (1 input) | 2618 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |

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
