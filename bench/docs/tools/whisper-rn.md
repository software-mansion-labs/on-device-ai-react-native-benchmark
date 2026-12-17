# whisper.rn 0.7.4: install and adaptation log

Variant: `main`, iOS and Android. Pinned: `whisper.rn@0.7.4` (bundles whisper.cpp 1.9.3, `libVersion`), plus `buffer@6.0.3` (blocker 1). App: Expo SDK 58.0.23, RN 0.88.1. Model: Whisper base.en GGML f16 from `ggerganov/whisper.cpp` (revision `5359861c`), and its Core ML encoder for the iOS Core ML mode. Session B2, 2026-11-06.

Adapter ids: `whisper.rn/stt` and `whisper.rn/stt-live` (match the result-schema pattern as is). The compute mode is chosen per run-plan step with `backend`: `metal` (iOS default), `coreml` (iOS), `cpu` (Android default and the only option there). Each mode is its own plan, so each has its own result file; `backend.kind` says what was actually used.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `main`; iOS debug build (simulator), iOS Release build (iPhone 17, free Personal Team APPLE_TEAM_1, empty entitlements file on the xcodebuild command line, as in the RNE doc finding 27, .app 67 MB) and Android `assembleDebug` (all four ABIs, 335 MB APK) build and run. Android release (R8, arm64) built and run on the Galaxy S23 in session B3
- [x] model files: both manifest entries load (`whisper-base.en-ggml-f16`: Metal on the phone, CPU on the simulator and emulator; `whisper-base.en-ggml-f16-coreml`: Core ML encoder on the phone and on the simulator)
- [x] one adapter per family with a passing smoke `sanity`: stt and stt-live pass in every mode on every target (simulator 2 modes, emulator, iPhone 17 Metal and Core ML, each twice on the phone)
- [x] result JSON validates (14 files), `backend` filled from what the package reports: `context.gpu` / `reasonNoGPU` for Metal and the whisper.cpp native log (`Core ML model loaded`) for Core ML, both `evidence: library-reported`; Android CPU is `evidence: config`. `threads: 4` (passed explicitly as `maxThreads`)
- [x] runs on the simulator / emulator: **CPU only**. iOS simulator: Metal refused by the package ("Metal is not supported in simulator"), CPU; Core ML mode works on the simulator (encoder via Core ML on the Mac). Android emulator: CPU (whisper.rn has no GPU path on Android)
- [x] install log (below)
- [x] adaptation log (below)
- [x] known limitations (below)

## Status per family

| Family | Adapter id | Manifest model | iOS 27.0 simulator (debug) | Android emulator (debug, arm64, 8 GB) | iPhone 17, iOS 26.5.2 (Release) | Galaxy S23, Android 16 (release, R8; added in B3) |
|---|---|---|---|---|---|---|
| stt | `whisper.rn/stt` | `whisper-base.en-ggml-f16` (+ `-coreml`) | **pass**, Metal requested → `cpu` (`reasonNoGPU: Metal is not supported in simulator`), e2e 1447 ms, first load 16.4 s (finding 3); Core ML mode **pass**, `coreml`, e2e 696 ms, load 417 ms | **pass**, `cpu`, 4 threads, `librnwhisper_v8fp16_va_2.so`, e2e 1805 ms, load 195 ms | **Metal pass**: `metal` (A19 GPU), e2e 793 ms on the first run / 322 ms on the second launch, load 13.1 s first / 103 ms second (finding 3). **Core ML pass**: `coreml`, e2e 315 / 328 ms, load 1351 ms first (Core ML compile) / 123 ms second | **pass**, `cpu`, 4 threads, `librnwhisper_v8fp16_va_2.so`, e2e 1836 ms, load 967 ms |
| stt-live | `whisper.rn/stt-live` | same | **pass** in both modes, 49 partials; CPU: TTFT 3.9 s, tail 67 s after the 9.6 s feed (finding 5); Core ML: TTFT 1.8 s, tail 14.4 s | **pass**, 49 partials, TTFT 3.3 s, tail 40.3 s | **Metal pass**: 49 partials, TTFT 840 ms, tail 198 ms (keeps up with real time); **Core ML pass**: TTFT 862 ms, tail 1.6 s | **pass**, 49 partials, TTFT 4725 ms, tail 80.1 s (finding 5: no-VAD queue on the phone CPU) |

