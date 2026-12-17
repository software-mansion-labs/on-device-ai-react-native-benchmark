# C6 log: report generator

Date: 2026-11-10. Scope: `bench/tools/report/` per work item C6 (`bench/docs/PLAN.md`) ("Report: bootstrap CI, Pareto charts per task
per phone, developer-level table", generated from `results/runs/<date>`). Usage, axis per task, formulas and
the run contract are in `bench/tools/report/README.md`. Developer-level data format: `bench/tools/report/developer-level.schema.json`,
files in `bench/data/developer-level/`.

## Result

`report.py build|check --runs <dir> [--scores] [--out] [--phones] [--tasks] [--smoke]` writes `report.md`,
`deviations.md`, `charts/*.svg|png` (Pareto per task per phone and scored subset, latency-only strip underneath),
`tables/results.csv|md` (every metric: n, median, bootstrap 95 % CI, p90, IQR; failures %, words/s, sustained, memory,
quality + CI + flags) and `tables/developer-level-<platform>.md`. Python 3.12 venv with numpy 2.5.4, matplotlib 3.11.2,
pytest 9.2.0 only (`requirements.txt` compiled with uv, 16 pins). **12 tests pass** (~4 s), one of them a real
`build --smoke` on `bench/results/smoke/ios-iphone-17`.

Proof run on the four smoke dirs (read only, output in `/tmp/c6-report/<dir>`, not in the repo):

| dir | results | groups | chart units | failed results (systems) | plans not finished | driver incidents | gate waits |
|---|---|---|---|---|---|---|---|
| ios-iphone-17 | 183 | 103 | 9 | 16 (11) | 3 (app-died) | 2 adapter-crash | 0 |
| android-galaxy-s23 | 199 | 106 | 9 | 45 (21) | 0 | 4 (background, 3 driver-error) | 4 (46-186 s, battery up to 39.0 °C) |
| ios-simulator | 135 | 92 | 10 | 28 (20) | 0 | 0 | 0 |
| android-emulator | 143 | 92 | 9 | 30 (23) | 1 (timeout, onnx 0/4) | 0 | 0 |

(The S23 dir was being written by a device run during the session; counts are a snapshot.) PNGs checked by eye: the
iPhone llm strip (15 systems, log x), the S23 TTS strip and the synthetic GSM8K Pareto and inverted-WER charts are legible
(labels, legend outside, hollow markers, whiskers).

## Decisions

- **Group key = the C5 scorer's system key** (13 fields, incl. `modelName`, `quant`, `backendRequested`), copied into
  `benchreport/load.py`; a test parses `scoring/common.py` and fails if the two copies diverge. Grouping is system x
  dataset (smoke inputs -> `smoke`), so the join with `scores.json` entries is exact (same key + dataset; subset from
  the entry).
- **Charts are per task per phone per scored subset** (e.g. STT test-clean and test-other separately); a failing flag in
  any subset of the same scorer task marks the system in every chart of that task (a system that fails `stt-usable` on
  test-clean is hollow in test-other / FLEURS too). `incomplete` is shown per entry.
- **Latency stats exclude runs with `error`** (their e2eMs is often 0); a sanity fail without error is still timed.
  Failures % counts both.
- **CI of the median: cluster bootstrap over items** when a group has >= 2 inputs (repeats of one input are
  correlated, resampling runs would make the CI too narrow); run-level bootstrap for one input; none below 2 values.
  1000 resamples, `default_rng(0)` per call, percentile method, same as C5.
- **Words per second** = words of the answer / (e2eMs - ttftMs), harness clock first because it is the same for every
  tool; library `decodeMs` only when there is no TTFT; e2eMs last. The basis is printed per group. On smoke data:
  llm 48 groups e2e-ttft, 2 e2e; structured 28 / 2 decodeMs / 6 e2e; tools 17 / 10 decodeMs / 2 e2e (tools without
  TTFT) - mixed bases inside one task are a comparability caveat, visible in the table.
- **Axis per task** fixed in `benchreport/tasks.py`: e2eMs for GSM8K, IFEval, BFCL, structured, retrieval and vision;
  TTFT for chat-latency and TextVQA (plan: "time to first word after sending the image"); RTF for STT; tail latency for
  live STT; **RTF for TTS** (plan lists time to first audio first, but only the RNE TTS adapter records `firstAudioMs`
  - 19 of 23 working TTS groups lack it; it is a table column instead).
- **Pareto front over all points, flagged ones included** (they are results; the flag is shown, nothing removed).
  WER / CER axes inverted so up = better everywhere; log x when the range exceeds 20x.
- **Colours** from the dataviz reference palette (8 slots, fixed order), assigned per task across all phones with
  react-native-executorch pinned to slot 1; tools past slot 8 are grey and identified by the direct label (every point
  is labelled). Marker shape = size class, hollow = flag.
- **Size class** from manifest `params` (plan thresholds), file size when params are missing, `System` for
  `*-system` / backend `system` / "system model" licence. Gemma 4 E2B (5.1B params in the manifest) becomes `>L`,
  a class the plan does not have.
- **Thermal**: the driver does not keep `thermal.json` files; it embeds them as `appThermal` in `plan-finished`
  events. The report reads both (driver log events and any `thermal.json` under the runs dir).
- **Steps not run**: per smoke-all session, scheduled steps (session `schedule`) vs results pulled vs adapter crashes,
  plus the driver's pre-scheduling skips (deduplicated); in `--smoke` mode also smoke-catalog entries of the platform
  with no result or a failing newest result.
- **Developer level**: one JSON per tool per platform, every 4.1 metric as `{value, note, evidence[]}`, rubric
  `{score 0/1/2/null}`, 4.3 features `{status, minutes, blockers[]}` + assistant; validated by a small built-in
  JSON-Schema subset checker (no jsonschema dependency). `readyModels` carries `count` (catalogue, null until
  counted) and `observed` (models this bench loaded without conversion; a lower bound, never used as the count). The 4.3
  caveat is printed in `report.md` and above the dev-time table.
- **Example file** `react-native-executorch.android.json` is filled only from `bench/docs/tools/react-native-executorch.md`:
  features (streaming works; structured output, tool calling, image decoding need extra code; batch embeddings not
  available; live STT works), backends (XNNPACK yes, Vulkan unknown), install steps 5 / 2 outside app code, Expo
  needs-prebuild, licence clarity partly (Gemma card vs upstream, YOLO26 AGPL), minSdk 26, New Architecture. Rubric
  scores, catalogue counts, maintenance, example app, build time, app size delta and all 4.3 times are null with notes.
  `_template.json` is the blank form.

## Deviations from the plan

- No run-to-run agreement check (plan 1 "Repeats": both suite runs agree within their IQR). The report takes several
  `--runs` dirs but pools them; a `compare` command is not built.
- Energy (stretch goal) and app size delta (`sizes`) are not in the results, so not in the report.
- `backend` thread count is not tabulated (it is in the result JSON, `backend.threads`).
- Charts are static SVG/PNG (no hover layer); the results table is the accessible view.

## Gaps found in the data (to fix before measurements)

- `loadColdMs` is null in every result (636 files): no cold-load metric in any adapter.
- `timing.firstAudioMs` only in the RNE TTS adapter.
- Memory: only 32 of 636 results have a `memory` block; on the S23 all of them equal the baseline (RNE finding 29), the
  report marks those groups `stale`.
- `repeat` is missing in 632 of 636 results (only `ios-simulator/measure-smoke-llm-1` has it); measure plans must fill `repeat.index` in run order for `sustained`
  (10 back-to-back repeats of one input needed).
- Words/s bases differ between tools in one task (tools without TTFT fall back to decodeMs / e2e): adapters for
  structured and tools should record `ttftMs` where the library streams.
- `phone.model` is `SM-S911B` on the S23 and `iPhone 17` (marketing) on iOS; the simulator reports
  `Simulator iOS`. Chart file names and titles use it as is.
- No developer-level data except the RNE Android example; every other tool x platform is listed as missing.
- Gemma 4 E2B is `>L` by parameter count (5.1B, "E2B" = effective 2B): decide whether size class uses effective params.

## Test results

```
$ .venv/bin/python -I -m pytest -v -p no:warnings
tests/test_report.py::test_system_fields_match_scorer PASSED             [  8%]
tests/test_report.py::test_groups_key_stats_failures PASSED              [ 16%]
tests/test_report.py::test_words_per_second PASSED                       [ 25%]
tests/test_report.py::test_bootstrap_deterministic_and_degenerate PASSED [ 33%]
tests/test_report.py::test_pareto_front PASSED                           [ 41%]
tests/test_report.py::test_size_classes PASSED                           [ 50%]
tests/test_report.py::test_quality_join_and_flags PASSED                 [ 58%]
tests/test_report.py::test_build_writes_all_artefacts PASSED             [ 66%]
tests/test_report.py::test_no_dev_level_data PASSED                      [ 75%]
tests/test_report.py::test_filters_and_check PASSED                      [ 83%]
tests/test_report.py::test_devlevel_files_in_repo_validate PASSED        [ 91%]
tests/test_report.py::test_real_smoke_iphone PASSED                      [100%]
============================== 12 passed in 4.09s ==============================
```
