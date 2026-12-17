# MediaPipe Tasks 1.2.2 via our own bridge (`bench-mediapipe-bridge`): install and adaptation log

Variant: `native` (binary "Bench native", iOS `com.swmansion.bench.native`, Android `com.swmansion.bench.nativeapp`), next to
expo-ai-kit 0.18.2. MediaPipe has no React Native package, so B13 is our own local Expo module
`bench/native/mediapipe-bridge` (package `bench-mediapipe-bridge` 0.1.0, private, Kotlin + Swift), linked into `bench/apps/rn`
as `"bench-mediapipe-bridge": "file:../../native/mediapipe-bridge"` (npm workspace symlink; Expo autolinking picks it up from
`node_modules`, `variants.json` / `scripts/variant.js` exclude it from every variant but `native` as before).

Pinned: **MediaPipe Tasks 1.2.2 on both platforms**, the latest 1.2.x on 2026-11-10 (released 2026-11-03, after the
an earlier research note, which saw 1.2.1 on Maven and 1.2.0 on SPM). Android: Maven
`com.google.mediapipe:tasks-vision:1.2.2` + `tasks-audio:1.2.2` (+ `tasks-core:1.2.2` transitively). iOS: the seven
xcframeworks of the SwiftPM package `MediaPipeTasks` at tag `v1.2.2` (`dl.google.com/cpdc/20261102-135238/…`, SHA-256
checked against that `Package.swift`). The brief asked for 1.2.1 / 1.2.0; 1.2.2 was taken so both platforms run the
same release (the 1.2.2 notes are bug fixes, a Qualcomm HTP option and the 1.2.1 version bump). App: Expo SDK 58.0.23,
RN 0.88.1, Xcode 27.1, Node 22. Session B13, 2026-11-10.

Families: vision-face (FaceDetector, BlazeFace short range), vision-facemesh (FaceLandmarker, Face Mesh V2), vision-segment
(ImageSegmenter, selfie segmenter), stt (AudioTranscriber, Whisper tiny; Moonshine tiny as a second entry), tts
(TextToSpeech, Kokoro-82M). **Timing is native**: the bridge measures load (task constructor, + `prewarm()` for STT) and
each inference (exactly one MediaPipe call) with a monotonic clock (Android `System.nanoTime`, iOS
`DispatchTime.uptimeNanoseconds`) and returns the ms; the adapters write them as `timing.loadWarmMs` and `timing.engineMs`
(`timing.clock: monotonic-native`), the harness keeps its JS wall time around `run()` as `e2eMs`, and the JS wall time of
`load()` goes to `input.params.jsLoadMs`.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version (1.2.2, see above) in variant `native`. Builds: iOS simulator debug, **iPhone 17
  Release** (arm64, empty entitlements, borrowed profile, finding k), Android debug (arm64, 165 MB APK) and Android release
  (arm64, R8, 122 MB APK; B7 was 145 / 98 MB). Android built first try; iOS needed four linking iterations (findings a–c)
- [x] model files: all 7 new manifest entries load (BlazeFace short range, Face Landmarker `.task`, selfie segmenter, Whisper
  tiny and Moonshine tiny `.litertlm`, Kokoro CPU and GPU `.litertlm`), https URLs pinned (Google storage `/1/`, Hugging Face
  revisions)
- [x] one adapter per family with a passing smoke on **every target, CPU**: iOS 27 simulator, Android emulator (debug +
  release), Galaxy S23 (debug + release), iPhone 17 (Release). GPU passes on the S23 and the iPhone for all five families;
  failures are recorded (simulator vision GPU aborts the process, emulator GPU unsupported, NPU not shipped)
- [x] result JSONs validate (**80 files**), `backend` = requested delegate with `evidence: config` (MediaPipe reports
  nothing); the actual delegation per target is documented from logcat / device console below
- [x] simulator / emulator: iOS simulator **yes** (CPU all; audio GPU yes; vision GPU crashes); Android emulator **CPU only**
  (vision and STT GPU fail at load, TTS "GPU" silently runs on XNNPACK)
- [x] install log, adaptation log, known limitations (below)

## Status per family

Plans `smoke-2026-11-10-b13-mediapipe-<target>-<cfg>`. Each cell: **load / engine / e2e** in ms from one smoke run
(load = native task construction, engine = the one native MediaPipe call, e2e = JS around `run()`, includes the bridge,
native file decode and marshalling). "rel" = Android release APK. S23 debug runs had the keyguard up (PIN, app behind it);
the S23 release runs were unlocked (`isKeyguardShowing=false`).

