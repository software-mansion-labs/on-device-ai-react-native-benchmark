# onnxruntime-react-native 1.24.3: install and adaptation log

Variant: `onnx`, iOS and Android. Pinned: `onnxruntime-react-native@1.24.3`, and the native runtime pinned to the same version by our config plugin (finding 7): pod `onnxruntime-c (1.24.3)` in `Podfile.lock`, `onnxruntime-android` 1.24.3 resolved by Gradle, and every result reports `native ORT 1.24.3`. App: Expo SDK 58.0.23, RN 0.88.1. The `onnx` binary links only this package so far (react-native-sherpa-onnx and react-native-fast-tflite from `variants.json` are not installed yet, B5/B6); react-native-executorch, llama.rn and whisper.rn are excluded from it. Session B4, 2026-11-06.

Adapter ids: `onnxruntime-react-native/vision-yolo` (YOLO26n 640) and `onnxruntime-react-native/vision-rfdetr-nano` (RF-DETR Nano 384), files `bench/apps/rn/src/adapters/onnxruntime/{common,vision,detect,index}.ts`. Same smoke image (`smoke-textvqa-09633b5033c39b07`) and sanity (at least one person) as the RNE detectors (A10). EfficientNetV2-S is not implemented: it waits on licence question Q3 (decision 11 in `bench/docs/PLAN.md`). Compute mode per run-plan step `backend`: `coreml` (iOS default, `[{ name: 'coreml', coreMlFlags: 0x010 }, 'cpu']`, ML Program, compute units = all), `nnapi` (Android default, `[{ name: 'nnapi' }, 'cpu']`), `xnnpack` (`[{ name: 'xnnpack' }, 'cpu']`) and `cpu` (`['cpu']`). `intraOpNumThreads: 4`, `graphOptimizationLevel: 'all'`.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `onnx`; iOS simulator, iPhone 17 Release (free Personal Team, see the toolchain notes), Android emulator and Galaxy S23 release build and run. Native ORT pinned to 1.24.3 on both platforms (finding 7). Four build fixes were needed: native pin, Android autolinking, Gradle 9, iOS bridgeless (blockers 1–4)
- [x] model files: both manifest entries (`yolo26n-640-onnx-fp32`, `rfdetr-nano-onnx-fp32`) load with Core ML, XNNPACK and CPU EPs; **neither loads with the NNAPI EP** (finding 1). A static-shape 384 RF-DETR export was tried for NNAPI, failed the same way, and its manifest entry was removed
- [x] adapters: vision-yolo and vision-rfdetr-nano pass on all four targets with `coreml` + `cpu` (iOS) and `cpu` + `xnnpack` (Android); `nnapi` fails at load on the emulator and the S23 (result JSON with `error.phase: load`)
- [x] result JSON validates (20 files), `backend` filled from an ORT profiler probe, `evidence: library-reported` on every passing run (finding 6); the failed NNAPI runs carry the error and no backend
- [x] runs on the simulator / emulator: iOS simulator **Core ML and CPU** (the Core ML EP takes 99 % of kernel time there too); Android emulator **CPU and XNNPACK only** (NNAPI fails at load, as on the phone)
- [x] install log (below)
- [x] adaptation log (below; most counters not recorded)
- [x] known limitations (below)

## Status per model

Single smoke runs, not measurements. Times in ms: load (`loadWarmMs`, first load in that app launch), e2e (harness `e2eMs`: JS tensor build + `session.run` + JS head decode; the JPEG decode is outside the timer). "fail" = no result, error at session load.