All transcripts are identical: "You must look at him in the face. Fight him. Conquer him. With what scathe you may, you need not think to keep out of the way of him." Smoke clip: LibriSpeech `1188-133604-0022`, 9.63 s, 16 kHz PCM16. These are single smoke runs, not measurements; the simulator and emulator numbers are the Mac's CPU.

Evidence (all schema-valid): `bench/results/smoke/ios-simulator/smoke-2026-11-06-b2-whisper-sim-{metal,coreml-2}__*` (4), `bench/results/smoke/android-emulator/smoke-2026-11-06-b2-whisper-emu-cpu__*` (2), `bench/results/smoke/ios-iphone-17/smoke-2026-11-06-b2-whisper-iphone17-{metal,metal-2,coreml,coreml-2}__*` (8). The first simulator Core ML plan (`…-sim-coreml`) was discarded: its stt result was classified `cpu` because the adapter's log capture was capped at 40 lines and the ggml Metal device dump of the first init pushed the Core ML lines out; the capture was fixed (Core ML / GPU lines are always kept) and the plan re-run as `-coreml-2`. S23 (B3 session): `bench/results/smoke/android-galaxy-s23/smoke-2026-11-06-b2-whisper-s23-cpu__*` (2), run with the B3 release APK that links whisper.rn and llama.rn together.

## Install log

Official guide (README of the 0.7.4 tarball; the repo docs folder is not shipped): 1) `npm install whisper.rn`; 2) iOS: `npx pod-install` (prebuilt `rnwhisper.xcframework`; `RNWHISPER_BUILD_FROM_SOURCE=1` to build from source); 3) Android: ProGuard keep rule if minification is on, NDK ≥ 24 on Apple Silicon; 4) Expo: prebuild; 5) Core ML: put `<model>-encoder.mlmodelc` next to the `.bin` (or bundle it with `coreMLModelAsset`); 6) realtime: `RealtimeTranscriber` + an audio stream adapter (`@fugood/react-native-audio-pcm-stream` for the mic) + a filesystem module.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `whisper.rn: "0.7.4"` in `bench/apps/rn/package.json`, `npm install` | no | already listed for `main` in `variants.json` |
| 2 | `buffer@6.0.3` added | no (dependency) | **blocker 1** |
| 3 | `BENCH_VARIANT=main expo prebuild --platform ios` | — | pod `whisper-rn (0.7.4)`, prebuilt xcframework; no Podfile change. Note: prebuild without `--clean` still printed "Clearing ios" and regenerated the folder, so the simulator build was a full rebuild |
| 4 | iOS simulator `expo run:ios` (debug) | — | builds; no whisper warnings |
| 5 | Android `expo prebuild --platform android` + `./gradlew assembleDebug` | — | first attempt failed: `SDK location not found` (prebuild regenerated `android/` without `local.properties`); fixed with `ANDROID_HOME=~/Library/Android/sdk` (environment, not the package). Then `BUILD SUCCESSFUL in 2m 7s`; whisper.cpp is compiled from source by CMake for 4 ABIs (arm64 has three variants: `librnwhisper`, `_v8`, `_v8fp16_va_2`). AGP warning only: `package="com.rnwhisper"` in the library manifest |
| 6 | iOS Release for the iPhone (xcodebuild, empty entitlements) | — | builds and installs; .app 67 MB (was 60 MB before whisper.rn was added) |
| 7 | ProGuard rule `-keep class com.rnwhisper.** { *; }` | **yes (ProGuard, B3)** | added in B3 through `expo-build-properties` `android.extraProguardRules` in `app.config.ts`; the R8 release build (S23) works with it |
| 8 | `tsconfig.json` `paths` for `whisper.rn` | app config (type-check only) | **blocker 2** |
| 9 | Core ML encoder | data, not config | zip extracted next to the `.bin` in the model directory; no Info.plist or entitlement change |

Edits outside app code: 0 native (no Podfile, Gradle, Info.plist, entitlements, ProGuard, min SDK). One app-config edit (`tsconfig.json` paths) and one extra JS dependency (`buffer`).

Blockers:

