# tools/driver (C7): host driver

Installs a bench variant, seeds models, pushes a run plan, launches the app headless, waits for the done marker,
pulls the results (plus side files), validates them against the schema, gates on device temperature, and
interleaves blocks across variants. Python 3 stdlib only, no venv:

```sh
python3 -I bench/tools/driver/driver.py <command> ...
```

Targets live in `devices.json`: `galaxy-s23`, `galaxy-a16`, `iphone-17`, `ios-simulator` and `android-emulator`. The
`serial` / `udid` of real devices are placeholders there; put your own in `devices.local.json` next to it (same structure,
only the keys you override, for example `{"targets": {"galaxy-s23": {"serial": "..."}}}`; the file is not in git). Each target sets
`resultsDir` (the folder under `bench/results/<smoke|runs>/`) and can override a variant's `appId`, `metroEnv` and
`exclude`. (The iPhone `native` app used the borrowed `com.swmansion.bench.onnx.z5` until 2026-11-10; it is now on its
real id, signed by team APPLE_TEAM_2.) The default ids are iOS
`com.swmansion.bench.<variant>` and Android `com.swmansion.bench.<variant>`, except Android `native`, which is
`com.swmansion.bench.nativeapp`.

## Commands

| command | what it does |
|---|---|
| `devices [targets] [--models] [--json]` | connection state; installed variants with build type (debug/release), data channel and bench root; Android battery °C, thermal status, keyguard, free `/data`; with `--models`, the seeded model ids |
| `install <target> <variant> <apk\|.app>` | `adb install -r` / `xcrun devicectl device install app` / `simctl install`. For a release APK it also creates the external bench root |
| `seed <target> <variant> <modelId...>` | pushes the model's local folder to `<benchRoot>/models/<id>/`. The folder is resolved from the manifest entry (below). Skips files that already have the same size; on Android it refuses when free space is short |
| `seed-data <target> <variant> <plan.json> [--no-stage]` | D0: pushes every dataset file the plan references (relative `uri` / `payload.image` = `data/<raw path>`) from `bench/data/datasets/staged/` or `raw/` to `<benchRoot>/data/<same path>`. LibriSpeech FLAC and FLEURS float WAVs are decoded to staged 16 kHz PCM16 WAVs first (datasets venv subprocess, `tools/plans/datafiles.py`). Same-size files are skipped; on Android it refuses when free space is short |
| `migrate <target> <variant> [--keep]` | Android: moves the internal (`run-as`) models of a debuggable APK into the external bench root, file by file on the device (no round trip through the Mac) |
| `plan [--spec f.json \| --step ...] [--mode] [--prefix] [--out]` | writes a run plan with a fresh unique planId and validates it with `packages/schema` |
| `run <target> <variant> <plan.json> [--out dir] [--fresh-id]` | thermal gate, push, launch, wait, pull, validate, one summary line per result |
| `smoke-all <target...> [--variants] [--only] [--block-size N] [--cooldown S]` | one smoke step per adapter of every installed variant, taken from `smoke-catalog.json`. Variants run round-robin per target (`main -> onnx -> native`, then again for the next block); targets run in parallel threads (`--sequential` turns that off); every block passes the thermal gate first |
| `clear-plan <target> [variants]` | neutralises a pending `runplan.json` that has no done marker (left by a killed or stalled run), so opening the app by hand does not start a stale plan. Android / simulator: deletes the file. iPhone: `devicectl` cannot delete in an app container, so it writes `runplan.json.done-<planId>` and the app drops `runplan.json` on its next start. Models and results stay |
| `restore-battery-saver <target>` | Android: writes back the battery saver settings stored in `/tmp/c7-driver-state/battery-saver-<serial>.json` by the first session that turned the saver off (`null` = setting deleted; `cmd power set-mode 1` when `low_power` was 1), deletes that file and prints the restored values. No state file: says so and exits 0. The driver never does this by itself (see "Run lifecycle" 3) |
| `catalog [--write]` | regenerates `smoke-catalog.json` from `bench/results/smoke/*` |