| Model | Mode | iOS 27.0 simulator | Android emulator (`sdk_gphone64_arm64`, Android 16) | iPhone 17, iOS 26.5.2 (Release) | Galaxy S23 (`SM-S911B`, reports Android 17; release) |
|---|---|---|---|---|---|
| YOLO26n 640 fp32 | `coreml` | **pass**: load 529, e2e 137.4; Core ML 4 kernels 99 % time | — | **pass**: load 436, e2e 75.6; Core ML 4 kernels 100 % time | — |
| YOLO26n 640 fp32 | `cpu` | **pass**: load 27, e2e 117.2 | **pass**: load 69, e2e 110.4 | **pass**: load 26, e2e 79.4 | **pass**: load 72, e2e 128.8 |
| YOLO26n 640 fp32 | `xnnpack` | — | **pass**: load 83, e2e 176.1; XNNPACK 107 kernels 88 % time | — | **pass**: load 95, e2e 162.7; XNNPACK 107 kernels 79 % time |
| YOLO26n 640 fp32 | `nnapi` | — | **fail**: `op_builder_helpers.cc:144 AddNnapiSplit count [0] does not evenly divide dimension 3 [32]` | — | **fail**: same error |
| RF-DETR Nano 384 fp32 | `coreml` | **pass**: load 16 362, e2e 203.3; Core ML 11 kernels 99 % time | — | **pass**: load 29 017 (Core ML compile, finding 3), e2e 119.6; Core ML 11 kernels 100 % time | — |
| RF-DETR Nano 384 fp32 | `cpu` | **pass**: load 129, e2e 90.3 | **pass**: load 193, e2e 166.5 | **pass**: load 95, e2e 106.1 | **pass**: load 357, e2e 305.0 |
| RF-DETR Nano 384 fp32 | `xnnpack` | — | **pass**: load 199, e2e 452.0; XNNPACK 127 kernels 89 % time | — | **pass**: load 392, e2e 619.8; XNNPACK 127 kernels 88 % time |
| RF-DETR Nano 384 fp32 | `nnapi` | — | **fail**: `model_builder.cc:428 SetOperandValue ResultCode: ANEURALNETWORKS_BAD_DATA` | — | **fail**: same error |

Detections are identical in every passing run of a model (all devices, all EPs, to the 4 decimals stored): YOLO 3 persons 0.9193 / 0.9080 / 0.8783, RF-DETR 3 persons 0.9334 / 0.9307 / 0.8925. The simulator and emulator numbers are the Mac's CPU.

Parity with RNE (A10, same image, RNE int8 XNNPACK `.pte` files, e2e ms):

| Model | iOS simulator | Android emulator | iPhone 17 | Galaxy S23 |
|---|---|---|---|---|
| YOLO26n, RNE `yolo26n-640-rne-xnnpack-int8` | 38.6 | 513.3 | 40.0 | 103.8 |
| RF-DETR Nano, RNE `rfdetr-nano-rne-xnnpack-int8` | 76.8 | 1315.2 | 104.3 | 317.4 |

RNE finds the same 3 persons everywhere. Scores differ from the ORT fp32 runs by at most 0.0064 (YOLO) and 0.0051 (RF-DETR; 0.0089 against the emulator's RNE run), box corners by at most 0.004 (normalised). RNE runs int8 and ORT fp32, so this is a sanity check, not a like-for-like comparison.

Evidence (all schema-valid): `bench/results/smoke/ios-simulator/smoke-2026-11-06-b4-onnx-sim-{coreml,cpu}__*` (4), `bench/results/smoke/android-emulator/smoke-2026-11-06-b4-onnx-emu-{nnapi,cpu,xnnpack}-r2__*` (6), `bench/results/smoke/android-galaxy-s23/smoke-2026-11-06-b4-onnx-s23-{nnapi,cpu,xnnpack}-r2__*` (6), `bench/results/smoke/ios-iphone-17/smoke-2026-11-06-b4-onnx-iphone17-{coreml,cpu}__*` (4). RNE parity: `bench/results/smoke/{ios-simulator,android-emulator}/smoke-2026-11-06-12-15-vision__*`, `bench/results/smoke/ios-iphone-17/smoke-2026-11-06-iphone17-all__*`, `bench/results/smoke/android-galaxy-s23/smoke-2026-11-06-s23-b2__*` (yolo and rfdetr-nano files). The Android plans are the `-r2` round; earlier Android rounds are not in the repo (reason not recorded).

## Install log

Official guide (README of the 1.24.3 tarball, 44 lines): 1) `npm install onnxruntime-react-native`; 2) `InferenceSession.create(modelPath)` + `session.run(feeds)`. Nothing about iOS pods, Android Gradle, Expo or execution providers; the tarball also ships an Expo `app.plugin.js` that the README does not mention.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `onnxruntime-react-native: "1.24.3"` in `bench/apps/rn/package.json`, `npm install` | no | already listed for `onnx` in `variants.json`; removed from the `main` autolinking exclude by `scripts/variant.js onnx` |
| 2 | scripts `prebuild:onnx`, `ios:onnx`, `ios:onnx:release`, `android:onnx`, `android:onnx:release` | no | same pattern as the `main` scripts |
| 3 | own config plugin `plugins/withOnnxruntimeFixes.js`, added in `app.config.ts` only when the variant links the package | **yes (Expo config → Podfile, Gradle, package source)** | Podfile: `pod 'onnxruntime-c', '1.24.3'` (blocker 1); root `build.gradle`: `resolutionStrategy` pin of `com.microsoft.onnxruntime:onnxruntime-android*` to 1.24.3 (blocker 1) and an `ext.VersionNumber` shim (blocker 3); patch of `ios/OnnxruntimeModule.mm` in `node_modules` at prebuild, idempotent, only for 1.24.3 (blocker 4) |
| 4 | `bench/apps/rn/react-native.config.js`: explicit Android entry for the package (B4 also set `ios: null`; removed in B6 because it dropped the pod on a clean prebuild, the iOS entry is now left to the default) | **yes (autolinking config)** | blocker 2 |
| 5 | the package's own `app.plugin.js` | — | **not used**: autolinking already links the pod, and its Podfile line `pod 'onnxruntime-react-native', :path => '../node_modules/onnxruntime-react-native'` points at a folder that does not exist in this npm workspace (the package is hoisted to the repo root; `Podfile.lock` resolves it from `../../../../node_modules`) |
| 6 | `src/adapters/index.ts`: adapters required lazily per variant | no | the `onnx` binary has no react-native-executorch / llama.rn / whisper.rn native modules, and some packages throw at import when their native side is missing |
| 7 | `BENCH_VARIANT=onnx expo prebuild`, iOS simulator and Android emulator builds | — | build after blockers 1–4 |
| 8 | iPhone Release (xcodebuild) | — | white screen until `BENCH_VARIANT=onnx` was exported for the xcodebuild run (blocker 5) |
| 9 | Android release for the S23 | — | built and run; signed with `debug.keystore`, so models were seeded and results pulled with the debug build of the same key, then the release build ran the plans (toolchain notes) |

