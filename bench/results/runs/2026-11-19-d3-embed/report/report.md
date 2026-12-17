# Benchmark report

Generated 2026-12-17T15:57:21+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-19-d3-embed`. 1720 results (0 warm-ups skipped, 21 non-result JSONs, 0 unreadable) in 10 groups (system x dataset). Quality: `../../results/runs/2026-11-19-d3-embed/scores.json`.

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

### Embeddings, SciFact retrieval / all

x axis: median e2e (ms); y axis: `retrieval` primary metric

![retrieval all](charts/android-sm-s911b__retrieval__all.png) ([svg](charts/android-sm-s911b__retrieval__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · gpu (opencl) | S | 172 | 0 | 3225 [3022, 3317] | 3553 | 557 | – | 453 | ndcg@10 63.6 % [59.0 %, 68.4 %] |  |
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · cpu | S | 172 | 0 | 5328 [5214, 5413] | 6080 | 718 | – | 295 | ndcg@10 63.4 % [58.5 %, 68.2 %] |  |
| llama.rn 0.13.0-rc.9 · all-minilm-l6-v2-gguf-f16 · cpu | S | 172 | 0 | 5609 [5582, 5634] | 5896 | 343 | – | 459 | ndcg@10 61.8 % [57.0 %, 66.5 %] |  |
| expo-ai-kit 0.18.2 · embeddinggemma-300m-mediapipe-aikit · cpu [native] | S | 172 | 0 | 23818 [23806, 23839] | 24314 | 169 | – | 224 | ndcg@10 62.0 % [57.1 %, 66.7 %] |  |

## iPhone 17 (ios)

### Embeddings, SciFact retrieval / all

x axis: median e2e (ms); y axis: `retrieval` primary metric

![retrieval all](charts/ios-iphone-17__retrieval__all.png) ([svg](charts/ios-iphone-17__retrieval__all.svg))

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · all-minilm-l6-v2-gguf-f16 · gpu (metal) | S | 172 | 0 | 124 [123, 125] | 130 | 7.06 | – | 140 | ndcg@10 61.8 % [56.9 %, 66.4 %] |  |
| expo-ai-kit 0.18.2 · apple-nlcontextualembedding-system · system [native] | System | 172 | 0 | 599 [593, 603] | 629 | 47.5 | – | 31.6 | ndcg@10 13.5 % [10.4 %, 16.7 %] |  |
| @react-native-ai/apple 0.12.0 · apple-nlcontextualembedding-system · system | System | 172 | 0 | 612 [603, 614] | 639 | 54.1 | – | 34.2 | ndcg@10 13.5 % [10.4 %, 16.7 %] |  |
| llama.rn 0.13.0-rc.9 · all-minilm-l6-v2-gguf-f16 · cpu | S | 172 | 0 | 622 [617, 629] | 672 | 58.9 | – | 126 | ndcg@10 61.8 % [56.9 %, 66.4 %] |  |
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · gpu (metal) | S | 172 | 0 | 919 [883, 944] | 1034 | 255 | – | 255 | ndcg@10 63.9 % [59.4 %, 68.7 %] |  |
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · cpu | S | 172 | 0 | 2489 [2430, 2541] | 2728 | 328 | – | 230 | ndcg@10 63.4 % [58.5 %, 68.2 %] |  |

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