Common options for `run` and `smoke-all`: `--timeout` (seconds per plan; by default derived from the expected result
count, see below), `--stall-timeout` (seconds without a new result file, default 900, `0` disables), `--allow-locked`
(start on a locked phone, refused by default), `--keep-battery-saver` (Android: leave battery saver on and only
warn; see "Run lifecycle" 3), `--restore-battery-saver` (Android: restore the original battery saver settings at the
end; `run`: after this plan, meant for the last plan of a queue, not on Ctrl-C / SIGTERM; `smoke-all`: after the last
plan of each target), `--no-gate`, `--max-battery-c`, `--gate-max-wait`, `--log-dir`
(default `/tmp/c7-logs`) and `--keep-metro`.
`smoke-all` also takes `--allow-download` (run adapters whose model is not seeded; the app downloads the model),
`--out-root` and `--dry-run` (prints the schedule and the skips only).

`seed` resolves the local folder of a model id in this order: the manifest entry's optional `localDir`; the folder of a
`bench://data/models/files/<dir>/...` file URL (local exports); `bench/data/models/files/<id>/`; otherwise the one
folder under `files/` that holds every manifest file of the entry (same name and `bytes`). In the last case only the
manifest's files are pushed, because such a folder can be shared: `whisper-base.en-rne/` holds the fp32 and the int8
`.pte`. On 2026-11-10 six ids resolve that way (renamed ids, same files): `qwen3-1.7b-rne-xnnpack-8da4w`
(`qwen3-1.7b-rne-xnnpack/`), `all-minilm-l6-v2-rne-xnnpack-int8` (`all-minilm-l6-v2-rne/`),
`gemma-4-e2b-omni-rne-xnnpack-8da4w` (`gemma-4-e2b-omni-rne/`), `kokoro-en-us-rne-xnnpack-fp32` (`kokoro-en-us-rne/`),
`whisper-base.en-rne-xnnpack-fp32` and `-int8` (`whisper-base.en-rne/`). No symlinks are needed.

Example acceptance commands:

```sh
python3 -I bench/tools/driver/driver.py devices --models
python3 -I bench/tools/driver/driver.py smoke-all galaxy-s23 iphone-17
```

## Data channel per platform

The app (`bench.ts` -> `@bench/harness-ts/rn` `initBenchRoot()`) reads `runplan.json` from its bench root, writes
`runplan.json.done-<planId>` when the plan is finished, writes results to `results/<planId>/<runId>.json`, and loads
models from `models/<modelId>/`.

| target | bench root | driver transport |
|---|---|---|
| iPhone | `<app data container>/Documents/bench` | `xcrun devicectl device copy to/from --domain-type appDataContainer`, `device info files` (JSON) for listing |
| iOS simulator | `simctl get_app_container <udid> <id> data` + `/Documents/bench` | plain file system |
| Android, external (**default for release APKs**) | `/storage/emulated/0/Android/data/<pkg>/files/bench` | `adb push/pull`, `adb shell ls/stat/find` |
| Android, internal (debuggable APKs without the external dir) | `/data/data/<pkg>/files/bench` | `run-as <pkg>` (`cp` from `/data/local/tmp`, `exec-out cat`) |

The app and the driver apply the same rule on Android. If `<externalFilesDir>/bench` exists, it is the bench root.
Otherwise the internal dir is used. The driver creates the external dir for non-debuggable APKs, and `migrate`
creates it for debug builds. Moving to the external channel is a one-way switch per package: delete the external
`bench` dir to go back.

Android caveats:

- **Android 11+ (API 30+).** `adb shell` can read and write `Android/data/<pkg>/` on every build type, including
  release APKs where `run-as` is refused. The app needs no storage permission for its own external files dir.
  Checked on the emulator (API 36) and the Galaxy S23 (API 37). Files that the shell creates there are owned by
  `shell:ext_data_rw` with mode 660, and the app reads and writes them without problems.
- **Uninstall deletes `Android/data/<pkg>/` (models included).** Use `install -r` (keeps data). Debug and release
  APKs are both signed with the template `debug.keystore`, so they replace each other without data loss.
- **`run-as <pkg> cat src > /storage/...` writes 0 bytes.** The write goes through the FUSE fd from the app uid.
  `migrate` therefore pipes: `run-as <pkg> cat src | cat > dst`.
- **expo-ai-kit LiteRT-LM on Android** needs the model in `<filesDir>/models` (internal). From the external root the
  rename fails, so the adapter copies the 977 MB Qwen3 file and deletes the copy after `setModel` (2026-11-10). The copy
  is inside `loadWarmMs`: about 7-10 s on the S23 (`docs/tools/expo-ai-kit.md`). Compare that adapter's load times
  only within one channel.
- Release APKs do not forward `console.log` to logcat. The logcat dump (`/tmp/c7-logs/<target>/logcat-*.txt`) then
  only shows native logs and crashes.