| Family (adapter, model) | iOS 27 simulator (debug) | Android emulator (debug; rel) | Galaxy S23 (debug locked; rel unlocked) | iPhone 17 (Release) |
|---|---|---|---|---|
| vision-face (`mediapipe/vision-face`, `blazeface-short-range-mediapipe-fp16`) | CPU **pass** 33.9 / 4.5 / 8.3; GPU **crash** (finding d) | CPU **pass** 48.3 / 14.4 / 31.1; rel 42.4 / 6.8 / 12.4; GPU **fail** at load | CPU **pass** 102.9 / 24.4 / 46.8; rel 40.8 / 10.8 / 29.0; GPU **pass** 944.9 / 164.3 / 183.5; rel 891.3 / 19.3 / 36.4; NPU **fail** | CPU **pass** 13.1 / 5.1 / 6.9; GPU **pass** 562.3 / 96.3 / 97.9 |
| vision-facemesh (`mediapipe/vision-facemesh`, `face-landmarker-mediapipe-fp16`) | CPU **pass** 9.3 / 7.2 / 9.7, 478 landmarks; GPU **crash** | CPU **pass** 20.9 / 16.2 / 43.4; rel 25.5 / 23.3 / 43.0; GPU **fail** | CPU **pass** 63.7 / 27.1 / 73.4; rel 71.0 / 21.3 / 36.0; GPU **pass** 1748.3 / 34.9 / 82.4; rel 1578.7 / 14.4 / 29.2; NPU **fail** | CPU **pass** 8.2 / 6.5 / 8.2; GPU **pass** 730.2 / 61.5 / 63.2 |
| vision-segment (`mediapipe/vision-segment`, `selfie-segmenter-mediapipe-fp16`) | CPU **pass** 2.2 / 22.2 / 101.9, person 31.8 %; GPU **crash** | CPU **pass** 11.6 / 18.2 / 59.0; rel 9.4 / 27.1 / 41.8 (31.4 %); GPU **fail** | CPU **pass** 25.2 / 36.7 / 105.3; rel 16.2 / 32.4 / 59.9; GPU **pass** 1151.6 / 26.5 / 80.5; rel 891.3 / 24.6 / 50.5 (32.0 %); NPU **fail** | CPU **pass** 2.0 / 22.9 / 24.9 (31.6 %); GPU **pass** 321.0 / 14.5 / 15.8 (32.2 %) |
| stt (`mediapipe/stt`, `whisper-tiny-mediapipe-litertlm-i8`, 9.6 s clip) | CPU **pass** 64.6 / 373.4 / 387.6; GPU **pass** 2390.3 / 486.4 / 500.3 | CPU **pass** 127.4 / 938.6 / 947.1; rel 90.5 / 829.1 / 830.5; GPU **fail** at load | CPU **pass** 385.1 / 1378.0 / 1410.7; rel 146.5 / 1355.3 / 1357.0; GPU **pass** 2916.2 / 4310.4 / 4347.9; rel 491.1 / 4344.6 / 4347.5 (different words, finding f); NPU = CPU 165.4 / 1398.7 / 1444.0 | CPU **pass** 82.5 / 546.3 / 547.1; GPU **pass** 1529.9 / 312.5 / 312.9 |
| stt (`moonshine-tiny-mediapipe-litertlm-i8`, CPU) | **pass** 128.9 / 809.1 / 823.2 | **pass** 124.1 / 1016.8 / 1027.0 | **pass** 339.2 / 1073.7 / 1108.3 | **pass** 102.0 / 1083.1 / 1083.6 |
| tts (`mediapipe/tts`; CPU = `kokoro-82m-mediapipe-litertlm-cpu`, GPU/NPU = `…-gpu`; 4350 ms audio @ 24 kHz every run) | CPU **pass** 144.3 / 535.3 / 549.9; GPU **pass** 5636.1 / 337.5 / 351.9 | CPU **pass** 630.4 / 2835.9 / 2852.2; rel 283.2 / 2405.3 / 2407.1; GPU "pass" = all XNNPACK 129.0 / 810.9 / 827.9 (finding e) | CPU **pass** 980.9 / 6140.5 / 6196.0; rel 1377.7 / **15070.7** / 15089.4 (finding m); GPU **pass** 4965.7 / 942.7 / 1010.4; rel 2120.8 / 899.2 / 907.7; NPU = CPU 347.4 / 1950.6 / 2008.6 | CPU **pass** 485.5 / 871.6 / 879.7; GPU **pass** 4044.7 / 554.6 / 562.3; NPU = CPU 41.3 / 1102.1 / 1109.5 |

Outputs vs the RNE baseline (same smoke inputs; RNE numbers from A10/A7/A8): BlazeFace finds the same face (score 0.937 on
Android/simulator, 0.938 iPhone; RNE 0.906, same ROI crop); FaceLandmarker returns **478** landmarks (Face Mesh V2 = 468 +
10 iris points; RNE Face Mesh 468, sanity ≥ 468 passes for both); selfie segmenter person 31.4–32.2 % of pixels (RNE
32.0 %), mask returned at input resolution (1024×685) from a 256×256 model; Whisper tiny (multilingual) transcript "You must
look at him in the face, fight him, conquer him. With what's scamed/scared you may…" (RNE Whisper base.en is cleaner;
different model size, so not a same-model pair); Kokoro 4350 ms of audio for the sentence (RNE Kokoro 3413 ms; different
export / bundle), RMS 0.0488 on the CPU bundle.

Evidence: `bench/results/smoke/{ios-simulator,android-emulator,android-galaxy-s23,ios-iphone-17}/smoke-2026-11-10-b13-mediapipe-*`
(80 JSONs, all schema-valid): `-cpu*`, `-gpu*`, `-moonshine`, `-npu`, `-release*`, `-aikit-regress`, `-aikit-litert`
(expo-ai-kit coexistence checks), simulator `-cpu-r2` (first clean pass) and `-cpu-final4` (the final from-scratch
build). The simulator vision-GPU crashes left no JSON (process abort); crash reports
`/tmp/b13-logs/sim-crash-vision-face-gpu.ips`, `Benchnative-2026-11-10-103131.ips`, `…-103203.ips`.

### Where it actually ran (logcat / device console)

MediaPipe has no API that reports the delegate, so the JSONs say what was requested (`evidence: config`). The runtime logs
say more:

| Target | Delegate requested | What LiteRT logged |
|---|---|---|
| S23 | GPU, vision | FaceDetector `Replacing 164 out of 164 node(s) with delegate (LITERT_CL)`; FaceLandmarker 164/164 + 471/471 on GPU, plus a 181/182-node XNNPACK graph (blendshape model, which 1.2 keeps on CPU even though we disable blendshape output); segmenter 246/246 on GPU |
| S23 | GPU, STT | Whisper `encode` 82/82 and `decode` 114/114 on `LITERT_CL` |
| S23 | GPU, TTS (GPU bundle) | acoustic model 1210/1247 on XNNPACK (CPU, by design), vocoder 1955/1955 on `LITERT_CL` |
| S23, iPhone | NPU | `NPU accelerator could not be loaded and registered: kLiteRtStatusErrorNotFound`; vision then fails ("Some ops are not accelerated. Add kLiteRtHwAcceleratorCpu…"), STT/TTS silently run on CPU (timings = CPU) |
| emulator | GPU | `OpenCL not supported on this platform. Using OpenGL instead.` → vision "OpenGL ES 3.1 or above is required", STT "Failed to modify graph with delegate" (`CreateSharedMemoryManager is not implemented`), TTS GPU bundle: OpenGL environment fails, both stages fall back to XNNPACK (`Replacing 1930 out of 1955 … TfLiteXNNPackDelegate`) |
| iPhone | GPU | `Created Metal device`, `Initializing Metal-based API from graph`; `Sets FaceBlendshapesGraph acceleration to xnnpack by default`; OpenCL context fails first (expected on iOS) |

