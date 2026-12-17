# Methodology

How the benchmark measures, in one file. The plan it follows, with the numbering other docs cite, is in
[`PLAN.md`](PLAN.md); the exact formulas are in the code named in each section.

## What is compared

- **Libraries**: on-device AI libraries for React Native, each at one pinned version (the `toolVersion` field of every
  result; the list is in [`../results/README.md`](../results/README.md)).
- **Phones**: an iPhone 17 and a Galaxy S23. Numbers are compared **within one phone only**. Simulator and emulator
  runs are smoke checks, never results.
- **A system** is one library and version, one model file, one backend and one phone. Every table row and chart
  point is a system on a dataset.
- **Two levels of comparison**:
  - *Engine level* (plan section 2): the same model on several runtimes, same prompts and chat template, greedy
    decoding, 256 new tokens, prompts of 128 and 1024 input tokens. Tokens per second is used here because the
    tokenizer is the same.
  - *Task level* (plan section 3): each library with its best model in a size class on its best backend. Generation
    speed is in words per second, because tokenizers differ.
- **Developer level** (plan section 4): readiness to ship, per library and platform, in
  [`../data/developer-level/`](../data/developer-level) and [`data/D4-tables-ios.md`](data/D4-tables-ios.md),
  [`data/D4-tables-android.md`](data/D4-tables-android.md). Reported next to the measurements, never folded into them.

## Protocol of a measurement

| Rule | Value |
|---|---|
| Build | Release, on the phone, no debugger attached |
| Warm-up | Discarded runs before the timed ones, set per plan (`settings.warmups`); warm-up results are kept in the files with `repeat.warmup: true` and never enter a statistic |
| Timed runs | Set per plan (`settings.repeats`); latency tasks repeat each input, dataset tasks run each item once |
| Device state | On a charger, battery saver off, background apps closed; the driver reads the thermal state before and after a plan (`thermal/<planId>/thermal.json`) |
| Order | Systems interleaved in blocks where a plan holds several |
| Timing | Monotonic clock in the app layer around the public API call of the library, the same code path in every adapter (`bench/packages/harness-ts`) |
| Backend | Recorded by the adapter as what actually ran (`backend.kind`), next to what the plan asked for (`backend.requested`) |
| Models | Downloaded at run time; URL, size and SHA-256 of every file in [`../data/models/manifest.json`](../data/models/manifest.json) |

A run plan (`plans/<planId>.json` in a run directory, schema `bench/packages/schema/runplan.schema.json`) fixes the
adapter, model, backend, options, inputs, warm-ups and repeats. A measurement is a change of plan, not of adapter code.

Cool-phone reruns: the first task-level pass (`2026-11-16-d3-llm` to `2026-11-20-d3-vision`) ran the systems back to
back. It was repeated with a cool phone before every plan (`2026-11-24-thermal-*`, `2026-12-09-cool-rest`,
`2026-12-09-rne-cool-s23`); where both exist, the rerun is the one to use.

## Metrics

Timing and memory come from the result files; the definitions below are the ones of `bench/tools/report`
(`benchreport/stats.py`, formulas printed in every `report/report.md`).

| Metric | Definition |
|---|---|
| `e2eMs` | End-to-end time of one call, from the call to the complete result |
| `ttftMs` | Time to the first streamed token |
| `loadColdMs` | First `load()` of (adapter, model, backend) in the app process. The OS page cache is not evicted |
| `loadWarmMs` | Latest reload of the same triple |
| `engineMs`, `prefillMs`, `decodeMs` | Times the library reports itself, where it does |
| `wps` | Words per second: whitespace words of the answer (`<think>` blocks removed) / generation time; generation time = `e2eMs - ttftMs` when a first-token time exists |
| `prefillTokPerS`, `decodeTokPerS` | Engine level only: `tokens.in` / time to first token; (`tokens.out` - 1) / (`e2eMs - ttftMs`). Not computed when the token counts are estimates |
| `rtf` | Real-time factor: `e2eMs` / audio length (speech-to-text: input audio; text-to-speech: synthesized audio) |
| `firstAudioMs`, `tailLatencyMs` | Text-to-speech: time to the first audio. Live transcription: time from the end of the audio to the final text |
| `memLoadedMb`, `memPeakMb`, `memDisposedMb` | Memory minus the baseline of the app with no model (`memory.baselineMb` of the same result). iOS: `phys_footprint`; Android: PSS. `memPeakMb` = max(peak, loaded) - baseline, because the sampled peak can miss the load spike; the raw value is `memPeakRawMb` |
| Failures | Runs with an `error` or a failed sanity check / all timed runs |