Edits outside app code: 2 files, `app.config.ts` (our plugin, which writes 1 Podfile line, 2 Gradle blocks and patches 1 package source file) and `react-native.config.js`. No Info.plist, entitlements, ProGuard or min SDK change; the S23 release build runs without a keep rule for the package.

Blockers (in order as listed in the plugin and config comments; how each was found is not recorded beyond those comments):

1. **Native runtime not pinned by the package.** The podspec has `spec.dependency "onnxruntime-c"` with no version (CocoaPods would resolve 1.30.0 on 2026-11-06) and `android/build.gradle` extracts `com.microsoft.onnxruntime:onnxruntime-android:latest.integration@aar` (1.31.1 on 2026-11-06). Not a build error, but the binary would run a different ONNX Runtime than the npm version says. Fix (own): pin both to 1.24.3 in the plugin (decision 4 in `bench/docs/PLAN.md`).
2. **Android: `Cannot read property 'install' of null`.** The package ships a legacy `unimodule.json`, so Expo autolinking classifies it as an Expo module without Expo module classes, and the RN autolinker skips it ("Expo module with a gradle file"): the Gradle project builds, but `OnnxruntimePackage` never reaches `PackageList` and `NativeModules.Onnxruntime` is null. Fix (own): explicit Android entry in `react-native.config.js`.
3. **Gradle 9: `Could not get unknown property 'VersionNumber'`.** `android/build.gradle` calls `VersionNumber.parse(REACT_NATIVE_VERSION)`; `org.gradle.util.VersionNumber` was removed in Gradle 9. Fix (own): root-project `ext.VersionNumber` shim on `GradleVersion`, found by the library script's dynamic property lookup.
4. **iOS: `unknown type name 'RCTCxxBridge'`.** `ios/OnnxruntimeModule.mm` casts the bridge to `RCTCxxBridge` to get the JSI runtime; RN 0.88 is bridgeless and has no `RCTCxxBridge`. Fix (own): cast to a protocol with `-(void *)runtime`, which the bridgeless `RCTBridgeProxy` implements. Works on the simulator and on the iPhone.
5. **iPhone Release white screen: `TurboModuleRegistry.getEnforcing(...): 'RnExecutorch' could not be found`.** A manual `xcodebuild` Release without `BENCH_VARIANT=onnx` in the environment bakes the default Expo config (`benchVariant: main`) into the bundle, so the JS registers the `main` adapters, whose native modules are not in the `onnx` binary. Fix: export `BENCH_VARIANT=onnx` for the xcodebuild run (documented in `bench/README.md`); the `*:onnx:release` scripts set it.

## API used

