# bench

Benchmark monorepo for on-device AI libraries in React Native. The plan, the task codes used in docs and commit
messages (A1, B6, C5, D3, ...) and the fixed decisions are in `docs/PLAN.md`.

## Layout

| Path | Content |
|---|---|
| `apps/rn` | The bench app (Expo SDK 58), one adapter per package and task under `src/adapters`, built in variants |
| `packages/schema`, `packages/harness-ts`, `packages/vision-pre-post` | Result / run-plan / manifest schemas, the harness the adapters run in, shared image pre- and post-processing |
| `native/mediapipe-bridge` | Own Expo module over MediaPipe Tasks (Kotlin + Swift) |
| `data/models/manifest.json` | Every model file: URL, sha256, bytes. Files are downloaded, not stored here |
| `data/datasets` | Dataset manifests and the scripts that fetch and freeze the subsets |
| `data/structured-output`, `data/smoke` | 100 own structured-output cases; smoke inputs |
| `data/developer-level` | Developer-level data per package and platform (plan section 4) |
| `tools/driver` | Host driver: installs a variant, pushes a run plan to a phone, pulls results and logs |
| `tools/plans` | Measure-plan generator |
| `tools/scoring`, `tools/report` | Quality scorers and the report generator |
| `tools/export` | Model export scripts |
| `tools/devlevel` | Developer-level validation, rendering and build probes |
| `tools/phone-kit` | Queue, build and analysis helpers for long unattended runs |
| `docs/tools` | One log per package: install steps, blockers, findings, results |
| `docs/data` | Logs of the dataset and tooling items (C1 to C6) and of the developer-level snapshot (D4) |
| `results` | Raw results, plans and logs of every run; see `results/README.md` |

Details of the core packages:

- `packages/schema`: `result.schema.json`, `runplan.schema.json`, `model-manifest.schema.json` + `node validate.js <kind> <file>`.
- `packages/harness-ts`: adapter interface, monotonic timer, run-plan expansion (warmups / repeats / interleaving), manifest downloader with SHA-256, result writer, dummy adapter. Tests: `npm run harness:test` (Node 20 is enough here).
  Load times (measure mode): `timing.loadColdMs` = first `adapter.load()` of (adapter, model, requested backend) in the app process (process-cold; the OS page cache is not evicted, `settings.coldLoad` is a no-op), `timing.loadWarmMs` = latest reload of the same triple (interleaved blocks reload each step), null until one happened; smoke results keep the single load in `loadWarmMs`. The runner passes `mode`, `runId` and `writeArtifact` (side files under `results/<planId>/<subdir>/`) in `RunOpts`; adapters use them for measure-only settings (`src/adapters/shared.ts` in the app: full embedding vectors, detection score >= 0.001 / 100 boxes, structured `maxNewTokens` 512, `input.params.thinking` and `ttftBasis`).
- `apps/rn`: Expo SDK 58 app, variants via `BENCH_VARIANT` (`main | onnx | native | ra`), see `apps/rn/variants.json`. Packages that cannot share a binary are split: `main` (react-native-executorch, llama.rn, react-native-litert-lm, whisper.rn, the Apple and Expo wrappers, RunAnywhere on Android), `onnx` (onnxruntime-react-native, react-native-sherpa-onnx, react-native-fast-tflite), `native` (expo-ai-kit, the MediaPipe bridge), `ra` (RunAnywhere on iOS).
- `data/models/manifest.json`: every model file, URL, sha256, bytes.

## Requirements

- Node >= 22.13 for anything Expo/Metro (`nvm use` picks it up from `.nvmrc`). Node 20 works for the harness tests only.
- Xcode 27.1 or 27.2, CocoaPods 1.17, Android SDK + NDK, JDK 25 (`/usr/libexec/java_home`).

## Run the RN app

```sh
npm install                                  # at the repo root (npm workspaces)
cd bench/apps/rn
npm run prebuild:main                        # writes package.json expo.autolinking.exclude + expo prebuild --clean
npm run ios:main                             # debug build on the booted simulator
npm run android:main
npm run ios:main:release                     # release builds for measurements
npm run android:main:release
```

The `onnx` variant (onnxruntime-react-native, B4) builds the same way: `npm run prebuild:onnx`, then `npm run ios:onnx` / `npm run android:onnx` for debug and `npm run ios:onnx:release` / `npm run android:onnx:release` for release (scripts in `apps/rn/package.json`; each runs `scripts/variant.js onnx` and sets `BENCH_VARIANT=onnx`). A manual `xcodebuild` Release (e.g. for the iPhone) MUST run with `BENCH_VARIANT=onnx` exported; otherwise the Expo config baked into the bundle says variant `main` and the app white-screens with `TurboModuleRegistry.getEnforcing(...): 'RnExecutorch' could not be found`.

The `native` and `ra` variants have the same scripts (`prebuild:native`, `ios:native:release`, `android:ra:release`, ...).

Android `onnx` builds (B6) must drop one ONNX Runtime package: onnxruntime-react-native and react-native-sherpa-onnx both ship `lib/<abi>/libonnxruntime.so` with incompatible symbol versions, so one APK cannot hold both. Set `BENCH_EXCLUDE=onnxruntime-react-native` (sherpa build) or `BENCH_EXCLUDE=react-native-sherpa-onnx` (ORT build) for `scripts/variant.js`, `expo prebuild`, Gradle and the Metro that serves the debug build; the excluded package's adapters are not registered. iOS links both (see `docs/tools/react-native-sherpa-onnx.md` for which ONNX Runtime wins there).

react-native-fast-tflite (B5) is in the same `onnx` variant and needs no extra flags: its Expo plugin (wired in `app.config.ts`) writes `$EnableCoreMLDelegate=true` into the Podfile and links CoreML.framework on iOS, and adds `<uses-native-library android:name="libOpenCL.so" android:required="false"/>` on Android; `plugins/withLargeHeap.js` sets `android:largeHeap="true"` because the package reads each model through the Java heap (the 110 MB RF-DETR fp32 file OOMs without it). The B5 Android builds use `BENCH_EXCLUDE=react-native-sherpa-onnx` (fast-tflite + onnxruntime-react-native in one APK). Release APKs do not forward `console.log` to logcat; see `docs/tools/react-native-fast-tflite.md`.

## Headless run plans

The app looks for `<Documents>/bench/runplan.json` on launch and executes it without UI (schema: `packages/schema/runplan.schema.json`). Results land in `<Documents>/bench/results/<planId>/<runId>.json`. On Android the bench root is `<sdcard>/Android/data/<pkg>/files/bench` when that directory exists (adb-accessible on release APKs), else the internal files dir. The host driver (`tools/driver`, C7; see its README) pushes the plan and pulls the results.