1. **`safe-buffer` needs Node's `buffer` module.** First Metro bundle: `UnableToResolveError … Unable to resolve module buffer from node_modules/safe-buffer/index.js`. whisper.rn depends on `safe-buffer` (used for base64 decoding in `transcribeData` / VAD), which requires `buffer`; RN has no such core module and the README does not mention it. Fix (own diagnosis): `npm install buffer@6.0.3`. Cost: no native rebuild.
2. **Package `exports` has no `"."` entry.** `package.json` `exports` only maps `./*` and `./*/` (to `src/*.ts` under the `react-native` condition). TypeScript (`moduleResolution: bundler`) then fails with `TS2307: Cannot find module 'whisper.rn'`, and resolving the `src/*.ts` files directly type-checks the package's own sources, which fail (`Cannot find name 'global'`, `Property 'uri' does not exist on type 'ResolvedAssetSource | undefined'`). Metro only warns (`Attempted to import the module … which is not listed in the "exports" … Falling back to file-based resolution`) and works. Fix: `compilerOptions.paths` in `bench/apps/rn/tsconfig.json` pointing `whisper.rn` and `whisper.rn/*` at the shipped `lib/typescript/*.d.ts`. The realtime classes are imported as `whisper.rn/realtime-transcription/index` and `…/adapters/SimulateFileAudioStreamAdapter` (the `realtime-transcription/adapters` index would pull in `@fugood/react-native-audio-pcm-stream`, not installed).

## API used per family

| Family | Call | Notes |
|---|---|---|
| load (both) | `initWhisper({ filePath, useGpu, useCoreMLIos, useFlashAttn: false })` with `toggleNativeLog(true)` + `addNativeLogListener` during init | Metal mode `useGpu: true, useCoreMLIos: false`; Core ML mode `useGpu: false, useCoreMLIos: true` (the package ignores Core ML when the GPU is on); CPU `false/false`. `context.gpu` / `context.reasonNoGPU` and the whisper.cpp init log are the backend evidence (kept in `input.params.initLog`) |
| stt | `ctx.transcribeData(<PCM16 ArrayBuffer>, { language: 'en', maxThreads: 4, onNewSegments })` | WAV decoded to PCM16 before the timer (as the RNE adapter decodes to float32), so `run` times whisper.cpp only. No library timing is returned by `transcribe*` (whisper.cpp timings are only exposed through `ctx.bench()`), so `engineMs = null` |
| stt-live | `new RealtimeTranscriber({ whisperContext, audioStream: new SimulateFileAudioStreamAdapter({ fs, filePath, playbackSpeed: 1, chunkDurationMs: 100 }) }, { audioSliceSec: 30, realtimeProcessingPauseMs: 200, initRealtimeAfterMs: 200, transcribeOptions })`, `start()`, wait for `onSliceTranscriptionStabilized` after the stream's end-of-file, `stop()`, `release()` | The package ships its own simulated microphone (`SimulateFileAudioStreamAdapter`: reads the WAV through an injected fs, emits PCM16 chunks on a `setInterval`), so no custom audio pushing was needed; `react-native-blob-util` provides the fs. No VAD context (that needs a Silero GGML model, not in this smoke); without VAD the transcriber re-transcribes the growing slice on every chunk, throttled to one request per 200 ms, and the end-of-file forces a final transcription. Partials = `onTranscribe` events of type `transcribe` (text, library `processTime`, `recordingTime`); TTFT = first non-empty partial; tail = end of feed (the `start` event that `nextSlice()` emits) to the stabilized final |
| stt / stt-live, `-nofallback` adapters | same calls with `temperature: 0, temperatureInc: 0` added to the transcribe options | whisper.cpp temperature fallback off (finding 11); results form systems of their own (`whisper.rn/stt-nofallback`, `whisper.rn/stt-live-nofallback`) |

Backend: `{ kind: 'metal' | 'coreml' | 'cpu', threads: 4, evidence: 'library-reported' | 'config', detail }`. Core ML mode means the encoder runs through Core ML (compute units chosen by Core ML; the package does not say ANE vs GPU) and the decoder stays in GGML on the CPU.

## Manifest

