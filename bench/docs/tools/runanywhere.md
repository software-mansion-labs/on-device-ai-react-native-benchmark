# RunAnywhere React Native SDK 0.20.27: install and adaptation log

> Since 2026-12-14 RunAnywhere also has an iOS binary of its own, variant `ra` (see the sections dated 2026-12-14).

Variant: `main`, **Android only** (iOS `main` excludes it, finding 3). Pinned: `@runanywhere/core@0.20.27`,
`@runanywhere/llamacpp@0.20.27`, `@runanywhere/onnx@0.20.27` (npm, all published 2026-08-24; still npm `latest`; source
`RunanywhereAI/runanywhere-sdks`, "RunAnywhere License 1.0"), **patched with `patch-package` 8.0.1** (one patch,
`apps/rn/patches/@runanywhere+core+0.20.27.patch`, finding 1). JS deps: `@runanywhere/proto-ts` 0.20.27 (nested under each
package), `@bufbuild/protobuf`, `protobufjs`, `long`. Peers of core: `react-native-nitro-modules ^0.33.9` (required; `main`
links 0.37.2), `react-native-fs`, `react-native-blob-util`, `react-native-device-info` (all three "Optional" per the
installation page). App: Expo SDK 58.0.23, RN 0.88.1, Xcode 27.1, Node 22. Session B12, 2026-11-09 (two rounds).