- External vs internal load time (C7 f, 2026-11-10, S23, debug `onnx`, ORT RF-DETR fp32 108 MB, CPU, phone unlocked):
  internal 292 / 315 / 424 ms, external 621 (first load after `migrate`) / 349 / 279 and 338 / 304 / 301 ms. That is no
  measurable difference: Android 11+ bind-mounts the app's own `Android/data` dir, so reads skip FUSE. Runs with the
  phone locked (app in the background) loaded 4-5x slower (1317-1664 ms) on either channel.

Fallback that was not needed: the old debug/release swap with the same keystore (seed and pull with the debug APK,
run the release APK) still works by hand. The driver does not implement it.

## Debug builds and Metro

A debuggable Android APK, or an iOS simulator app without `main.jsbundle`, is an Expo dev client. The driver starts
`npx expo start --dev-client --port <p>` in `apps/rn` with `BENCH_VARIANT=<variant>` plus the target's `metroEnv`.
Ports are `main` 8081, `onnx` 8082 and `native` 8083. A second `BENCH_EXCLUDE` set of the same variant (for example iOS `onnx`, which links both ORT and sherpa, next to the Android ORT-only `onnx`) gets base + 100 (8182), so parallel targets never share a Metro that serves the wrong config. The driver runs `adb reverse` and opens
`bench-<variant>://expo-development-client/?url=http://localhost:<p>`. Before reusing a running Metro it checks the
served Expo config (`extra.benchVariant` / `benchExcluded`); a Metro that the driver did not start and that serves the
wrong config is an error. Metro servers started by the driver are stopped at the end unless `--keep-metro` is set.
`metroEnv.BENCH_EXCLUDE` must match the binary: the S23 and emulator `onnx` APKs are the ORT + fast-tflite build, so
they run with `BENCH_EXCLUDE=react-native-sherpa-onnx`, and the driver skips sherpa adapters through `exclude`.

## Run lifecycle and failure handling

1. Thermal gate (below).
2. The driver refuses a planId whose done marker already exists (B13 p); plans from `plan` and `smoke-all` always get
   a fresh `-HHMMSS` or full time stamp suffix. The app also ignores such a plan now.
3. Lock check, then push `runplan.json`. On Android phones: `svc power stayon true` for the session (all charger kinds: a Samsung reports a Mac USB-C port as AC, so `usb` alone did not keep the screen on), `KEYCODE_WAKEUP`,
   `wm dismiss-keyguard`. When the keyguard is still up (PIN lock), the driver **refuses to start** (`run`, and
   `smoke-all` already before scheduling) unless `--allow-locked` is given, and prints how to unlock: with the
   keyguard up, Samsung's freezer (`FreecessController: FZ ... reason: LEV`) freezes the app about 60 s after launch
   (D1 pilot, 2026-11-10), and expo-ai throws `ERR_APP_BACKGROUND` (B11 e). The iPhone check uses
   `devicectl device info lockState` (`passcodeRequired`). The check runs before the push, so a refused run leaves no
   `runplan.json` behind.
   The previous `stay_on_while_plugged_in` value is written to `/tmp/c7-driver-state/stayon-<serial>.txt` and
   restored at the end, on Ctrl-C, SIGTERM and SIGHUP (handled like Ctrl-C) and at exit. Only SIGKILL skips it; the
   next session then reads the saved value and restores that one. By hand:
   `adb shell settings put global stay_on_while_plugged_in 0`.
   **Battery saver** (Android phones, 2026-11-12): the S23 (One UI, Android 16) turns it on by itself at 20 % battery
   (`low_power=1`, `low_power_sticky=1`), and results measured with it on are invalid. `settings put global low_power 0`
   alone held 45 s: the sticky mode re-engages whenever the charger flaps `ac`/`usb` on a Mac USB-C port. The driver
   reads `settings get global low_power` and `dumpsys power` ("Battery saver is currently ON") after the lock check;
   when it is on it runs `cmd power set-mode 0` and sets `low_power 0`, `low_power_sticky 0`,
   `low_power_sticky_auto_disable_enabled 1`, `dc_suggestion_adaptive_protection 0`, `init_protection_to_adaptive 0`
   (the set that held for a whole run), logs a `battery-saver` event with the previous values, and **refuses to start**
   when it is still on (smoke-all then skips that target, like a lock). `--keep-battery-saver` only warns. The original
   values (from before the first session that turned it off) go to `/tmp/c7-driver-state/battery-saver-<serial>.json`.
   **The driver never turns the saver back on by itself** (user decision 2026-11-16: restoring it at the end of each
   plan turned it back on between the plans of a queue): at the end of a plan, on Ctrl-C / SIGTERM / SIGHUP and on
   exceptions the saver stays off and the state file stays; the journal gets one `battery-saver` event with
   `phase: end`, `action: kept-off` (and the `original` values) per session when the state file is present. A later
   session that finds the state file does not restore it: it only checks that the saver is off and, when the phone
   turned it on again, turns it off (`action: disabled` with the values found) without touching the stored original
   values. To put the original settings back: `driver.py restore-battery-saver <target>`, or
   `--restore-battery-saver` on the last `run` of a queue (`smoke-all --restore-battery-saver`: after the last plan
   of each target); both write the values back (`null` = setting deleted; `cmd power set-mode 1` when `low_power` was
   1), delete the state file and log `action: restored`. When it flipped: `adb shell dumpsys batterystats
   --history | grep -E '[+-]power_save'`.
