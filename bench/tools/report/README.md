# bench/tools/report (C6)

Builds the benchmark report from a results directory: latency statistics with bootstrap 95 % CIs, quality joined
from the C5 `scores.json`, one Pareto chart (quality vs latency) per task per phone, a results table with CIs, a
developer-level table per platform and a list of every deviation (`bench/docs/PLAN.md` sections 1, 3, 4,
6 and 7 step 8). Log, decisions and test output: `bench/docs/data/C6-log.md`.

## Setup (Mac only)

```sh
cd bench/tools/report
uv venv --python 3.12 .venv
VIRTUAL_ENV=$PWD/.venv uv pip install -r requirements.txt     # numpy, matplotlib, pytest (pinned)
.venv/bin/python -I -m pytest -q                             # 26 tests, offline, ~6 s
```

`requirements.txt` is compiled with `uv pip compile --python-version 3.12 requirements.in`. `.venv/` is gitignored.
No network at run time. Always `python -I`.

## Commands

```sh
# measurement run (after `score.py all --runs <dir>` wrote <dir>/scores.json)
.venv/bin/python -I report.py build --runs ../../results/runs/<date> [--scores [f.json]] [--out dir] \
    [--phones "iPhone 17" SM-S911B] [--tasks gsm8k stt] [--no-charts]
# smoke dirs: no quality, latency-only charts, deviation list incl. smoke-catalog coverage
.venv/bin/python -I report.py build --runs ../../results/smoke/ios-iphone-17 --smoke --out /tmp/c6-report/ios-iphone-17
# dry run: groups, n, failures, missing quality, missing developer-level files, chart count
.venv/bin/python -I report.py check --runs ../../results/runs/<date>
# index of all runs: ../../results/summary.csv, plans.csv, index.json (no timestamp; --check compares with a fresh build)
.venv/bin/python -I report.py index [--results ../../results] [--check]
```

Options: `--manifest` (default `bench/data/models/manifest.json`, for size class and licence), `--dev-level`
(default `bench/data/developer-level/`), `--catalog` (default `bench/tools/driver/smoke-catalog.json`, smoke only).
`--scores` without a path = `<first runs dir>/scores.json` (the default anyway, except with `--smoke`, where
scores are only read when `--scores` is given). `--phones` / `--tasks` keep entries whose phone model / platform, or task key / family / scorer task, contain any of
the given strings. Default output `<runs>/report/` (never read back as input). Do not write into `bench/results/smoke`.

Output:

```
report.md                      per phone, per task: chart + table; quality bars (plan 6); 4.3 caveat; formulas
deviations.md                  failed results (warm-ups included, marked), driver incidents, thermal gate, steps not run
                               (per adapter x model x backend x input when the plan file resolves), catalog coverage
                               (smoke), quality bars not met, measurement gaps; sections numbered as rendered
charts/<phone>__<task>[__<subset>].svg|png   engine: charts/<phone>__engine__<input>.svg|png (one per prompt)
tables/results.csv             one row per system x task x subset, every metric: n, median, ci95, p90, IQR
tables/results.md              the same, compact, per phone and task; latency-only tasks (chat-latency) also per input
tables/results-by-input.csv    latency-only tasks: one row per system x input (n, median, ci95, p90, IQR of e2e,
                               ttft, words/s, prefill / decode tok/s, tokens in / out (+ min, max), mem); the pooled
                               rows and charts mix inputs (e.g. first-call ttft on chat-01)
tables/developer-level-<platform>.md
summary.json                   counts and file list
```

## Grouping and joins

A **group** = the C5 system key (`adapterId, tool, toolVersion, variant, family, modelId, modelName, quant,
backend, backendRequested, platform, phoneModel, isSimulator`; the whole key code is copied from
`scoring/common.py`, a test checks the copies are identical) x dataset (`input.dataset` or the `<key>:` prefix of `input.id`; smoke ids -> `smoke`). Warm-ups are dropped.
Quality entries join on the same key + dataset; a group without an entry stays on the latency-only strip under the
chart, never dropped. Failing flags of any subset of the same scorer task mark the system in every chart of that task.

`backend` = the requested backend (`backend.requested`, else the `<modelId>.<backend>` segment of `runId`), else
`backend.kind`; an errored result (`backend.kind: "unknown"`, no `requested`) of a default-backend step takes the
kind the step's other results (warm-ups included, same adapter x variant x model x phone) report, e.g. `xnnpack` for
RNE. `backendRequested` = the requested backend or null (adapter default). So failures count against their real
system instead of forming an `unknown` one. `backendKind` = the engine actually reported (e.g. `metal` for a litert-lm
`gpu` request); informational, not part of the 13-field key. Labels print `<backend> (<backendKind>)` when they
differ (`gpu (metal)`).

