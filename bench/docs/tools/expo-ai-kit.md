# expo-ai-kit 0.18.2: install and adaptation log

> The measurements used in the comparison are on 0.18.2. `package.json` currently has 0.19.0, used for the first tool-calling run (see "Tool calling").

Variant: `native` (new binary "Bench native"; iOS bundle id `com.swmansion.bench.native`, Android applicationId
`com.swmansion.bench.nativeapp` because `native` is a Java keyword, finding 1). Pinned: `expo-ai-kit@0.18.2` (peer
`@ai-sdk/provider ^3`, optional, already satisfied by `@ai-sdk/provider` 3.0.19 under `ai@6.0.323`; not used: the
adapters call the package's own API, not its `expo-ai-kit/ai` provider). The other two `native` packages
(bench-mediapipe-bridge, cactus-react-native) are not installed; `scripts/variant.js native` and both builds work without
them.

Engines behind one JS API: iOS = Apple Foundation Models, SpeechAnalyzer, Vision, NaturalLanguage, plus LiteRT-LM C 0.12.0
(xcframework downloaded at `pod install`) for downloadable models; Android = ML Kit GenAI Prompt API (Gemini Nano), ML Kit
GenAI speech recognition, ML Kit vision (face detection, image labeling bundled; text recognition v2 via Play services),
MediaPipe TextEmbedder (EmbeddingGemma 300M), and `litertlm-android` 0.10.0.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `native`. Builds: iOS simulator debug, iPhone Release (arm64, empty
  entitlements, .app 76 MB), Android debug (arm64, 145 MB) and Android release (arm64, R8, 98 MB). The Android release
  needed app-side keep rules (finding 6); the iPhone build launched only after the user trusted the developer profile on the phone (finding 2)
- [x] model files: one downloaded model (Qwen3 1.7B LiteRT-LM 4-bit, loads on the sim, emulator, S23 and iPhone 17 CPU); every other
  family uses OS / package-managed models (`files: []`), see Manifest
- [x] one adapter per family with a passing smoke: **all 7 adapters pass on the iPhone 17** (Apple FM, Speech, NL, Vision,
  plus Qwen3 LiteRT-LM CPU); llm, structured (Qwen3 LiteRT-LM), stt, embed, vision-labels, vision-faces pass on Android;
  vision-ocr fails the shared sanity on Android (finding 9) and passes on the simulator; Gemini Nano unavailable (S23, emulator)
- [x] result JSON validates (58 files), `backend` filled: `system` + `config` for OS engines, `cpu` / `gpu` + `config`
  for LiteRT-LM (the package reports nothing), `cpu` + `config` for MediaPipe embeddings
- [x] simulator / emulator: iOS simulator = OCR and LiteRT-LM CPU only (the rest is refused or fails, finding 3);
  Android emulator = everything except Gemini Nano (OCR fails sanity), LiteRT-LM CPU only (no GPU)
- [x] install log, adaptation log, known limitations (below)

## Status per family

Plans `smoke-2026-11-09-b7-aikit-<target>-<cfg>`; `sys` = OS engines, `litert-<backend>` = Qwen3 on LiteRT-LM,
`release` = release APK, everything Android but Gemini Nano. Load = `loadWarmMs`, all times ms.

| Family | Adapter id | Model (iOS / Android) | iOS 27 simulator (debug) | Android emulator (debug / release) | Galaxy S23 (debug / release) | iPhone 17 |
|---|---|---|---|---|---|---|
| llm | `expo-ai-kit/llm` | `apple-foundation-models-system` / `mlkit-genai-prompt-gemini-nano-system` | Apple FM **fail** `LanguageModelError -1` (as B1) | Nano **fail**: `isAvailable() = false` | Nano **fail**: `isAvailable() = false` | Apple FM **pass** "Paris", e2e 1616, TTFT 1589 (Apple Intelligence on, as B1) |
| llm | `expo-ai-kit/llm` | `qwen3-1.7b-litertlm-wi4b32` (LiteRT-LM) | CPU **pass** "Paris", load 938, e2e 7224, TTFT 7141 | CPU **pass** load 4528, e2e 79111 / release e2e 86467 | CPU **pass** load 9337, e2e 17808 / release load 2774, e2e 17394, TTFT 17179; GPU **fail** (finding 5) | CPU **pass** "\n\nParis", load 1606, e2e 14214, TTFT 14023 (hidden thinking, finding 4); GPU (Metal) **fail** `failedToCreateEngine`: 34/994 ops delegated (`odml.rope`, non-quantized `EMBEDDING_LOOKUP`), same as the S23 (finding 5) |
| structured | `expo-ai-kit/structured` | same as llm | Apple FM **fail**; Qwen3 CPU **pass** `{"name":"Anna","age":34,"city":"Kraków"}` e2e 14717 | Nano **fail**; Qwen3 CPU **pass** e2e 159241 / release 162060 | Nano **fail**; Qwen3 CPU **pass** e2e 44395 / release 45312; GPU **fail** | Apple FM **pass** `{"name":"Anna","age":34,"city":"Krakow"}` parse prompted, e2e 426; Qwen3 CPU **pass** e2e 35175; GPU **fail** |
| stt | `expo-ai-kit/stt` | `apple-speech-transcriber-system` / `mlkit-genai-speech-recognition-system` | **fail at load**: availability `unavailable (device)` | **pass** e2e 9887 (9.6 s audio, RTF ≈ 1.0 by design, finding 8) / release 10562 | first try **fail** (`Model download is not completed yet`), retry 3 min later **pass** e2e 10306 / release 10003 | **pass** "You must look at him in the face, fight him conquer him…", e2e 419 (9.6 s audio, RTF ≈ 0.04) |
| embed | `expo-ai-kit/embed` | `apple-nlcontextualembedding-system` / `embeddinggemma-300m-mediapipe-aikit` | **fail**: `Embedding model requires compilation` (as B1) | **pass** dim 768, cos 0.857 > 0.188, load 6462 (incl. 184 MB download), e2e 1749 / release e2e 15205 | **pass** load 7993 (download), e2e 2556 / release e2e 2414 | **pass** dim 512, cos 0.932 > 0.776, e2e 124 |
| vision (OCR) | `expo-ai-kit/vision-ocr` | `apple-vision-text-recognition-system` / `mlkit-text-recognition-v2-latin-system` | **pass** ("15", "ebOr"), e2e 1193 | **fail** sanity: "TON / STON / Reebo / 2", e2e 195 / 667 | **fail** sanity (same 4 lines), e2e 404 / 265 | **pass** 6 lines ("15", "STON", "SIOR", …), e2e 384 (`accurate` level) |
| vision (labels) | `expo-ai-kit/vision-labels` | `apple-vision-classify-image-system` / `mlkit-image-labeling-bundled` | **fail at load**: `unavailable (device)`, the package refuses the Simulator | **pass** Person 1.00, Jersey 0.90, Sports 0.90, e2e 88 / 608 | **pass** e2e 206 / 125 | **pass** recreation 0.95, sport 0.95, hockey 0.95, people 0.79, e2e 52 |
| vision (faces) | `expo-ai-kit/vision-faces` | `apple-vision-face-rectangles-system` / `mlkit-face-detection-bundled` | **fail at load**: `unavailable (device)` | **pass** 3 faces (whole image, no ROI), e2e 78 / 332 | **pass** 3 faces, e2e 319 / 85 | **pass** 3 faces, largest [0.478,0.472,0.543,0.568], e2e 63 |
| stt-live | — | — | not adapted: `streamTranscription` is microphone-only (no file / chunk input), so the file-fed approach of `sherpa-onnx/sttLive.ts` is impossible | | | |

Evidence: `bench/results/smoke/{ios-simulator,android-emulator,android-galaxy-s23,ios-iphone-17}/smoke-2026-11-09-b7-aikit-*` (58 JSONs,
all valid; iPhone: `-sys` 7, `-litert-cpu` 2, `-litert-gpu` 2 fails). Also there: `ios-simulator-litert-cpu-nothink` (thinking probe, finding 4, sanity `skipped` because the input is
not the smoke input), `android-galaxy-s23-litert-gpu` (before the OpenCL declaration) and `-litert-gpu-opencl` (after),
`android-galaxy-s23-sys-retry` (stt after the ML Kit speech model finished downloading).

## Install log

Official guide: README + https://expo-ai-kit.dev (get started, platform support, config reference); the README and the
JSDoc of `app.plugin.js` describe every option, which was enough.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install expo-ai-kit@0.18.2 --save-exact` in `bench/apps/rn` | no | zero runtime JS deps; peer `@ai-sdk/provider` already present |
| 2 | Config plugin in `app.config.ts` (only for variants that list the package): `['expo-ai-kit', { llm: true, speech: true, vision: ['image-labeling', 'text-recognition', 'face-detection'], androidEmbeddings: true }]` | config | writes `expoAiKit.*` to `gradle.properties` and `expoAiKit.llm` to `Podfile.properties.json`; raises Android minSdk to 26 (already 26); adds RECORD_AUDIO and `NSMicrophoneUsageDescription`. Background removal left out |
| 3 | `node scripts/variant.js native`, `BENCH_VARIANT=native expo prebuild --clean` | — | 31 s; `pod install` ran the package's `prepare_command`, which downloads `CLiteRTLM.xcframework` v0.12.0 (~122 MB, sha-checked) into `node_modules/expo-ai-kit/ios/Vendor` |
| 4 | Android `assembleDebug` | — | **blocker 1**: `Namespace 'com.swmansion.bench.native' is not a valid Java package name as 'native' is a Java keyword` → Android package suffix `nativeapp` in `app.config.ts` |
| 5 | iOS simulator debug (xcodebuild, DerivedData `/tmp/bench-ios-sim-dd-b7`) | — | first try, 48 s |
| 6 | iPhone Release (xcodebuild, `BENCH_VARIANT=native`, empty entitlements, arm64, DerivedData `/tmp/bench-ios-iphone-dd-b7`) | — | **blocker 2**: no Xcode account signed in, so no profile for the new bundle id. Built with the existing Xcode-managed profile `com.swmansion.bench.onnx.z5` (team APPLE_TEAM_2) by patching the generated `PRODUCT_BUNDLE_IDENTIFIER`; installs, but iOS refuses to launch it (developer not trusted on the phone) |
| 7 | `plugins/withOpenClLibrary.js` (`<uses-native-library>` libOpenCL.so, -car, -pixel, required=false) | manifest | **blocker 3** (finding 5): without it LiteRT-LM GPU falls to WebGPU on the S23 |
| 8 | Android release keep rules (`expo-build-properties` `extraProguardRules`, only for the `native` variant): ML Kit `ComponentRegistrar` constructors, `com.google.mlkit.**`, `com.google.ai.edge.litertlm.**`, protobuf-lite messages, `com.google.common.flogger.**` | ProGuard | **blocker 4** (finding 6); three release builds to find all of them |
| 9 | `adb shell pm grant … RECORD_AUDIO` before headless runs | device | ML Kit speech needs the mic permission even for a file |

Edits outside app code: 3 (Android package name, OpenCL manifest plugin, ProGuard keep rules). No Podfile / Gradle file /
Info.plist / entitlements edits by hand.

## API used per family

| Family | Call | Notes |
|---|---|---|
| llm (built-in) | `isAvailable()`, `prepareBuiltInModel()`, `setModel('apple-fm' \| 'mlkit', { generation })`, then `streamMessage([{ role: 'user', content }], onToken)` | Apple FM: `generation { temperature: 0, maxTokens }`; ML Kit applies no generation config (package docs). The package adds its own default system prompt when none is given |
| llm (LiteRT-LM) | `registerModel({ id: <manifest id>, downloadUrl, sha256, sizeBytes, … })`, file moved into the package's model dir, `setModel(id, { backend: 'cpu' \| 'gpu', generation: { topK: 1, topP: 1, temperature: 1, seed: 0 } })`, file moved back | the package has no load-from-path API (finding 7). topK 1 = greedy; the package fills unspecified sampler fields with Gemma defaults, so all four are set. `maxTokens` is ignored by LiteRT-LM |
| structured | `generateObject(messages, schema, { maxRepairAttempts: 2 })` | prompt-based JSON (schema in the system prompt), JSON extraction, the package's own validator, up to 2 repair re-prompts; NOT constrained decoding, also not on Apple FM (unlike B1's guided generation). Re-validated with `jsonschema`. No streaming, no TTFT |
| stt | `getSpeechRecognitionAvailability`, `prepareSpeechRecognition`, (Android) `getSpeechPermissionsAsync` / `requestSpeechPermissionsAsync`, `transcribe({ audio: { uri: 'file://…wav' }, locale: 'en-US' })` | whole file. Android mode (basic / advanced Nano) not reported |
| embed | `getEmbeddingModelStatus`, `prepareEmbeddingModel` (Android: downloads the pinned EmbeddingGemma `.task`), `embed(texts, { task: 'semantic-similarity', language: 'en' })` | one native call for the batch; result carries model id + revision |
| vision | `getVisionAvailability`, `prepareVision({ features: [f] })`, `recognizeText({ uri })`, `labelImage({ uri }, { maxResults: 10, minConfidence: 0.1 })`, `detectFaces({ uri })` | input is an image FILE, decoded natively inside the timed call. Outputs mapped to the shared shapes: OCR `{ lines: [{ text, score, box }], text }` (score = line confidence, -1 if absent), faces `{ faces: [{ score, box, landmarks: [] }], count }` (score null on Android), labels `{ labels: [{ label, score }], count }` |

## Manifest

Added (all `tool: expo-ai-kit`): `qwen3-1.7b-litertlm-wi4b32` (llm/structured, one file, HF URL pinned to revision
`73fbc3fe…`, sha256 `2eeffef7…`, 977,184,032 bytes, local copy in `bench/data/models/files/qwen3-1.7b-litertlm-wi4b32/`),
and `files: []` entries `mlkit-genai-prompt-gemini-nano-system`, `mlkit-genai-speech-recognition-system`,
`embeddinggemma-300m-mediapipe-aikit` (URL/sha of the package-pinned asset in `notes`), `apple-vision-text-recognition-system`,
`apple-vision-classify-image-system`, `apple-vision-face-rectangles-system`, `mlkit-text-recognition-v2-latin-system`,
`mlkit-image-labeling-bundled`, `mlkit-face-detection-bundled`. iOS llm/structured/stt/embed reuse the B1 entries
`apple-foundation-models-system`, `apple-speech-transcriber-system`, `apple-nlcontextualembedding-system` (same OS models;
the harness does not use the manifest `tool` field). Existing entries untouched; manifest validates.

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | `com.swmansion.bench.native` cannot be an Android package (`native` is a Java keyword) | Gradle error, `app.config.ts` | Android id is `com.swmansion.bench.nativeapp`; iOS keeps `.native` |
| 2 | **iPhone blocked**: no Apple account in Xcode (accounts list empty since the 11-06 sessions), so no profile for a new bundle id; the only usable existing profile (`com.swmansion.bench.onnx.z5`, team APPLE_TEAM_2, valid to 2026-11-13) belongs to a developer the phone does not trust: `devicectl … launch` → "invalid code signature, inadequate entitlements or its profile has not been explicitly trusted by the user" | `/tmp/b7-logs/iphone-console-smoke-2026-11-09-b7-aikit-ios-iphone-17-sys.log` | **resolved the same day**: the user trusted the developer in Settings → General → VPN & Device Management; the same build then ran all three plans headlessly (`/tmp/b7scripts/iprun.sh`), no rebuild. The phone still carries the app as `com.swmansion.bench.onnx.z5`; the profile expires 2026-11-13, so a rebuild with `com.swmansion.bench.native` needs an Xcode account before measurements. Human interventions: 1 |
| 3 | iOS simulator: the package refuses image labels and face detection at compile time (`#if targetEnvironment(simulator)`), speech is `unavailable (device)`, Apple FM fails with `LanguageModelError -1` and NLContextualEmbedding with "requires compilation" (both as in B1). Only OCR and LiteRT-LM run | `ios/VisionClient.swift`, `FaceDetectionClient.swift`, sim results | simulator is useful only for OCR and the LiteRT-LM path |
| 4 | Qwen3 thinks silently: LiteRT-LM puts the reasoning on a separate channel the package drops, so `streamMessage` returns `"\n\nParis"` with `reasoningChars 0`, but TTFT ≈ e2e (sim 7141 / 7224 ms, S23 17179 / 17394 ms). Same question with `/no_think` on the sim: 2599 ms. The package has no `enable_thinking` switch and reports no tokens | `ios-simulator-litert-cpu{,-nothink}` | llm latency includes hidden thinking; decide before measurements whether to add `/no_think` (other Qwen3 tools must then do the same) |
| 5 | LiteRT-LM GPU on the S23 fails at engine creation. Without `<uses-native-library libOpenCL.so>` (the package does not declare it) LiteRT picks WebGPU ("OpenCL not supported on this platform"); with it, OpenCL loads, but `litertlm-android` 0.10.0 delegates only 34/994 ops (`STABLEHLO_COMPOSITE odml.rope`, `EMBEDDING_LOOKUP` unsupported) and "fully delegated" mode aborts (`llm_litert_compiled_model_executor.cc:1955`). The package's own registry pins Qwen3 to CPU for a similar reason | `android-galaxy-s23-litert-gpu{,-opencl}`, logcat `/tmp/b7-logs/logcat-GALAXY_S23_SERIAL-*gpu*` | Qwen3 on expo-ai-kit is CPU-only on Android; emulator has no GPU anyway |
| 6 | **Release APK broken by R8 out of the box**: ML Kit registrars lose their no-arg constructors (`NoSuchMethodException FaceRegistrar.<init>` → NPEs in all three vision calls), LiteRT-LM JNI aborts the process (`JNI DETECTED ERROR: mid == null` in `nativeCreateConversation`), MediaPipe embed throws `ExceptionInInitializerError` (Flogger's `DefaultPlatform` renamed). The package's consumer rules only cover its own reflective constructors and MediaPipe | logcat of the first two release runs (overwritten results kept the final pass) | app-side keep rules in `app.config.ts` (install step 8); after them the release APK passes the same families as debug on the S23 and the emulator |
| 7 | Downloadable models live only in the package's dir, keyed by model id (`<filesDir>/models/<id>.litertlm`, iOS `Library/Application Support/ExpoAiKit/Models/<id>.litertlm`); `setModel` only checks the file exists. The adapter registers the manifest model with `registerModel` and moves the harness file in for `setModel` and back right after (the engine keeps the open inode). A first version moved it back only in `unload`; a JS reload during engine init then stranded the file and the harness started a 1 GB re-download | sim run 10:42 | keep the move-back right after `setModel`; a native crash inside `setModel` can still strand the file (move it back by hand) |
| 8 | Android `transcribe` feeds the file to ML Kit through a pipe at real-time rate (README), so e2e ≈ audio length (9.6 s audio → 9.9–10.6 s, RTF ≈ 1.0) on both devices; not comparable with offline STT engines. First call on the S23 failed while ML Kit was still downloading its speech model ("will be retried automatically"), passed 3 minutes later; `prepareSpeechRecognition` resolved without waiting | `android-galaxy-s23-sys`, `-sys-retry` | warm-up / pre-download step before measurements; report RTF separately |
| 9 | ML Kit Text Recognition v2 reads only "TON", "STON", "Reebo", "2" on the smoke image (emulator and S23, identical), so the shared OCR sanity (`reebok|easton|15|9|28`, from the RNE adapter) fails; Apple Vision on the simulator reads "15" | OCR results | genuine quality result on this image, not an adapter error; the image's text is small |
| 10 | Package registry entry `qwen3-1.7b` is stale: `Qwen3_1.7B.litertlm` on HF was replaced on 2026-10-31 (sha `e40599…`, 1.75 GB, needs LiteRT-LM ≥ 0.18/0.19) while 0.18.2 pins sha `66064a…` (2.06 GB), so `downloadModel('qwen3-1.7b')` would fail its hash check; the current HF files need LiteRT-LM ≥ 0.18.0 but the package bundles 0.10.0 (Android) / 0.12.0 (iOS). The benchmark pins the 4-bit file at the last revision before the metadata update (2026-08-31) | HF commit list, `src/models.ts` | the B10 (react-native-litert-lm) `.litertlm` choice must check its runtime version the same way |
| 11 | `streamTranscription` is microphone-only (`ExpoAiKitModule.startTranscription(locale, sessionId)`, no audio input) | `src/index.ts` | no `stt-live` adapter |
| 12 | Gemini Nano: `isAvailable()` = false on the S23 and the emulator, so ML Kit Prompt API llm/structured fail at load (expected) | `*-sys` results | Android llm/structured only through LiteRT-LM |
| 13 | Backend: nothing is reported. OS engines → `system`; LiteRT-LM → requested `cpu`/`gpu` with `evidence: config` (`auto` would silently fall back GPU → CPU in the package code); MediaPipe embeddings → `cpu` (package pin, no delegate option) | native source | as decision 6 in `bench/docs/PLAN.md` |
| 14 | The Android APK also carries ML Kit barcode models (`assets/mlkit_barcode_models`, ~0.9 MB) and `libbarhopper_v3.so` (4.9 MB) that no enabled feature uses (transitive dependency, source not traced) | `unzip -l app-debug.apk` | size note only |
| 15 | Structured output with Qwen3 (LiteRT-LM CPU in the package): `generateObject` throws `INFERENCE_FAILED` for 23 % (iPhone) / 24 % (S23) of the C2 cases, mostly contacts (14/15 of 33) and receipts (8 of 33); the remaining cases are valid; median e2e 32 s (iPhone) / 56 s (S23), 10x the native `react-native-litert-lm` constrained decoding on the GPU. Apple FM via the same adapter: 98/100 valid, 1.7 s | `bench/results/runs/2026-11-17-d3-structured-tools/*/measure-*-structured-*-aikit-*__expo-ai-kit_structured__qwen3*` (`output.validationErrors = ['generateObject INFERENCE_FAILED']`) | schema-valid rate 0.76-0.77, below the 0.90 bar (`structured-reliable` flag); the cause is inside the package (no error detail is exposed) |
| 16 | **Embeddings on D3 3.5 (2026-11-19, SciFact 5183 docs + 300 claims, batch 32, `task: 'semantic-similarity'`).** iOS (Apple NLContextualEmbedding, 512 dims): nDCG@10 **0.135**, recall@10 0.203 — identical to `@react-native-ai/apple/embed` (same system model and pooling); every pair of document vectors has cosine 0.89–0.98 (mean 0.95), so the embedding does not separate documents and is unusable for retrieval as is. 18.8 ms per text, load 39 ms, peak 69 MB. Android (EmbeddingGemma 300M MediaPipe TextEmbedder, `.task` int4/int8, 768 dims): nDCG@10 0.620 [0.571–0.667], recall@10 0.743 (LiteRT-LM EmbeddingGemma 2 270M 0.634–0.639), but **745 ms per text** (batch of 32 docs 23.8 s, peak 355 MB, S23 at thermal status 2) — 57× slower than RNE MiniLM int8 and 4.5× slower than LiteRT-LM EmbeddingGemma on the same CPU; `embed(texts)` is one call, so the cost is inside the MediaPipe task | `bench/results/runs/2026-11-19-d3-embed/` | iOS: not a retrieval embedder (it is the fastest option for classification-style features); Android: usable quality, prohibitive throughput for indexing a corpus on device |
| 17 | **Vision on D3 3.7 (2026-11-20, both phones, 0 errors).** OCR (CER, order-insensitive): Apple Vision TextOCR **0.365** / DocLayNet **0.147**, 87 / 584 ms per image; ML Kit Latin v2 0.455 / 0.199, 69 / 315 ms. Faces (Open Images 300, AP50): Apple Vision 0.541 at 7 ms; ML Kit **0.647** at 60 ms, but ML Kit returns no score for 83 % of the images, so its AP comes from few operating points and is not comparable. Labels on ObjectNet 1000 with the hand-written vendor map (`bench/data/datasets/label-maps/`, 658 scorable images): the best mapped label is right for **22.5 %** (Apple Vision, 22 ms) and **9.6 %** (ML Kit, 154 ms); the top label is a category (`structure`, `material`) most of the time (top-1 1.2 % / 5.2 %) | `bench/results/runs/2026-11-20-d3-vision/` (`scores.json`, `report/`) | OS OCR is the speed reference for 3.7; the label APIs are scene taggers, not ObjectNet classifiers, report them as vendor-taxonomy numbers only |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B7 (2026-11-09, one subagent) | ~1.0 h wall (10:27–11:30) | ~95 tool calls | 9: iOS sim debug 1, iPhone Release 2 (1 signing failure, 1 OK), Android 6 (1 failed on the package name; debug; then debug+release ×3 for OpenCL and the two rounds of keep rules); prebuilds: 1 full + 4 Android-only | 1 (README + `app.plugin.js` JSDoc; the docs site was not opened) | ~10 (`src/index.ts`, `types.ts`, `models.ts`, `thinking.ts`, podspec, `build.gradle`, `install-litertlm.sh`, `consumer-rules.pro`, `LlmModelFiles` iOS/Android, LiteRT-LM load code iOS/Android, speech backend, vision/face Swift) | 0 (tsc passed first time) | 0 done, 1 needed (iPhone trust / Xcode login, finding 2); one simulator "Open in Bench native?" dialog tapped through argent |

## Known limitations

- Feature flags are build-time; every change needs a native build.
- No compute-unit control or report for OS engines; LiteRT-LM `backend` is a request, `auto` falls back silently.
- Structured output is prompt + repair loop on every engine (no constrained decoding, not even on Apple FM); one run can be up to 3 generations and the package does not say how many.
- No token counts, no engine timings, no per-call generation options (sampling fixed at `setModel`), `maxTokens` ignored by LiteRT-LM and ML Kit.
- Qwen3 thinking is hidden and cannot be switched off through the API (finding 4).
- Android speech is real-time-rate; no live transcription from a file.
- iOS face detection and labels are physical-device-only; Android OCR and the Gemini Nano paths depend on Google Play services / AICore.
- Downloadable models only in the package's own directory, one active generation model process-wide.

## Measurement settings (pre-measurement fixes, 2026-11-10)

- Thinking: the package has no switch and Qwen3 thinks silently (B7 f: TTFT ≈ e2e), so llm and structured append `/no_think` to the user turn for Qwen3 models (`input.params.thinking = 'off:prompt'`); Apple FM / ML Kit record `'n/a'`. The `*-nothink` ids of B7 are plan/input ids (`probe-capital-nothink`), not manifest entries: nothing to keep or delete.
- Structured: generation limit 512 at model activation (honoured by Apple FM only), `ttftBasis = 'none'` (`generateObject` has no streaming callback, `ttftMs` null). Embed writes full vectors in measure mode.

## Android release: model file across file systems (C7 d, 2026-11-10)

Release APKs keep the bench root in the app's external files dir (`/storage/emulated/0/Android/data/<pkg>/files/bench`,
driver README), while the package wants the model in `<filesDir>/models/<id>.litertlm` (internal). That rename crosses
file systems, and react-native-blob-util's `mv` (`File.renameTo`) fails without touching the source. `activateLlm` now
falls back to `fs.cp` on Android when `mv` fails. After `setModel` it unlinks the copy instead of moving the file back.
LiteRT-LM keeps the open inode, so generation still works after the unlink. On the S23 release APK, 2/2 generations
after the unlink returned "Paris.", and `/data` free space came back after the run. iOS and the internal channel still
rename (no copy).

**Cost: the copy is inside the timed load (`loadWarmMs`).** The Qwen3 file is 977 MB. A shell `cp` + `sync` on the S23
from the external root to `/data` took 7.0 / 10.3 / 7.1 s. In the app run (`smoke-2026-11-10-pm-s23-native-aikit-release-145441`,
phone locked, so the app was in the background cgroup and had to be unfrozen with `am unfreeze --sticky`), 13.1 s passed
between JS start and LiteRT-LM engine start, and `loadWarmMs` was 31,264 ms. B7's foreground internal load was 2,774 ms.
A foreground number is still open. Until then, compare expo-ai-kit LiteRT-LM `loadWarmMs` on Android only within one
channel. Ways to remove the copy: run `native` from the internal channel (debug APK + `run-as`), or symlink the package
path to the external file (needs a native `Os.symlink` helper; react-native-blob-util has none). The package's
XNNPACK weight cache (`<filesDir>/models/<id>.litertlm.xnnpack_cache`) stays in the internal dir either way.

## Rerun on 0.19.0 (2026-11-30)

expo-ai-kit 0.18.2 -> 0.19.0 (LiteRT-LM 0.19.1). iPhone 17 and Galaxy S23, cool, run `2026-11-30-new-versions`,
0 failed results.

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| V1 | The Qwen3 `.litertlm` used with 0.18.2 no longer loads: "Failed to apply template" | driver log of the first plan | plans use `qwen3-1.7b-litertlm-wi4b32-rt018` (the file converted for runtime 0.18+) |
| V2 | **Qwen3 now runs on the GPU on both phones** (on 0.18.2 the S23 failed at engine creation, finding 5, and only CPU rows were measured): median chat answer 1.05 s (iPhone) and 1.82 s (S23), TTFT 251 / 498 ms | `tables/results.csv` of the run | new GPU rows; finding 5 no longer holds on 0.19.0 |
| V4 | **The CPU path is slower than on 0.18.2** (different model file, see V1): median chat answer 7.4 s against 4.9 s (iPhone), 9.6 s against 5.6 s (S23) | same, against `2026-11-24-thermal-d3` | the 0.18.2 CPU rows are not comparable one to one: runtime and file both changed |
| V3 | Structured output (CPU): 69 % schema-valid on the iPhone, 73 % on the S23 (0.18.2: 77 / 76 %) | same run | as before, prompt-only (no grammar exposed) |

## Tool calling on 0.18.2, both phones (2026-12-15)

Run `2026-12-15-aikit018-tools` (smoke and pilot in `2026-12-15-aikit018-tools-checks`), native build `1215k`, built
from the tree with `expo-ai-kit@0.18.2` installed for the build only. This is the version and the Qwen3 file
(`qwen3-1.7b-litertlm-wi4b32`) of every other expo-ai-kit measurement, so these rows replace the 0.19.0 rows of
2026-12-11 for the comparison table; the 0.19.0 run stays as an internal measurement.

Why the version matters for tool calling, from a diff of the two npm packages: `src/tools.ts` is identical, but 0.18.2
concatenates the system prompt (where the package puts the tool instruction) into the user message and 0.19.0 passes it
as a system role; LiteRT-LM goes from 0.10.0 (Android) and 0.12.0 (iOS) to 0.19.1; 0.18.2 pins Qwen3 to the CPU (its GPU
path is broken in LiteRT-LM 0.10.0), so there is no GPU row; and the 0.19.0 run used another export of the model
(`-rt018`). The effect of each change was not separated.

BFCL 100 (50 simple + 50 multiple), the same cases and adapter settings as on 2026-12-11:

| Phone | System | Accuracy [95 % CI] | simple / multiple | Library errors | Whole run, median | Peak memory | Thermal start → end |
|---|---|---|---|---|---|---|---|
| iPhone 17 | Qwen3 1.7B LiteRT-LM, CPU | 88 % [81, 94] | 88 / 88 | 0 | 14.5 s | 2174 MB | nominal → fair |
| iPhone 17 | Apple Foundation Models | 87 % [80, 94] | 90 / 84 | 3 | 0.78 s | 51 MB | nominal → nominal |
| Galaxy S23 | Qwen3 1.7B LiteRT-LM, CPU | 88 % [81, 94] | 88 / 88 | 0 | 25.3 s | 2884 MB | none → light |

- Qwen3 gives the same accuracy on both phones. On 0.19.0 with the other export it was 92 % [86, 97] on the iPhone 17;
  the intervals overlap, so the 4-point difference is within noise for 100 cases.
- Apple Foundation Models: the same 87 % and the same three `FoundationModels.LanguageModelSession.GenerationError`
  failures as on 0.19.0.
- Plan ids: `measure-2026-12-15-aikit018-tools-bfcl-{ios,android}-aikit-qwen-cpu-123000`,
  `measure-2026-12-15-aikit018-tools-bfcl-ios-aikit-fm-123000`.

## Tool calling (2026-12-11)

Adapter `expo-ai-kit/tools` (`adapters/expo-ai-kit/tools.ts`, package 0.19.0; `src/tools.ts` is identical in 0.18.2),
added after the D3 measurements; run `2026-12-11-wrapper-tools`, iPhone 17, build `1211u`.

- **API.** `generateText(messages, { tools, maxSteps: 1, maxRepairAttempts: 2 })`. Not a native tool channel on any
  engine, also not on Apple Foundation Models: the package appends a tool instruction with the JSON Schemas to the system
  prompt, asks for `{"tool": ..., "arguments": {...}}`, finds that object in the reply (`parseToolCall`, tolerant of prose
  and code fences), validates the arguments with its own validator and re-prompts on an unknown tool or invalid arguments.
  After the repairs it throws `INFERENCE_FAILED`, which the adapter records as no call.
- **No execution needed.** Tools are declared without `execute`; the package documents that as the way to get the proposed
  call back and stops after it (`finishReason: 'tool-calls'`). So the timed run is one model turn plus repairs, with no
  stub and no loop to stop.
- **Systems:** Apple Foundation Models and Qwen3 1.7B on LiteRT-LM (`/no_think` appended, GPU and CPU). Tool names are
  object keys, so names with a dot go in unchanged.
- **Result:** 92 % on Qwen3 (the same totals on GPU and CPU), 87 % on Apple Foundation Models, where three cases failed with a Foundation Models `GenerationError`. The prompt-based path on Apple Foundation Models is not behind the native-tool wrappers (80 to 84 %) and takes one model turn.

Results, BFCL 100 (50 simple + 50 multiple), iPhone 17, phone thermal state nominal at the end of every plan; scored one
plan at a time (`bench/tools/phone-kit/wtools-score-by-plan.py`, `scores-by-plan.json` in the run directory):

| System | Setting | Accuracy [95 % CI] | simple / multiple | Library errors | Time to the call, median | Whole run, median |
|---|---|---|---|---|---|---|
| expo-ai-kit, Qwen3 1.7B LiteRT-LM GPU | prompt + package parser | 92 % [86, 97] | 90 / 94 | 0 | – | 1.77 s |
| expo-ai-kit, Qwen3 1.7B LiteRT-LM CPU | prompt + package parser | 92 % [86, 97] | 90 / 94 | 0 | – | 10.42 s |
| expo-ai-kit, Apple Foundation Models | prompt + package parser | 87 % [80, 94] | 90 / 84 | 3 | – | 0.79 s |
| expo-local-llm | JSON Schema types passed through, names with `_` | 84 % [76, 91] | 86 / 82 | 0 | 0.57 s | 1.26 s |
| expo-local-llm | JSON Schema types passed through, BFCL names | 83 % [75, 90] | 88 / 78 | 0 | 0.58 s | 1.29 s |
| expo-ai | names with `_` (package rule), pass 1 | 82 % [74, 89] | 80 / 84 | 2 | 0.58 s | 1.33 s |
| expo-ai | same, pass 2 | 81 % [73, 89] | 78 / 84 | 1 | 0.57 s | 1.33 s |
| `@react-native-ai/apple` | BFCL names | 80 % [72, 87] | 84 / 76 | 1 | 0.53 s | 1.25 s |
| `@react-native-ai/apple` | names with `_` | 80 % [72, 88] | 78 / 82 | 0 | 0.54 s | 1.26 s |
| expo-local-llm | documented parameter types, BFCL names | 72 % [63, 81] | 72 / 72 | 0 | 0.58 s | 1.33 s |
| expo-local-llm | documented parameter types, names with `_` | 70 % [61, 79] | 70 / 70 | 0 | 0.58 s | 1.31 s |

All rows other than the two Qwen3 rows run Apple Foundation Models. "Whole run" of the three native-tool wrappers includes
the 150 ms stub wait and whatever the framework generated after the stub result; expo-ai-kit runs exactly one model turn
(plus repairs), so its whole-run time is the time to the call. Library errors count as failed cases. Every Apple
Foundation Models case produced a call or an error; in about a third of the cases the model asked for the tool again
after the stub and the loop was stopped. The differences between the Apple Foundation Models rows of 80 to 87 % are
inside each other's intervals and were not tested pairwise.