4. Launch:
   - Android release: `am start -n <launcher activity>`. Android debug: the dev-client deep link.
   - iPhone: `devicectl device process launch --terminate-existing --console`. Console output goes to the log, and the
     console exiting counts as app death.
   - Simulator: `openurl` (debug) / `launch`, with `log stream` for the process.
5. Poll every 5 s for the done marker. The driver also tracks the results count (printed as progress `N/<expected>`),
   whether the process is alive (Android `pidof`, simulator `launchctl list`, iPhone console) and, on Android, whether
   the app is still in the foreground.
   - **Expected result count** = what the harness writes (`expandPlan` + `executePlan` in `packages/harness-ts`): one
     file per step x input x (warm-ups + repeats). Smoke: warm-ups 0, repeats 1, so one per input. Measure: the plan's
     `settings.warmups` (default 3) + `settings.repeats` (default 20); every warm-up and every repeat has its own runId
     (`__r<k>`). `interleave` changes only the order. Items with an identical runId count once. `thermal.json` and side
     files are not counted. The D1 pilot (5 steps x 4 inputs x 23) expects 460, not 20.
   - **Plan timeout** (unless `--timeout`): `180 + 150 s x expected` (+ 240 s for a dev client), capped at 24 h. The pilot
     gets 69,180 s. That is only the outer bound.
   - **Stall watchdog**: when no new result file appears for `--stall-timeout` seconds (default 900; the first window
     starts at the launch, plus 240 s for a dev client), the driver terminates the app (Android `am force-stop`, iPhone
     SIGTERM to the `devicectl --console` process (forwarded to the app) plus `devicectl device process terminate
     --kill` by pid, simulator `simctl terminate`), records status `stalled`, logs a `stalled` event (idle seconds,
     results/expected, alive, foreground, note) and pulls the partial results. This catches an app whose process is
     alive but silent: the Samsung freezer, an iOS app suspended by auto-lock, a hung adapter. On Android the note
     names the freezer when `logcat -s FreecessController` has `FZ` lines for the package or its uid since the launch.
     Progress = a new result file **or a changed one** (name -> size fingerprint from `walk_files`): the app
     overwrites files when two steps share a runId, and the count alone would read as a stall.
   - **Stale results**: if `results/<planId>/` on the device still holds result files from an earlier run of the same
     planId (a run that was interrupted and never pulled), the driver removes them before the push and logs a
     `staleResults` event; the app restarts the plan from its first item and would overwrite them, so pulling them
     would mix two runs (a `rnai` run on the S23 was reported stalled after 900 s while the app was busy
     overwriting 37 leftover files). On the iPhone (no delete through `devicectl`) the run is refused: use
     `--fresh-id`.
   - **Battery saver** (Android phones, unless `--keep-battery-saver`): every 60 s `settings get global low_power`; when
     it is 1, the driver turns the saver off again (same command set), logs a `battery-saver` event (`phase: mid-run`,
     results / expected at that moment, previous values, `stillOn`) and lists the incident in the plan record
     (`batterySaverIncidents` in `plan-finished` / `smoke-all-finished`, the status line and the smoke-all summary).
     The status stays `done`; results written before the incident time may have been measured with the saver on.
   If the device drops off USB, the driver waits for it to come back (`disconnected` / `reconnected` events)
   instead of declaring the app dead.