Engines: one prebuilt C++ core "runanywhere-commons" (iOS `RACommons.xcframework`, Android `librac_commons.so` 124 MB) plus
backend binaries: `@runanywhere/llamacpp` = own llama.cpp build (Android: a **CPU-only build**, log string "CPU-only build:
ignoring user gpu_layers"), `@runanywhere/onnx` = ONNX Runtime + sherpa-onnx (iOS `RABackendONNX` / `RABackendSherpa` /
`RABackendNeuRT`; Android `libonnxruntime.so` 28.6 MB, `libsherpa-onnx-*.so`). 1.7 GB in `node_modules/@runanywhere`.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in `main`, with a patch (finding 1). **Android**: debug and release (arm64, R8) build;
  release needs one app-side keep rule (finding 6). **iOS**: the patched pods compile, but the `main` app does not link
  (791 duplicate XNNPACK / cpuinfo symbols between RunAnywhere's ONNX backend and react-native-executorch, finding 3); it
  links when RNE is left out (`BENCH_EXCLUDE=react-native-executorch`, link test only). `main` therefore links RunAnywhere
  on Android only (`variants.json` `_ios_exclude`), and iOS `main` builds as before
- [x] model files: the SDK cannot use the harness' local files (finding 4); it downloads the manifest's https urls into its
  own storage. Loaded: `qwen3-1.7b-gguf-q4_0` (llm, tools), `gemma-4-e2b-it-qat-gguf-q4_0` (vlm, GGUF + mmproj),
  `whisper-base.en-sherpa-int8` (stt). **Not loadable: `kokoro-en-v0_19-sherpa`** (the sherpa backend builds only
  VITS/Piper TTS, Kokoro kills the process, finding 7) → **new manifest entry `piper-en_US-lessac-medium-sherpa`**
- [x] one adapter per family with a passing smoke: **all five pass on the Android emulator, debug and release**
- [x] result JSON validates (21 files, failures of the first iterations included), `backend` = `cpu` + `evidence: config`
- [x] simulator / emulator: Android emulator **yes (CPU)**; iOS simulator **no** (link conflict in `main`)
- [x] install log, adaptation log, known limitations (below)

## Status per family

Plans `smoke-2026-11-09-b12-runanywhere-<target>[-suffix]`. Load = `loadWarmMs` (register-if-missing + `models.download`
(a no-op ~0.2–0.5 s when the SDK already has the file) + `models.load`). Times in ms from single smoke runs.

| Family | Adapter id | Model | Android emulator debug (`-r2`, `-vlm`) | Android emulator release | Galaxy S23 release (unlocked re-run; locked run in the note below) | iOS simulator / iPhone 17 |
|---|---|---|---|---|---|---|
| llm | `runanywhere/llm` | `qwen3-1.7b-gguf-q4_0` | **pass** "Paris.", load 1122, e2e 938, TTFT 928 (library TTFT 745, 25.8 tok/s) | **pass**, load 1962, e2e 975, TTFT 969 | **pass** "Paris.", e2e 1576 (TTFT 1567), load 3825 | not run: iOS `main` does not link (finding 3) |
| tools | `runanywhere/tools` | `qwen3-1.7b-gguf-q4_0` | **pass** `get_weather({"city":"Paris","unit":"celsius"})`, answer "18 degrees Celsius", e2e 12 759 | **pass**, e2e 13 069 | **pass** `get_weather({"city":"Paris","unit":"celsius"})`, "18 degrees Celsius, cloudy", e2e 25 391 | not run |
| stt | `runanywhere/stt` | `whisper-base.en-sherpa-int8` | **pass** "…Fight him. Conquer him…", load 992, e2e 690 (9.6 s audio) | **pass**, e2e 727 | **pass** full transcript, e2e 1460 (9.6 s audio), load 6718 incl. 5.6 s SDK download | not run |
| tts | `runanywhere/tts` | **`piper-en_US-lessac-medium-sherpa`** (new) | **pass** 3552 ms audio at 22 050 Hz, e2e 203, load 5661 (SDK re-extracts the archive each load) | **pass**, e2e 191 | **pass** 3494 ms audio @ 22 050 Hz PCM, e2e 469, load 8391 incl. 7.7 s download | not run |
| vlm | `runanywhere/vlm` | `gemma-4-e2b-it-qat-gguf-q4_0` | **pass** "hockey game.", load 130 589 (126 s SDK download of 4.3 GB), e2e 61 046 | **pass**, load 5691, e2e 64 899 | not run (needs ~4.3 GB, 3.3–4.0 GB free) | not run |
| structured | – (out of scope) | – | – | – | – | – |

First iterations (kept as evidence): plan `…-android-emulator`: every load fails with `model.download_url must be an http(s)
URL` (single file) / `invalid or missing file URL` (multi-file) for `file://` registrations (finding 4); plan
`…-android-emulator-https`: llm fail (empty answer, 32 tokens spent in the thought channel with `reasoning: { mode: 'off' }`,
finding 5), stt fail `sttTranscribeProto: STTTranscriptionRequest audio file_uri requires a platform adapter`
(`AudioInputs.file` on Android; fixed with `AudioInputs.wav(bytes)`), tools pass (e2e 22 488, 293 output tokens with
thinking), tts process killed (Kokoro, finding 7).

Galaxy S23: the keyguard was up for the whole run (PIN; `wm dismiss-keyguard` stops at the bouncer), so the S23 numbers are
"background app on a locked phone": llm took 12.6 s (emulator 1 s), tools never finished prefill, and the SDK's model
download for stt / tts failed with `network error`. Re-run unlocked before any conclusion.

**S23 re-run unlocked** (plan `smoke-2026-11-09-b12-runanywhere-s23-unlocked`, release APK, app in the foreground via
`monkey`, `svc power stayon true`, keyguard off; order stt, tts, llm, tools): **all four pass**, plan done in ~45 s.
llm "Paris." load 3825, e2e 1576, TTFT 1567 (library TTFT 1181, 11.7 tok/s); tools `get_weather({"city":"Paris","unit":"celsius"})`,
"The current weather in Paris is 18 degrees Celsius, cloudy.", e2e 25 391 (419 in / 47 out tokens); stt full transcript,
load 6718 (5.6 s SDK download), e2e 1460 (RTF 0.14); tts 3494 ms audio at 22 050 Hz (PCM), load 8391 (7.7 s download),
e2e 469. Backend log: "CPU-only build" (llama.cpp). Cause of the earlier `network error`: the locked-phone logcat shows
`SocketException: Software caused connection abort` mid-file (Whisper decoder at 53 MB) and then `UnknownHostException`
for `huggingface.co` on all three SDK retries, i.e. the background app lost network while the phone was locked (not an SDK
bug; the SDK resumes partial files correctly). Unlocked: zero download errors. `api.runanywhere.ai` does not resolve from
the S23 at all (DNS), so every telemetry POST fails non-fatally (41 `UnknownHostException` lines per run). vlm not run on
the S23: 3.3–4.0 GB free, Gemma GGUF + mmproj need ~4.3 GB in SDK storage. The S23 models were seeded for the
harness, but the SDK downloads its own copy anyway (finding 4).

Evidence: `bench/results/smoke/{android-emulator,android-galaxy-s23}/smoke-2026-11-09-b12-runanywhere-*` (21 JSONs, all
valid). Logs: `/tmp/b12-logs/`.

## Install log

Official guide (https://docs.runanywhere.ai/react-native/installation.md): 6 steps (npm install core + backends; install
`react-native-nitro-modules`; iOS `pod install`, deployment target 17.5; `NSMicrophoneUsageDescription`; Android minSdk 24,
compile/target 36, `INTERNET` + `RECORD_AUDIO`; register backends before `initialize`). It also says "Devices, not
emulators: the Android emulator has no arm64 native libraries for these backends" – wrong for the arm64 emulator, where all
five families run.

| # | Step | Outside app code? | Error it fixes / notes |
|---|---|---|---|
| 1 | `npm install --workspace bench/apps/rn --save-exact --legacy-peer-deps @runanywhere/{core,llamacpp,onnx}@0.20.27` | no | npm again dropped 488 lockfile lines (B9 a); restored and merged by hand. nitro-modules stays 0.37.2 |
| 2 | Optional peers | no change | `react-native-fs` not installed (only `require`d in `try`); blob-util 0.25.1 and device-info 15.0.2 already present |
| 3 | `variants.json`: the three packages in `main`; new `_ios_exclude.main` = the same three; `scripts/variant.js` writes them to `expo.autolinking.ios.exclude` | **yes** (variant config + script) | iOS link conflict with RNE (finding 3) |
| 4 | `app.config.ts`: iOS deployment target 17.5 when the variant links RunAnywhere on iOS (not the case now, so 17.0) | **yes** | podspecs declare `platforms ios 17.5` |
| 5 | `npm install … --save-dev patch-package@8.0.1`, `postinstall: cd ../../.. && patch-package --patch-dir bench/apps/rn/patches` | **yes** (package.json script) | lockfile merged by hand again (+431 lines for patch-package and its deps; total lockfile diff +622) |
| 6 | Patch hunk group A: `nitrogen/generated/**` of `@runanywhere/core` regenerated with `npx nitrogen@0.37.2` from the package's own `src/specs/*.nitro.ts` and `nitro.json` (52 generated files: Android Kotlin specs + JNI C++ + OnLoad, iOS Swift/C++ bridges, shared C++ specs; no hand edits) | **yes** (package patch) | Android `:runanywhere_core:compileDebugKotlin`: `Unresolved reference 'updateNative'` / `'updateNative' overrides nothing` (×3 per spec, AudioCapture, AudioPlayback, RunAnywhereDeviceInfo). Hand-editing the Kotlin alone is not enough: 0.37 also changed the JNI C++ side (`JHybridObject::JavaPart` / `CxxPart`) and `OnLoad.cpp` registration, which nitrogen 0.37.2 generates mechanically. `llamacpp` and `onnx` (C++-only hybrids) needed no regeneration |
| 7 | Patch hunk B: `RunAnywhereCore.podspec` `s.swift_version = "6.2"` → `"5.0"` | **yes** | 18 Swift 6 errors under Xcode 27.1 (`static property 'shared' is not concurrency-safe…`, `main actor-isolated default value in a nonisolated context`) |
| 8 | Patch hunk C: `RunAnywhereCore.podspec` `s.public_header_files = ["ios/AudioCaptureLevel.h"]` (nitrogen's autolinking appends its generated headers) | **yes** | `HybridAudioCapture.swift:324: cannot find 'AudioCaptureLevel' in scope` |
| 9 | Patch hunk D: `ios/AudioCaptureLevel.h` `NS_SWIFT_NAME(normalizedFromFloat32Samples(_:count:))` | **yes** | next error: `'normalizedFromFloat32Samples(_:count:)' has been renamed to 'normalized(fromFloat32Samples:count:)'` (the Swift caller uses the ObjC selector name) |
| 10 | iOS link of `main` | – | **fails**: 791 `duplicate symbol` (`_xnn_*`, `_cpuinfo_*`, KleidiAI `_kai_*`) between `RunAnywhereONNX/librac_backend_onnx.a(prelinked_objects.o)` and RNE's `XnnpackBackend.xcframework` / `libthreadpool_simulator.a`. Without `@runanywhere/onnx` it fails differently: `librac_commons.a` force-loads static registrations that need `_rac_backend_onnx_register`, `_rac_backend_sherpa_register`, `_rac_plugin_entry_neurt` (undefined). With RNE excluded it links (link test). Not patchable with small hunks → stop on iOS per the time box |
| 11 | Android debug (arm64) | – | pass after hunk group A (3 min 28 s); APK 322 MB (was 255 MB in B11) |
| 12 | Android release: keep rule `-keep class com.margelo.nitro.runanywhere.** { *; }` in `app.config.ts` `extraProguardRules` (only when the variant links `@runanywhere/core`) | **yes** (ProGuard) | release crash at start: `JNI DETECTED ERROR … NoSuchMethodError: no static method "Lcom/margelo/nitro/runanywhere/PlatformAdapterBridge;.getDeviceName()Ljava/lang/String;"` then `getBatteryLevel()F` → abort. The package's `consumer-rules.pro` lists `PlatformAdapterBridge` methods one by one and misses some its JNI looks up. APK 247 MB (B11: 188 MB) |
| 13 | `tsconfig.json` path + `src/types/nitro-modules-proxy.d.ts` | no (TS config) | `TS2307` for the type import `react-native-nitro-modules/lib/typescript/NitroModulesProxy` (0.33 path) in core's TS sources |
| 14 | `src/adapters/index.ts`: RNE adapters behind `BENCH_EXCLUDE=react-native-executorch` | no | lets a binary without RNE start (used for the iOS link test) |

Edits outside app code: 8 (variant config + script; deployment-target condition; postinstall; 4 package-patch hunk groups;
1 ProGuard rule). No Podfile, Gradle, Info.plist, entitlements or min SDK edit. Side effect: the package's Gradle build writes
the NDK `libc++_shared.so` / `libomp.so` into its own `node_modules/.../jniLibs` (excluded from the patch).

## API used per family

| Family | Call | Notes |
|---|---|---|
| all (once) | `LlamaCPP.register()`, `ONNX.register()` (lazy `require`), `RunAnywhere.initialize({})` | default DEVELOPMENT = "keyless local mode", init 26 ms on the emulator (finding 8) |
| all (load) | `models.register({ id, name, category, framework, url \| files[] \| archiveUrl + archiveLayout: 'nestedDirectory' })` once, `models.download(id)` (manual iterator loop, README Hermes note), `models.load(id)` | manifest https urls (finding 4). `ModelCategory` / `InferenceFramework` as numbers (not exported by core) |
| llm | `llm.generateStream(prompt + ' /no_think', { model, maxOutputTokens, temperature 0, topK 1, topP 1, reasoning: { mode: 'off' } })` | `token` events with `kind` text / thought, `completed` with tokens, TTFT, tok/s |
| tools | `llm.tools.register(tool, executor)` + `llm.generate(prompt + ' /no_think', { toolChoice: 'auto', maxToolCalls: 2 })` | SDK-owned loop (native `toolRunLoopProtoWithHandle`, JS executor); system prompt with the SDK's own `<tool_call>{"tool": …, "arguments": …}</tool_call>` format |
| vlm | `vlm.generateStream(ImageInputs.file(path), prompt, options)` | multi-file registration GGUF + mmproj; the projector is resolved by commons |
| stt | `stt.transcribe(AudioInputs.wav(bytes, 16000), { language: 'en' })` | `AudioInputs.file` fails on Android (above); the sherpa Whisper files load as they are (encoder / decoder / `base.en-tokens.txt`) |
| tts | `tts.synthesize(text, { format: 'wav' })` → `{ data, sampleRate, format, durationMs }` | asked for `wav`, got `format: 'pcm'` (raw PCM bytes, saved as `.pcm`) |
| structured | not implemented | `mode: 'constrained'` throws `notImplemented`; `validationOnly` / `repair` = generate then validate |

## Coverage-gap measurements (2026-12-14 and 2026-12-15)

Runs `2026-12-14-runanywhere-ios` (the Galaxy S23 plans repeated on the iPhone 17) and `2026-12-14-runanywhere-gaps`
(structured output, embeddings, photo questions on both phones); smoke and pilot in the matching `-checks` runs.
RunAnywhere 0.20.27. Per-plan scores: `scores-by-plan.json` in each run.

- **iOS build:** RunAnywhere does not link next to react-native-executorch (finding 3), so on iOS it runs in its own
  binary, build variant `ra` (`com.swmansion.bench.ra`; `variants.json`, `index.ts` registers only the RunAnywhere
  adapters there). Link tests also passed inside the `onnx` and `native` variants; those were not run on a phone.
- **STT on iOS** loads only when the model is registered under the SDK's Sherpa framework id (`loadOpts.framework:
  'sherpa'`); registered as ONNX, as on Android, it fails with `no manifest .json found`.
- **Structured output** is `generateStructured(prompt, schemaJSONString, options, mode)`. `mode: 'constrained'` throws,
  so the measured modes are `validationOnly` and `repair`: the model writes free text and the SDK validates (and in
  `repair` re-asks). This is not constrained decoding. The schema must be passed as a JSON string; an object gives
  `llmGenerateProto: schema is not valid JSON`.
- **Embeddings:** `embeddings.embed` with ONNX all-MiniLM-L6-v2 (`all-minilm-l6-v2-onnx-xenova`), model category 8.
- **The SDK stores its own models** (finding 4), so these adapters set `managesOwnModelFiles`: the harness skips its
  own download. Before that fix the photo-question plan put two 4.3 GB copies of Gemma on the phone.

| Task | iPhone 17 | Galaxy S23 |
|---|---|---|
| Structured output, `validationOnly` | schema-valid 98 % [95, 100], field F1 0.78, 3.0 s per case, 2 errors of 100 | 97 % [93, 100], F1 0.76, 16.9 s, 3 errors |
| Structured output, `repair` | 99 % [97, 100], F1 0.78, 3.1 s, 1 error | 97 % [93, 100], F1 0.76, 16.7 s, 3 errors |
| Embeddings, SciFact | nDCG@10 0.638 [0.588, 0.685], 8.5 ms per text | 0.638 [0.588, 0.685], 34 ms per text |
| Photo questions, TextVQA 200, Gemma 4 E2B GGUF Q4_0 | 200 of 200 without error, accuracy 0.000, 1.8 s per question | 200 of 200 without error, accuracy 0.000, 92 s per question |

- **Photo questions return no usable answers with the benchmark's model.** Of 200 answers, 66 (iPhone) and 65 (Galaxy
  S23) are empty and 49 / 50 are "the image." or "."; the rest is prose that restates the question. The two phones give
  the same strings. `vlm.generateStream(image, prompt, options)` takes no chat template. The native options have a
  model family (auto-detected; the verified families in `rac_vlm_types.h` are Qwen2-VL, SmolVLM and LLaVA) and a custom
  template, but the React Native API does not expose them. Gemma 4 is not among the verified families, which fits the
  output (text continued as a raw completion), but the template the SDK applied was not read out. The smoke prompt on
  the smoke image did give a sensible answer ("hockey game.").
- **Storage on the Galaxy S23 (photo questions, five attempts).** Attempt 1: the harness downloaded its own copy
  (fixed, see above). Attempts 2 to 4: `Not enough storage to download this model: it needs about 4.3 GB but only
  <0.9 to 2.4> GB is free`. `models.delete` fails with `One or more requested models could not be deleted`,
  `storage.cleanTempFiles` and `storage.clearCache` succeed and free nothing; the SDK's documents directory held 5.7 GB.
  Attempt 5, with 7.8 GB free, loaded in 19 s, which is too short for a 4.3 GB download: the copy was already in the
  SDK's storage, and the SDK still required the full download size as free space before using it. `models.delete` at
  unload did not change the free space either (7.8 GB before, 7.9 GB after), so the Gemma files are still in the SDK's
  storage of the `main` app on that phone.
- **iPhone 17, first photo-question attempt:** the app died after 109 s and the phone lost its developer services
  (`CoreDeviceError 12040`, "No Cryptex DDI is currently installed") until a manual restart. The phone had 150 GB free,
  so storage was not the cause; the cause is unknown. The rerun after the restart passed.
- Thermal state: iPhone nominal at the start, fair at the end of the structured and photo-question plans; Galaxy S23
  `none` at the start, `moderate` at the end of the 5.6 h photo-question plan.

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | **Nitro ABI**: the package ships nitrogen output for nitro-modules 0.33 (Kotlin `updateNative`); nitro-modules 0.37 replaced it with `createCxxPart()` / `CxxPart` (Kotlin and JNI C++). Regenerating the package's own nitrogen output with nitrogen 0.37.2 fixes Android completely; no runtime problem afterwards | build logs, patch | RunAnywhere and react-native-litert-lm (`^0.37.1`) share one binary only with this patch; upstream needs a nitro 0.37 release |
| 2 | **iOS pod as published does not compile with Xcode 27.1**: Swift 6 language mode errors, an ObjC header not exposed to Swift, and a Swift call that uses the ObjC selector name instead of the imported Swift name. Three small podspec / header hunks fix compilation | iOS logs | the iOS sources look untested with CocoaPods static pods |
| 3 | **iOS link conflict with react-native-executorch**: RunAnywhere's ONNX backend is one prelinked object that carries its own XNNPACK, cpuinfo and KleidiAI, and commons force-loads it (`-force_load librac_commons.a` + static registrations that require the ONNX, Sherpa and NeuRT backends), so it cannot be left out either. 791 duplicate symbols with RNE's XNNPACK backend | iOS link logs | **RunAnywhere and RNE cannot share an iOS binary**; iOS needs another variant (plan 1.2 (build variants) decision). `main` links RunAnywhere on Android only |
| 4 | **No local model files**: `models.register` rejects `file://` (`model.download_url must be an http(s) URL`, multi-file `invalid or missing file URL`); the RN SDK exports no import call (Swift has `importModel`). Models must be downloaded by the SDK into `files/RunAnywhere/Models/<Framework>/<id>/` (Qwen3 1 GB in 32 s on the emulator, Gemma 4.3 GB in 126 s, S23 1 GB in 43 s). Pre-seeded harness files are not used, so disk use doubles (emulator: 5.6 GB in SDK storage) | results `params.download`, device listing | measurements must keep the SDK's copy between runs; the harness-side copy is dead weight for this tool |
| 5 | **Thinking switch does not work**: `reasoning: { mode: 'off' }` still lets Qwen3 think (all 32 tokens in the thought channel, empty text). `/no_think` in the prompt (kept with `mode: 'off'`) works: "Paris." in 5 tokens. The registry entry says `supportsThinking: false` (registration default) | `-https` vs `-r2` llm results | prompts differ from B10 (API switch); same as B3 / B9 (`/no_think`) |
| 6 | **Release needs an app keep rule** (incomplete `consumer-rules.pro`) | release crash log | without it the release APK aborts at start |
| 7 | **TTS = VITS/Piper only**: the sherpa backend logs `Creating SherpaOnnxOfflineTts (VITS/Piper)...` for the Kokoro directory, sherpa-onnx prints `Not a model using characters as modeling unit. Please provide --vits-lexicon…` and exits the process (no JS error). Kokoro structs exist in the bundled sherpa C API but the RunAnywhere backend does not use them. Note 2026-11-20 (D4): the backend binary does contain Kokoro, Supertonic and Matcha config symbols, so the crash may be a model-layout detection problem rather than missing support; not re-tested | logcat | new entry `piper-en_US-lessac-medium-sherpa` (sherpa-onnx `vits-piper-en_US-lessac-medium.tar.bz2`, 67 230 653 bytes, sha256 `9e3feb…334e`); TTS is not comparable 1:1 with the Kokoro runs of other tools |
| 8 | Network: no account needed (DEVELOPMENT default); after init a background "network phase" (auth / device registration / model assignments against the production control plane) runs and fails non-fatally without a key; `shouldSendTelemetry()` is `true` in every environment. Model downloads need the network, and on the locked S23 they failed with `network error` | source, S23 results | the C7 driver must keep phones unlocked and online; telemetry has no public off switch |
| 9 | Backend: no accelerator option (`accelerator`, `threads`, `contextLength`, `useGpu` throw at `models.load`); `actualDevice` is `'unknown'`, `actualBackend` = framework enum 2 (llama.cpp) / 1 (ONNX); Android llama.cpp is a CPU-only build | load results | `backend.kind = cpu`, `evidence: config` |
| 10 | Streaming: harness TTFT ≈ e2e for llm (938 vs 928 ms) because the first streamed tokens are the empty think block (thought channel); the SDK's own TTFT is 745 ms. VLM TTFT ≈ e2e too (3 output tokens after a ~60 s image prefill on the emulator CPU) | llm / vlm results | report the library TTFT next to the harness one for this tool |
| 11 | Docs ≠ package: docs import `ModelCategory` from core (not exported); `ToolDefinition.parameters` is one JSON Schema string, docs show an array; stream event `textDelta` in docs, `token` in code; core README says 0.20.11; docs' Loading table shows options that throw; "Android emulator has no arm64 libraries" is wrong | docs vs source / runs | source reading needed for every family |
| 12 | TTS output: `format: 'wav'` requested, `pcm` returned; TTS load re-extracts the Piper archive on every load (~5.3 s) | tts results | write a WAV header ourselves if audio is needed; account for load time |
| 13 | Tools on the S23 (BFCL, 100 items): 2 errors come from the SDK executing the model's tool call itself (`Unknown tool: point1`, `Argument 'features' must be array`) instead of returning the call to the app, so a wrong call is an exception, not a result; accuracy 0.85, median e2e 36.8 s (no streaming, `ttftMs` null) | `bench/results/runs/2026-11-17-d3-structured-tools/android-galaxy-s23/*runanywhere_tools*multiple_{78,143}*` | those two items count as failures in the AST score; the adapter cannot intercept the call before execution (single-turn note, finding D0 (c)) |
| 14 | **STT cuts files to 30 s (D3 3.3, 2026-11-18).** `runanywhere/stt` (sherpa-onnx Whisper base.en int8 inside the SDK) returns 71–84 words of 463–697 on the 3–5 min LibriSpeech long-form recordings (S23, e2e 7–9 s), the same first-30-s window as `react-native-sherpa-onnx/stt` (its finding 13); short utterances are unaffected | long-form results `output.text` vs manifest `words` | the SDK does no chunking for long audio; kept as measured (decision 4) |
| 15 | **TTS Piper en_US-lessac-medium on D3 3.4 (2026-11-19, LJ Speech text 100 short + 20 passages, Galaxy S23).** WER 1.6 % (short 2.3 %, passages 1.0 %), UTMOSv2 **3.74 — the highest of the run** (MediaPipe Kokoro 3.65, sherpa Kokoro 3.25, RNE Kokoro 2.75, Apple 2.51); 22.05 kHz, raw PCM wrapped by the adapter. e2e 910 ms short / 3742 ms passage, RTF 0.16 / 0.16, peak 474 MB, but load 11.5 s median (archive re-extracted on every load, finding 12) | `bench/results/runs/2026-11-19-d3-tts/` | Piper medium is the fastest usable TTS on the S23; the load cost dominates short sessions |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B12 round 1 (2026-11-09) | ~17 min (14:53–15:10) | ~65 | 3 failed with RunAnywhere (Android debug, iOS sim, iOS sim Swift 5 diagnostic) + 2 passing builds of `main` without it; 2 prebuilds | 7 pages + `llms.txt` | 17 | 0 in code; 3 docs examples that would not compile | 0 |
| B12 round 2 (patch, after the coordinator's decision) | ~55 min (15:11–16:06) | ~85 | Android: debug 2 (pass), release 2 (1 crash at start → keep rule, 1 pass); iOS sim: 5 (3 compile/link failures, 1 link test without RNE pass, 1 rebuild); final verification builds of `main` on both platforms; 3 prebuilds, 4 `pod install` | 0 new | 8 (nitro 0.37 generated specs of litert-lm, cpp-adapter.cpp, consumer-rules.pro, sherpa backend strings, OnLoad, podspec, headers) | 2 runtime API mismatches found by running: `file://` registration, `AudioInputs.file` on Android | 2 coordinator decisions (patch; S23 added) |
| **Total** | **~72 min** | **~150** | **~16 native builds** | **7** | **25** | **2** | **2** |

## Known limitations

- Needs a package patch at the pinned version (Nitro 0.37 regeneration, iOS podspec / header fixes).
- iOS: cannot share a binary with react-native-executorch (duplicate XNNPACK / cpuinfo); not run on iOS in this session.
- No local model files: the SDK downloads every model itself (network required, double disk use).
- No accelerator choice, Android llama.cpp CPU-only, no device report.
- Thinking switch ineffective for Qwen3 (`/no_think` needed); TTS limited to VITS/Piper; TTS returns PCM even when asked for WAV.
- Telemetry on in every environment; background network phase after `initialize`.
- Release needs an app keep rule; the package writes NDK libraries into its own `node_modules` folder during the Gradle build.
- S23: the first (locked) run is not usable; the unlocked re-run passes llm, tools, stt, tts (vlm not run, storage).

## Measurement settings (pre-measurement fixes, 2026-11-10)

- System prompt (2026-11-16): a per-input `payload.system` goes in `LlmOptions.systemPrompt` of `llm.generateStream` (mapped to `LLMGenerationOptions.systemPrompt`; the llama.cpp backend logs `system_prompt_len` per request). Without one `options` has no `systemPrompt` key, as before. `params.systemPrompt` (bool), `systemPromptMode: 'api'`. Not yet verified on device.
- Thinking: `reasoning.mode = 'off'` does not stop Qwen3 (B12), so `/no_think` is appended too: `input.params.thinking = 'off:prompt'` (vlm, Gemma 4: `'n/a'`).
- Tools: the SDK's native tool loop does not stream; `ttftMs` = `GenerationResult.timeToFirstTokenMs` (`ttftBasis = 'library'`), null with `'none'` when the SDK reports 0. Not re-run (Android only; this session had no Android access).
