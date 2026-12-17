# react-native-executorch 0.11.0 — install and adaptation log

> The log starts with the first pinned version, 0.11.0. The pinned version is 1.0.0 since 2026-12-08; the sections on 1.0.0 are further down.
>
> The MLX rows on 1.0.0 were measured with a rebuilt MLX backend (memory fix for issue #1687): see [`mlx-memory-fix.md`](mlx-memory-fix.md).

Variant: `main`. Pinned: `react-native-executorch@0.11.0` (published 2026-10-27). App: Expo SDK 58.0.23, React Native 0.88.1, React 19.3.0, `react-native-worklets` 0.13.0, `react-native-blob-util` 0.25.x. Expo 58 was chosen because RNE 0.11.0's own devDependencies use worklets 0.13.0 and the package.json peer range is `>=0.10.0 <0.14.0`; the README's `<0.13.0` is stale. RNE's docs compatibility table (checked 2026-11-05) stops at Expo SDK 57 / RN 0.86 for 0.10.x and has no row for 0.11.x.

## Definition of Done (see `../PLAN.md`)

Status on 2026-11-06 (on-phone acceptance done). Families in scope for RNE: llm (A4), structured + tools (A5), vlm (A6), stt + stt-live (A7), tts (A8), embed (A9), vision (A10).

- [x] installed at the pinned version in variant `main`; release build on iOS and Android — Android `assembleRelease` (146 MB APK) runs on the Galaxy S23; iOS Release build (60 MB .app) runs on the iPhone 17, but signed by a free Personal Team **without** the two memory entitlements (finding 27); a build with the entitlements needs a paid Apple team
- [x] model files from the manifest load (list below) — all 13 entries used by the adapters load on the iOS simulator, the Android emulator (Gemma needed 8 GB AVD RAM), the iPhone 17 and the Galaxy S23; Whisper base.en int8 is in the manifest but not smoke-run yet
- [x] one adapter per family with a passing smoke `sanity` — all 14 adapters (llm, tools, structured, vlm, stt, stt-live, tts, embed, 6 vision) pass on simulator, emulator, iPhone 17 and Galaxy S23 (EfficientNetV2-S skipped, licence Q3)
- [x] result JSON validates, `backend` filled — for every adapter (`bench/results/smoke/{ios-simulator,android-emulator,ios-iphone-17,android-galaxy-s23}/`)
- [x] runs on simulator / emulator: **yes**, with XNNPACK (CPU) `.pte` files on both the iOS simulator and the arm64 Android emulator; Core ML / MLX / Vulkan exports not tried
- [x] install log (below)
- [ ] adaptation log (below) — filled; turn and lookup counts for the row A3, A4, A7, A8, A9 were not recorded
- [x] known limitations — below, including on-phone findings

## Status per family

| Task | Family | Adapter id | iOS simulator | Android emulator | iPhone 17 (release) | Galaxy S23 (release) |
|---|---|---|---|---|---|---|
| A4 | llm | `react-native-executorch/llm` | smoke pass | smoke pass | smoke pass | smoke pass |
| A5 | tools | `react-native-executorch/tools` | smoke pass | smoke pass | smoke pass | smoke pass |
| A5 | structured | `react-native-executorch/structured` | smoke pass | smoke pass | smoke pass | smoke pass |
| A6 | vlm | `react-native-executorch/vlm` | smoke pass | smoke pass (8 GB emulator; OOM-killed at load with 3 GB) | smoke pass without the memory entitlements (finding 27) | smoke pass (PSS peak 2.93 GB, LMK closed ~28 background apps, finding 28) |
| A7 | stt | `react-native-executorch/stt` | smoke pass | smoke pass | smoke pass | smoke pass |
| A7 | stt-live | `react-native-executorch/stt-live` | smoke pass | smoke pass | smoke pass | smoke pass |
| A8 | tts | `react-native-executorch/tts` | smoke pass | smoke pass | smoke pass | smoke pass |
| A9 | embed | `react-native-executorch/embed` | smoke pass | smoke pass | smoke pass | smoke pass |
| A10 | vision (YOLO26n) | `react-native-executorch/vision-yolo` | smoke pass | smoke pass | smoke pass | smoke pass |
| A10 | vision (RF-DETR Nano) | `react-native-executorch/vision-rfdetr-nano` | smoke pass | smoke pass | smoke pass | smoke pass |
| A10 | vision (BlazeFace) | `react-native-executorch/vision-blazeface` | smoke pass (ROI crop) | smoke pass (ROI crop) | smoke pass | smoke pass |
| A10 | vision (Face Mesh) | `react-native-executorch/vision-facemesh` | smoke pass (face crop) | smoke pass (face crop) | smoke pass | smoke pass |
| A10 | vision (selfie seg) | `react-native-executorch/vision-selfie-seg` | smoke pass (double-sigmoid compensated, finding 21) | smoke pass (same) | smoke pass | smoke pass |
| A10 | vision (PP-OCRv6) | `react-native-executorch/vision-ocr` | smoke pass ("15", "TON") | smoke pass (same) | smoke pass | smoke pass |
| A10 | vision (EfficientNetV2-S) | – | skipped: licence Q3 | skipped | – | – |

Also done: A3 memory bridge (below), harness `beforeRun()` hook. On-phone acceptance of A1/A3–A10 done 2026-11-06 (one smoke run per adapter on each phone, release builds; files `bench/results/smoke/ios-iphone-17/smoke-2026-11-06-iphone17-all__*` and `bench/results/smoke/android-galaxy-s23/smoke-2026-11-06-s23-b{1,2}__*`). Open: iOS build signed with the memory entitlements (needs a paid Apple team), Android memory probe (finding 29).

## Install log (2026-11-05)

Official guide steps (README "Quickstart"): 1) `npm install react-native-executorch react-native-worklets react-native-blob-util`; 2) add `react-native-worklets/plugin` last in Babel plugins; 3) New Architecture on; 4) iOS 17+ / Android `minSdkVersion >= 26`; 5) development build (no Expo Go).

Steps actually needed and edits outside app code:

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install react-native-executorch@0.11.0 react-native-worklets@0.13.0 react-native-blob-util` | no | `@kesha-antonov/react-native-background-downloader` is an optional peer, skipped |
| 2 | `babel.config.js`: `plugins: ['react-native-worklets/plugin']` | yes (Babel config) | required by the README |
| 3 | `expo-build-properties`: `ios.deploymentTarget 17.0`, `android.minSdkVersion 26` | yes (native build settings via config plugin) | Expo 58 default deployment target is below 17.0; podspec declares iOS 17.0 |
| 4 | Node >= 22.13 | yes (toolchain) | Expo 58 / Metro 0.87 refuse Node 20 (`Node.js (v20.20.2) is outdated and unsupported`). Used nvm Node 22.23.2 |
| 5 | `expo prebuild` + `pod install` | — | pod install finished without errors (2 script-phase warnings from RN itself) |
| 6 | `newArchEnabled` | no | not a valid key in Expo 58 config: New Architecture is the only architecture in RN 0.88 |

Blockers so far: none from RNE itself.

Build results (debug configuration, dummy adapter only; RNE linked but not yet called):

| Target | Result | Evidence |
|---|---|---|
| Android emulator Pixel 9 Pro XL (arm64, API 36) | builds, installs, runs | APK 320 MB; `lib/arm64-v8a/libRnExecutorch.so` (33.7 MB), `libexecutorch.so`, `libxnnpack_executorch_backend.so`, `libvulkan_executorch_backend.so` |
| iOS simulator iPhone 17 (iOS 27.0) | builds, installs, runs | `Benchmain.app/Frameworks/ExecutorchLib.framework`; pod install clean |
| Android release (`assembleRelease`, emulator) | builds, installs, runs; smoke pass with the embedded bundle (no Metro) | APK 151 MB (arm64 `libRnExecutorch.so` 11.6 MB after stripping); still ships armeabi-v7a / x86 slices of worklets, to be trimmed with `abiFilters` before size measurements |
| Galaxy S23 (SM-S911B, Android 16), `assembleRelease` | builds, installs, runs; all 14 smokes pass with the embedded bundle | APK 152,977,127 bytes (146 MB), not debuggable; linked backends `[XnnpackBackend, VulkanBackend]` |
| iPhone 17 (iPhone18,3, iOS 26.5.2), Release via `xcodebuild` | builds, installs, runs; all 14 smokes pass | .app 60 MB (`main.jsbundle` 2.7 MB); signed by a free Personal Team with an empty entitlements file (finding 27); linked backends `[MPSBackend, XnnpackBackend, CoreMLBackend, MLXBackend]` |

## Model files (A11)

All entries come from `bench/data/models/manifest.json`; every file has a sha256 and byte size there. URL pattern: `https://huggingface.co/software-mansion/react-native-executorch-<repo>/resolve/<tag>/<path>`, with `<tag>` = `v0.10.0` or `v0.11.0` (both are used, per file). Backend is fixed by the export (manifest field `backend`), not chosen at runtime. Sizes are the sum of all files of the entry (MB = 10^6 bytes).

