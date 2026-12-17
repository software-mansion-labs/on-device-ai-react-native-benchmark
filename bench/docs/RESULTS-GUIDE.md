# Reading the results

The results directory holds more than 100 000 small JSON files. Start from the index, and open single result files
only for detail. Directory layout and the list of runs: [`../results/README.md`](../results/README.md). How a number
is defined: [`METHODOLOGY.md`](METHODOLOGY.md).

## Start here: the index

Three files in [`bench/results/`](../results), written by `report.py index` (no hand edits):

| File | One row per | Use it for |
|---|---|---|
| [`summary.csv`](../results/summary.csv) | run x system x dataset x subset | Medians of every timing and memory metric, failures, the quality score with its CI and failing quality bars |
| [`plans.csv`](../results/plans.csv) | run x device x plan | What a single plan ran (adapter, model, backend, options), how many results and errors, thermal state, per-plan scores |
| [`index.json`](../results/index.json) | run | What each run holds; the description of every column of the two tables; counts of inference runs |

Column descriptions are in `index.json` (`summaryColumns`, `metricColumns`, `planColumns`). Points that matter:

- **One system can have several rows**: one per run that measured it. A later run of the same system (a cool-phone
  rerun, a re-exported model file) replaces an earlier one; it does not average with it. Filter on `run`, or keep the
  latest run per system.
- **`inArticle`** marks the runs the article takes its numbers from ([`../results/article-runs.json`](../results/article-runs.json)).
- **`runKind`**: `measure`, `checks` (smoke and pilot plans before a run) or `failed` (plans that did not complete or
  were replaced). Only `measure` rows are results.
- **`planVariants` above 1**: the row pools plans measured with different options (for example two structured-output
  modes of one library). Such a row has no pooled quality score; read the plans one by one in `plans.csv`.
- **`quality` can be empty**: the task has no quality metric (latency prompts), or the run was scored per plan only
  (`scores-by-plan.json`) and the row pools several plans: then the scores are in the `scores` column of `plans.csv`.
- **`toolVersion`, `phone` and `backend`** belong to every number you quote. Compare within one phone only.

```python
import csv
rows = list(csv.DictReader(open("bench/results/summary.csv")))

# speech-to-text on the Galaxy S23, LibriSpeech test-clean, article runs, best WER first
stt = [r for r in rows if r["inArticle"] == "True" and r["platform"] == "android"
       and r["task"] == "stt-librispeech" and r["subset"] == "test-clean" and r["quality"]]
for r in sorted(stt, key=lambda r: float(r["quality"])):
    print(r["tool"], r["toolVersion"], r["modelId"], r["backend"], r["quality"], r["rtf"], r["memPeakMb"], r["run"])
```

## How many inference runs

One inference run is one result file: one input through one system (library and version, model, backend, phone).
Warm-up runs are result files too (`repeat.warmup: true`); the counts below list them apart.

`index.json` holds the counts under `inferenceRuns`, for all runs in the repository and for the runs the article
takes its numbers from:

```sh
python3 -c "import json; print(json.dumps(json.load(open('bench/results/index.json'))['inferenceRuns'], indent=1))"
```

| Field | Meaning |
|---|---|
| `resultFiles` | Result files, warm-ups included |
| `warmups` | Warm-up runs among them |
| `timedRuns` | `resultFiles` - `warmups`: the runs that enter the statistics |
| `withError` | Result files that record an error (they are runs: a failure is a result) |
| `onePassPerSystem` | `articleRuns` only: timed runs when every system x dataset is counted once, by its latest run |

Values on 2026-12-17:

| | `resultFiles` | `warmups` | `timedRuns` | `onePassPerSystem` |
|---|---|---|---|---|
| All runs in this repository (56) | 127 857 | 1 748 | 126 109 | |
| Runs the article takes its numbers from (31) | 115 295 | 1 450 | 113 845 | 75 148 |

The article's "more than 100,000 single inference runs" is the second row: every result file of the 31 runs behind its
numbers, 113 845 of them timed. About 75 000 remain when each system is counted once on each dataset.