## Axis per task (`benchreport/tasks.py` `TASKS`)

| report task | family | dataset | subsets charted | x (lower = better) | y (scorer primary) |
|---|---|---|---|---|---|
| gsm8k / ifeval | llm | gsm8k / ifeval | all | median e2eMs | accuracy / promptStrict |
| chat-latency | llm | chat-latency | – | median ttftMs | none (latency only) |
| engine | llm | engine (`prompt-128`, `prompt-1024`) | – (one chart per input) | median ttftMs | median decode tok/s (speed only, no scorer) |
| bfcl | tools | bfcl | all | median e2eMs | accuracy (AST) |
| structured | structured | structured-output | all | median e2eMs | schemaValidRate |
| stt-librispeech / stt-fleurs / stt-longform | stt | librispeech / fleurs / librispeech-longform | test-clean, test-other / test / all | median RTF | wer (axis inverted) |
| stt-live-librispeech | stt-live | librispeech | test-clean, test-other | median tailLatencyMs | wer (inverted) |
| tts | tts | ljspeech-text | short, passage | median RTF (firstAudioMs as a table column) | intelligibilityWer (inverted) |
| retrieval | embed | scifact | all | median e2eMs | ndcg@10 |
| textvqa | vlm | textvqa | all | median ttftMs | accuracy |
| classification / detection / faces | vision | objectnet / coco / openimages-faces | all | median e2eMs | top1 / mAP / AP50 |
| ocr-scene / ocr-document | vision | textocr / doclaynet | scene / document | median e2eMs | cer (inverted) |
| `<family>/<dataset>` (anything else, smoke) | any | any | – | family default (llm/vlm ttftMs, stt RTF, stt-live tailLatencyMs, tts RTF, else e2eMs) | none |

Chart encoding: colour = tool (fixed order per task, react-native-executorch first, then alphabetical; reference
palette of the dataviz skill, tools past slot 8 grey and identified by the direct label); marker = size class
(S circle, M square, L triangle, >L diamond, System star, unknown plus); hollow marker + `[!flag]` label suffix =
a plan-6 bar or `incomplete` failed; whiskers = bootstrap 95 % CI (x: latency median, y: quality); dashed step line
= Pareto front, extended at the best quality to the slowest point (so tied qualities still draw a line); WER / CER
axes inverted so up = better; fraction metrics on a fixed 0-100 % axis, other metrics with a minimum span of 1 unit
or 10 %; direct labels staggered (leader line when moved) so they do not overlap; log x when the range exceeds 20x.

## Formulas

- Latency stats use runs without `error` (sanity fail still timed). Median, p90 (linear), IQR = p75 - p25.
- 95 % CI of a median: percentile bootstrap, 1000 resamples, `numpy.random.default_rng(0)`; resampling unit = input
  item when a group has >= 2 items (cluster bootstrap), else the run; no CI below 2 values.
- Failures % = runs with `error` or `sanity: fail` / all non-warm-up runs.
- Words/s = whitespace words of the answer (`output.text`; structured `output.raw`; `<think>` removed) /
  (e2eMs - ttftMs); falls back to library `decodeMs`, then e2eMs; the basis is printed per group.
- Token speeds (engine task only: fair between rows of the same model, which share model and tokenizer, plan 2; the task level keeps words/s):
  prefill tok/s = `tokens.in` / (ttftMs / 1000), else `tokens.in` / library `prefillMs` when ttftMs is missing;
  decode tok/s = (`tokens.out` - 1) / ((e2eMs - ttftMs) / 1000), else (`tokens.out` - 1) / library `decodeMs` when
  ttftMs is missing (the first token is part of the prefill). Needs `tokens.in` >= 1 / `tokens.out` >= 2 and a time
  >= 1 ms; families llm / vlm / structured / tools; null when `tokens.source` is `estimate`. The basis
  (`ttftMs` / `prefillMs`, `e2e-ttft` / `decodeMs`) is printed per group and in CSV `prefillBasis` / `decodeBasis`.
  `tokensIn` / `tokensOut` = recorded counts; the per-input table prints their median with min-max, so an output
  shorter than the planned 256 new tokens is visible; `< 256` (task `targetTokensOut`) marks an input where any run
  produced fewer (llama.rn / @react-native-ai/llama report 255 in the D2 check run).
- Engine task: the pooled row mixes both prompt lengths, the per-input table (also in `report.md`) is the result:
  ttft, prefill tok/s, decode tok/s, e2e (with CIs), tokens in / out, mem, n. Speed charts per phone per prompt: x =
  median ttft, y = median decode tok/s (CI whiskers both ways, Pareto front over speed; hollow = has failed runs).
  The `engine-quality` bar (plan 6) is not evaluated there; its GSM8K / IFEval inputs come from the task level.