| Manifest id | Files (role) | Total | Backend | Source repo / tag | Licence | Loads iOS sim | Loads Android emu |
|---|---|---|---|---|---|---|---|
| `qwen3-1.7b-rne-xnnpack-8da4w` | `qwen_3_1_7b_xnnpack_8da4w.pte` (model), `tokenizer.json` (tokenizer), `tokenizer_config.json` (tokenizer-config) | 1319.4 MB | XNNPACK, 8da4w | `react-native-executorch-qwen-3` @ v0.11.0 | Apache-2.0 | yes | yes |
| `whisper-base.en-rne-xnnpack-fp32` | `whisper_base_en_xnnpack_fp32.pte` (model), `tokenizer.json` (tokenizer), `fsmn_vad_xnnpack_fp32.pte` (vad) | 402.9 MB | XNNPACK, fp32 | `react-native-executorch-whisper-base.en` @ v0.10.0; VAD `react-native-executorch-fsmn-vad` @ v0.10.0 | MIT (Whisper); Apache-2.0 (FSMN VAD, FunASR) | yes | yes |
| `whisper-base.en-rne-xnnpack-int8` | `whisper_base_en_xnnpack_int8.pte` (model, @ v0.11.0), `tokenizer.json` (tokenizer, @ v0.10.0), `fsmn_vad_xnnpack_fp32.pte` (vad, @ v0.10.0) | 271.0 MB | XNNPACK, int8 | `react-native-executorch-whisper-base.en` @ v0.11.0 | as above | not run yet | not run yet |
| `all-minilm-l6-v2-rne-xnnpack-int8` | `all_minilm_l6_v2_xnnpack_int8.pte` (model, @ v0.11.0), `tokenizer.json` (tokenizer, @ v0.10.0) | 23.7 MB | XNNPACK, int8 | `react-native-executorch-all-MiniLM-L6-v2` | Apache-2.0 | yes | yes |
| `gemma-4-e2b-omni-rne-xnnpack-8da4w` | `gemma_4_e2b_xnnpack_8da4w.pte` (model, 3619.2 MB, sha256 `4c757ef6…b085f`), `tokenizer.json` (tokenizer, `23f2c12a…f095a`), `tokenizer_config.json` (tokenizer-config, `728f10e4…50b2`) | 3651.4 MB | XNNPACK, 8da4w + fp16 (context 4096) | `react-native-executorch-gemma-4-multimodal` @ v0.11.0 (`e2b/xnnpack/`); tokenizer files from `react-native-executorch-gemma-4` @ v0.11.0 (`e2b/`) | Gemma Terms of Use (RNE repo card `license: gemma`; upstream `google/gemma-4-E2B-it` declares apache-2.0, https://ai.google.dev/gemma/docs/gemma_4_license) | yes (4.0 s) | yes (6.1 s) with the emulator at 8 GB RAM; at 3 GB the process was killed by LMK during load (`LOW_MEMORY`, rss 0.99 GB) |
| `kokoro-en-us-rne-xnnpack-fp32` | `duration_predictor_std_xnnpack_fp32.pte` (duration-predictor), `synthesizer_std_xnnpack_fp32.pte` (synthesizer), `tags.json` (phonemizer-tagger), `lexicon.json` (phonemizer-lexicon), `phonemizer_en_us.pte` (phonemizer-model), `af_heart.bin` (voice-af_heart) | 347.8 MB | XNNPACK, fp32 | `react-native-executorch-kokoro` @ v0.10.0 | Apache-2.0 (Kokoro); phonemizer assets per RNE repo | yes | yes |
| `yolo26n-640-rne-xnnpack-int8` | `yolo26n_640_xnnpack_int8.pte` (model, 3170240 B, sha256 `ff30f8dc…caedd`) | 3.2 MB | XNNPACK, int8 | `react-native-executorch-yolo26` @ v0.11.0 (`n/xnnpack/`) | AGPL-3.0 (HF card `license: agpl-3.0`); runtime download only | yes | yes |
| `rfdetr-nano-rne-xnnpack-int8` | `rfdetr_nano_xnnpack_int8.pte` (model, 39082384 B, `4ed3ac05…7b411b`) | 39.1 MB | XNNPACK, int8 | `react-native-executorch-rfdetr-nano-detector` @ v0.11.0 | Apache-2.0 | yes | yes |
| `blazeface-rne-xnnpack-fp32` | `blazeface_xnnpack_fp32.pte` (model, 649752 B, `9e8e529d…76259`) | 0.65 MB | XNNPACK, fp32 | `react-native-executorch-blazeface` @ v0.10.0 | Apache-2.0 | yes | yes |
| `facemesh-rne-xnnpack-fp32` | `facemesh_xnnpack_fp32.pte` (model, 2461956 B, `a552d87a…829c7`) | 2.5 MB | XNNPACK, fp32 | `react-native-executorch-facemesh` @ v0.11.0 (absent at v0.10.0) | Apache-2.0 | yes | yes |
| `selfie-segmentation-rne-xnnpack-fp32` | `selfie_segmentation_xnnpack_fp32.pte` (model, 497924 B, `176aba6a…cebf9`) | 0.50 MB | XNNPACK, fp32 | `react-native-executorch-selfie-segmentation` @ v0.10.0 | Apache-2.0 | yes | yes |
| `pp-ocrv6-small-rne-xnnpack-int8` | `pp_ocrv6_xnnpack_int8.pte` (model, 23890904 B, `726d4148…2ea913`), `charset.json` (charset, 131078 B, `d8a5fa55…2ea5bf`) | 24.0 MB | XNNPACK, int8 detector + fp32 recogniser | `react-native-executorch-pp-ocrv6` @ v0.10.0 | Apache-2.0 | yes | yes |

RNE constants the entries correspond to (from the manifest `source` field): `models.llm.QWEN3_1_7B.XNNPACK_8DA4W`, `models.speechToText.WHISPER.EN.BASE.XNNPACK_FP32` / `.XNNPACK_INT8` (the fp32 variant is marked deprecated in 0.11.0 in favour of `XNNPACK_INT8`; name corrected 2026-11-27, was `WHISPER_BASE_EN`), `models.textEmbeddings.ALL_MINILM_L6_V2.XNNPACK_INT8`, `models.textToSpeech.KOKORO.EN_US.XNNPACK_FP32`, `models.llm.GEMMA4_OMNI_E2B.XNNPACK_8DA4W`, and for A10 `models.objectDetection.YOLO26.NANO.SIZE_640.XNNPACK_INT8`, `models.objectDetection.RFDETR_NANO.XNNPACK_INT8`, `models.keypointDetection.BLAZEFACE.XNNPACK_FP32`, `models.keypointDetection.FACEMESH.XNNPACK_FP32`, `models.semanticSegmentation.SELFIE_SEGMENTATION.XNNPACK_FP32`, `models.ocr.PADDLE.PPOCRV6_SMALL.XNNPACK`. The adapters do not use these constants for files; they pass local paths (see below). Exceptions: the VLM adapter takes `modalities` and `preprocessorConfig` from the Gemma constant, and every vision adapter takes `modelOpts` (labels, resize mode, normalisation, default thresholds) from its constant, because none of that is stored in the model files. Export choice for the detectors: RNE 0.11.0 marks `XNNPACK_FP32` of YOLO26 and RF-DETR as deprecated ("Use `XNNPACK_INT8`. Removed in v1.0.0"), and the int8 files exist only under tag v0.11.0 (YOLO26n 640 int8 at v0.10.0 → 404), so both use the int8 export (YOLO26n fp32 = 9.9 MB, RF-DETR fp32 = 111.6 MB at v0.10.0, not downloaded). OCR uses the registry's `XNNPACK` (int8 detector) for the same reason. EfficientNetV2-S (`models.classification`) is not added: licence question Q3. A Core ML Kokoro variant exists for iOS (manifest note: fp32, ~13 s first compile) and is not in the manifest yet.

Model delivery: files are downloaded on the host into `bench/data/models/files/` (gitignored) and copied into the app sandbox at `<Documents>/bench/models/<manifest id>/` (iOS simulator: copy into the app data container; Android: `adb push` + `run-as cp`). The harness downloader skips a file whose size matches the manifest, so no on-device download happens; the sha256 check runs only after a download, not for pre-seeded files.

## API used per family

All adapters live in `bench/apps/rn/src/adapters/rne/` and are registered in `bench/apps/rn/src/adapters/index.ts` for variant `main`. Every RNE factory accepted plain absolute file paths (no `file://` prefix, no `ResourceFetcher`); `loadModel(modelPath)` in `src/core/model.ts` documents `modelPath` as "the absolute local path to the `.pte` model file".

| Adapter (file) | Public RNE API | Load arguments | What the adapter records |
|---|---|---|---|
| `llm` (`llm.ts`) | `createLLMChatSession(paths, { generationConfig })`, `session.sendMessage(prompt, onToken, genConfig)`, `session.dispose()` | `{ modelPath, tokenizerPath, tokenizerConfigPath }`; generation `temperature 0, topK 1, enableThinking false`, `maxNewTokens` per input (default 256) | text and `finishReason`; from `result.stats[0]`: `prefill.durationMs` (prefillMs), `durationMs` (decodeMs), their sum (engineMs), `prefill.numTokens` / `numTokens` (tokens, `source: library`); TTFT from the first `onToken` |
| `stt` (`stt.ts`) | `createWhisperSpeechToText(config)`, `stt.transcribe(samples, { language: 'en' }, onToken)` | `{ modelPath, tokenizerPath, supportedLanguages: ['en'], vadModel: { modelPath, defaultOptions } }`; VAD `speechThreshold 0.6, minSpeechDurationMs 250, minSilenceDurationMs 100, speechPadMs 30, mergeGapMs 0` | transcript, audio duration, RTF = wall time / audio length; input must be a 16 kHz WAV (no resampling) |
| `stt-live` (`stt.ts`) | same factory; `stt.stream({ language })` (async generator of `{ committed, nonCommitted }`), `stt.streamInsert(chunk)`, `stt.streamStop()` | same config | WAV fed as a simulated microphone in real time (default 100 ms chunks via `setInterval`); all partials with timestamps, first non-empty partial (ttftMs), tail latency from end of feed to final result, RTF on total wall time |
| `tts` (`tts.ts`) | `createKokoroTextToSpeech({ name, modelPaths: { durationPredictor, synthesizer }, phonemizer: { lang: 'en-us', taggerSource, lexiconSource, neuralModelSource }, voices })`, `tts.synthesize(text, { voice, speed })` (async generator of chunks with `audio`, `sampleRate`, `chunkIndex`, `words`) | voices map built from manifest roles `voice-*` | time to first chunk (firstAudioMs), chunk count, audio duration, RTF; chunks concatenated into a PCM16 WAV under `<Documents>/bench/results/tts-audio/` |
| `tools` (`tools.ts`) | `createLLMChatSession(paths, { generationConfig, toolOpts: { tools, parseToolCalls, maxToolTurns: 3 } })`, `session.sendMessage(prompt, onToken, genConfig)`; types `llm.ToolDefinition`, `llm.ToolCall`, `llm.ToolParserResult` | as `llm`, same Qwen3 files; one tool `get_weather(city, unit: celsius\|fahrenheit)` whose `execute` returns a fixed fake result (`{"temperature": 18, "unit": "celsius", "condition": "cloudy"}`) | the session runs `execute()` itself and appends `role: 'tool'` messages; the adapter records every executed call (name, arguments, result), the raw text of every generation step (as passed to the parser), parse errors, final assistant text, `finishReason`, `toolTurns` (= `result.stats.length`). Timing/tokens are **summed over all steps** of `result.stats` (prefill+decode = engineMs) and also stored per step in `params.perStep`. The final prefill that closes the turn (assistant + tool messages committed into the KV cache) has no stats entry, so it is inside e2eMs but not engineMs |
| `structured` (`structured.ts`) | `createLLMChatSession(paths, { generationConfig })`, `sendMessage`; no RNE structured-output API in the new 0.11.0 API | as `llm`; `maxNewTokens` 128 for the smoke | method (stored in `params.method`): schema in the user prompt with the wording of RNE's legacy `DEFAULT_STRUCTURED_OUTPUT_PROMPT`, greedy decoding, then strip think blocks / code fences → `JSON.parse` → cut first `{`..last `}` → `jsonrepair` → validate with `jsonschema` (`jsonrepair` and `jsonschema` are RNE dependencies, the same pair the legacy `fixAndValidateStructuredOutput` uses; imported directly, not via `react-native-executorch/legacy`). Output: raw text, parsed JSON, `parse: direct\|extracted\|repaired\|failed`, `valid`, validation errors |
| `vlm` (`vlm.ts`) | `createLLMChatSession({ modelPath, tokenizerPath, tokenizerConfigPath, modalities, preprocessorConfig }, { generationConfig })`, `session.sendMessage([{ kind: 'image', image }, prompt], onToken, genConfig)`, `session.dispose()`; types `LLMModel`, `cv.ImageBuffer` | local paths; `modalities: ['image','audio']` and `preprocessorConfig` (vision sentinels `<\|image>` / `<image\|>`, target shape [1,3,448,640], letterbox, linear, alpha 1 / beta 0) copied from `models.llm.GEMMA4_OMNI_E2B.XNNPACK_8DA4W`; generation as `llm`, `maxNewTokens` default 64 (smoke 16) | `image` is a `cv.ImageBuffer` = raw `{ data: Uint8Array, width, height, format: 'rgb', layout: 'hwc' }`. RNE 0.11.0 has **no image file decoder** (no path / URI input anywhere in `src/`), so the app decodes JPEG itself with `jpeg-js` 0.4.4 (`src/image/jpeg.ts`); RNE then letterboxes/normalizes natively and splices the vision embeddings at the sentinel. Plan inputs are decoded in `decodeInput` (untimed); smoke inputs skip `decodeInput`, so the smoke run decodes inside `run()` and records `params.imageDecodeMsInRun`. Records text, `finishReason`, source `imageW`/`imageH`, stats as `llm` (prefill tokens include the image tokens) |
| `embed` (`embed.ts`) | `createTextEmbedder({ modelPath, tokenizerPath })`, `embedder.embed(text)` → `Float32Array` | – | dim, per-text ms, cosine of the first two texts; no batch API, so a batch of N is N sequential calls (`params.apiBatching: false`) |
| `vision-yolo`, `vision-rfdetr-nano` (`detect.ts`) | `createObjectDetector({ modelPath, modelOpts })`, `detector.detectObjects(image)` → `{ box: {xmin,ymin,xmax,ymax}, label, confidence }[]` (pixels of the input) | `modelOpts` from the registry constant (YOLO26: letterbox, /255, conf 0.25, IoU 0.7; RF-DETR: stretch, ImageNet norm, conf 0.5, IoU 0.55) | detections mapped to `@bench/vision-pre-post` `Detection {label, score, box}` (box normalised 0..1), count, person count |
| `vision-blazeface`, `vision-facemesh` (`face.ts`) | `createKeypointDetector({ modelPath, modelOpts })`, `detector.detectKeypoints(image)` → `{ box, confidence, landmarks: Record<name, {x, y, confidence, depth?}> }[]` | `modelOpts` from the constant (BlazeFace: letterbox, [-1,1], conf 0.75, weighted NMS IoU 0.3, 6 named landmarks; Face Mesh: letterbox, conf 0.5, 468 indexed landmarks with depth) | `FaceDetection {score, box, landmarks[{name,x,y,z?,score}]}`, coords normalised to the ROI crop; smoke ROI recorded in `params.roi` |
| `vision-selfie-seg` (`segment.ts`) | `createSemanticSegmenter({ modelPath, modelOpts })`, `segmenter.segment(image, colormap)` → `{ buffer: RGBA ImageBuffer at input size, colormap? }` | `modelOpts` from the constant (stretch, /255, lanczos upsampling, labels background/person) | `SegmentationSummary` (per-label pixel fractions), plus `params.maskStats` (grey min/max/16-bin histogram) and `params.personFractionRneMaskAt128`; the mask itself is not stored |
| `vision-ocr` (`ocr.ts`) | `createPaddleOcr({ modelPath, charsetPath, modelOpts })`, `ocr.recognizeCharacters(image)` → `{ text, confidence, quad }[]` | charset JSON is a second manifest file (role `charset`), read by RNE with blob-util; conf 0.5 | `OcrResult {lines[{text, score, box (quad hull)}], text}` |
| vision base (`vision.ts`) | `profiler.reset()` / `profiler.get()` (root export `profiler`) | – | `engineMs` = sum of `totalMs` over every model and method executed during `run()` (`params.executeCalls` = call count; OCR = 3: `detect` + 2× `recognize`); JPEG decode + ROI crop in `beforeRun`/`decodeInput` (untimed, `params.imageDecodeMs`) |
| all (`common.ts`) | `getRegisteredBackends()` | – | `backend.kind` from the manifest `backend` field, `evidence: 'config'`, `detail` lists the linked backends and flags a requested backend that is not linked |

Memory (A3): local Expo module `bench/apps/rn/modules/bench-memory/` (`BenchMemoryModule.swift`, `BenchMemoryModule.kt`), exposed as `getMemoryInfo()`. Primary metric: iOS `task_vm_info.phys_footprint`, Android `Debug.MemoryInfo.totalPss`; secondary: iOS `resident_size`, Android `totalPrivateDirty`. Wrapped as the harness `MemoryProbe` in `bench/apps/rn/src/memory.ts`. Harness hook: optional `beforeRun?(): Promise<void>` on `BenchAdapter` (`bench/packages/harness-ts/src/types.ts`), called by the runner before every `run()` and not timed.

## Smoke evidence (simulator / emulator only, not measurements)

These are single smoke runs (`mode: smoke`, r0) on the iOS simulator (iPhone 17, iOS 27.0) and the Android emulator (Pixel 9 Pro XL, `sdk_gphone64_arm64`, Android 16). They show that each path works and that the JSON fields are filled; per the plan (`../PLAN.md` section 1), simulator/emulator numbers are not results and must not be compared. Files: `bench/results/smoke/ios-simulator/smoke-2026-11-05-20-*` and `bench/results/smoke/android-emulator/smoke-2026-11-05-20-*`; A6: `smoke-2026-11-06-10-46-11__…vlm…` (iOS) and `smoke-2026-11-06-10-57-30__…vlm…` (Android, emulator at 8 GB RAM: "Ice Hockey", load 6149 ms, e2e 6469 ms, prefill 4045 ms, 304 tokens in). A5: `smoke-2026-11-06-10-26-45__…tools…`, `smoke-2026-11-06-10-28-52__…structured…` (iOS) and `smoke-2026-11-06-10-29-09__…tools…`, `smoke-2026-11-06-10-29-25__…structured…` (Android), all validated with `packages/schema/validate.js`. A10: `smoke-2026-11-06-12-15-vision__react-native-executorch_vision-{yolo,rfdetr-nano,blazeface,facemesh,selfie-seg,ocr}__…__r0.json` in both directories, run as one headless run plan (`<Documents>/bench/runplan.json`, planId `smoke-2026-11-06-12-15-vision`).

| Adapter | Sanity output | iOS sim: loadWarmMs / e2eMs | Android emu: loadWarmMs / e2eMs | Other fields filled |
|---|---|---|---|---|
| llm | "Paris." (`finishReason: stop`), tokens in 19 / out 2 | 2554 / 225 | 5101 / 541 | ttftMs, prefillMs, decodeMs, engineMs |
| stt (fp32) | 9.63 s LibriSpeech clip transcribed, contains the check word | 532 / 1102 (RTF 0.11) | 210 / 3335 (RTF 0.34) | ttftMs |
| stt-live (fp32, 100 ms chunks) | same transcript; 10 partials (iOS), 7 (Android) | 125 / 11831 | 195 / 14566 | firstPartialMs, tailLatencyMs |
| tts (af_heart) | 3413 ms of 24 kHz audio, 1 chunk, 13 words | 2131 / 739 (RTF 0.21) | 2733 / 1827 (RTF 0.53) | firstAudioMs |
| embed | dim 384, cosine 0.621 for the paraphrase pair on both | 51 / 15 | 43 / 13 | perTextMs |
| tools | one call `get_weather({"city": "Paris", "unit": "celsius"})`, then "The weather in Paris is currently 18°C, with cloudy conditions." (iOS) / "The current weather in Paris is 18°C, …" (Android); 2 generation steps, tokens in 267 / out 41 (201+66 / 26+15) on both, `parseErrors: []` | 2825 / 1518 (engineMs 1287) | 6199 / 4447 (engineMs 3719) | ttftMs, prefillMs, decodeMs, engineMs (summed), `params.perStep` |
| vlm (Gemma 4 E2B) | "Ice Hockey" (`finishReason: stop`), image 1024×685, tokens in 304 / out 2; JPEG decode in run 746 ms (JS) | 4010 / 4309 (ttftMs 4000, prefillMs 2557, decodeMs 174, engineMs 2731) | not run: killed at load (finding 16) | ttftMs, prefillMs, decodeMs, engineMs, `params.imageDecodeMsInRun` |
| structured | raw `{"name": "Anna", "age": 34, "city": "Kraków"}`, `parse: direct`, `valid: true`; tokens in 186 / out 21 on both | 2813 / 985 (engineMs 831) | 5313 / 2696 (engineMs 2366) | ttftMs, prefillMs, decodeMs, engineMs |
| vision-yolo (A10) | 3 × person (0.91, 0.91, 0.87), boxes match the three players; identical outputs on both targets | 9.7 / 38.6 (engineMs 32.1) | 70.1 / 513.3 (engineMs 435.6) | engineMs (RNE profiler) |
| vision-rfdetr-nano (A10) | 3 × person (0.94, 0.93, 0.89 iOS; 0.93, 0.93, 0.90 Android), same three boxes as YOLO | 21.6 / 76.8 (engineMs 74.5) | 233.4 / 1315.2 (engineMs 1290.0) | engineMs |
| vision-blazeface (A10) | 1 face, score 0.906, 6 landmarks, on a 300×300 crop around player #9 | 4.3 / 12.5 (engineMs 9.9) | 28.8 / 160.0 (engineMs 108.5) | engineMs, `params.roi` |
| vision-facemesh (A10) | 1 face, score 1.0, 468 landmarks with depth, on a 120×120 face crop | 7.7 / 11.0 (engineMs 3.0) | 28.1 / 112.6 (engineMs 15.8) | engineMs, `params.roi` |
| vision-selfie-seg (A10) | person 32.0 % of pixels (threshold 159, finding 21); RNE mask at face value (≥128) = 98.8 % | 4.9 / 63.4 (engineMs 5.0) | 21.1 / 548.7 (engineMs 28.8) | engineMs, `params.maskStats` |
| vision-ocr (A10) | 2 lines: "15" (0.92, jersey number of the left player), "TON" (0.81, glove brand "EASTON", partly hidden); "Reebok" on the stick, "9", "28" not read | 64.9 / 192.0 (engineMs 147.1, 3 execute calls) | 314.4 / 2435.7 (engineMs 1859.6) | engineMs |

`backend` in all ten A3–A9 JSONs and in the twelve A10 JSONs: `kind: xnnpack`, `evidence: config`, detail `linked backends: [MPSBackend, XnnpackBackend, CoreMLBackend]` (iOS) or `[XnnpackBackend, VulkanBackend]` (Android).

Memory bridge evidence: `memory-baseline-ios.json` (`phys_footprint`, 167.6 MB baseline) and `memory-baseline-android.json` (`pss`, 258.9 MB baseline). The smoke JSONs above have no `memory` block; the only runs with one are `bench/results/smoke/ios-simulator/measure-smoke-llm-1/` (LLM, 4 repeats: baseline 158.5 MB, loaded 2229.0 MB, peak 2283.1–2292.5 MB, 183.8 MB after dispose, `phys_footprint`). These are the runs that exposed the `resetOnTurn` issue below.


### Smoke evidence on the phones (release builds, single runs, not measurements)

iPhone 17 (iPhone18,3, iOS 26.5.2, Release, no entitlements) and Galaxy S23 (SM-S911B, Android 16, `assembleRelease`), one headless plan each (`smoke-2026-11-06-iphone17-all`; `smoke-2026-11-06-s23-b1` for llm/tools/structured/stt/stt-live/tts/embed and `smoke-2026-11-06-s23-b2` for vision + vlm, because the S23 had only 4.6 GB free). All 28 JSONs validate. Sanity outputs are identical to the simulator/emulator ones ("Paris.", `get_weather` Paris/celsius → 18°C, Anna/34/Kraków, correct transcript, 3413 ms of audio, cos 0.621, 3 persons, 1 face, 468 landmarks, 32.0 % person, "15"/"TON", "Ice Hockey").

| Adapter | iPhone 17: loadWarmMs / e2eMs (other) | Galaxy S23: loadWarmMs / e2eMs (other) |
|---|---|---|
| llm | 2492 / 309 (prefill 176, decode 41) | 6835 / 485 (prefill 282, decode 60) |
| tools | 1132 / 2250 (engine 1897) | 6600 / 6072 (engine 5072) |
| structured | 1117 / 1323 (engine 1146) | 8960 / 2785 (engine 2453) |
| stt | 370 / 1847 (RTF 0.19) | 1859 / 4125 (RTF 0.42) |
| stt-live | 97 / 11591 (10 partials, first 1781) | 225 / 25650 (6 partials, first 2741) |
| tts | 680 / 1198 (RTF 0.34, first audio 1168) | 6821 / 5649 (RTF 1.63, first audio 5559) |
| embed | 44 / 11 | 243 / 36 |
| vision-yolo | 16 / 40 (engine 33.5) | 43 / 104 (engine 57) |
| vision-rfdetr-nano | 63 / 104 (engine 102.7) | 162 / 317 (engine 310) |
| vision-blazeface | 4 / 10 (engine 8.5) | 7 / 32 (engine 27) |
| vision-facemesh | 7 / 7 (engine 2.9) | 13 / 27 (engine 16) |
| vision-selfie-seg | 4 / 46 (engine 5.6) | 7 / 166 (engine 12) |
| vision-ocr | 54 / 206 (engine 189.5) | 210 / 549 (engine 462) |
| vlm (Gemma 4 E2B) | 4737 / 5455 (ttft 5098, prefill 3613, decode 204; phys_footprint loaded 2445 MB, peak 2640 MB) | 12011 / 11246 (ttft 10.6 s, prefill 7235, decode 410; PSS peak 2.93 GB from `dumpsys`, the in-app probe is broken, finding 29) |

Memory on the phones: iOS baseline with no model 21.7 MB (`phys_footprint`, `memory-baseline-ios.json`), Qwen3 peak ≈2.2 GB, Kokoro peak 1.2 GB; Android baseline 71.3 MB PSS but all later samples are stale (finding 29).

## Findings and blockers

| # | Finding | Evidence | Workaround / consequence |
|---|---|---|---|
| 1 | `resetOnTurn` in `createLLMChatSession` does not give a fresh single-turn context: prefill tokens grow 19 → 45 → 71 → 97 over 4 repeats of the same prompt (the history is re-prefilled each turn); without it the KV cache grows | `measure-smoke-llm-1__…__r0..r3.json` (`tokens.in`) | LLM adapter recreates the session in `beforeRun()` (untimed) after any used run; harness got the optional `beforeRun` hook + a runner test. The smoke and measure JSONs above predate this change (their `input.params` still show `resetOnTurn: true`); the fixed adapter records `freshSessionPerRun: true` and has not produced a saved JSON yet |
| 2 | `LLMGenerationConfig` is not a root-level named export in 0.11.0; it is defined in `src/extensions/llm/llmRunner.ts` and reachable only through the namespace export `llm` (`src/index.ts`: `export * as llm from './extensions/llm'`) | `src/index.ts`, `src/extensions/llm/index.ts` | adapter derives it: `NonNullable<Parameters<LLMChatSession['sendMessage']>[2]>`; `llm.LLMGenerationConfig` would also work (not tried) |
| 3 | No built-in grammar / JSON-schema decoding in RNE `src/`. There is a low-level hook: `SamplingConfig.constraints` (`src/extensions/llm/sampler.ts`), a per-token callback returning `allowedTokens` / `bannedTokens` masks, documented as the place for "JSON schemas, grammars, choice whitelists"; `LLMGenerationConfig` extends `SamplingConfig`, so it can be passed to `sendMessage` | `src/extensions/llm/sampler.ts`, `llmRunner.ts` | for A5: either `llm.toolCalling` / `toolOpts` plus prompt + JSON repair (`jsonrepair` is an RNE dependency), or our own token-mask grammar on top of `constraints`. The session-2 note "no constrained decoding" was too strong |
| 4 | Backend is chosen at export time: each `.pte` is delegated to XNNPACK, Core ML, MLX or Vulkan when exported; there is no runtime backend switch | `common.ts`, manifest | `backend.evidence` is `config`; switching backend = different manifest entry / file |
| 5 | Linked backends per binary (`getRegisteredBackends()`): iOS simulator `[MPSBackend, XnnpackBackend, CoreMLBackend]`, Android emulator `[XnnpackBackend, VulkanBackend]` | `backend.detail` in every smoke JSON | MLX is enabled in the build config but does not appear in the iOS simulator list (not investigated) |
| 6 | Native build contents are configured in the app `package.json` key `"react-native-executorch": { backends, libs, features }`; postinstall (`scripts/download-libs.js`) resolves it and writes `node_modules/react-native-executorch/rne-build-config.json`. Without the key every backend and lib is on | our `rne-build-config.json`: `enableOpencv, enablePhonemis, enableXnnpack, enableCoreml, enableMlx, enableVulkan` all `true` | we do not set the key (defaults). Trimming backends/libs is a lever for binary-size measurements later |
| 7 | Kokoro phonemizer (`taggerSource`, `lexiconSource`, `neuralModelSource`) accepts local paths, like all other model sources | tts smoke pass with pre-seeded files | no network needed at load time |

### Findings (A5)

| # | Finding | Evidence | Workaround / consequence |
|---|---|---|---|
| 8 | Tool calling in the new API is a loop inside `createLLMChatSession` (`toolOpts`): tools are passed to the Jinja chat template, the session calls `parseToolCalls(text)` on every generation step, runs `execute(args)` itself, appends `role: 'tool'` messages and generates again, up to `maxToolTurns` (default 5). `result.stats` has one entry per step | `src/extensions/llm/tasks/llmChatSession.ts` (lines ~300–375) | adapter sums stats over steps; a step with no parsed calls ends the turn with `finishReason: 'stop'` |
| 9 | **No tool-call parser in the library** in 0.11.0 (corrected 2026-12-01: the repository's example app `apps/nlp/constants/llm.ts` has parsers for several model families, `parseQwenToolCalls` and `QWEN_TOOL_STOP_REGEX` among them, as code to copy; the first check grepped only the package): `src/extensions/llm/utils/toolCalling.ts` exports only types (`ToolDefinition`, `ToolCall`, `ToolParserResult`, `ToolParser`). The legacy `parseToolCall` (`legacy/src/utils/llm.ts`) expects a bare JSON array `[...]` with `name`/`arguments`, which is not Qwen3's format. The app must write the parser | grep of `src/` and `legacy/src/` | `parseQwenToolCalls` in `tools.ts`: `<tool_call>…</tool_call>` blocks (unterminated last block accepted), `JSON.parse` then `jsonrepair`, `arguments` (or `parameters`) as object or JSON string |
| 10 | The Qwen3 `tokenizer_config.json` chat template supports tools: it renders a `# Tools` system block with `<tools>` JSON signatures and asks for `<tool_call>\n{"name": <function-name>, "arguments": <args-json-object>}\n</tool_call>`; assistant `tool_calls` are re-rendered with `tojson`, tool results as `<tool_response>` inside a user turn. RNE's preprocessor passes `tools` (type + function, without `execute`) to the template. Qwen3 1.7B emitted exactly that format on the first step | `bench/data/models/files/qwen3-1.7b-rne-xnnpack/tokenizer_config.json`; `rawSteps[0]` in the tools smoke JSONs | none needed |
| 11 | With `enableThinking: false` the template appends an empty `<think>\n\n</think>` to the generation prompt; in all four A5 smoke runs the generated text contained no think block (both tool steps and the JSON answer). The adapters still strip `<think>…</think>` defensively | `rawSteps`, `output.raw` | – |
| 12 | Structured output: no grammar / JSON-schema engine (finding 3); prompt + extraction + `jsonrepair` + `jsonschema` gave a directly parseable, schema-valid object on both platforms (`parse: direct`). The per-token `SamplingConfig.constraints` hook stays a future option (not built) | structured smoke JSONs | parse status is recorded per run so repair / failure rates can be counted in measure runs |
| 13 | No crashes or native errors in either A5 adapter; no native rebuild needed (JS only, Metro restart for the new files) | smoke runs | – |

### Findings (A6)

| # | Finding | Evidence | Workaround / consequence |
|---|---|---|---|
| 14 | A multimodal message is `ChatMessageContent = string \| (string \| ChatMediaInput)[]` with `ChatMediaInput = { kind: 'image', image: ImageBuffer } \| { kind: 'audio', audio: Float32Array }`; strings and media are concatenated in order, each media item rendered as `start + sentinel + end` | `src/extensions/llm/utils/chatPreprocessor.ts` | adapter sends `[{ kind: 'image', image }, prompt]` |
| 15 | No image decoding in RNE 0.11.0: every vision API (CV tasks and the chat session) takes `cv.ImageBuffer` pixels; there is no file/URI loader in `src/`. `modalities` / `preprocessorConfig` are not in the `.pte` either and must be passed (or copied from the `models` registry) | `src/extensions/cv/image.ts`, `src/models.ts` | added `jpeg-js` 0.4.4 (pure JS) + `src/image/jpeg.ts`; JS decode of the 1024×685 smoke JPEG took 746 ms on the simulator, so it is kept out of the timed region for plan inputs. Every app integrating RNE vision must bring its own decoder (camera frame, `expo-image-manipulator`, Skia, …) |
| 16 | Gemma 4 E2B multimodal (3.62 GB `.pte`) does not load on the 3 GB Android emulator: the low-memory killer kills the app ~11 s into `createLLMChatSession` (`dumpsys activity exit-info`: `reason=3 (LOW_MEMORY)`, rss 0.99 GB); no JS error, no result JSON | `adb shell dumpsys activity exit-info com.swmansion.bench.main` | resolved by raising the AVD RAM to 8 GB (smoke pass 2026-11-06, load 6.1 s); not a library bug. Confirmed on the Galaxy S23 (7.2 GB RAM): loads and answers in a release build, PSS peak 2.93 GB, but the low-memory killer closed ~28 background apps during the load (finding 28) |
| 17 | iOS: a `.pte` > 2 GB needs `com.apple.developer.kernel.extended-virtual-addressing`; `increased-memory-limit` added as well. Set via `ios.entitlements` in `app.config.ts` → `prebuild:main` + native rebuild. On the simulator it loaded in 4.0 s (the first, failed attempt 11.0 s, cold file cache) | `ios/Benchmain/Benchmain.entitlements` | on the iPhone 17 (iOS 26.5.2) the 3.62 GB pte loaded and answered **without either entitlement** (phys_footprint peak 2640 MB, 16-token smoke); a build with the entitlements could not be signed with the available free teams (finding 27), so the entitlement path itself is untested on hardware |
| 18 | Harness bug (ours, not RNE): `base64ToBytes` in `src/audio/wav.ts` subtracted the `=` padding after already stripping it, dropping the last 1–2 bytes of every file. Harmless for WAV, but jpeg-js failed with `marker was not found` (missing EOI) | first iOS VLM smoke (not kept) | fixed; earlier WAV results lost at most one trailing sample |

### Findings (A10 vision)

| # | Finding | Evidence | Workaround / consequence |
|---|---|---|---|
| 19 | All CV tasks take `cv.ImageBuffer` (uint8 HWC, `rgb`/`rgba`/`bgr`/`bgra`/`gray`); the same jpeg-js path as A6 works unchanged. Pre-processing (resize/letterbox/normalise) runs in native OpenCV ops; box decoding and scaling run in JS inside a worklet; NMS is native (`rnexecutorchJsi.cv.nms`, `standard` for detectors, `weighted` for keypoints); PaddleOCR does DB box extraction, quad crop, CTC decode and reading order inside RNE. The async APIs (`detectObjects`, …) dispatch to RNE's default worklet runtime (`wrapAsync`), synchronous `…Worklet` variants exist for frame processors | `src/extensions/cv/tasks/*.ts`, `src/extensions/cv/ops/box.ts`, `src/core/runtime.ts` | adapters only map outputs into `@bench/vision-pre-post` types; no decoder or NMS of ours runs for RNE |
| 20 | RNE exposes engine time: `profiler.get()` returns per model path and method the accumulated `count` / `totalMs` of ExecuTorch `execute` calls since `profiler.reset()` (process-global). RNE also logs `Execution of method 'forward' took N ms` to the console | `src/core/profiler.ts`, Metro log | vision adapters record it as `engineMs`; e2eMs − engineMs = pre/post-processing + worklet hop (e.g. selfie seg on iOS: 63 ms e2e vs 5 ms engine, the rest is the mask resize to 1024×685 + JS pixel count) |
| 21 | **Selfie segmentation mask is double-sigmoided.** The XNNPACK export has one output channel, so RNE takes its sigmoid path (`sigmoid → ×255 → GRAY2RGBA`), but the export already ends in a sigmoid: grey values span only 116–199 (lanczos overshoot around sigmoid(0)=0.5→128 and sigmoid(1)=0.73→186), bimodal at ~128 (65 %) and ~186 (30 %). Taken at face value (≥128) 98.8 % of the image is "person" | `params.maskStats.hist16` in the A10 selfie-seg JSONs | adapter thresholds at sigmoid(0.5)·255 = 159 ⇒ 32.0 % person (plausible for three players); RNE's ≥128 fraction kept in `params.personFractionRneMaskAt128`. Upstream bug candidate (any app overlaying RNE's selfie mask gets a ~0.5–0.73 alpha everywhere) |
| 22 | Face Mesh does not search an image: it regresses one mesh from a crop of one face (RNE docs: "feed it the crop of a detector such as BLAZEFACE"); BlazeFace is the short-range (selfie-distance) model. Faces in the smoke image are ~60–70 px of 1024 | `models.ts` comments | harness crops outside the timer (`cropImage` in `@bench/vision-pre-post`): BlazeFace gets a 300×300 upper-body crop of player #9 (`roi [0.368,0.295,0.661,0.733]`), Face Mesh a 120×120 face crop (`[0.456,0.431,0.573,0.606]`); full-frame BlazeFace was not tried. A BlazeFace → crop → Face Mesh pipeline adapter is a later option |
| 23 | Export availability per tag: YOLO26n 640 XNNPACK int8 and RF-DETR Nano int8 exist only at `v0.11.0`; their fp32 files only at `v0.10.0` and are deprecated in 0.11.0. Face Mesh exists only at `v0.11.0`. BlazeFace, selfie segmentation and PP-OCRv6 (+ `charset.json`) are at `v0.10.0` | HTTP HEAD on HF (200 / 404) | manifest pins per-file URLs with the tag that has the file |
| 24 | adapterId pattern in `result.schema.json` is `^…/[a-z-]+$`: no digits in the last segment, so `vision-yolo26n` is invalid; the YOLO adapter is `react-native-executorch/vision-yolo` | schema | ids: `vision-yolo`, `vision-rfdetr-nano`, `vision-blazeface`, `vision-facemesh`, `vision-selfie-seg`, `vision-ocr` |
| 25 | No native rebuild for A10: JS only (Metro restart with `--clear` for the new files); `@bench/vision-pre-post` linked as an npm workspace like `@bench/harness-ts` | – | – |

Failure modes not seen yet but handled: unparseable `<tool_call>` body (recorded in `output.parseErrors`, turn ends as plain text), unknown tool name (RNE itself returns an error string as the tool message), runaway tool loops (`maxToolTurns: 3` → `finishReason: maxToolTurns`), JSON wrapped in prose or code fences (`parse: extracted` / `repaired`).

### Findings (phones)

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 26 | Harness bug (ours, Expo-related, not RNE): in an Android **release** build, image smoke inputs are packed as drawable resources and `expo-asset` 58.0.20 marks them downloaded with `localUri` = the bare resource name (no scheme), which is not a file; all six vision adapters (and the VLM) failed with ENOENT on `__data_smoke_persontext09633b5033c39b07`. The WAV input was not affected | first S23 batch, `/tmp/s23/b1-vision-failed/` | fixed in `apps/rn/src/smokeAssets.ts`: when `localUri` has no scheme, reset `downloaded`/`localUri` and let `downloadAsync()` copy the resource to the cache dir; iOS path unchanged |
| 27 | iOS signing: the two Apple Development certificates in the keychain belong to free **Personal Teams** (APPLE_TEAM_1, APPLE_TEAM_2); there is no paid Software Mansion team signed in. Personal teams cannot sign `com.apple.developer.kernel.extended-virtual-addressing` (`Cannot create a iOS App Development provisioning profile … do not support the Extended Virtual Addressing capability`); a profile with only `increased-memory-limit` was generated but the app would not launch (`invalid code signature, inadequate entitlements or its profile has not been explicitly trusted`). Free teams are also limited to 3 installed apps per device | `xcodebuild … -allowProvisioningUpdates` logs `/tmp/ios-iphone-build*.log` | the accepted iPhone build uses an empty entitlements file passed as `CODE_SIGN_ENTITLEMENTS` on the command line; `ios/Benchmain/Benchmain.entitlements` in the repo is unchanged. Gemma loaded anyway (finding 17). Redo with a paid team before memory measurements |
| 28 | Gemma 4 E2B on the Galaxy S23 (7.2 GB RAM, Android 16): load 12.0 s, e2e 11.2 s, prefill 7235 ms, decode 410 ms; app PSS peak ≈2.93 GB (RSS 2.8 GB, swap PSS up to 563 MB), system MemAvailable fell from 2.4 GB to 1.2 GB; `lowmemorykiller` closed ≈28 background apps while loading, the bench app itself survived | `dumpsys meminfo` samples and logcat in `/tmp/s23/` | works on an 8 GB-class phone, but at the cost of every other app; a measurement protocol must note this (and the phone should be idle) |
| 29 | Harness bug (ours): the Android memory probe (`modules/bench-memory/android/…/BenchMemoryModule.kt`) uses `ActivityManager.getProcessMemoryInfo`, which Android 10+ rate-limits to one fresh sample per ≈5 min; every sample in the S23 results equals the baseline (71 MB during Qwen, 75 MB during Gemma vs 2.93 GB real) | S23 result `memory` blocks vs `dumpsys meminfo` | Android `memory` numbers in the smoke JSONs are meaningless; switch to `Debug.getMemoryInfo()` before any measurement (todo) |
| 30 | Harness issues (ours): `phone.os` on the S23 holds the build fingerprint (`samsung/dm1qxeea/…:user/release-keys`) because `Device.osName` returns it there, and `phone.model` on iOS holds the marketing name ("iPhone 17"), not `iPhone18,3` (`packages/harness-ts/src/rn/index.ts`, `phoneInfo`). `loadedMb` of a step can include the previous model when it has not been freed yet (stt: loaded 1716 MB, peak 563 MB), and a run plan is only consumed after it completes, so a crash mid-plan re-runs everything on the next launch (`App.tsx`) | S23 and iPhone JSONs | cosmetic for smoke; fix before measurements (normalise `os`, add model identifier, settle memory after unload or one adapter per plan, consume plan step by step) |
| 31 | Release-only phones: the headless run plan and result pull rely on `run-as`, which Android refuses for a non-debuggable APK. Workaround used on the S23: debug and release are signed with the same `debug.keystore`, so `install -r` between them keeps the app data; seed/pull with the debug APK, run with the release APK. On iOS `xcrun devicectl device copy to/from --domain-type appDataContainer` works directly on a release build | 2026-11-06 | the host driver (C7) needs a sanctioned channel (e.g. `adb push` to external files dir + `am start` extra, or the app's downloader) instead of `run-as` |
| 32 | On the iPhone 17 the linked backend list is `[MPSBackend, XnnpackBackend, CoreMLBackend, MLXBackend]`: MLX is present on the device but absent on the simulator (`[MPSBackend, XnnpackBackend, CoreMLBackend]`). Still only XNNPACK exports were exercised | `backend.detail` in the iPhone JSONs | Core ML / MLX exports can be tried on the phone later |
| 33 | Structured output (schema in the prompt, no constrained decoding): JSON always parses (valid-JSON rate 1.00 on both phones) but 18-19 % of the receipts violate the schema: `payment_method` outside the enum (15 of 33 on the iPhone, e.g. the printed word instead of `cash|card|mobile|unknown`), `currency` outside the enum (2). Contacts 1.00, events 0.94. Field F1 0.89-0.90 is on par with the constrained runtimes | `bench/results/runs/2026-11-17-d3-structured-tools/*/…executorch_structured…receipt…` (`output.validationErrors`) | schema-valid rate 0.81 (iPhone) / 0.82 (S23), below the 0.90 bar; `SamplingConfig.constraints` (finding on constrained decoding) would be the fix on the RNE side, or an enum-repair step in the adapter |
| 34 | **TTS Kokoro on D3 3.4 (2026-11-19, LJ Speech text 100 short + 20 passages, both phones).** Intelligibility WER 1.3 % (short 1.5–1.6 %, passages 1.0 %), UTMOSv2 2.75 — the lowest of the three Kokoro runtimes (sherpa-onnx Kokoro v0.19 3.25, MediaPipe Kokoro INT8 3.65; Piper 3.74, Apple system voice 2.51). The three Kokoro packages are different model releases / voices (RNE fp32 export + espeak phonemizer, voice af_heart) and produce audio of different length for the same text (RNE median 5.20 s, sherpa 5.38 s, MediaPipe 5.94 s), so the MOS compares model+runtime bundles. RTF medians: iPhone 17 0.36 (short) / 0.42 (passage), e2e 1.8 / 9.2 s, peak 911 MB; Galaxy S23 0.88 / **1.02**, e2e 4.3 / 24.5 s, peak 1077 MB — not real time on the S23 CPU. RNE is the only runtime that streams audio: `firstAudioMs` 1.7 s (iPhone) / 4.0 s (S23) for short sentences (= e2e, one chunk) and 1.6 / 4.2 s for passages (first sentence chunk, e2e 9.2 / 24.5 s) | `bench/results/runs/2026-11-19-d3-tts/` (scores.json, report) | report TTS by RTF and first-audio; the S23 CPU path needs a Vulkan/QNN export or a smaller voice model to be usable |
| 35 | **Embeddings on D3 3.5 (2026-11-19, SciFact 5183 docs + 300 claims, batch 32 = 32 calls, both phones).** all-MiniLM-L6-v2 XNNPACK int8: nDCG@10 0.620 [0.572–0.668], recall@10 0.773 — identical to the f16 GGUF in llama.rn (0.618 / 0.773), so the int8 export costs nothing. Speed: 13.3 ms per text on the iPhone 17 (batch of 32 docs 426 ms, load 44 ms, peak 132 MB) and 13.1 ms on the Galaxy S23 (418 ms, load 132 ms, peak 262 MB) — the fastest embedder on the S23 (llama.rn cpu 176 ms, LiteRT-LM OpenCL 102 ms, MediaPipe TextEmbedder 745 ms) and second on the iPhone after llama.rn Metal (3.9 ms) | `bench/results/runs/2026-11-19-d3-embed/` | MiniLM int8 on XNNPACK is the reference point for on-device retrieval cost; a batch API would save the 32 bridge round trips |
| 36 | **VLM on D3 3.6 (2026-11-19, TextVQA val 200, `maxNewTokens` 64, both phones).** Gemma 4 E2B omni `.pte` (XNNPACK 8da4w) answers TextVQA at **43.6 % [37.6–50.0]** on the iPhone 17 and 42.8 % [36.7–49.4] on the Galaxy S23, versus 59.5–62.0 % for the same Gemma 4 E2B as a `.litertlm` bundle in react-native-litert-lm (finding 18 there). The two RNE phones disagree on 50/200 answers (the LiteRT-LM bundle gives identical answers on both phones), and the losses against LiteRT-LM are mostly misread scene text (`Casio` for `Macy's`, `12.04` for `68.4`, `Four` for `2, 3, 4`): RNE letterboxes the image to 640×448 for the Gemma preprocessor while LiteRT-LM keeps up to 1024 px. The S23 also produced a run-on `Vacation<channel|>` (control token leaking into text). Speed (median TTFT / e2e per image, ~307 prompt tokens, 2–3 output tokens): iPhone **6.0 s / 6.6 s** (p90 7.5 s; LiteRT-LM Metal 2.9 s), S23 **11.2 s / 12.1 s** (p90 25.5 s; LiteRT-LM OpenCL 9.0 s). Cold load 3.9 s on the iPhone, 9.8–22 s on the S23 (each of the 7 app restarts loaded again). Peak memory 3.1–3.4 GB on the iPhone (growing slowly from 2.65 to 3.26 GB over 200 images), 2.9–3.0 GB PSS on the S23 (stable across items). **The S23 could not keep the app alive**: lmkd reclaimed the foreground process six times (`min2x watermark is breached`, 1.1–2.3 GB anon RSS + 0.9–1.7 GB swap, 406 lmkd events in 8 min at the worst), with the user's apps (Facebook, Instagram, Threads, Garmin, …) re-spawning after every `am kill-all`; the 200 results come from 7 plans (39 + 44 + 34 + 13 + 0 + 22 + 48), the last after `am force-stop` of those apps. Thermal: iPhone nominal → serious during the plan, S23 severe throughout (gate not enforced) | `bench/results/runs/2026-11-19-d3-vlm/` (`scores.json`, `report/deviations.md`) | on both phones RNE is 2× slower and ~18 pp less accurate than LiteRT-LM on the same model; a 3 GB-resident VLM is at the edge of what a 7 GB Android phone with a normal app load tolerates |
| 37 | **Vision on D3 3.7 (2026-11-20, both phones, one pass per image, 0 errors).** Detection, COCO val 500 (score >= 0.001, top 100 boxes): YOLO26n int8 mAP **0.422** (fp32 ONNX / LiteRT of the same model 0.437), RF-DETR Nano int8 **0.485** (fp32 0.504), identical on both phones. Median e2e per image (JPEG decode outside the timer): YOLO 31 ms iPhone / 68 ms S23, RF-DETR 106 / 311 ms — the fastest detector path on both phones (ORT Core ML 70 / 86 ms, ORT CPU 99 / 224 ms on the iPhone; ORT CPU 164 / 513 ms on the S23). Faces, Open Images 300, whole image: BlazeFace AP50 **0.513**, 9 / 30 ms (Apple Vision 0.541, MediaPipe BlazeFace 0.38–0.42). OCR, PP-OCRv6 small: TextOCR 150 CER (order-insensitive) **0.394**, DocLayNet 150 **0.151** (Apple Vision 0.365 / 0.147, ML Kit 0.455 / 0.199), but 299 ms / 3.1 s per image on the iPhone and 0.8 / **7.8 s** on the S23 (Apple Vision 87 / 584 ms, ML Kit 69 / 315 ms). No classifier measured (EfficientNetV2-S waits for Q3). Peak footprint 0.9–1.9 GB is dominated by the harness's decoded RGB buffers, not the models | `bench/results/runs/2026-11-20-d3-vision/` (`scores.json`, `report/`) | int8 exports cost 1.5–2 pp mAP for a 1.5–3× speed-up over the fp32 runtimes; OCR quality matches the OS engines, document pages are 5–25× slower |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| A1–A2 skeleton (no RNE code yet) | ~1.5 h | – | 2 (pod install, gradle) | 2 (compatibility page, README) | 1 (package.json, src/index.ts of the tarball) | 0 | 0 |
| A3, A4, A7, A8, A9 (ended by usage limit) | not recorded | not recorded | not recorded (at least one rebuild per platform for the native memory module) | not recorded | ≥3 (generation-config type, `src/` search for constrained decoding, `scripts/download-libs.js` build config); recount from the session transcript if available | 1 (`LLMGenerationConfig` as a root named import) | not recorded |
| A6 | ~0.5 h | – | 1 (iOS prebuild + rebuild for the entitlements) | 0 | 5 (`models.ts` Gemma 4 constants, `llmChatSession.ts`, `chatPreprocessor.ts` content shape, `cv/image.ts` `ImageBuffer`, search for an image decoder in `src/`) | 0 | 0 |
| A10 | ~1 h | – | 0 | 0 | 8 (`models.ts` vision constants, `objectDetection.ts`, `keypointDetection.ts`, `semanticSegmentation.ts`, `paddleOcr.ts`, `cv/ops/box.ts` nms, `core/runtime.ts` wrapAsync, `core/profiler.ts`) | 0 | 0 |
| Phone acceptance A1/A3–A10 (two subagents) | ~0.4 h wall (20 + 13 min) | – | 3 Android (release, debug, release after fix), 5 iOS (signing attempts, 2 successful) | 0 | 0 | 0 | 1 (cabling the phones) |
| A5 | ~0.5 h | – | 0 | 0 | 5 (`toolCalling.ts`, `llmChatSession.ts` tool loop, `chatPreprocessor.ts` template inputs, Qwen3 `tokenizer_config.json`, `legacy/src/utils/llm.ts` + `package.json` deps) | 0 | 0 |

Notes for 4.4: the main friction was not RNE API shape but semantics (`resetOnTurn`, finding 1) and the toolchain (Node 22, watchman, dev-client URL; below). All RNE factories worked with local paths on the first try; no native edits were needed for RNE itself.

## Toolchain notes

- Node >= 22 required (Expo 58 / Metro 0.87); nvm Node 22 (`.nvmrc` at repo root).
- `watchman` is broken on this Mac (`libglog.1.dylib` missing), so Metro does not see newly added files: after adding files restart with `expo start --clear` (Metro log in `/tmp/metro.log`).
- The dev client is opened with the deep link `bench-main://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081`; on Android first `adb reverse tcp:8081 tcp:8081`.
- Models are pre-seeded into the app sandbox from the host (see Model files) instead of being downloaded on the device.
- Smoke inputs live in `bench/data/smoke/` (provenance in its README).

## Known limitations

- Chat session state: `resetOnTurn` re-prefills history instead of starting fresh; single-turn measurements need a new session per run (finding 1). This is the documented behaviour ("resets/prefills the runner on every turn", meant for templates that rewrite earlier turns), not a defect; what is missing is a way to clear a session, requested upstream as `session.reset()` (issue #1664, 2026-11-27).
- No built-in grammar / JSON-schema output in 0.11.0; only a token-mask `constraints` callback that the app has to drive (finding 3). Structured output in A5 is prompt + repair, so validity is not guaranteed by decoding.
- No built-in tool-call parser in 0.11.0; each app writes one per model family's chat format (finding 9).
- Tool-calling turns: the closing prefill after the last step has no `stats` entry, so library-reported engineMs under-counts e2e for multi-step turns.
- No batch embedding API: `embed()` takes one text (A9 records batches as sequential calls).
- Whisper input must already be 16 kHz mono float samples; the adapter does not resample.
- Backend fixed per `.pte` at export time; only XNNPACK (CPU) exports were exercised on all four targets, so nothing is known yet about Core ML / MLX / Vulkan behaviour or silent fallbacks (MLX is linked on the iPhone, finding 32).
- `LLMGenerationConfig` type only reachable through the `llm` namespace, not as a root named export (finding 2).
- No image decoder: vision inputs must be raw RGB(A) HWC buffers; the app decodes files itself (finding 15).
- Gemma 4 E2B multimodal (3.62 GB) needs more RAM than a 3 GB Android device has and squeezes out every background app on an 8 GB phone (findings 16, 28); on iPhone 17 / iOS 26.5.2 it loaded without the extended-VA entitlement in a short smoke (finding 17), the entitlement build is untested (finding 27).
- Selfie segmentation (1-channel export) returns a double-sigmoided mask; consumers must re-threshold (finding 21).
- Face Mesh needs a face crop and BlazeFace is short-range: small faces in a wide shot need a crop/zoom step the app provides (finding 22).
- PP-OCRv6 small read only 2 of the ~6 text items in the smoke image ("15", "TON"); quality is for the OCR dataset run to judge.
- On-phone smoke evidence is one run per adapter in release builds (section above); the iPhone build has no entitlements and the Android in-app memory numbers are invalid (findings 27, 29). No Core ML / MLX / Vulkan export tried on the phones.

## Measurement settings (pre-measurement fixes, 2026-11-10)

- System prompt (2026-11-16): a per-input `payload.system` goes into `createLLMChatSession(config, { generationConfig, initialMessages: [{ role: 'system', content }], resetOnTurn: true })` (`LLMChatSessionOptions.initialMessages`, `ChatMessage.role: 'system' | 'user'`); `resetOnTurn` makes `sendMessage` reset the runner and prefill system + user inside the timed turn, so `prefillMs` / `tokens.in` include the system prompt (as with llama.rn). The session is recreated in `beforeRun(input)` (untimed). Without a system prompt the session options are unchanged. `params.systemPrompt` (bool), `systemPromptMode: 'api'`.
- Thinking: off through the API (`generationConfig.enableThinking: false`): `input.params.thinking = 'off:api'`; empty think blocks are stripped from `text` / structured `raw` (`rawUnstripped` keeps the original).
- Structured `maxNewTokens` 512 in measure mode; all LLM-family adapters stream (`ttftBasis = 'stream'`). Detection (YOLO26n, RF-DETR): measure mode passes `confidenceThreshold` 0.001 to `detectObjects` and keeps the top 100 boxes (`params.confidenceThreshold`, `maxDetections`, `detectionPolicy`); smoke keeps the registry defaults. Embed writes full vectors in measure mode.


## Tool calling with other parsers (2026-12-01)

Run `2026-12-01-rne-tools-example`, version 0.11.1, both phones cool, BFCL 100, three adapters on one build:
`react-native-executorch/tools` (the adapter's parser, needs the `<tool_call>` tags), `/tools-example` (parser and stop
pattern copied from `apps/nlp/constants/llm.ts` at v0.11.0, file `adapters/rne/toolsExample.ts`) and `/tools-lenient`
(a call object with or without the tags, text after its closing brace ignored, plus the same stop pattern).

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| T1 | Accuracy by parser, iPhone XNNPACK / S23 XNNPACK / iPhone MLX: own 77 / 79 / 66 %, example app 77 / 80 / 65 %, tolerant 81 / 82 / 68 % (llama.rn 95 %) | `scores.json` of the run | the tolerant rows are the like-for-like rows; the example app's parser gains nothing over the adapter's |
| T2 | The prompt is the same as llama.rn's: the chat template in the unsloth GGUF and the one in RNE's `tokenizer_config.json` differ as text but render the same string for a BFCL case with tools and `enable_thinking: false` (2,222 characters, 530 tokens); llama.rn reports 530 prompt tokens, RNE 523 prefilled plus the 7 tokens of the generation prompt it feeds at generation time | host-side render with jinja2 and the tokenizer; `tokens.in` of both results | the gap is not a prompt difference |
| T3 | Where the remaining gap is (iPhone, tolerant parser, 100 cases; llama.rn in brackets): prose instead of a call 7 on XNNPACK and 24 on MLX (1); call text that is not valid JSON 3 and 6 (0); wrong function, argument or type 9 and 2 (4) | per-item scores and `rawSteps` | prose and wrong values point at the exported files (8da4w, MLX int4 against the GGUF Q4_0 with an importance matrix); malformed JSON is what a grammar on the call would remove: llama.rn forwards `grammar`, `grammar_lazy` and `grammar_triggers` from the chat-template result to its sampler (`llama.rn/src/index.ts`), RNE has the `constraints` hook and no grammar for tool calls |

## Tool calling with a grammar on the call (2026-12-01, not measured yet)

Adapter `react-native-executorch/tools-grammar` (`adapters/rne/toolsGrammar.ts`, `adapters/rne/grammar/toolCall.ts`):
`/tools-lenient` plus a grammar on `SamplingConfig.constraints`. Plans in
`bench/results/runs/2026-12-01-rne-tools-grammar/plans/`; host self-test `scripts/tool-grammar-selftest.ts`.

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| T4 | The grammar llama.rn applies to a Qwen tool call is lazy: llama.cpp sets `grammar_lazy` and one trigger, the `<tool_call>` marker; text before it is free. Inside the call an object lists its required properties first, in schema order, then any subset of the optional ones in order | `llama.rn/vendor/llama.cpp/common/chat-auto-parser-generator.cpp` (lines 69 to 90), `json-schema-to-grammar.cpp` (object rule); llama.rn's stored calls have the arguments in that order | the RNE adapter does the same: the callback returns no constraint until the `<tool_call>` token (id 151657), then the mask of the call automaton, then only `</tool_call>` (151658) |
| T5 | Without a grammar RNE's Qwen3 files write the arguments in an order of their own in about a third of the calls: of 100 cases, 52 / 41 / 57 calls (iPhone XNNPACK / iPhone MLX / S23 XNNPACK) fit the grammar as written, 32 / 24 / 30 only after reordering, 5 / 10 / 6 not at all (malformed JSON, a value outside an `enum`, an undeclared argument) | self-test replay of `rawSteps` of run `2026-12-01-rne-tools-example` | the grammar will steer the argument order in those calls as it does in llama.rn, so its effect on accuracy is to be measured, not derived from the count of malformed calls |
| T6 | Cost on the host: 100 tool lists compile in 2 ms on average (13 ms at most), 463 DFA states on average, 2,603 at most | self-test output | compiled per tool list before the timed run (`params.grammar.grammarPrepareMs`); the phone figures come with the first run |
| T7 | **Our Vulkan export of Qwen3 1.7B returns random tokens on 0.11.1.** BFCL plan with `tools-lenient` on the S23: 100 of 100 answers are 512 tokens of unrelated word pieces, 33 s per case. The same file generated normal text in the engine run on 0.11.0 (`2026-11-25-qwen3-vulkan`). **Cause narrowed down the same day** (run `2026-12-01-qwen3-vulkan-check`): the plain `llm` adapter with the two engine prompts also returns random tokens on build 1201c (0.11.1), and normal text on build 1130b (0.11.0) run minutes later on the same phone, so it is the runtime version and not the tool-calling path. The catalogue's own Vulkan file of Gemma 4 (`-v1`) works on 0.11.1 | `bench/results/runs/2026-12-01-tools-quantization/android-galaxy-s23/*rne-vulkan*` | the plan is kept and not used as a score; the Vulkan speed figures hold for 0.11.0 only; the export (made with the ExecuTorch 1.4.1 tools for 0.11.0) has to be redone for 0.11.1 before it is used there |
| T8 | **Grammar on the call, on the phones** (run `2026-12-01-rne-tools-grammar`, build 1201c, cool, BFCL 100, 0 errors): 85 / 83 / 70 % (iPhone XNNPACK / S23 XNNPACK / iPhone MLX) against 81 / 82 / 68 % with the tolerant parser alone. No call text is malformed. Prose stays at 7 / 5 / 24, wrong value or function at 8 / 12 / 6 (one or two of them a new kind, `missing_optional`). The grammar triggered in 89 / 93 / 75 cases; `completed` is 0 in every result, the stop pattern ends the turn before the grammar's final state. Time per case 3.5 s / 6.0 s / 1.4 s (tolerant parser: 3.5 / 5.5 / 1.4); token table 1.1 s (iPhone) and 2.8 s (S23) in the smoke runs | `scores.json`, `input.params.grammar` of the results | row "tolerant parser + grammar" in the article; the remaining 10 to 25 points to llama.rn are prose and wrong values, i.e. the model files |
| T9 | **An 8-bit export of the same Qwen3 calls tools much better** (run `2026-12-01-qwen3-8da8w`, own export `qwen3-1.7b-rne-xnnpack-8da8w`: recipe of the catalogue file with 8-bit per-channel weights, 2.04 GB, ExecuTorch 1.4.1; loads and runs on 0.11.1). iPhone, BFCL 100 with `tools-grammar`: 92 % against 85 % for the catalogue 8da4w file on the same build; prose 2 against 7, wrong call 6 against 8; 10 cases fixed, 3 broken; 3.7 s per case against 3.5 s; 3.0 GB peak against 2.3 GB. Galaxy S23, 10 cases only: 10 of 10 (the 4-bit file also has 10 of 10 on these), 5.1 s per case, 2.85 GB, no kill | `scores.json`, per-item comparison with `2026-12-01-rne-tools-grammar` | the gap to llama.rn left after parser and grammar is mostly the 4-bit export; not a registry model, so not a row in the article's table; S23 not measured on 100 cases |
| T10 | **Hammer 2.1 1.5B** (catalogue model `models.llm.HAMMER2_1_1_5B`, XNNPACK 8da4w and MLX int4, CC BY-NC 4.0; run `2026-12-01-rne-tools-hammer`, 0.11.1, cool, BFCL 100). With the example app's `parseHammerToolCalls`: 12 / 15 / 37 % (iPhone XNNPACK / S23 XNNPACK / iPhone MLX), because 86 / 81 / 58 of 100 answers have the shape `[{"type": "function", "function": {"name": ..., "arguments": ...}}]` (the shape of RNE's `ToolDefinition` in the prompt) and that parser reads `name` at the top level only. With `parseHammerToolCallsLenient` (both shapes, jsonrepair fallback; adapter `tools-hammer-lenient`): 89 / 87 / 86 %, no call in 1 / 1 / 0 cases, 3.9 s / 6.3 s / 1.3 s per case, memory as Qwen3 | `scores.json`, `rawSteps` | best RNE tool-calling rows; non-commercial licence; the example app's Hammer parser does not match what the model returns for the library's own tool format (candidate upstream report) |
| T11 | **Tool calling on the full BFCL simple + multiple pool, 600 cases** (run `2026-12-04-bfcl600`: 500 new cases plus the 100 of the earlier runs; 0.11.1, cool, 0 errors; 20 of the old cases were rerun per system and gave the old result in every case, so the old 100 are pooled). Accuracy, iPhone: own 8da8w + grammar 90.5 %, llama.rn Q4_0 Metal 89.2 %, Hammer MLX int4 85.3 %, Hammer XNNPACK 85.0 %, Qwen3 8da4w + grammar 84.7 %, Qwen3 MLX int4 + grammar 73.5 %. Galaxy S23: llama.rn Q4_0 CPU 88.8 %, Hammer XNNPACK 85.3 %, Qwen3 8da4w + grammar 83.7 %. Prose instead of a call: Qwen3 MLX int4 18.3 %, Qwen3 8da4w 6.0 % (iPhone) and 5.7 % (S23), 8da8w 1.3 %, llama.rn 1.0 % and 1.3 %, Hammer at most 0.3 %; Hammer's errors are wrong calls (14 to 15 %). Paired on the same cases (exact McNemar, cases only one side gets right, Holm over 8 pairs fixed before the run): llama.rn against Qwen3 8da4w 45 / 18 on the iPhone (4.5 points, p 0.004) and 52 / 21 on the S23 (5.2 points, p 0.002); llama.rn against Qwen3 MLX int4 113 / 19 (15.7 points, p < 0.0001); Qwen3 8da4w against MLX int4 85 / 18 (11.2 points, p < 0.0001); 8da8w against 8da4w 50 / 15 (5.8 points, p 0.0001); llama.rn against 8da8w 19 / 27 (-1.3 points, 95 % interval -3.7 to 1.0, p 0.30); llama.rn against Hammer XNNPACK 60 / 35 on the iPhone (4.2 points, p 0.040) and 56 / 35 on the S23 (3.5 points, p 0.071). Not different (uncorrected): the same file on the two phones (llama.rn 4 / 2, Qwen3 8da4w 28 / 22, Hammer 9 / 11), Hammer against Qwen3 8da4w (55 / 53 on the iPhone, 66 / 56 on the S23), Hammer XNNPACK against Hammer MLX (25 / 27) | `scores.json` of the run, `paired.py` in the run folder (prints both tables) | on the 100 cases llama.rn stood at 95 % and Hammer at 87 to 89 %; on 600 the gap from llama.rn to the catalogue 8da4w file is about 5 points, not 10 to 12, and it is real on both phones; the MLX int4 file of Qwen3 is the weak one, not the MLX backend (Hammer is level on both); 8-bit weights close the gap; the phone makes no difference. First part of llama.rn on the S23 ran on rc.9 (build 1130b), the rest on rc.12. Internal for now: the article's table stays on the 100 cases until every system in it has run the 600 |

## Phone session 2026-11-30: 0.11.1, JSON Schema grammar, Reverb TTS, Whisper int8 / MLX, Gemma 4 on Vulkan

The package was moved from 0.11.0 to 0.11.1 for these runs (`RNE_VERSION` in `adapters/rne/common.ts`; the grammar and the
STT decoding runs were taken on 0.11.0, Reverb and Gemma 4 Vulkan on 0.11.1). All runs on cool phones, release builds.

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| G1 | **Constrained decoding works through `SamplingConfig.constraints`, but the grammar is the app's job.** The package exposes a per-step logits hook (a worklet) and ships no grammar compiler; its gallery `widget-builder` has a hand-written one for one schema. The adapter `react-native-executorch/structured-grammar` compiles the benchmark's JSON Schema to a byte automaton (NFA to DFA), walks the tokenizer vocabulary through a token trie and stores the per-state token masks in `globalThis.__benchJsonGrammar` of the default worklet runtime; in an accepting state only EOS is allowed. Limits: arrays up to 32 items, integers up to 9 digits, 4 fraction digits (`GRAMMAR_LIMITS`). Result: **100 / 100 schema-valid** on the S23 (XNNPACK), the iPhone (XNNPACK) and the iPhone (MLX) against 82 / 81 / 91 prompt-only; field F1 0.895 / 0.905 / 0.910 (prompt-only 0.888 / 0.898 / 0.906); median time per case within 5 % | `adapters/rne/grammar/`, `adapters/rne/structured.ts`, `scripts/grammar-selftest.ts` (300 gold layouts accepted); `bench/results/runs/2026-11-30-structured-grammar/scores.json` | a separate system next to the prompt-only row; about 600 lines of app code (three files adapted from the gallery, MIT) that llama.rn users get from the library |
| G2 | **Reverb TTS (new in 0.11.1)** runs on both phones through `useTextToSpeech`-level modules (backbone, codec decoder, tokenizer, voice files; voice `en_female_narrator`, sampler seed fixed to 20261130). LJ Speech 100 short + 20 passages: WER 1.0 to 1.4 % (Whisper large-v3), UTMOSv2 3.53 to 3.63 (Kokoro rows: 2.7 to 3.0). RTF: iPhone MLX + Core ML int8 0.09, iPhone XNNPACK 0.33, S23 XNNPACK 0.42 | `adapters/rne/reverb.ts`; `bench/results/runs/2026-11-30-reverb-tts/scores.json` | model licence CC-BY-NC-4.0 (manifest `reverb-rne-*`): not usable in a commercial app |
| G3 | **Reverb on Vulkan (S23) is slower than the CPU and fails on long text:** RTF 2.85 on the short set (XNNPACK 0.42); all 20 passages fail with `vkQueueSubmit` returning -4 (device lost) | same run, `errors` of the S23 Vulkan plan | candidate upstream report |
| G4 | **Whisper base.en `XNNPACK_INT8`** matches fp32 in quality: LibriSpeech WER 4.5 to 4.7 % clean, 10.3 to 10.6 % other | `bench/results/runs/2026-11-30-stt-decoding/scores.json` | usable as the smaller default |
| G5 | **Whisper base.en on MLX (iPhone) is far worse than the Core ML export of the same model:** bf16 / int8 12.4 / 12.8 % clean, 32.9 / 30.6 % other, 78 % on FLEURS, with repetition loops in the transcripts; Core ML fp16 has 4.7 / 10.5 % | same run; manifest `whisper-base.en-rne-mlx-bf16`, `-mlx-int8` | candidate upstream report; the MLX rows are published as measured |
| G6 | **Gemma 4 E2B on Vulkan loads and runs on the S23 with the 0.11.1 re-export** (`gemma-4-e2b-omni-rne-vulkan-8da4w-v1`): engine 11.5 tok/s decode, 86 tok/s prefill, 2.9 GB peak; TextVQA 45.9 % on 200 items (collected in three plans, the phone was unplugged twice; XNNPACK on 0.11.0: 42.8 %) | `bench/results/runs/2026-11-30-new-versions/` | first Vulkan row for this model |

## Accelerator checks on the Galaxy S23, 1.0.0 (2026-12-15 and 2026-12-16)

**YOLO26n 640 on QNN (run `2026-12-16-rne-yolo-qnn-s23`, main build 1216z with legacy packaging).** File
`yolo26n_640_qnn_fp16_v73.pte` (HF `YOLO26-ExecuTorch`, tag `v1.0.0`, sha256 `b7541a16...`), manifest entry
`yolo26n-640-rne-qnn-fp16`, registry variant `models.objectDetection.YOLO26.NANO.SIZE_640.QNN_FP16`. COCO val2017, the
500 images and settings of the 2026-12-08 YOLO rows; XNNPACK and Vulkan repeated in the same session.

| Backend | Results / errors | mAP [95 % CI] | AP50 | Median per image | Model execute time | Cold load | Peak memory |
|---|---|---|---|---|---|---|---|
| QNN fp16 (Hexagon v73) | 500 / 0 | 0.426 [0.414, 0.464] | 0.583 | 14.9 ms | 8.3 ms | 285 ms | 759 MB |
| XNNPACK int8 | 500 / 0 | 0.422 [0.411, 0.459] | 0.580 | 40.9 ms | 34.2 ms | 21 ms | 797 MB |
| Vulkan fp16 | 500 / 0 | 0.424 [0.413, 0.462] | 0.585 | 85.1 ms | 79.1 ms | 743 ms | 836 MB |

- The backend is the HTP one: logcat of the QNN plans has `[Qnn ExecuTorch]: Use cached backend bundle for current
  backend: kHtpBackend` and `Successfully opened file libQnnHtpV73Skel.so`, and no fallback line. The missing `HTP0`
  device of llama.rn on this phone (since 2026-12-09) does not affect QNN in ExecuTorch.
- QNN is 2.7 times faster than XNNPACK per image and 4.1 times in model execute time; the mAP differences (0.004) are
  noise. Thermal state `none` at the start and end of each plan.
- A build made without `-Pexpo.useLegacyPackaging=true` (`build-variant.sh` instead of `build-main.sh`) stores the
  native libraries uncompressed with `extractNativeLibs=false`; check `unzip -v <apk> lib/arm64-v8a/libQnnHtp.so` shows
  `Defl:N` before a QNN run.

**Reverb TTS on XNNPACK, Vulkan and QNN (run `2026-12-15-reverb-accel-s23`, main build 1214x), LJ Speech 100 sentences
+ 20 passages, files the 1.0.0 registry resolves.**

| Backend | Sentences ok / passages ok | RTF | First audio | WER (sentences) | UTMOSv2 | Peak memory |
|---|---|---|---|---|---|---|
| XNNPACK 8da8w | 100 / 20 | 0.41 | 2.7 s | 1.1 % | 3.56 | 1006 MB |
| Vulkan int4 | 100 / 0 | 2.84 | 17.0 s | 1.1 % | 3.56 | 962 MB |
| QNN int4 + Vulkan codec decoder | 100 / 0 | 0.30 | 2.0 s | 1.3 % | 3.62 | 603 MB |

- All 40 failed passages: `vkQueueSubmit ... returned -4` from the Vulkan codec decoder (shared by both variants).
  Cause as in the 2026-12-02 repro: the Adreno 740 GPU timeout at about 2 s per submission, reached for chunks above
  about 12 s of speech; `maxChunkDuration: 8` or the XNNPACK decoder avoid it.
- The Vulkan backbone is fully delegated (one `VulkanBackend` call per method, checked in the `.pte`), so the slowdown
  is inside the delegate: per-method medians 3.46 s prefill, 9.28 s for 6 steps, 3.08 s polish, against 0.47 / 1.26 /
  0.43 s on XNNPACK.
- Cross-device check on a Galaxy A16 (Helio G99, Mali-G57 MC2; run `2026-12-15-reverb-accel-a16-checks`, 3 sentences
  + 1 passage): the passage passes on Vulkan (decoder 12.6 s per chunk), RTF 10.5 to 14.7 against 1.7 to 2.0 on
  XNNPACK. The official example app (`apps/speech`, tag `v1.0.0`) shows the same 2001 ms decoder cut on the Galaxy S23.

## Version 1.0.0 (developer-level refresh, 2026-12-10)

The pinned version is 1.0.0 since 2026-12-08 (measurements: run `2026-12-07-rne-100`). On 2026-12-10 the developer-level
record (`bench/data/developer-level/react-native-executorch.{ios,android}.json`) was refreshed from 0.11.0; the 0.11.0
record is kept in `bench/data/developer-level/_snapshot/react-native-executorch-0.11.0/`. No phone was used.

**Build time and app size** (probe app with only this library, method in `bench/tools/devlevel/buildprobe/README.md`,
script `remeasure-rne-1.0.0.sh`, result sets `_snapshot/buildprobe-rne-1.0.0*`; base and library built twice each on the
same day, alternating; released native libraries, not the patched MLX backend of the measurement builds):

| Platform | Configuration | Clean build | Base app | App size | Over the base | 0.11.0 |
|---|---|---|---|---|---|---|
| iOS | default (xnnpack, coreml, mlx) | 73.2 s | 59.5 s | 19.75 MB (IPA-equivalent zip) | +7.59 MB | +8.22 MB, 68.1 s against 52.9 s |
| Android | default (xnnpack, vulkan; no QNN) | 85.4 s | 79.2 s (88.5 and 69.9) | 60.34 MB APK | +33.13 MB | +37.34 MB, 99.4 s against 75.1 s |
| Android | QNN opted in, default packaging | 84.6 s | as above | 284.74 MB APK | +257.5 MB | n/a |
| Android | QNN opted in, `-Pexpo.useLegacyPackaging=true` | 93.6 s | 67.5 s, 16.49 MB | 102.23 MB APK | +85.74 MB | n/a |

On Android the build-time difference of the default configuration is inside the spread of the two base builds. The QNN
rows are one build each; the Qualcomm runtime adds 224 MB of uncompressed libraries, and the `excludes` list from the docs
was not applied. With default packaging the libraries are stored uncompressed, which is also the layout in which QNN
does not load.

**Example app** (`apps/nlp` at tag `v1.0.0`, `_snapshot/examples-rne-1.0.0/react-native-executorch.json`): builds and
launches on the iPhone 17 simulator (iOS 27) and the Android emulator, and as an unsigned device build; the Tokenizer demo
passes on both. One undocumented step is left: the phonemis git submodule must be initialised, otherwise `pod install`
fails on the podspec. The UIScene patch needed at `v0.11.0` is gone (the app has a config plugin for it).

**Registry** (`src/models.ts`, counted by `bench/tools/devlevel/count_rne_registry.py`): 130 leaf entries and 399 variants
(0.11.0: 116 and 393). New: LFM3 1.7B, LFM3-VL 2B, LFM3 Audio 2B, Qwen3-ASR 0.6B, Reverb, U2NetP and a translation family
(six Opus-MT pairs, EuroLLM 1.7B, Hy-MT2 1.8B). Almost every `XNNPACK_FP32` variant is gone; QNN variants were added for
classification, depth, detection, six segmentation models and Whisper. Per family (all / usable commercially): llm
22 / 15, vlm 4 / 1, stt 7 / 7, tts 5 / 4, embed 9 / 7, vision 41 / 40. Reverb is cc-by-nc-4.0, LFM3 is under the LFM
licence.

**Moving from 0.11 to 1.0.0** (what this repo met; the docs only have a page for moving from 0.9):

1. Backends are chosen in a `react-native-executorch` block of `package.json`, read at postinstall. In a hoisted
   workspace the block has to be in the root `package.json`. Without a block every backend except QNN is linked.
2. QNN is opt-in and loads only from an APK built with `useLegacyPackaging = true`; without it `load` fails with a bare
   `Error::Internal`.
3. The `react-native-executorch/legacy` entry point is removed.
4. Most `XNNPACK_FP32` registry variants are removed (for Whisper the CPU file is `XNNPACK_INT8`).
5. The native libraries are ExecuTorch 1.6 (`v0.11.5-libs`): MLX files exported for 0.11.0 fail with
   `Method 'forward' failed`. The registry mixes Hugging Face tags (`v1.0.0`; `v0.11.1` for LFM3, Gemma 4 E2B omni and
   Reverb), so a file pinned by URL or hash has to be checked against `models.ts`.
6. New and used here: `llm.compileJsonSchemaConstraints` (100 of 100 schema-valid outputs on both phones) and
   `session.reset()`. The adapters compiled without changes.

**Rubric** stays at docs 1, types 1, errors 1, API shape 2. Docs: structured output, backend selection and QNN are now
documented and the README agrees with `package.json` on worklets and the minimum Android version; the compatibility
tables stop at 0.10.x, Getting Started asks for react-native-blob-util 1.1 while `package.json` accepts `>=0.24.11`, and
there is no 0.11 to 1.0 migration page. Errors: typed codes and an error-handling page, but the known 1.0.0 failures give
no usable error (#1687 MLX memory, #1681 quiet audio in Whisper, #1695 Gemma 4 omni on Vulkan, Reverb on Vulkan, QNN
without legacy packaging).

Not refreshed: maintenance figures (2026-11-20), the conversion-effort block, the timed pass (never run).
