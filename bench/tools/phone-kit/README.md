# phone-kit

Shell and Python helpers the phone session uses around `bench/tools/driver/driver.py` for long, unattended runs on the two phones.
The builds and the dated chain scripts of a session live in a session folder outside git (`$BENCH_SESSION_KIT`, by default
`reports/phone-session-kit/` in the checkout, which is gitignored): `apk/`, `ios/`, an `empty.entitlements` copy and
symlinks to the tools here.

| File | Purpose |
|---|---|
| `queue3.sh <target> <runDir> <outSub> <orderFile>` | Runs the plans of an order file (`variant planId` per line) one by one. Own thermal gate before each plan (S23: battery at most 35.0 °C and thermal status at most 1, up to 20 min; iPhone: sleep by the previous plan's end state), per-plan log in `/tmp/s40/run-<planId>.log`, done marker `/tmp/s40/done-<planId>`, stop with `touch /tmp/s40/STOP-<target>`. Needs `mkdir -p /tmp/s40`. |
| `watch.sh <minutes> <chain-log>...` | Bounded watcher: ends when every log has `CHAIN DONE` or the minutes pass, then prints the state of each chain. |
| `build-main.sh <tag> [ios-only\|android-only] [prebuild-ios]` | Builds the `main` variant for the S23 (APK, with `-Pexpo.useLegacyPackaging=true`, which the QNN backend of react-native-executorch needs) and the iPhone (`.app`). The APK goes to `$BENCH_SESSION_KIT/apk`, build logs and the iOS DerivedData to `/tmp/s42` (create it first). |
| `build-variant.sh <variant> <tag> ...` | The same for the `onnx` and `native` variants. |
| `gen-*.py` | Plan generators, one per measurement session; each records how the plans of its run were derived. The run it writes is named in the script (`gen-1209-cool-rest.py`: `2026-12-09-cool-rest`; `gen-1209-rne-retest.py`: `2026-12-09-rne-mlxfix`, `2026-12-09-rne-whisper-dev`; `gen-1211-*`: the `2026-12-11-*` runs; `gen-1214-*`: `2026-12-14-*`; `gen-1215-*`: `2026-12-15-*`; `gen-1216-*`: `2026-12-16-*`; `gen-rne100-rest.py`: `2026-12-07-rne-100`). Smoke and pilot plans were later moved by hand into the matching `-checks` run. |
| `score-by-plan.py <run> [--tasks ...]` | Scores a run one plan at a time and writes `scores-by-plan.json` (per-plan quality, speed, memory, errors, thermal). `score.py all` would merge plans that differ only in load options. |
| `wtools-score-by-plan.py` | The same for run `2026-12-11-wrapper-tools`, with the tool-calling fields (per-subset accuracy, no call, more than one call, time to first call). |
| `vkrecheck-analyze.py <run> <plan id prefix>` | Old and new Whisper Vulkan file paired per clip (WER difference with a paired bootstrap CI). |
| `analysis/` | Analysis and preparation scripts of single runs: `loci.py` and `summarise.py` (`2026-12-03-loci-ui`; needs `LOCI_UDID`). |
| `empty.entitlements` | Entitlements file for the iOS builds signed with a free Personal Team. |

Notes:

- The scripts find the checkout with `git rev-parse --show-toplevel`, so they also work through the symlinks of a
  session folder inside it. The iOS builds read the Apple team id from `local.env` in this folder (`BENCH_APPLE_TEAM=...`,
  not in git).
- A chain is a small script that seeds models, calls `queue3.sh` and ends with `echo "##### CHAIN DONE ..."`; chains wait for each
  other with `pgrep -f`. Start them with `nohup`, so a queue of many hours does not depend on the shell that started it.
- The app bundles `bench/data/models/manifest.json`, so a new model id needs a new build on both platforms before it can be measured.
- When a plan asks for a specific accelerator, check on the first plan that the result's `backend.kind` is the intended one
  (llama.rn 0.13.0-rc.12 fell back from Hexagon to OpenCL without an error).