- RTF = e2eMs / audio ms (`input.durationMs`, else `output.audioDurationMs`; TTS: synthesised audio).
- Sustained = e2e(run 1) / e2e(run 10) per input with >= 10 timed repeats (repeat.index order), median over inputs;
  column `sustained r1/r10` when a group has such an input.
- Memory = loaded / peak / disposed minus `memory.baselineMb` of the same result. The table column
  `mem MB max(peak, loaded)` (CSV `memPeakMb`) = max(peakMb, loadedMb) - baseline per result: the sampled `peakMb`
  is below `loadedMb` in most results (probe cadence); the raw peak is CSV `memPeakRawMb`, and deviations.md counts
  `peakMb < loadedMb` over measured results (warm-ups excluded). Groups where loaded = peak = baseline are marked
  `stale` (Android probe bug, RNE finding 29).
- Size class: plan 3 thresholds on manifest `params` (S <= 1B, M <= 2.5B, L <= 4B), else on file size
  (700 MB / 1.8 GB / 3 GB); OS models (`*-system`, backend `system`) = System; > 4B = `>L`; nothing known = `unknown`.
- Pareto front: points not dominated in (lower x, better y), over all points incl. flagged ones.

## Developer level

`bench/data/developer-level/<tool>.<platform>.json` (`<tool>` = `result.tool`, with `/` of a scoped npm name written
as `__`: `@react-native-ai__apple.ios.json`), schema `developer-level.schema.json` (validated by a small
built-in checker, no extra dependency). Every plan 4.1 metric is `{value, note, evidence[]}`; 4.2 rubric items
`{score 0|1|2|null, note, evidence}`; 4.3 features `{status, minutes, acceptanceCheck, blockers[]}` plus
`assistant` / `priorExperience`; `snapshotDate`, `assessor`, `secondChecker`, `evidence` links. Unknown = null,
rendered as `unknown`. `_template.json` is the blank form (files starting with `_` are skipped). A platform with no
file renders "no developer-level data"; invalid files are listed in `report.md` and skipped.

## What a measurement run must provide

- Result JSONs per `packages/schema/result.schema.json` with `repeat.{index, warmup}` (warm-ups flagged, timed
  repeats numbered in run order: needed for sustained), `input.dataset` + `input.id = <key>:<itemId>` (C5 contract).
- `timing.ttftMs` for llm / vlm (x axis of chat-latency / textvqa / engine, words/s and token-speed basis),
  `tokens.{in, out, source}` for the engine task (`source` not `estimate`), `input.durationMs` or
  `output.audioDurationMs` for stt / tts (RTF), `output.tailLatencyMs` for stt-live, `timing.firstAudioMs` for tts (today only the RNE
  adapter fills it; the TTS chart uses RTF for that reason).
- `timing.loadColdMs` (no adapter records it yet), `memory.{baselineMb, loadedMb, peakMb, disposedMb, metric}`.
- `<runs>/scores.json` from `score.py all --runs <runs>`; driver logs `driver-logs/driver-log-*.jsonl` and, for
  the thermal list, `appThermal` in `plan-finished` events (or `thermal.json` files, which the driver copies to
  `<out>/thermal/<planId>/thermal.json`; a file is listed only when no driver log reported its plan) under the runs
  dir. Plans with status `app-died`, `stalled` (driver stall watchdog), `timeout` or `disconnected` and `stalled` events
  go to the driver-incident table with `results / expected` as logged in `plan-finished`; a `run` session without
  `plan-finished` (driver killed, or still running) is listed there too.
- Steps not run: the plan file is the 4th `argv` entry of a `run` session (absolute, or relative to the repo root,
  the cwd or a runs dir); every step x input with fewer result files (warm-ups included, matched by `planId`, adapter,
  model, requested backend = `backend.requested` or the `<modelId>.<backend>` runId part, input id) than
  `warmups + repeats` of the plan file as it is now is listed (50 rows, then `+N more`).
- Measurement gaps, per system (phone, adapter, model, requested backend), warm-ups included: no measured
  (non-warm-up, error-free) repeat, incl. planned steps without any result file; `thermal.json` without `end`;
  `output.finishReason` null (llm / vlm / structured / tools); `timing.ttftMs` null (llm / vlm);
  `memory.disposedMb` missing; `peakMb < loadedMb`; plus the group-level notes (stale memory probe, no memory block,
  no `loadColdMs`, missing quality, simulator groups). Warm-ups never enter the latency statistics.