`timedRuns` is larger than `onePassPerSystem` because many systems were measured more than once: the first task-level
pass and its rerun on a cool phone, model files that were re-exported and measured again, and the engine test repeated
in rounds. The files under `bench/results/smoke/` (adapter development) are not counted.

To recount from the raw files instead of the index, rebuild it: `make index` (about 3 minutes), or count the files
that have a `planId` and a `timing` field under `bench/results/runs/`.

## From a row to the raw files

A row of `summary.csv` names its `run` and `resultsDir`. Inside a run:

```
runs/<run>/
  plans/<planId>.json                 the plan pushed to the phone: adapter, model, backend, options, inputs
  plans/order-*.txt                   order in which a queue ran the plans
  <device>/<planId>__<adapter>__<model>.<backend>__<input>__r<repeat>.json     one result per timed call
  <device>/driver-logs/*.jsonl        host driver journal: launches, thermal readings, stalls, app deaths
  <device>/thermal/<planId>/thermal.json
  device-logs/logcat-*.txt            Android log of a plan, bench-app lines only
  device-logs/console-*.txt           app console output on the iPhone
  scores.json                         quality scores per system (score.py all)
  scores-by-plan.json                 quality scores per plan, where plans of one system differ in options
  report/                             generated report with tables and charts (runs up to 2026-11-20)
```

`<device>` is `ios-iphone-17` or `android-galaxy-s23`. In `-failed` runs the results sit in a sub-directory named
after the reason.

## A result file

Schema: [`../packages/schema/result.schema.json`](../packages/schema/result.schema.json).

| Field | Content |
|---|---|
| `planId`, `runId` | The plan that produced the result; unique id of this call |
| `adapterId`, `tool`, `toolVersion`, `variant`, `family` | Adapter, library, its version, build variant of the app, task family |
| `model` | `id` (key of the model manifest), `name`, `file`, `sha256`, `bytes`, `quant` |
| `phone` | `platform`, `model`, OS version, `isSimulator` |
| `backend` | `kind` = what actually ran, `requested`, `threads`, `evidence` (how the adapter knows), `detail` |
| `mode` | `measure` or `smoke` |
| `repeat` | `index`, `warmup`, `block` |
| `input` | `id` = `<dataset>:<item id>`, `dataset`, `durationMs` for audio, `params` = run options actually used |
| `timing` | `e2eMs`, `ttftMs`, `loadColdMs`, `loadWarmMs`, `engineMs`, `prefillMs`, `decodeMs`, `firstAudioMs` |
| `tokens` | `in`, `out`, `source` (library count or estimate) |
| `memory` | `baselineMb`, `loadedMb`, `peakMb`, `disposedMb`, `metric` |
| `output` | What the adapter returned: text, parsed JSON, tool calls, detections, a path to a side file |
| `sanity`, `error` | Sanity check of the output; error message and phase when the call failed |

Result files are written by the app and are never edited. Device ids, the Apple team id and local paths are replaced
by placeholders (`GALAXY_S23_SERIAL`, `IPHONE_17_UDID`, `/path/to/on-device-ai-comparison`).

## Quality scores

`scores.json` (schema `bench-scores/1.0.0`) has one entry per system, dataset and subset: the system, the plan ids,
`n` (gold items, scored, failed, missing), `primaryMetric`, every metric with its bootstrap CI, the quality-bar
`flags`, and the per-item scores. `scores-by-plan.json` has the same scores computed for each plan alone, with that
plan's speed, memory, errors and thermal state.

Not in the repository: the datasets themselves (fetched by script, see
[`../data/datasets/README.md`](../data/datasets/README.md)), synthesized audio and embedding vectors. Scores that
depend on them (MOS, intelligibility WER, nDCG) can be read but not recomputed from a clone alone.

## Where the findings are

Numbers without context mislead. The reason behind a failure, a fallback to another backend or an odd result is in
the log of the library: [`tools/`](tools), one file per library, with install steps, blockers, findings and known
limits. Developer-level data (ready models, install steps, build time, app size) is in
[`../data/developer-level/`](../data/developer-level), rendered in [`data/D4-tables-ios.md`](data/D4-tables-ios.md)
and [`data/D4-tables-android.md`](data/D4-tables-android.md).