| Step | Call | Notes |
|---|---|---|
| load | `InferenceSession.create(path, { executionProviders, graphOptimizationLevel: 'all', intraOpNumThreads: 4, freeDimensionOverrides? })` | RF-DETR's input `pixel_values` has dynamic `batch_size` / `height` / `width`; the adapter fixes them with `freeDimensionOverrides { batch_size: 1, height: 384, width: 384 }`. YOLO is static |
| run | `new Tensor('float32', data, [1, 3, H, W])`, `session.run({ [inputName]: tensor })` | tensor built in JS by `@bench/vision-pre-post` `imageToTensor`: YOLO letterbox 640 (pad 114), /255; RF-DETR stretch 384, /255 then ImageNet mean/std. Timed together with the head decode, because RNE's e2e also includes its native pre/post-processing |
| decode | `decodeYoloEnd2End` (output0 `[1,300,6]` = x1,y1,x2,y2,score,class in letterbox px, score ≥ 0.25, no NMS) and `decodeDetr` (logits `[1,300,91]` sigmoid, top-300 over queries × classes, score ≥ 0.5, `pred_boxes` cxcywh normalised, COCO91 category ids, no NMS) | `bench/packages/vision-pre-post/src/decode.ts`, pure JS over flat `Float32Array`s so the TFLite / MediaPipe adapters can share them; optional per-class NMS via `nmsIouThreshold` |
| backend probe | second `InferenceSession.create` with `enableProfiling: true`, `profileFilePrefix`, one `run`, `endProfiling()`, `release()` | untimed (first `beforeRun` after load); `args.provider` of every `*_kernel_time` event counted (finding 6) |
| other | `listSupportedBackends()`, `globalThis.OrtApi.version` | registered EPs (iOS `[cpu, xnnpack, coreml]`, Android `[cpu, xnnpack, nnapi]`) and native version, both written into `backend.detail` |

Backend: `{ kind: 'coreml' | 'xnnpack' | 'cpu', requested, threads: 4, evidence: 'library-reported', detail }`. `kind` is the EP with the largest share of kernel time in the probe run; `detail` has the kernels and time per EP and the CPU fallback op types. `params.epAssignment` keeps the raw counts. `engineMs = null` (the package reports no timings); `params.{preprocessMs, sessionRunMs, postprocessMs}` split the e2e by JS wall clock.

## Manifest

| id | file | bytes | sha256 (prefix) | source | licence |
|---|---|---|---|---|---|
| `yolo26n-640-onnx-fp32` | `yolo26n.onnx` | 9 941 957 | `2e947b78…` | `ultralytics/assets` release v8.4.0, asset `yolo26n.onnx` (Ultralytics 8.4.38 export, opset 20, end-to-end head, not dynamic) | AGPL-3.0: downloaded at runtime, never bundled (decision 9) |
| `rfdetr-nano-onnx-fp32` | `onnx/model.onnx` | 108 074 865 | `9cbac6b1…` | `onnx-community/rfdetr_nano-ONNX` @ `eae21cee` (transformers.js export, opset 17, 1456 nodes) | Apache-2.0 |

