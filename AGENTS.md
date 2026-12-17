# Guide for AI agents

This repository is a benchmark of on-device AI libraries for React Native, measured on an iPhone 17 and a Galaxy S23.
It holds the bench app, the tooling, the raw results (more than 100 000 JSON files) and the documentation of the
method. This file tells you where things are and how to work here without reading everything.

## Where to look

| You want | Read |
|---|---|
| How the benchmark measures: protocol, metric definitions, datasets, quality bars, limits | [`bench/docs/METHODOLOGY.md`](bench/docs/METHODOLOGY.md) |
| A number: which library is fastest, most accurate, uses least memory | [`bench/results/summary.csv`](bench/results/summary.csv), explained in [`bench/docs/RESULTS-GUIDE.md`](bench/docs/RESULTS-GUIDE.md) |
| What one plan ran, with which options | [`bench/results/plans.csv`](bench/results/plans.csv) |
| What each run directory holds; column descriptions | [`bench/results/index.json`](bench/results/index.json), [`bench/results/README.md`](bench/results/README.md) |
| Why a library failed, fell back to another backend or needed a workaround | [`bench/docs/tools/`](bench/docs/tools), one log per library |
| How easy a library is to ship: ready models, install steps, build time, app size | [`bench/docs/data/D4-tables-ios.md`](bench/docs/data/D4-tables-ios.md), [`D4-tables-android.md`](bench/docs/data/D4-tables-android.md) |
| How to run tests, rescore, build the app, measure on a phone | [`bench/docs/RUNNING.md`](bench/docs/RUNNING.md) |
| Layout of the code and the build variants of the app | [`bench/README.md`](bench/README.md) |
| The plan the docs cite ("plan section 3.2", "B6", "D3") | [`bench/docs/PLAN.md`](bench/docs/PLAN.md) |
| Datasets and their licences; model files and hashes | [`bench/data/datasets/README.md`](bench/data/datasets/README.md), [`bench/data/models/manifest.json`](bench/data/models/manifest.json) |

## Commands

```sh
make setup        # Python venvs (uv, Python 3.12), nltk data, npm install
make test         # every test suite; no phone, no dataset
make index        # rebuild bench/results/summary.csv, plans.csv, index.json (about 3 minutes)
make check        # test + check that the index matches the result files
```

Single suites, rescoring, building the app and measuring on a phone: [`bench/docs/RUNNING.md`](bench/docs/RUNNING.md).
Python is always run with `-I`. Node 22.13 or newer for anything Expo.

## Rules for answering from the results

- **Start from `summary.csv`.** Do not list or read the run directories wholesale: they hold tens of thousands of
  files each. Open single result files only to check a detail of a row you already picked.
- **A number belongs to a system**: library and `toolVersion`, model, backend, phone. Quote all of them, and the run.
- **Compare within one phone.** Never rank an iPhone row against a Galaxy S23 row.
- **Tokens per second only between rows of the same model** (engine level). Across models use words per second.
- **One system can appear in several runs.** A later run replaces an earlier one; use the latest, or the runs with
  `inArticle` set. Rows with `runKind` `checks` or `failed` are not results.
- **`backend` is what actually ran.** When it differs from `backendRequested`, the library fell back; say so.
- **A failing quality bar (`flagsFailing`) does not remove a row**, but a speed quoted without it misleads.
- **Give the confidence interval** when two quality scores are close; overlapping intervals are not a ranking.
- **Read the library's log before explaining a result.** The cause of a failure or an odd number is written there,
  not in the table.

## Rules for changing things

- **Result files, plans and device logs are records.** Do not edit, rename or delete them, and do not "fix" a
  result. A new measurement goes into a new run directory.
- **`summary.csv`, `plans.csv`, `index.json`, `scores.json`, `report/` and the D4 tables are generated.** Change the
  tool or the data and regenerate; do not edit them by hand. After adding a run: `make index`.
- **Library versions are pinned** (`bench/apps/rn/package.json`). Do not raise one to make something work: a library
  that fails at its pinned version is a result. A measurement on another version is a separate run that says so.