Statistics over the timed runs of a system on a dataset: median, p90, IQR; 95 % CI of the median by percentile
bootstrap (1000 resamples, seed 0), resampling input items when there are at least two.

Quality is computed on the Mac by `bench/tools/scoring` from the outputs stored in the result files, joined with the
gold data by item id. One primary metric per task, with a bootstrap 95 % CI over items:

| Task | Dataset | Primary metric | Reference |
|---|---|---|---|
| Text generation | GSM8K 100, IFEval 100 | exact-match accuracy; strict prompt-level accuracy | own extraction; google-research IFEval (vendored) |
| Tool calling | BFCL v3, 100 cases (50 simple + 50 multiple) | AST accuracy | gorilla `ast_checker` (vendored) |
| Structured output | 100 own cases (`bench/data/structured-output`) | schema-valid rate; field F1 | contract in that directory's README |
| Speech-to-text | LibriSpeech test-clean / test-other 200 + 200, FLEURS 200, 10 long recordings | corpus WER | Whisper `EnglishTextNormalizer` (vendored) + jiwer |
| Text-to-speech | LJ Speech text: 100 sentences, 20 passages | intelligibility WER (Whisper large-v3 on the synthesized audio); MOS (UTMOSv2) | faster-whisper, UTMOSv2 |
| Embeddings | SciFact | nDCG@10; recall@10 | pytrec_eval |
| Image input | TextVQA 200 | soft VQA accuracy | mmf evaluator (vendored) |
| Classification | ObjectNet 1000 | top-1 | ImageNet mapping from the manifest |
| Detection | COCO val2017 500 | mAP@[.5:.95] | pycocotools |
| Faces | Open Images 300 | AP50 | pycocotools |
| OCR | TextOCR 150, DocLayNet 150 | CER | own, order-insensitive and reading order |

Datasets, subsets, seeds, hashes and licences: [`../data/datasets/README.md`](../data/datasets/README.md) and the
manifests next to it. Scorer details and versions: [`../tools/scoring/README.md`](../tools/scoring/README.md).

## Quality bars

Fixed before measuring (plan section 6). A result below a bar stays in the tables and charts, marked; nothing is
removed. In `scores.json` the bars are `flags`; in `summary.csv` the failing ones are in `flagsFailing`.

| Level | Rule |
|---|---|
| Engine level | A runtime stays within 3 percentage points of the best runtime on GSM8K and IFEval for the same model, else its speed carries a "lower quality" flag |
| Speech-to-text | WER on LibriSpeech test-clean of 10 % or less |
| Text-to-speech | Intelligibility WER of 5 % or less on the short sentences |
| Structured output | Schema-valid rate of 90 % or more |

## Limits to keep in mind when reading a number

- Two phones, one unit of each. Nothing here generalises to other devices without measuring them.
- Results of different phones are not comparable; neither are tokens per second across models.
- Memory is sampled; a short spike between samples is missed. `phys_footprint` and PSS are different metrics.
- `loadColdMs` is process-cold, not storage-cold.
- Quality metrics cannot be rescored from this repository alone: the datasets are fetched by script (licences), and
  synthesized audio and embedding vectors are not stored. The per-item scores in `scores.json` are what was computed
  from them.
- Some rows marked react-native-executorch 1.0.0 were measured on files or a library build that the released 1.0.0
  does not contain: the MLX rows of `2026-12-09-rne-mlxfix` (MLX backend rebuilt with a memory fix for issue #1687
  that no release contained on 2026-12-17; see [`tools/mlx-memory-fix.md`](tools/mlx-memory-fix.md)) and the Whisper rows of `2026-12-09-rne-whisper-dev` and `2026-12-11-rne-whisper-vulkan*` (re-exported
  model files). The run index in [`../results/README.md`](../results/README.md) says which run is which.
- The tool logs in [`tools/`](tools) describe every deviation, failure and workaround per library.