fp32 on purpose for both: quantized ONNX (QDQ / int8 / fp16 / q4) is mostly not taken by the Core ML and NNAPI EPs. The format is portable; the EP is a session option, not a property of the file. Files in `bench/data/models/files/<id>/` (gitignored).

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | **NNAPI EP fails at session load for both models, on the emulator and on the S23 alike.** YOLO: `op_builder_helpers.cc:144 AddNnapiSplit count [0] does not evenly divide dimension 3 [32]`. Observed cause: ORT 1.24.3's `split_op_builder.cc` reads the `num_outputs` attribute for opset ≥ 18 without checking that it exists; YOLO26 (opset 20) passes the split sizes as an input, so count = 0. RF-DETR: `model_builder.cc:428 SetOperandValue ResultCode: ANEURALNETWORKS_BAD_DATA`; logcat (observed): `setOperandValueFromMemory setting operand 1 which has operand type that is not fully specified`, after many small partitions. A static-shape 384 RF-DETR export failed the same way (entry removed from the manifest) | `error` in the four `*-nnapi-r2` results; logcat and ORT source as reported by the run | no NNAPI numbers. YOLO needs a patched model (rewrite the equal-size Split to `num_outputs`); RF-DETR needs a resolution for the unspecified operand shapes. The package's documented Android accelerator does not work for either model as shipped |
| 2 | **XNNPACK EP works on Android but is slower than the plain CPU EP for both models.** e2e emulator YOLO 176 vs 110 ms, RF-DETR 452 vs 166 ms; S23 YOLO 163 vs 129 ms, RF-DETR 620 vs 305 ms. XNNPACK takes 107 / 127 kernels and 79–89 % of kernel time, the rest stays on the CPU EP (QuickGelu, Concat, Reshape, Transpose, LayerNormalization…), so the graph is split into many partitions | `backend.detail`, `params.sessionRunMs` | for Android the CPU EP is the better default for these fp32 graphs; XNNPACK stays a bonus mode |
| 3 | **Core ML EP takes the graph in a few large partitions, but first load compiles.** YOLO: 4 Core ML kernels, 9 CPU kernels (TopK, Tile, GatherElements, Flatten, Mod); RF-DETR: 11 Core ML kernels, 51 CPU kernels (Reshape, Gather, Mul, Transpose, Cos/Sin, Tile, TopK…); Core ML has 99 % (simulator) / 100 % (iPhone) of kernel time. RF-DETR Core ML load: iPhone 29 017 ms, simulator 16 362 ms, vs 95 / 129 ms on CPU; the iPhone probe run (untimed) took 5328 ms. On the iPhone Core ML is not faster than CPU in these smokes: YOLO 75.6 vs 79.4 ms, RF-DETR 119.6 vs 106.1 ms. Outputs identical between EPs | `backend.detail`, `timing.loadWarmMs` | Core ML compile cache needed before measure runs (warm-up launch, or check whether ORT's Core ML model cache options apply); the compute unit inside Core ML (ANE / GPU / CPU) is not reported |
| 4 | **Same detections everywhere.** Every passing run of a model gives the same three persons with the same scores and boxes (4 decimals), across 4 devices and 3 EPs; versus RNE int8 the scores differ by ≤ 0.0064 (YOLO) / ≤ 0.0089 (RF-DETR) | `output` of the 20 results and the RNE files | accuracy differences in the report will come from quantization, not from the runtime or EP |
| 5 | **JS preprocessing is a large share of YOLO's e2e.** The letterbox + normalise in JS (`imageToTensor`) takes 41–83 ms for the 640 YOLO tensor (iPhone Core ML: 42 ms of 75.6, `session.run` 33 ms) and 20–36 ms for the 384 RF-DETR tensor; head decode ≤ 1 ms | `params.{preprocessMs, sessionRunMs, postprocessMs}` | ORT's e2e includes a JS tensor build that RNE does native; report `sessionRunMs` next to e2e, or move preprocessing out of JS for a fair engine comparison |
| 6 | **Backend evidence comes from the ORT profiler, not from an API.** The package has no call that says which EP ran which node; the adapter opens a second session with `enableProfiling`, runs once untimed, parses the Chrome-trace JSON (`args.provider` per kernel) and deletes it. The JS `endProfiling()` drops the file name the native side returns, so the file is found by its prefix | `common.ts` `probeEpAssignment`; `evidence: library-reported` in every passing result | honest per-run EP split (catches silent CPU fallback); costs one extra session load per model load (29 s extra on the iPhone for RF-DETR Core ML, outside the timer) |
| 7 | The package does not pin its native runtime (unversioned `onnxruntime-c` pod, `latest.integration` aar), so a fresh install would link ORT 1.30.0 / 1.31.1 under an npm 1.24.3 label | podspec, `android/build.gradle`; `native ORT 1.24.3` in `backend.detail` after the pin | pin in the plugin (blocker 1); any other app using the package gets a moving native version |
| 8 | The 1.24.3 typings document `useCPUOnly` / `enableOnSubgraph` / `onlyEnableDeviceWithANE` for Core ML as "react-native only", but the native code (`cpp/SessionUtils.cpp`) reads only `coreMlFlags` | typings vs native source (comment in `common.ts`) | the adapter passes `coreMlFlags` (0x010 ML Program); the documented booleans would be silently ignored |
| 9 | Packaging for Expo / new RN is behind: legacy `unimodule.json` breaks Android autolinking, `VersionNumber` breaks on Gradle 9, `RCTCxxBridge` breaks on bridgeless RN 0.88, and `app.plugin.js` hardcodes `../node_modules` (blockers 2–4, install step 5) | build and runtime errors | four app-side fixes; none needed a fork, one patches package source at prebuild |
| 10 | RF-DETR preprocessing: the repo's `preprocessor_config.json` says `do_normalize: false`, but the graph has no normalisation; both settings give the 3 persons, ImageNet mean/std matches RNE better and is used | manifest note | preprocessing choice recorded in `input.params` of every result |
| 11 | **Detection on D3 3.7 (2026-11-20, COCO val 500, both phones, 0 errors).** YOLO26n fp32 mAP **0.437**, RF-DETR Nano fp32 **0.504**; CPU, XNNPACK and Core ML give the same mAP to 4 digits. iPhone median e2e: Core ML 70 ms (YOLO) / 86 ms (RF-DETR) vs CPU 99 / 224 ms; the first Core ML load of RF-DETR took **31.5 s** (model compilation; YOLO 0.3 s). S23: CPU 164 / 513 ms; the XNNPACK EP is **slower** than the default CPU EP (230 / 897 ms) | `bench/results/runs/2026-11-20-d3-vision/` (`scores.json`, `report/`) | Core ML is worth it for RF-DETR on iOS if the compile time is paid once; do not enable the XNNPACK EP on Android for these models |

## Toolchain notes

- Expo SDK 58.0.23, RN 0.88.1 (bridgeless), Gradle 9 (blocker 3). Gradle resolved `onnxruntime-android` 1.24.3 through the pin; the iOS pod is `onnxruntime-c (1.24.3)`.
- Variant switch: `scripts/variant.js onnx` rewrites `expo.autolinking.exclude` in `bench/apps/rn/package.json` (react-native-executorch, llama.rn, whisper.rn, the Apple package and the other `main`/`native`/`callstack` packages excluded). `app.config.ts` adds the llama.rn plugin and our ORT plugin only for the variants that link those packages.
- iPhone 17: free Personal Team, empty entitlements file on the xcodebuild command line (as in B2/B3). The free team allows 3 apps on the phone; `com.swmansion.rnocr.example.dev` was uninstalled to make room for `Bench onnx` (`com.swmansion.bench.onnx`). Manual xcodebuild needs `BENCH_VARIANT=onnx` exported (blocker 5).
- Galaxy S23: the release build is signed with `debug.keystore`, so the debug build of the same key was used for seeding models and pulling results (release has no `run-as`), then the release build ran the plans. The phone reports Android 17 (`osVersion: 17` in the results; the B3 doc lists it as Android 16).
- The two `-r2` Android plans were run on the emulator and the S23 within minutes (results 16:44–16:53 UTC); iPhone runs 17:03–17:05 UTC; simulator 15:58–15:59 UTC (result `ts`).

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B4 (2026-11-06, device runs by subagents) | not recorded (smoke results written 15:58–17:05 UTC) | not recorded | not recorded (at least: iOS simulator, Android emulator, Android release for the S23 plus a debug build for seeding, iPhone Release, rebuilt with `BENCH_VARIANT=onnx` after blocker 5; exact count not recorded) | not recorded (the README is 44 lines and covers only `create` / `run`) | not recorded (the code comments cite at least: podspec, `android/build.gradle`, `ios/OnnxruntimeModule.mm`, `cpp/SessionUtils.cpp`, the typings, `app.plugin.js`, `unimodule.json`, and ORT's `split_op_builder.cc` for finding 1) | not recorded | not recorded (one app uninstalled from the iPhone for the free-team limit; who did it is not recorded) |

Notes: no counter was kept in this session; the row records only what the code, the results and the run reports show. Most of the integration cost was packaging (blockers 1–5), not the inference API, which is small and worked as documented.

## Known limitations

- NNAPI does not load either model (finding 1); Android results are CPU and XNNPACK only. Fix needs a patched YOLO export and a resolution of RF-DETR's operand shapes.
- XNNPACK is slower than CPU on Android for these fp32 graphs (finding 2).
- Core ML first load compiles (RF-DETR 29 s on the iPhone); measure runs need a warm Core ML compile cache first. The Core ML compute unit (ANE / GPU / CPU) is not reported.
- Backend evidence costs an extra profiled session per load (outside the timer; disable with `loadOpts.backendProbe: false`, then `evidence: config`).
- e2e includes JS tensor building (finding 5); `engineMs` unavailable.
- EfficientNetV2-S not implemented (licence Q3).
- No measurements yet: phase B is "works" only; all numbers above are single smoke runs.
- Depends on four app-side build fixes, one of them a source patch of the package at prebuild, valid only for 1.24.3.

## Measurement settings (pre-measurement fixes, 2026-11-10)

- Detection: measure mode decodes with score >= 0.001 and keeps the top 100 boxes per image (fair COCO mAP; `params.confidenceThreshold`, `maxDetections`, `detectionPolicy`); smoke keeps 0.25 (YOLO) / 0.5 (RF-DETR). `runOpts.scoreThreshold` / `maxDetections` override both.