6. Status `done`, `app-died`, `stalled`, `timeout` or `disconnected`. On `stalled` and `timeout` the app is
   terminated. After any status other than `done`, the driver clears the pending `runplan.json` of that plan (as
   `clear-plan` does), so a later manual app start does not run a stale plan. In every case the driver pulls whatever
   is in `results/<planId>/`, recursively. An adapter error is a result with `error` (sanity `fail`). It counts as an adapter failure, not as a
   driver failure. A step whose adapter is not registered in the binary is now skipped by the harness, not aborted,
   and shows up as fewer results than expected.
7. `smoke-all` only: after `app-died` (jetsam / OOM kill, native crash) or `stalled` (hung adapter), the first step
   without a result is recorded as crashed (`adapter-crash` event, summary "app died in ..."), and the remaining steps resume in a new plan
   `<prefix>-r<k>-HHMMSS`. This happens up to `--max-resumes` times (3 by default).

## Outputs

- Result JSONs are copied flat into `--out` (default `bench/results/smoke/<resultsDir>/` for smoke plans and
  `bench/results/runs/<resultsDir>/` otherwise; for measurements pass `--out bench/results/runs/<date>/<resultsDir>`,
  the layout C5 `score.py all --runs` expects). File name = run id:
  `<planId>__<adapterId>__<modelId>[.<backend>]__<inputId>__r<repeat>.json`. The model id, and the backend when the
  step sets one, were added in C7 (B5 h). Older files and binaries built before C7 have no model segment (all iOS
  apps were rebuilt on 2026-11-10).
- Side files: any `output.*Path` string pointing under the bench root is pulled to `<out>/<parent dir name>/<file>`.
  That means TTS WAVs -> `<out>/tts-audio/` and, in measure mode, embedding vectors (`output.vectorsPath` =
  `results/<planId>/vectors/<runId>.f32`, raw float32 `ids.length x dim`) -> `<out>/vectors/`; C5 resolves both by
  basename next to the JSONs. Files under `results/<planId>/` are also pulled by the recursive copy.
- The app's `thermal.json` (one per plan) goes to `<out>/thermal/<planId>/thermal.json` (since 2026-11-10; before that
  it was only in the `plan-finished` event). C6 `report.py` finds it by name and lists a file only when no driver log
  reported that plan; C5 `score.py` skips it as a non-result JSON.
- `<out>/driver-logs/driver-log-<stamp>.jsonl`: one line per event (`session`, `gate`, `gate-wait`,
  `gate-timeout`, `launch` with `expected` / `timeoutS` / `stallS`, `locked`, `battery-saver` (`phase` start / mid-run / end,
  `action` disabled / kept / kept-off / restored, `previous`, `stillOn`, `original`, `restored`), `background`, `stalled`, `plan-cleared`, `cooldown`, `plan-finished`
  with per-result summary, the app-reported thermal state, `stall` and `batterySaverIncidents`, `driver-error`).
- `/tmp/c7-logs/<target>/logcat-*.txt` / `console-*.txt` and `/tmp/c7-logs/metro-<variant>-<port>.log`
- The logcat dump is reduced to the lines of the bench app before it is written (`logfilter.py`: the app's own
  processes, plus process start / kill, freezer and adbd lines that name the app). A full dump of a phone in daily use
  carries other apps' lines, personal data included. `BENCH_LOGCAT_RAW=1` keeps the full dump for diagnosis; such
  files must not be committed. `python3 logfilter.py <file>...` filters existing dumps in place.
  (plain-text logs stay out of git).
- Every pulled result is validated with `node packages/schema/validate.js result`, using Node from
  `devices.json` `metro.nodeBin` or `PATH`.

Keep-awake on the phone: from the build after 2026-11-10 the app holds the `ExpoKeepAwake` native module (linked
through `expo`) while a plan runs (`apps/rn/src/bench.ts` `runPlan`): iOS idle timer off, Android
`FLAG_KEEP_SCREEN_ON`. Binaries built earlier do not, so set Auto-Lock to Never on the iPhone by hand.

Tests (no device): `bench/tools/scoring/.venv/bin/python -I -m pytest bench/tools/driver/tests` (expected count,
timeout, stall watchdog, model folder resolution, pending-plan cleanup, stay-on restore, battery saver off / refusal /
mid-run re-disable / kept off at the end and in the next session / `restore-battery-saver` and
`run --restore-battery-saver`, `thermal.json` placement).

## Thermal gate

The gate runs before every plan (block) **when enabled**. Since 2026-11-12 `devices.json` has
`thermal.enabled: false` (user decision: the D1 pilot showed no thermal drift and the S23 waited 5-8 min per plan), so
the driver only logs the readings; `--gate` turns the wait on for one run, `--no-gate` forces it off.