## Build route

**Android:** plain Gradle dependencies in the module's `build.gradle` (`tasks-vision` / `tasks-audio` 1.2.2). `tasks-vision`
has no `.so` of its own in 1.2.x (the vision graphs live in `tasks-core`'s `libmediapipe_tasks_jni.so`, 15.8 MB arm64);
`tasks-audio` brings `libmediapipe_tasks_audio_jni.so` (15.4 MB). The module manifest declares `libOpenCL.so`
(`required=false`) for the LiteRT GPU delegate; `consumer-rules.pro` keeps `com.google.mediapipe.**`, protobuf-lite messages
and Flogger.

**iOS: vendored xcframeworks, not SwiftPM.** RN 0.88 has an `spm_dependency` helper (`react-native/scripts/cocoapods/spm.rb`),
but it was not used: (1) MediaPipe's `Package.swift` links with `.unsafeFlags(["-Xlinker", "-all_load"])`, which Xcode
refuses for a version-pinned remote package (the package's own comment: reference it "by branch/revision or local path"),
i.e. a revision pin that clones the whole multi-GB `google-ai-edge/mediapipe` repo; (2) `-all_load` would apply to every
static library of the app (this binary also links expo-ai-kit and many static pods); (3) RN's helper warns about SPM with
static linking. The route actually taken (static reasons only, the SPM route was not attempted):
`scripts/fetch-ios-frameworks.sh` downloads the seven `…-1.2.2.xcframework.zip` from the URLs in `Package.swift@v1.2.2`,
checks each SHA-256 against it, unzips into `ios/Frameworks/` (gitignored, ~430 MB), and the podspec runs it during
`pod install` when the files are missing. The podspec does **not** list them as `vendored_frameworks`: the app target
`-force_load`s the seven archives (the scoped equivalent of `-all_load`, slice chosen through an `MP_SLICE` build setting per
SDK), the pod target only gets `FRAMEWORK_SEARCH_PATHS`, and the Swift files use `@_implementationOnly import` so the app
target never needs the MediaPipe modules. Why each piece is there: findings a–c.

**expo-ai-kit coexistence: no conflict.** Android: Gradle resolves expo-ai-kit's `tasks-text:1.0.0 → tasks-core:1.0.0` up to
`tasks-core:1.2.2`; `litertlm-android` 0.10.0 stays; no duplicate classes or `.so` names (`liblitertlm_jni`,
`libmediapipe_tasks_jni`, `libmediapipe_tasks_audio_jni`, `libmediapipe_tasks_textgenai_jni`). Regression plans
`-aikit-regress`: expo-ai-kit embed (MediaPipe TextEmbedder from tasks-text 1.0.0 on core 1.2.2) **pass** on the emulator and
S23 (dim 768, cos 0.857 > 0.186, as in B7), ML Kit faces pass. iOS: expo-ai-kit's `CLiteRTLM.framework` is dynamic and most
MediaPipe C++ symbols are prefixed `_MPP_`, so nothing collides; iPhone `-aikit-regress` (Apple Vision OCR + faces) and
`-aikit-litert` (Qwen3 on LiteRT-LM C 0.12 CPU, "Paris", e2e 14.6 s, as in B7) pass in the same process as MediaPipe;
simulator OCR passes. `BENCH_EXCLUDE=expo-ai-kit` was not needed.

## Install log

Official guide: the MediaPipe solution pages (developers.google.com/edge/mediapipe/solutions/vision/{face_detector,
face_landmarker,image_segmenter}, audio/{audio_transcriber,text_to_speech}; each has Android Kotlin/Java and iOS SwiftPM
snippets), the Hugging Face model cards (`litert-community/whisper-tiny`, `…/moonshine-tiny`, `…/Kokoro-82M`), and the
`Package.swift` at `v1.2.2`. There is no RN guide; every step below is ours.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | Module skeleton `bench/native/mediapipe-bridge` (package.json, `expo-module.config.json`, `index.ts`), modelled on `apps/rn/modules/bench-memory` | module | 3 files |
| 2 | Android: `build.gradle` with `tasks-vision` / `tasks-audio` 1.2.2, `MediapipeBridgeModule.kt` (~250 lines: vision, transcriber, TTS, WAV I/O, native timing) | module Gradle | first build OK |
| 3 | iOS: `fetch-ios-frameworks.sh` (SHA-256 vs Package.swift), podspec, Swift (`MediapipeBridgeModule.swift`, `VisionRunner.swift`, `AudioRunners.swift`) | module podspec | see rows 8–11 |
| 4 | `"bench-mediapipe-bridge": "file:../../native/mediapipe-bridge"` in `apps/rn/package.json`; `npm install --legacy-peer-deps` | dependency | as in B9–B12 it pruned ~495 lockfile lines of other variants' auto-installed peers → lockfile restored and the 3 new entries added by hand (+10 lines), then `npm ci --legacy-peer-deps` to bring `node_modules` back in line (it had lost e.g. `@react-native/metro-config` and the background downloader) |
| 5 | Harness: `RunMeta.loadMs` / `RunMeta.clock` (runner copies them to `timing.loadWarmMs` / `timing.clock`) | harness | 9 lines, harness tests 6/6 |
| 6 | Adapters `src/adapters/mediapipe/{common,vision,stt,tts,index}.ts`, registered in variant `native` (`adapters/index.ts`) | app | tsc clean first time |
| 7 | 7 manifest entries (`tool: mediapipe`), files cached in `bench/data/models/files/<id>/` | data | see Manifest |
| 8 | iOS link 1: **blocker 1** `ld: library 'MediaPipeTaskGraphs_library' not found` | podspec | the task-graph xcframework wraps `MediaPipeTaskGraphs_library.a` (no `lib` prefix); CocoaPods emits `-l"MediaPipeTaskGraphs_library"` for a vendored library xcframework → not vendored any more, force-loaded by path (finding a) |
| 9 | iOS link 2–3: **blocker 2** `ld: 1004 duplicate symbols` (e.g. `type metadata for MediaPipeTasksAudio.VoiceInfo` in `MediaPipeTasksAudio[2](TextToSpeech.swift.o)` twice) | podspec | `-force_load` on a vendored framework plus CocoaPods' `-framework` link loads every member twice, from the module path and also from the `XCFrameworkIntermediates` copy (finding a) |
| 10 | iOS link 4 (only the task-graph archive force-loaded): links, vision works, **blocker 3** at runtime: STT `NOT_FOUND: Unsupported or unknown ASR model: whisper-tiny`, TTS `MediaPipeTTS Error (5): Unsupported or unknown Omni model: kokoro` | podspec | the Omni model registrars (`kKokoroRegistered` in `MediaPipeTasksCommon`, ASR calculators in `MediaPipeTasksAudio`) are plain C++ static initializers that `-ObjC` does not pull in → force-load all seven archives, none vendored (finding b) |
| 11 | iOS build 5: **blocker 4** `Unable to resolve module dependency: 'MediaPipeTasksVision'` / `'MediaPipeTasksAudio'` in target `Benchnative` | Swift | the app's Swift dependency scan follows the pod's imports → `@_implementationOnly import` (finding c) |
| 12 | Android release (R8) | — | passed on the first release build (MediaPipe already kept by expo-ai-kit's consumer rules + the B7 app rules); module `consumer-rules.pro` added so the bridge does not depend on expo-ai-kit's rules; rebuilt and re-run (emulator + S23 release pass) |
| 13 | iPhone Release (`BENCH_VARIANT=native`, `ARCHS=arm64`, `DEVELOPMENT_TEAM=APPLE_TEAM_2`, `CODE_SIGN_ENTITLEMENTS=/tmp/b13-empty.entitlements`, DerivedData `/tmp/bench-ios-iphone-dd-b13`) with the generated pbxproj's bundle id patched to `com.swmansion.bench.onnx.z5` | signing | B7 workaround (finding k); first try, .app 127 MB; installed over "Bench callstack" (same borrowed id) |
| 14 | `prepare_command` does not run for `:path` pods → the podspec calls the fetch script itself when `ios/Frameworks/.version` is missing | podspec | verified with the frameworks moved away: `pod install` and a full `expo prebuild --clean` re-download + verify them, the build links and all five families pass (`-cpu-final4`) |

Edits outside app code (Podfile, Gradle, Info.plist, entitlements, ProGuard, min SDK) **in the app: 0**; `app.config.ts` and
`variants.json` untouched (the package name was already reserved in `native`). Everything native lives in the bridge
module: Gradle deps + `consumer-rules.pro` + `<uses-native-library libOpenCL.so>` (Android), podspec linker settings +
fetch script (iOS). Plus the root lockfile hand-merge and the 9-line harness change. Signing workaround for the phone: the
patched bundle id in the generated (gitignored) `ios/` only.

## API used per family

| Family | Native call (Android / iOS) | Notes |
|---|---|---|
| vision-face | `FaceDetector.createFromOptions(ctx, FaceDetectorOptions{baseOptions{modelAssetPath, delegate}, IMAGE})`, `detect(MPImage)` / `FaceDetector(options:)`, `detect(image:)` | default `minDetectionConfidence` 0.5; image decoded natively (Android `BitmapFactory` ARGB_8888, iOS `UIImage` + `CGImage.cropping`), ROI crop = RNE's BlazeFace ROI (300×300 px around player 9), all outside `engineMs` |
| vision-facemesh | `FaceLandmarker` with `numFaces 1`, blendshapes and matrices off | same ROI as face (the task runs its own BlazeFace first; RNE Face Mesh gets a tight 120 px face crop instead); score not reported (−1), box = landmark extent |
| vision-segment | `ImageSegmenter` with confidence masks + category mask | person = last confidence mask ≥ 0.5, counted natively after the timed call (`ByteBufferExtractor` / `Mask.float32Data`); mask comes back at input size |
| stt | `AudioTranscriber.createFromOptions(ctx, {baseOptions, sampleRateHz 16000, cacheDir})`, `prewarm()`, `transcribe(float[], endOfStream=true)` / `AudioTranscriber(options:)`, `prewarm()`, `transcribe(samples:count:endOfStream:)` | WAV parsed natively (PCM16 → float) outside the timer; the task detects the model type from the **file name** (keep `whisper_tiny_30s_i8.litertlm`); load = create + prewarm (both in params) |
| tts | `TextToSpeech.create(TextToSpeechOptions(baseOptions, defaultVoiceId="af_heart", cacheDirectory))`, `synthesize(text, SynthesisOptions(voiceId))` / `TextToSpeech(options:)`, `synthesize(_:options:)` | unary call (whole clip), 24 kHz float32 → PCM16 WAV written after the timer; 54 voices listed; delegate `cpu`/`gpu`/`npu` (Android `Delegate`, iOS `TTSHardwareDelegate`) |

Output shapes are the shared ones (`FaceDetection[]`, `SegmentationSummary`, `{ text, audioDurationMs, rtf }`,
`{ wavPath, sampleRate, audioDurationMs, rtf }`), so the RNE sanity checks are reused unchanged (TTS additionally requires
RMS > 0.005).

## Manifest

Added (all `tool: mediapipe`, licence and source per entry, files cached under `bench/data/models/files/<id>/`):

| Id | File | Bytes | sha256 (prefix) | URL |
|---|---|---|---|---|
| `blazeface-short-range-mediapipe-fp16` | `blaze_face_short_range.tflite` | 229,746 | `b4578f35` | `storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/…` (`/1/` = `/latest/`, same md5) |
| `face-landmarker-mediapipe-fp16` | `face_landmarker.task` | 3,758,596 | `64184e22` | `…/face_landmarker/face_landmarker/float16/1/…` |
| `selfie-segmenter-mediapipe-fp16` | `selfie_segmenter.tflite` | 249,537 | `191ac952` | `…/image_segmenter/selfie_segmenter/float16/1/…` (square 256×256; the landscape 144×256 variant not used) |
| `whisper-tiny-mediapipe-litertlm-i8` | `whisper_tiny_30s_i8.litertlm` | 41,804,416 | `92f19460` | `huggingface.co/litert-community/whisper-tiny/resolve/b4d9b854…/…` |
| `moonshine-tiny-mediapipe-litertlm-i8` | `moonshine_tiny_5s_i8.litertlm` | 29,676,624 | `9876ebf4` | `huggingface.co/litert-community/moonshine-tiny/resolve/152d4b55…/…` |
| `kokoro-82m-mediapipe-litertlm-gpu` | `kokoro_int8_gpu_fp16.litertlm` | 294,750,530 | `1ef178b1` | `huggingface.co/litert-community/Kokoro-82M/resolve/bf1c2405…/…` (the file the MediaPipe page recommends) |
| `kokoro-82m-mediapipe-litertlm-cpu` | `kokoro_int8_fp16.litertlm` | 294,783,298 | `e7b931ee` | same repo/revision (the model card's CPU file) |

The MediaPipe Audio Transcriber page lists **only Parakeet TDT 0.6B v3** (615 MB, CC-BY-4.0); Whisper tiny and Moonshine
tiny come from `litert-community` (the LiteRT-LM Omni bundles the task's engine knows), so **Moonshine is published** and
got its entry. All three `litert-community` repos were modified on 2026-11-04/10, hence the pinned revisions.

## Text embeddings (added 2026-12-11)

Adapter `mediapipe/embed`, model `embeddinggemma-300m-mediapipe-int4int8`, run `bench/results/runs/2026-12-11-mediapipe-embed`.
**State: measured on both phones on 2026-12-11 (full SciFact pass, CPU); results below.**

- **API (checked in the artifacts, not from memory):** Android `com.google.mediapipe.tasks.text.textembedder.TextEmbedder`
  from Maven `tasks-text:1.2.2` (`javap` on the AAR: `createFromOptions`, `embed(String)`, `embed(String, TextFormatContext)`,
  options `setL2Normalize` / `setQuantize`, `EmbeddingType` with 8 values, `TextRole` QUERY / DOCUMENT). iOS `MPPTextEmbedder`
  (Swift `TextEmbedder`, `embed(text:textFormatContext:)`, `MPPTextFormatContext`) in the `MediaPipeTasksText` xcframework that
  the podspec already force-loads; the pod only needed one more framework search path. No batch call on either platform:
  the bridge calls `embed` once per text, in order.
- **Model:** `embedding_gemma.task` from the MediaPipe model storage (`…/text_embedder/embedding_gemma/int4int8/1/`,
  183,816,181 bytes, sha256 `913b7a1e…`; inside: `gemma.tflite`, `sentencepiece.model`, `manifest.pb`). It is byte-identical to
  the asset expo-ai-kit 0.18.2 pins for its Android embeddings, so on Android this row uses the same engine and the same file
  as `expo-ai-kit/embed`; the difference is the wrapper (our bridge with a local file against the package's API). 768
  dimensions, vectors come back with norm 1.0 without `l2Normalize`.
- **Prompt:** `TextFormatContext` SEMANTIC_SIMILARITY + role QUERY for every text, the mapping expo-ai-kit uses for its
  default task and the equivalent of the sentence-similarity prompt of the other embed adapters. A plan step can set
  `embedTask` (`none`, `semantic-similarity`, `retrieval-query`, `retrieval-document`) and `embedRole`.
- **Timing:** `loadWarmMs` = native time of `createFromOptions`; `engineMs` = sum of the native times of the `embed` calls
  of a batch; per-text times are in `input.params.nativePerTextMs`. The copy of the vectors into bridge arrays is outside
  `engineMs` (`nativePostMs`).
- **expo-ai-kit side effect on Android:** the bridge's `tasks-text:1.2.2` lifts expo-ai-kit's `tasks-text:1.0.0` to 1.2.2 in
  the `native` binary (Gradle: `tasks-text:1.0.0 -> 1.2.2`; `litertlm-android` stays at expo-ai-kit's 0.19.1, above the
  0.17.0-alpha1 that tasks-text asks for). `tasks-core` was already 1.2.2 since B13. Checked on the emulator with build
  `1211e`: `expo-ai-kit/embed` still passes and returns the same numbers as the bridge (cosines 0.8573162478331068 and
  0.1859885431265888, same first 8 values). The expo-ai-kit row itself was not re-measured on the phone with this build; the bridge row, which runs the same
  classes, matches its earlier time.

Phone results (builds `1211e`, CPU, full SciFact: 5,183 documents + 300 claims in 172 batches of 32, no failures; scored
with `score.py --tasks retrieval`):

| | iPhone 17 | Galaxy S23 |
|---|---|---|
| nDCG@10 [95 % CI] | 0.620 [0.571, 0.667] | 0.620 [0.571, 0.667] |
| recall@10 | 0.743 | 0.743 |
| Median e2e per batch of 32 (per text) | 4,249 ms (132.8 ms) | 19,870 ms (620.9 ms) |
| p90 per batch | 4,395 ms | 20,240 ms |
| Load (native `createFromOptions`) | 74 ms | 690 ms |
| Peak memory, median over batches (max) | 199 MB (211) | 339 MB (432) |
| Thermal state, start to end | nominal to nominal | none to none (battery 33.8 °C at the start, own gate of `queue3.sh`) |
| GPU delegate (one smoke) | fails at load, same Metal error as the simulator | loads in 1.0 s, fails at the first `embed`: `[GL_INVALID_VALUE] … glMapBufferRange in …/delegates/gpu/cl/gl_interop.cc:300` |

- The 5,483 vectors of the two phones are byte-identical to each other, and the Galaxy S23 vectors are byte-identical to the
  vectors of the `expo-ai-kit/embed` rows (`2026-11-19-d3-embed` and the cool repeat in `2026-11-24-thermal-d3`), so
  the equal nDCG@10 comes from the same vectors. The Galaxy S23 time per text also matches that row (623 ms in the cool repeat).
- The time does not depend on the text length (short claims and long documents take the same time per text), which fits
  an input padded to a fixed length (inferred from the timings, not checked in the model).
- In the 96-text pilot before the full pass the iPhone took 113 to 114 ms per text; over the full pass the median is 133 ms
  with the thermal state staying nominal.
- No GPU path on either phone for this bundle: MediaPipe text embeddings are CPU only here.
- Smoke, pilot, GPU smoke and the simulator / emulator results are in `bench/results/runs/2026-12-11-mediapipe-embed-checks`, so
  the run directory holds only the full pass.

What was run on the virtual devices before the phones (release builds `1211e`, CPU):

| Check | iOS 27 simulator | Android emulator (arm64) |
|---|---|---|
| Smoke, 3 sentences | pass twice: dim 768, cos 0.857 > 0.186, load 90 / 86 ms, e2e 404 / 362 ms | pass twice: dim 768, cos 0.857 > 0.186, load 11.6 / 11.9 s, e2e 45.0 / 17.9 s |
| Pilot, 96 SciFact texts (2 document batches + 1 claim batch), run twice | 3.6 to 3.8 s per batch of 32; the three `.f32` files are byte-identical between the two runs | 104 to 227 s per batch; byte-identical between the two runs |
| Same vectors on both platforms | the 96 pilot vectors of the simulator and the emulator are equal bit for bit | |
| Peak memory in the pilot | 205 MB (`phys_footprint`) | 341 MB (PSS) |
| GPU delegate, smoke | fails at load, caught: `inference_calculator_metal.cc:232 interpreter_builder(&interpreter_) == kTfLiteOk (2 vs. 0)` | fails at load, caught: "OpenGL ES 3.1 or above is required" (as every MediaPipe GPU task on the emulator) |

Notes written before the phone run:

- The first one or two `embed` calls after load are slow on the emulator (25.7 s and 18.6 s, then 0.6 s for a sentence of the
  same length); on the simulator there is no such effect. The plans have no warm-up (as the other embed plans), so on the
  phone the first batch could carry it; on both phones the first calls took as long as the later ones.

## Object detection (added 2026-12-14)

Adapter `mediapipe/vision-detect`, run `bench/results/runs/2026-12-14-mediapipe-detect` (smoke and pilot in
`2026-12-14-mediapipe-detect-checks`). **State: measured on both phones (COCO val2017, the 500 images and settings of
the D3 3.7 detection plans); results below.**

- **API:** MediaPipe Tasks 1.2.2 Object Detector through `bench-mediapipe-bridge`: `createObjectDetector(modelPath,
  delegate, scoreThreshold, maxResults)` and `runVision`, which returns `detections: [{label, index, score, box}]`
  (Kotlin `ObjectDetector`, Swift `ObjectDetector`). Score threshold 0.001 and 100 results per image, set at load, as
  for the other detectors in measure mode.
- **Model:** EfficientDet-Lite0 (320x320, trained on COCO), the model the MediaPipe Object Detector guide recommends,
  in the two published variants: float32 (`efficientdet-lite0-mediapipe-fp32`, 13.8 MB) and int8
  (`efficientdet-lite0-mediapipe-int8`, 4.6 MB). Sources and hashes are in the manifest.
- **Label mapping:** the model file carries its own label map (`labels.txt`, 91 COCO slots with the COCO 2017 names,
  unused slots `???`). The task returns category names, and these are the names the scorer expects, so no mapping table
  was added.

| Phone | Variant | Delegate | Results / errors | mAP [95 % CI] | AP50 | AP75 | Median per image | Peak memory |
|---|---|---|---|---|---|---|---|---|
| iPhone 17 | fp32 | CPU | 500 / 0 | 0.287 [0.277, 0.323] | 0.457 | 0.299 | 18.5 ms | 238 MB |
| iPhone 17 | fp32 | GPU | 500 / 0 | 0.288 [0.277, 0.325] | 0.462 | 0.304 | 16.3 ms | 303 MB |
| iPhone 17 | int8 | CPU | 500 / 0 | 0.268 [0.257, 0.302] | 0.435 | 0.281 | 14.5 ms | 214 MB |
| iPhone 17 | int8 | GPU | 500 / 500 | no result | | | | |
| Galaxy S23 | fp32 | CPU | 500 / 0 | 0.290 [0.279, 0.326] | 0.460 | 0.303 | 102.8 ms | 275 MB |
| Galaxy S23 | fp32 | GPU | 500 / 0 | 0.289 [0.278, 0.326] | 0.463 | 0.306 | 37.4 ms | 366 MB |
| Galaxy S23 | int8 | CPU | 500 / 0 | 0.268 [0.256, 0.300] | 0.435 | 0.286 | 56.7 ms | 239 MB |
| Galaxy S23 | int8 | GPU | 500 / 500 | no result | | | | |

- **int8 on the GPU delegate does not work on either phone.** iPhone 17, at load: `Quantized tensors are not supported
  by the macOS/iOS GPU delegate.` Galaxy S23, at every image: `[GL_INVALID_VALUE]: A numeric argument is out of range.:
  glMapBufferRange in third_party/tensorflow/lite/delegates/gpu/cl/gl_interop.cc:287`.
- **Thermal state:** iPhone 17 nominal at the start and end of every plan; Galaxy S23 `none` at the start and end.
- **Reading the numbers:** the accuracy differences between CPU and GPU (0.001) are noise; int8 is 0.02 mAP below
  fp32 on both phones. On the iPhone the GPU delegate is not faster than the CPU for this small model.
- Plan ids: `measure-2026-12-14-mpdetect-coco-{ios,android}-{fp32,int8}-{cpu,gpu}-150000`; per-plan scores in
  `scores-by-plan.json` of the run.

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| a | **iOS SPM xcframeworks do not drop into CocoaPods as `vendored_frameworks`**: the task-graph xcframework is a static archive without the `lib` prefix (CocoaPods' `-l"MediaPipeTaskGraphs_library"` fails), and force-loading a vendored framework on top of CocoaPods' own link loads every member twice (1004 duplicate symbols, also via the `XCFrameworkIntermediates` path) | build logs `/tmp/b13-logs/ios-sim.log` iterations 1–3 | podspec links all seven archives only through `-force_load` by path; nothing vendored |
| b | **MediaPipe audio needs whole-archive loading**: with only the task-graph archive force-loaded, vision works but STT/TTS fail at load (`Unsupported or unknown ASR model: whisper-tiny`, `Unsupported or unknown Omni model: kokoro`): the Omni registrars (`litert::omni::tts::kKokoroRegistered` in `MediaPipeTasksCommon`, ASR calculators in `MediaPipeTasksAudio`) are dead-stripped. This is why `Package.swift` carries `-all_load` | `nm` on the archives; first simulator run | anyone wrapping MediaPipe audio for iOS outside SPM must force-load Common + Audio (+ graphs); errors look like "unknown model", not like a link problem |
| c | MediaPipe types leak into the pod's swiftmodule; the app target (which cannot see the frameworks) fails the explicit-module scan → `@_implementationOnly import` | build 5 | bridge exposes no MediaPipe types |
| d | **iOS simulator: vision GPU aborts the process** on the first `detect`/`segment` (absl CHECK in `-[DrishtiMetalHelper copyCVMetalTextureWithGpuBuffer:plane:]` from `ImageToTensorMetalConverter`); not catchable, no result JSON. Audio GPU on the simulator works (Metal) | crash reports (3) | simulator vision = CPU only; a GPU vision step kills the whole plan (put it last or in its own plan) |
| e | **Android emulator: no GPU path.** LiteRT falls back from OpenCL to OpenGL, then vision fails ("OpenGL ES 3.1 or above is required"), STT fails ("Failed to modify graph with delegate"), TTS with the GPU bundle silently runs both stages on XNNPACK and reports success (RMS 0.0466 vs 0.0488 with the CPU bundle, the "noisier" audio the model card warns about) | `-android-emulator-gpu`, logcat | emulator = CPU only; a TTS "GPU" JSON on a device without a GPU is a CPU number |
| f | **S23 GPU works for all five families but is not always faster**: vision engine on par with CPU after warm-up (release 14–25 ms vs 11–32 ms), first-call GPU inference slower in debug (face 164 ms); Whisper tiny GPU **3× slower** than CPU (4.3 s vs 1.4 s) and its transcript changes ("…conquer him with what's in his face…", sanity still passes); Kokoro GPU vocoder 0.9 s vs CPU bundle 6.1–15.1 s. iPhone GPU: STT 313 vs 546 ms, TTS 555 vs 872 ms, vision slower than CPU on a single cold call (face 96 vs 5 ms) | GPU/CPU JSONs | GPU numbers need warm-up repeats; Whisper tiny on the S23 GPU is a quality and speed regression |
| g | **NPU is not shipped in the Maven / SPM 1.2.2 artifacts**: `NPU accelerator could not be loaded and registered: kLiteRtStatusErrorNotFound` on the S23 and the iPhone. Vision with `Delegate.NPU` fails at load; STT/TTS accept it and run on CPU without a word (iOS vision has no NPU enum at all) | `-npu` JSONs, logcat, device console | "NPU" in the MediaPipe API ≠ NPU execution; would need the LiteRT NPU dispatch libraries / SoC-specific models (`whisper_tiny_30s_f32_Qualcomm_SM8550.tflite` exists, not a `.litertlm`) |
| h | **GPU load time is mostly kernel compilation and is cached**: S23 STT GPU load 2916 ms (debug, first) vs 491 ms (release, later run); TTS 4966 vs 2121 ms; the task writes XNNPACK weight caches / GPU kernels to the `cacheDir` we pass (`<cache>/mediapipe-{asr,tts}`) | logcat `XNNPack weight cache …`, load numbers | before measurements decide cold (clear the cache dir) vs warm loads and record it |
| i | MediaPipe reports neither the delegate actually used nor any timing; the bridge measures load / inference itself. Vision GPU failures throw at task creation (catchable, good); NPU and TTS-GPU fallbacks are silent | adapter code | `backend.evidence: config`; delegation documented from logs (table above) |
| j | **expo-ai-kit coexists** on both platforms (Gradle `tasks-core 1.0.0 → 1.2.2`, expo-ai-kit embed still passes; iOS `CLiteRTLM` dynamic + MediaPipe static `_MPP_`-prefixed LiteRT, expo-ai-kit LiteRT-LM Qwen3 passes on the iPhone in the same process) | `-aikit-regress`, `-aikit-litert` | no `BENCH_EXCLUDE` needed; `native` variant hypothesis holds for B7 + B13 |
| k | **iPhone signing (same as B7)**: still no Apple account in Xcode, so no profile for `com.swmansion.bench.native`; built with the existing `APPLE_TEAM_2.com.swmansion.bench.onnx.z5` profile (expires **2026-11-13**) by patching the generated bundle id; installed over "Bench callstack" (B9 leftover, same id), so the phone keeps 3 bench apps (main, onnx, native-as-onnx.z5). Headless runs via `devicectl` worked without prompts | `codesign -dvv`, `/tmp/b13scripts/build-iphone.sh` | before measurements: sign in to Xcode and rebuild with the real bundle id |
| l | **First MediaPipe STT/TTS run on an iPhone: works.** Whisper tiny, Moonshine tiny and Kokoro (CPU and Metal) all pass on the iPhone 17 and the iOS 27 simulator; the research report's "iOS audio never run" risk did not materialise once linking was right | `-ios-iphone-17-*`, `-ios-simulator-*` | iOS STT/TTS can stay in the benchmark |
| m | **Kokoro CPU bundle on the S23 is anomalously slow**: 6.1 s (debug, locked) and 15.1 s (release, unlocked) for 4.35 s of audio, vs 0.87 s on the iPhone, 2.4–2.8 s on the emulator and 0.9 s with the GPU bundle on the same phone; the GPU bundle forced onto CPU (NPU run) took 1.95 s. Not investigated (thread count / core placement / thermal state unknown, single runs) | S23 `-cpu`, `-release-cpu`, `-npu` | re-check with repeats and `dumpsys thermalservice` before measurements; until then do not quote the S23 Kokoro CPU number |
| n | Model sources: the MediaPipe Audio Transcriber page lists only Parakeet TDT 0.6B v3 (615 MB); Whisper tiny / Moonshine tiny `.litertlm` exist only on `litert-community`; the task infers the model type from the **file name** ("Keep the original filename"), which the harness preserves (`models/<id>/<original name>`) | doc pages, HF API | manifest pins HF revisions; renaming a file would break loading |
| o | Harness quirk found on the way: a plan whose `runplan.json.done-<planId>` marker already exists **is executed again** (`bench.ts` only writes the marker), while the host scripts treat an existing marker as "done" and copy stale files; re-using a planId therefore produced a mixed result directory (dropped, not committed) | simulator `-cpu` re-run | always use a fresh planId (as the brief says); consider a "skip if done" check in `bench.ts` or the C7 driver |
| p | Sharing one `ios/` folder between a device Release build and a simulator Debug build left the RN / Hermes prebuilt xcframeworks on the Release flavour with markers saying Debug (`React-Core-prebuilt/.last_build_configuration`, missing `hermes-engine/.last_build_configuration`) → `RCTReconnectingWebSocket` undefined at link, then `Symbol not found: …CDPDebugAPI17addConsoleMessage…` and a Fabric props crash at launch. Fixed with a fresh `expo prebuild --clean` | build/crash logs 11:01–11:11 | after a Release build, prebuild again (or fix the markers) before the next Debug build; unrelated to MediaPipe |
| q | **TTS Kokoro on D3 3.4 (2026-11-19, LJ Speech text 100 short + 20 passages).** WER 1.6 % cpu / 1.6–1.7 % gpu, UTMOSv2 3.67 cpu / 3.63 gpu on both phones (identical audio statistics on the iPhone and the S23 for the same delegate). iPhone 17: gpu e2e 746 ms short / 3805 ms passage (RTF 0.12 / 0.15, load 4.6 s = kernel compilation, peak 296 MB), cpu 1373 / 7061 (RTF 0.22 / 0.27, peak 599 MB). Galaxy S23: gpu 1182 / 4735 (RTF 0.20 / 0.18, load 8.9 s, peak 644 MB), **cpu 8068 / 46338 (RTF 1.43 / 1.60, peak 912 MB)** — finding (n) is a steady state, not a one-off: Kokoro INT8 on the S23 CPU is 6× slower than on the iPhone CPU and 7× slower than its own GPU path. Kokoro here speaks ~14 % slower than the RNE export for the same text (median 5.94 vs 5.20 s) | `bench/results/runs/2026-11-19-d3-tts/` | on Android use the GPU delegate for TTS; report the S23 CPU anomaly upstream with the WAVs |
| r | **Faces on D3 3.7 (2026-11-20, Open Images 300, whole image, both phones, 0 errors).** FaceDetector with BlazeFace short range: AP50 0.381 (iPhone CPU) / 0.390 (S23 CPU), 0.413 / 0.421 on GPU, against 0.513 for the fp32 BlazeFace in RNE and 0.541 for Apple Vision. Median e2e 6–8 ms on the iPhone and 14 ms on the S23 including native image decode (engine 5–7 ms); GPU is not faster than CPU and its first load is 0.85 s on the S23 | `bench/results/runs/2026-11-20-d3-vision/` (`scores.json`, `report/`) | same model family as RNE, lower AP at the default `minDetectionConfidence` 0.5 (no low-score boxes for the AP curve); GPU brings nothing for this model |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B13 (2026-11-10, one subagent) | ~1 h 15 min wall (10:03–11:20) | ~150 tool calls | 14: iOS simulator 10 (3 link failures, 1 scan failure, 1 build with audio dead-stripped, 1 OK, 2 link failures + 1 launch-crash build from the stale RN prebuilt flavour (finding p), 1 final OK from a clean prebuild), iPhone Release 1, Android debug 1, Android release 2; prebuilds 2 (full, iOS-only clean), standalone `pod install` 5 | 8 (5 MediaPipe solution pages incl. their iOS/Android snippets, 3 HF model cards) | ~10 (Maven POMs, `javap` on the three AARs, `Package.swift` v1.2.0/v1.2.2, `.swiftinterface` + ObjC headers of Audio/Vision, `nm` on Common/TaskGraphs/Audio, RN `spm.rb`, RN prebuilt switch scripts) | 1 (`TextToSpeech.close()` on iOS: exists only on `TTSStream`; caught by reading the interface before the first build) | 0 (the S23 was unlocked during the release runs; not by this session) |

## Known limitations

- Smoke only: one run per cell, no warm-up; GPU first-call and load numbers include kernel compilation (finding h).
- `backend` is the requested delegate; MediaPipe does not report fallbacks (TTS GPU→CPU, NPU→CPU, finding e, g).
- iOS simulator: vision GPU crashes the app; Android emulator: no GPU at all.
- No NPU in 1.2.2 public artifacts; iOS vision has no NPU option.
- STT runs the whole 9.6 s clip as one `transcribe(..., endOfStream=true)`; live/streaming (`enableInterimResults`, chunked
  `transcribe` + `finishStream`) and Parakeet (615 MB) are not adapted; Whisper tiny is multilingual tiny, not tiny.en / base.en.
- TTS is the unary `synthesize`; streaming (`synthesizeStream`, first-chunk latency) not adapted.
- FaceLandmarker always builds the blendshape graph (CPU) even with blendshapes off; its load includes it.
- iPhone build signed with a borrowed profile that expires 2026-11-13 (finding k).
- iOS needs ~430 MB of xcframeworks fetched at `pod install` (not in git); the force-load list must be kept in sync if MediaPipe adds archives.