- **Models and datasets are not in the repository.** Models are downloaded from the manifest URLs and checked by
  SHA-256; datasets are fetched by script under their own licences and are not redistributed.
- **No device ids, signing ids or local paths in committed files.** Real ids go in
  `bench/tools/driver/devices.local.json` and `bench/tools/phone-kit/local.env`, which git ignores. Android logs are
  reduced to the lines of the bench app before they are kept (`bench/tools/driver/logfilter.py`).
- **Run `make test` before proposing a change to a tool**, and `make check` after touching results or the index.
- **A phone is someone's device.** Installing an app, running a plan or clearing data on a connected phone needs the
  go-ahead of the person who owns it.

## Open on the day of publication: the MLX memory fix

State on 2026-12-17. It will change; check before you rely on it. Details and build commands:
[`bench/docs/tools/mlx-memory-fix.md`](bench/docs/tools/mlx-memory-fix.md).

- The released react-native-executorch 1.0.0 keeps memory for every new prompt length on the MLX backend until iOS
  ends the app ([issue #1687](https://github.com/software-mansion/react-native-executorch/issues/1687), open). On
  stock 1.0.0 a whole dataset plan on MLX does not finish; the run `2026-12-07-rne-100` measured Qwen3 on MLX in
  plans of five cases for that reason.
- The MLX rows the comparison uses come from the run `2026-12-09-rne-mlxfix`: the released 1.0.0 with one file,
  `libMLXBackend.a`, rebuilt from commit `630a3b0a3739` of the fork `borys3kk/swm_executorch`, where a 256 MB limit of
  the MLX buffer cache is the default.
- The fix that was merged upstream (software-mansion-labs/executorch PR #33, 2026-12-15) is a different one: the limit
  applies only when react-native-executorch passes an option, and the released 1.0.0 does not. The matching change in
  react-native-executorch (PR #1718, with the native libraries of PR #1719) was open on 2026-12-17. The merged
  backend alone does not stop the growth.
- The patched file is not in this repository, and `npm install` puts the released file back.

What to do when a task touches the MLX rows (reproducing them, measuring MLX again, explaining them):

1. Check whether the fix is released: `npm view react-native-executorch versions`, the state of issue #1687 and of
   PR #1718, and the release notes of versions after 1.0.0.
2. If a release contains it, use that release, and tell the user that the measurement runs on a newer version than
   the pinned 1.0.0, so it is a new run with its own `toolVersion`, not a repeat of the published row.
3. If it is still not released, apply the fix yourself, following `bench/docs/tools/mlx-memory-fix.md`: build the
   backend from commit `630a3b0a3739`, replace the file, rebuild the iOS app, and confirm on a plan of more than 15
   prompts that memory stays flat. Then tell the user what you did: which commit you built, that the app no longer
   runs the released 1.0.0 library, and that `npm install` reverts it. A row measured this way must be labelled.
4. Update this section and the linked file when the state changes.

## Things that are easy to get wrong

- Quality scores for text-to-speech (MOS, intelligibility) and retrieval (nDCG) cannot be recomputed from a clone:
  the synthesized audio and the embedding vectors are not stored. Read them from `scores.json`.
- `loadColdMs` is cold for the app process, not for storage: the OS file cache is not cleared.
- Memory is above the app's own baseline, and the metric differs per platform (`phys_footprint` on iOS, PSS on
  Android). Do not compare memory across platforms.
- A row whose `planVariants` is above 1 pools plans with different options and has no pooled score; use `plans.csv`.
- Some react-native-executorch 1.0.0 rows were measured on model files or a library build newer than the release:
  the MLX rows (section above) and the Whisper rows from re-exported files; see "Limits" in
  [`bench/docs/METHODOLOGY.md`](bench/docs/METHODOLOGY.md).
- The app is built in four variants (`main`, `onnx`, `native`, `ra`) because some libraries cannot share a binary. An
  adapter exists only in the variant that links its library.