- **Android:** waits until `dumpsys battery` temperature <= `androidMaxBatteryC` (35 °C) **and**
  `dumpsys thermalservice` "Thermal Status" <= `androidMaxStatus` (1 = LIGHT). It polls every `pollS` (15 s), for at
  most `maxWaitS` (900 s); after that it proceeds and logs `gate-timeout`. The HAL temperatures (AP, SKIN, BAT...) are
  logged with every reading. The emulator is logged but never waited for.
- **iOS:** the host cannot read the thermal state, so the app records it. Since C7 the app records
  `ProcessInfo.thermalState` (Android: `PowerManager.currentThermalStatus` + headroom) at plan start and end in
  `results/<planId>/thermal.json`, through `BenchMemory.getThermalState()`. The driver gates on the state reported at
  the end of the previous plan: above `iosMaxState` (`fair`), it sleeps `iosCoolDownS` (180 s). Binaries built before
  C7 report nothing (`unknown`) and the gate is then a no-op; the iPhone and simulator apps were rebuilt with
  `thermal.json` support on 2026-11-10.
- `--cooldown S` adds a fixed pause between blocks.

## Plans and input ids

Measurement plans with dataset text, prompts, tools and files come from the D0 generator `tools/plans/genplan.py` (see
its README); `plan` below stays for quick specs. Its `dataset` + `items` shorthand yields inputs without text
(pre-measurement finding g), so use it only for adapters that need nothing but the id.

`plan --spec` takes:

```json
{"prefix": "measure-2026-11-20-llm-pilot", "mode": "measure",
 "settings": {"warmups": 3, "repeats": 20, "interleave": true, "cooldownMs": 0},
 "steps": [{"adapterId": "llama.rn/llm", "modelId": "qwen3-1.7b-gguf-q4_0", "backend": "cpu",
            "dataset": "gsm8k", "items": ["test-0037", "test-0038"]},
           {"adapterId": "react-native-executorch/llm", "modelId": "qwen3-1.7b-rne-xnnpack-8da4w", "input": "smoke-capital"}]}
```

- `dataset` + `items` expand to inputs `{id: "<datasetKey>:<itemId>", dataset: "<datasetKey>"}`, the convention C5
  joins on.
- In `mode: measure` every input id must match `<datasetKey>:<itemId>`, unless `--allow-nonconforming` is set.
- `input: <id>` makes a smoke input (`payload.smoke = true`: the adapter's built-in smoke input).
- Explicit `inputs: [...]` pass through unchanged, gaining a `dataset` field when the id carries a prefix.
- Inline form: `plan --step adapter=llama.rn/llm,model=qwen3-1.7b-gguf-q4_0,backend=cpu,input=smoke-capital`.

Interleaving inside one binary is the harness's job (`settings.interleave`). The driver interleaves across variants
and targets.

## Smoke catalog

`smoke-catalog.json` has one entry per (platform, adapter), generated from the existing smoke results:

- the newest smoke input id;
- `modelIds` = models that passed, newest first;
- `backend` = `cpu` when a CPU smoke passed, otherwise the newest passing explicit backend (for example ORT
  `xnnpack`/`cpu`, because the ORT Android default NNAPI fails on these models), otherwise the adapter default;
- the hosting variant (`callstack` was merged into `main` in B9).

`smoke-all` uses the first model id that is seeded on the device or is a system model (`backend: system` or no
files). Everything else is listed as skipped with a reason.

Result JSONs do not record the plan's `loadOpts` / `runOpts`, so the catalog has a hand-kept `overrides` map (kept
across `catalog --write`; keys `<adapterId>` or `<platform>:<adapterId>`) whose `loadOpts` / `runOpts` are copied into
the matching entries and from there into the smoke steps. Today: `react-native-litert-lm/vlm` gets
`loadOpts.config.forceLoad = true` (Gemma 4 E2B, B10 h). Probe suffixes `-tryN`, `-rN` and `-loadN` are dropped from
the input id.

`devices.json` targets carry `marketingName` (and, for Android, the `phoneModel` = `Build.MODEL` the results report)
so the report can label phones consistently (C6 f): results have `phone.model` = `SM-S911B` on the S23 but
`iPhone 17` on iOS; since the pre-measurement fixes they also carry `phone.marketingName` (iOS only), `modelId`,
`manufacturer`, `osBuild` and (Android) `osBuildFingerprint`.