- `whisper-base.en-ggml-f16`: `ggml-base.en.bin` (147 964 211 bytes, sha256 `a03779c8…c6d002`, matches the HF LFS etag), `backend: "ggml"`, MIT.
- `whisper-base.en-ggml-f16-coreml`: the same `.bin` (second copy, same hash) plus the five files of `ggml-base.en-encoder.mlmodelc/` (role `coreml-encoder`; `weights/weight.bin` 41 193 984 bytes, `model.mil`, `coremldata.bin`, `metadata.json`, `analytics/coremldata.bin`), each with its own sha256; their `url` is the zip (sha256 `8cf86030…5e192b`, 37 950 917 bytes) with a `#path` fragment. The runtime downloader cannot unzip, so these files must be pre-seeded (done from the host for all three targets). Files in `bench/data/models/files/<id>/` (gitignored).

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | Android in 0.7.4 is CPU only: `jni.cpp` sets `use_gpu = false` and returns `reasonNoGPU = "Currently not supported"`. The Java loader picks a CPU-feature variant at runtime (`librnwhisper_v8fp16_va_2` on the emulator, from `/proc/cpuinfo` fp16) | `android/src/main/jni.cpp`, `RNWhisper.java`, logcat `Loaded native library: rnwhisper_v8fp16_va_2` | Android results are `cpu`, 4 threads; no NNAPI/Vulkan/OpenCL option to try |
| 2 | Backend reporting is honest: `context.gpu` is false with a reason when Metal is unavailable (simulator: "Metal is not supported in simulator"; Metal needs Apple7 + Metal3). Core ML has no flag in the API: whether the encoder loaded is only visible in the whisper.cpp log, and the prebuilt binary is compiled with `WHISPER_COREML_ALLOW_FALLBACK`, so a missing or broken `.mlmodelc` silently falls back to CPU | `ios/RNWhisper.mm`, `whisper-rn.podspec`, `initLog` in the results | the adapter reads the native log (`toggleNativeLog` + `addNativeLogListener`) and reports `cpu` if "Core ML model loaded" is absent |
| 3 | **The prebuilt xcframework has no `default.metallib`**: the first context init per install compiles all ggml Metal kernels from source (iPhone 17: `loaded 20 libraries from source in 12.526 sec`, load 13.1 s; simulator 16.4 s). The OS shader cache keeps them, so the next app launch loads in ~0.1 s (0.024 s compile). This happens even in Core ML / CPU mode because the ggml Metal device is registered anyway. The first Metal transcription is also slower (793 vs 322 ms, pipeline compilation) | `initLog` of `…-iphone17-metal` vs `…-metal-2`, `…-sim-metal` | cold-load numbers depend on whether the shader cache is warm; measurements need a warm-up launch, and "first load after install" is a separate number |
| 4 | Core ML first load on the phone: 1351 ms (Core ML compiles the encoder for the device on first use) vs 123 ms on the next launch. The README's "first run on a device may take a while" is printed by whisper.cpp at init | `…-iphone17-coreml` vs `…-coreml-2` | same warm-up rule as finding 3 |
| 5 | **`RealtimeTranscriber` without VAD falls behind on CPU**: every 200 ms it queues a new transcription of the whole growing slice and never drops stale ones, while each whisper.cpp call encodes a full 30 s window. On the Mac CPU (simulator 1.4 s per call, emulator ~1.8 s) the 49 queued partials finish 67 s / 40 s after the 9.6 s feed ended. On the iPhone 17 a call takes 100–250 ms, so Metal keeps up (tail 198 ms) and Core ML nearly (tail 1.6 s) | `output.partials[*].processTimeMs`, `tailLatencyMs` | live results on slow backends measure the queue, not the model; for measurements consider a VAD context or a larger `realtimeProcessingPauseMs` (both are package options, to be fixed in the run plan, not in code) |
| 6 | `transcribeData` is documented as "base64 encoded float32 PCM data or ArrayBuffer" (JSDoc in `src/index.ts`), but the native code decodes the buffer as **signed 16-bit PCM** (`decodePcm16` in `cpp/jsi/RNWhisperJSI.cpp`); the README's Parakeet section says PCM16 correctly | package source | the adapter sends PCM16; passing float32 as documented would produce noise |
| 7 | The package's ggml symbols are prefixed `wsp_ggml_*` (e.g. `_wsp_ggml_backend_metal_init` in `rnwhisper.framework`), and the iOS binary is a separate dynamic framework | `nm` on the xcframework | linking llama.rn (B3) next to it should not clash on ggml symbols; confirmed in B3: llama.rn keeps upstream `ggml_*` names but hides them on iOS (unexported-symbols list) and ships them in its own `.so` on Android; both packages link and run in one binary (`llama-rn.md` finding 9) |
| 8 | `engineMs` is not available: `transcribe` / `transcribeData` return text and segments only; whisper.cpp timings are read only in `ctx.bench()` | `cpp/rn-whisper.cpp` | `engineMs = null`; the harness times `run` |
| 9 | `exports` without `"."` and `safe-buffer` → `buffer` (blockers 1–2) | Metro / tsc errors | two small app-side fixes |
| 10 | **Adapter bug, not package (D3 3.3, 2026-11-18):** `whisper.rn/stt-live` waited a fixed 120 s for the final transcription, so every 3–5 min long-form recording (fed in real time) failed with `no final transcription 120000 ms after start` (10/10 on the iPhone 17, 316–328 partials each). Fixed the same day: deadline = audio duration + 120 s tail (`FINAL_TAIL_TIMEOUT_MS`); both `main` builds rebuilt, the iPhone plan rerun | `sttLive.ts`; superseded results in `/tmp/s32/superseded` | any live adapter needs a deadline proportional to the stream length |
| 11 | **Decoding options, and what the temperature fallback changes (2026-11-30).** whisper.rn 0.7.4 is the only STT package in the benchmark with decoding knobs (`temperature`, `temperatureInc`, `bestOf`, `beamSize`, read in `cpp/jsi/RNWhisperJSI.cpp`). Default = greedy with whisper.cpp's temperature fallback (`temperature` 0, `temperature_inc` 0.2, entropy threshold 2.4, logprob threshold -1.0); beam search only when `beamSize` is passed. Two extra adapters, `whisper.rn/stt-nofallback` and `whisper.rn/stt-live-nofallback`, pass `{ temperature: 0, temperatureInc: 0 }` (greedy, fallback off: the common denominator with RNE's fixed argmax). Run `2026-11-30-stt-decoding`, cool phones, 0 errors: on LibriSpeech 400 **2 of 400 transcripts differ** from the default run (the same two utterances on the S23 CPU, iPhone Metal and iPhone Core ML); WER test-clean identical (4.45 / 4.48 / 4.43 %), test-other 9.93 / 9.96 / 9.77 % against 9.99 / 10.02 / 9.82 %; FLEURS 200 and long-form 10 identical to two decimals in all three modes. Speed on the cool LibriSpeech pair is the same (RTF 0.332 vs 0.326 S23, 0.031 vs 0.031 Metal, 0.050 vs 0.049 Core ML) | `bench/results/runs/2026-11-30-stt-decoding/scores.json`; per-item comparison against `2026-11-24-thermal-d3` | the default rows stay the published ones; the fallback is not what separates whisper.rn from the other Whisper runtimes |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B2 (2026-11-06, one subagent) | ~0.45 h wall (14:00–14:25 for code, builds and all smoke runs, plus the write-up) | ~85 tool calls | 3 successful (iOS simulator debug, full rebuild after prebuild regenerated `ios/`; Android `assembleDebug` 2 m 7 s; iPhone Release) + 1 failed Android attempt (`SDK location not found`, environment) | 1 (README; the repo `docs/` folder is not in the npm tarball) | 14 (`src/index.ts`, `NativeRNWhisper.ts`, podspec, `RNWhisper.mm` Metal/Core ML logic, Android `build.gradle` / `jni.cpp` / `CMakeLists.txt` / `RNWhisper.java`, `RNWhisperJSI.cpp` thread defaults + PCM16 decode + log forwarding, `rn-whisper.cpp` timings, `whisper.cpp` log strings, `RealtimeTranscriber.ts`, realtime `types.ts`, `SimulateFileAudioStreamAdapter.ts` + `WavFileReader.ts`, `package.json` exports) | 0 | 0 |

Notes: no API was guessed wrongly; the source was read before writing code because the README covers the realtime and Core ML paths only by example. One own bug (log-capture cap, see Status) cost one extra simulator plan. Most wall time went to native builds.

## Known limitations

- Android: CPU only (finding 1). S23 release run done in B3: transcript identical, but live mode falls 80 s behind (finding 5).
- iOS simulator: no Metal (package refuses it), so the Metal path is phone-only; Core ML works on the simulator.
- First init after install compiles Metal kernels from source (~12.5 s on the iPhone 17); first Core ML load compiles the encoder (~1.2 s extra). Warm-up launches needed before measurements.
- Core ML mode accelerates only the encoder; the decoder runs on the CPU. The compute unit inside Core ML is not reported.
- Core ML use is detectable only through the native log (no API flag); a missing `.mlmodelc` falls back silently.
- `RealtimeTranscriber` without VAD queues every partial (finding 5); the live smoke runs without VAD.
- `engineMs` unavailable; token counts not reported.
- The Core ML encoder ships as a zip; the runtime downloader cannot fetch it file by file (pre-seeded).
