# @react-native-ai/apple 0.12.0 — install and adaptation log

> The install log below is on Vercel AI SDK `ai@6.0.323`; `package.json` now has `ai` 7.0.185 (see `react-native-ai-llama.md` for the bump).

Variant: `main`, iOS only (the package has no Android code). Pinned: `@react-native-ai/apple@0.12.0` (published 2026-01-28), Vercel AI SDK `ai@6.0.323` (0.12.0 depends on `@ai-sdk/provider ^3` / `@ai-sdk/provider-utils ^4`, i.e. the AI SDK v6 `LanguageModelV3` spec; its README still says "AI SDK v5", the current docs site says v7, which is for 0.13+), `zod@4.6.7` (already in the tree via RNE), polyfills `@ungap/structured-clone@1.4.0` and `@stardazed/streams-text-encoding@1.0.2`. App: Expo SDK 58.0.23, RN 0.88.1. Session B1, 2026-11-06.

Adapter ids keep the npm scope: `@react-native-ai/apple/<family>` matches the result-schema pattern `^[a-z0-9@._-]+(/[a-z0-9@._-]+)?/[a-z-]+$`, so no renaming was needed.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `main`; iOS debug build (simulator) and iOS Release build (iPhone 17, free Personal Team, empty entitlements as in the RNE doc finding 27) both build and run. Android: the package has no Android code; `main` still builds and runs on Android (`expo prebuild --platform android` + `./gradlew assembleDebug` OK in 41 s incremental; the debug APK starts on the emulator with 15 adapters and no Apple ones). Android release not rebuilt
- [x] model "files": none; the four system models are manifest entries with `files: []` (schema change below). Which load: see Status
- [x] one adapter per family with a passing smoke `sanity` — **all five pass on the iPhone 17** (llm and structured after Apple Intelligence was enabled and the model downloaded, plan `smoke-2026-11-06-b1-apple-iphone17-ai-on-3`; on the iOS 27 simulator inference fails, finding 1). On the simulator only tts passes
- [x] result JSON validates, `backend` filled: `kind: system`, `evidence: config`, detail names the Apple framework (the package exposes no compute unit)
- [x] runs on simulator: **partly** — tts yes; llm/structured no (host-inference error, finding 1); stt no (`isAvailable` false); embed no (asset / E5 compile error)
- [x] install log (below)
- [x] adaptation log (below)
- [x] known limitations (below)

## Status per family

| Family | Adapter id | Manifest model | iOS 27.0 simulator (debug) | iPhone 17, iOS 26.5.2 (Release) |
|---|---|---|---|---|
| llm | `@react-native-ai/apple/llm` | `apple-foundation-models-system` | **fail**: `FoundationModels.LanguageModelError error -1` (host inference, finding 1) | **pass** after enabling Apple Intelligence: "Paris", TTFT 2676 ms, e2e 2709 ms, load 1 ms (first generation after the model download; before that `isAvailable() = false`, finding 2) |
| structured | `@react-native-ai/apple/structured` | `apple-foundation-models-system` | **fail**: same error -1 | **pass**: `{"city":"Kraków","age":34,"name":"Anna"}`, `parse: native`, schema-valid, e2e 363 ms (guided generation, no TTFT) |
| stt | `@react-native-ai/apple/stt` | `apple-speech-transcriber-system` | **fail at load**: `AppleTranscription.isAvailable('en-US') = false` | **pass** 3/3 repeats ("…fight him conquer him…", e2e 218–265 ms for 9.63 s audio, RTF ≈ 0.02); the very first call returned no text (`AI_NoTranscriptGeneratedError`, finding 4) |
| tts | `@react-native-ai/apple/tts` | `apple-avspeechsynthesizer-system` | **pass** (3681 ms audio, 22050 Hz float32 mono, e2e 864 ms) | **pass** (3507 ms audio, 22050 Hz float32, e2e 422 ms) |
| embed | `@react-native-ai/apple/embed` | `apple-nlcontextualembedding-system` | **fail at load**: `Failed to request assets: Failed to locate embedding model`, then on retry `E5 model compilation failed` | **pass** (dim 512, cos paraphrase 0.932 > cos unrelated 0.776, e2e 139 ms for 3 texts, load 41 ms) |

Evidence (all schema-valid): `bench/results/smoke/ios-simulator/smoke-2026-11-06-b1-apple{,-retry1}___react-native-ai_apple_*` (9 files), `bench/results/smoke/ios-iphone-17/smoke-2026-11-06-b1-apple-iphone17{,-stt-repeat,-ai-on-3}___react-native-ai_apple_*` (10 files; `-ai-on-3` are the llm/structured passes). The simulator stt error text in those files says "(SpeechTranscriber needs iOS 26+)"; that wording was wrong (the simulator is iOS 27) and was changed afterwards to "(SpeechTranscriber not supported on this OS / device / simulator)". The phone build was made from the code before that rewording too.

Closing run (2026-11-06 13:57): after the user enabled Apple Intelligence on the iPhone 17 and the model finished downloading, the same Release build (no rebuild) passed llm and structured headlessly (`runplan.json` copied with `devicectl`, app relaunched with `--terminate-existing`, results pulled ~5 s later). Two earlier retries (`-ai-on`, `-ai-on-2`, 13:24–13:26) still failed with `isAvailable() = false` while the download was in progress, so the boolean flips only once the model is fully on the phone. The llm TTFT of 2.7 s for a one-word answer is a single cold measurement (first session after download) and is not a result. Simulator Apple FM remains unusable in this setup (iOS 26.x runtime or macOS 27 host would be needed).

## Install log

Official guide (https://www.react-native-ai.dev/docs/apple/getting-started, read 2026-11-06; it documents the current 0.13+ / AI SDK v7 line, not 0.12.0): 1) `npm install @react-native-ai/apple ai`; 2) add the AI SDK polyfills (https://www.react-native-ai.dev/docs/polyfills: `@ungap/structured-clone`, `@stardazed/streams-text-encoding`, a `polyfills.js` imported first); 3) New Architecture; 4) iOS 26 + Apple Intelligence for text generation and transcription; to test in the simulator, enable Apple Intelligence on the Mac. No Podfile, Info.plist or entitlement steps are documented.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `@react-native-ai/apple@0.12.0`, `ai@6.0.323`, `zod@4.6.7` in `bench/apps/rn/package.json` | no | `ai` major picked from the package's `@ai-sdk/provider ^3` dependency (v6), not from the docs (v7) or the README (v5). Also added `jsonrepair ^3.12.0`, `jsonschema ^1.5.0` explicitly |
| 2 | Polyfills `@ungap/structured-clone@1.4.0`, `@stardazed/streams-text-encoding@1.0.2`, `bench/apps/rn/polyfills.ts`, imported first in `index.ts` | no (app entry) | Expo variant of the guide (Expo already provides web streams). **Blocker 1** below |
| 3 | `npm install`, `node scripts/variant.js main`, `BENCH_VARIANT=main expo prebuild --platform ios` (pod `AppleLLM 0.12.0` installed) | — | no pod or Xcode warnings from the package; `@react-native-ai/apple` was already listed for `main` in `variants.json` |
| 4 | iOS deployment target | no change | the podspec uses `min_ios_version_supported`; the app stays on 17.0 and the Swift code guards iOS 26 APIs with `@available` |
| 5 | Info.plist / entitlements | none needed | transcription of a file needed no speech-recognition permission prompt on the phone |
| 6 | Android | — | verified: `assembleDebug` succeeds and the app starts on the emulator (15 adapters). The package has no `android/` folder and its codegen config is iOS-only; the adapters are required lazily under `Platform.OS === 'ios'` because the package calls `TurboModuleRegistry.getEnforcing` at import time and would throw on Android |

Edits outside app code: 0 (no Podfile, Gradle, Info.plist, entitlements, Babel changes).

Blockers:

1. **Polyfill guide crashes on Expo 58.** The guide's `import structuredClone from '@ungap/structured-clone'` at the top of the polyfill file kills the bundle at startup: `[runtime not ready]: TypeError: Object.defineProperty() called on non-object` (stack: RN `polyfillGlobal` getter → `getValue` → `@ungap/structured-clone` module body). Cause, from the bundle: Expo 58's winter runtime (`expo/src/winter/runtime.native.ts`) already installs a lazy `structuredClone` getter that requires `@ungap/structured-clone`; importing that module eagerly evaluates its `typeof structuredClone`, which re-enters Expo's getter while the module is still loading, gets `undefined` and crashes. Fix (own diagnosis): require the module only inside the `!('structuredClone' in globalThis)` branch (never taken on Expo 58). Cost: 1 extra app reload, no native rebuild.
2. **Foundation Models on the iOS 27 simulator.** `apple.isAvailable()` returns true, but every generation fails with `FoundationModels.LanguageModelError error -1`. Simulator log (`log show`, process Benchmain): `InferenceError::hostFailed::InferenceError::inferenceFailed::Encountered an unknown special token: com.apple.fm.language.safety_guardrail.` and `Model Catalog error: Error Domain=com.apple.UnifiedAssetFramework Code=5000 "There are no underlying assets (neither atomic instance nor asset roots) for consistency token for asset set com.apple.modelcatalog"`. The simulator delegates inference to the Mac ("host-inference"); the host is macOS 26.6.2 (Apple Intelligence opted in) while the only iOS 26+ runtime installed is iOS 27.0 (Xcode 27.2), so the iOS 27 guest's prompt format does not match the macOS 26 host model. Not fixable in app code; not retried with another runtime.
3. **Foundation Models on the iPhone 17**: `apple.isAvailable()` = false until Apple Intelligence is enabled and its model is downloaded (0.12.0 returns only a boolean; the `getModelInfo().availability` reason API in the current docs does not exist in 0.12.0). Resolved by the user enabling it in Settings; the download took on the order of 30 min and `isAvailable()` stayed false during it. Human intervention: 1.

## API used per family

| Family | Call | Notes |
|---|---|---|
| llm | `streamText({ model: apple(), prompt, temperature: 0, maxOutputTokens })`, iterate `fullStream` | temperature 0 and no topK/topP → native `GenerationOptions.SamplingMode.greedy` (`AppleLLMImpl.swift createGenerationOptions`). New `LanguageModelSession` per call natively, so no history reset needed. Usage is hard-coded to 0/0 by the provider, so no token counts |
| structured | `generateText({ model: apple(), output: Output.object({ schema: jsonSchema(schema) }) })` | JSON Schema goes to the native side as `responseFormat.schema` (guided generation). `doStream` throws `Streaming JSON responses is not yet supported.`, so no TTFT. `NoObjectGeneratedError` is caught and recorded as `parse: failed`; output re-validated with `jsonschema` |
| stt | `apple.transcriptionModel({ language: 'en-US' })`, `prepare()` in load, `experimental_transcribe({ model, audio: <WAV base64> })` | the native code writes the bytes to a temp file and opens it with `AVAudioFile`, so the whole WAV (header included) is passed; no streaming / partials |
| tts | `apple.speechModel({ language: 'en-US' })`, `experimental_generateSpeech({ model, text })` | returns one WAV (float32 mono 22050 Hz from `AVSpeechSynthesizer.write`), no first-audio time; adapter re-encodes to PCM16 next to the results |
| embed | `apple.textEmbeddingModel({ language: 'en' })`, `prepare()` + `AppleEmbeddings.getInfo('en')` in load, `embedMany({ model, values })` | `NLContextualEmbedding`, mean-pooled in the package's Swift code; `maxEmbeddingsPerCall = Infinity`, so one native call per batch (no per-text timing). Smoke adds an unrelated third sentence and checks cos(paraphrase) > cos(unrelated) |

Backend: `{ kind: 'system', evidence: 'config', detail: '<framework> (OS-managed; compute unit not exposed …)' }`. `system` was already in the `BackendKind` enum; no schema change for it.

## Manifest and schema

- `bench/data/models/manifest.json`: four entries with `files: []`, `backend: "system"`, licence "Apple system model (ships with the OS, not redistributed; Apple SLA)": `apple-foundation-models-system` (llm + structured, params 3), `apple-speech-transcriber-system`, `apple-avspeechsynthesizer-system`, `apple-nlcontextualembedding-system`.
- `bench/packages/schema/model-manifest.schema.json`: `files.minItems` 1 → 0 (backward compatible), with a description that an empty list is only for OS-provided system models. The downloader and `modelSummary()` already handle an empty list (result `model.file: ""`, `sha256: "unverified"`, `bytes: 0`, all valid under `result.schema.json`). Harness tests still pass (6/6).

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | iOS 27 simulator + macOS 26 host: Foundation Models report available but every request fails (`LanguageModelError -1`, host-side "unknown special token com.apple.fm.language.safety_guardrail", UAF error 5000) | simulator log, results `ios-simulator/*b1-apple*llm*` | "works on the simulator" claim in the plan holds only for a matching simulator runtime / host OS pair |
| 2 | 0.12.0 availability is a bare boolean (`isAvailable()`); no reason (not eligible / AI off / downloading) | `src/NativeAppleLLM.ts`, `AppleLLMImpl.swift` | the adapter's error text lists the possible causes; current docs' `getModelInfo()` is 0.13+ only |
| 3 | Docs and README disagree with the package: README says AI SDK v5, docs say v7, the 0.12.0 dependencies are AI SDK v6 (`@ai-sdk/provider ^3`) | `package.json` of the tarball | picked `ai@6` from the dependency, not the docs |
| 4 | Transcription race in native code: `transcribe` collects segments in an un-awaited inner `Task { for try await result in transcriber.results … }` and resolves after `finalizeAndFinish`, so the first call on the phone resolved with 0 segments (AI SDK then throws `AI_NoTranscriptGeneratedError`); the next 3 calls returned the full text | `ios/transcription/AppleTranscriptionImpl.swift`, results `ios-iphone-17/*b1-apple-iphone17___*stt*` vs `*stt-repeat*` | flaky first call; measurements need a warm-up and a check for empty transcripts |
| 5 | SpeechTranscriber is unavailable on the iOS 27 simulator (`isAvailable('en-US')` false); NLContextualEmbedding assets cannot be fetched/compiled there (`Failed to locate embedding model`, then `E5 model compilation failed`) | results `ios-simulator/*b1-apple*{stt,embed}*` | stt and embed are phone-only |
| 6 | The package declares no compute unit for any of the five APIs; the OS schedules Foundation Models / Speech / NaturalLanguage / AVSpeech itself | native source | `backend.kind = system`; ANE vs GPU use is not knowable from the package |
| 7 | Provider reports usage 0/0 for every generation and `finishReason` always `stop` | `src/ai-sdk.ts` | no token counts, tokens/s must come from a tokenizer estimate later |
| 8 | Structured output cannot stream; image parts are dropped with a `console.warn` | `src/ai-sdk.ts` (`doStream`, `prepareMessages`) | no TTFT for structured; no VLM family |
| 9 | Polyfill guide incompatible with Expo 58 (blocker 1) | bundle stack trace | worked around in `polyfills.ts` |
| 10 | Structured output: the Swift parser (`AppleLLMSchemaParser.parseObjectSchema`) names every `DynamicGenerationSchema` object after the JSON Schema `title`, `""` when absent. A schema with a nested object (C2 receipt `items[]`) then has two objects named `""` and the request fails with `Failed to deserialize a Generable type from model output`; flat objects (smoke, contact, event) work. expo-ai and expo-local-llm take the same schemas without `title` and pass (iPhone 17, 2026-11-17) | `ios/AppleLLMImpl.swift` lines 364-395; pilot results outside the repo | the adapter adds a unique `title` to every object before `jsonSchema()` (`withObjectTitles`, recorded as `params.schemaTitles`); the result's `params.schema` and the re-validation keep the original schema |
| 11 | **TTS AVSpeechSynthesizer on D3 3.4 (2026-11-19, LJ Speech text 100 short + 20 passages, iPhone 17).** System en-US voice via `AVSpeechSynthesizer.write`: WER 1.7 % (short 1.7 %, passages 1.6 %), UTMOSv2 **2.51 — the lowest of the run** (Piper 3.74, MediaPipe Kokoro 3.65, sherpa Kokoro 3.25, RNE Kokoro 2.75); 22.05 kHz float32 mono. Speed is in another class: e2e 73 ms short / 328 ms passage (RTF 0.009 / 0.007), load 8 ms, peak 71 MB. The plan used the default system voice for en-US (`generateSpeech` accepts a `voice` identifier; not exercised, so enhanced/premium voices were not measured) | `bench/results/runs/2026-11-19-d3-tts/` | fastest and smallest TTS on iOS, but naturalness depends on the installed system voice (enhanced/premium voices are a Settings download, not an API choice) |
| 12 | **Embeddings on D3 3.5 (2026-11-19, SciFact 5183 docs + 300 claims, batch 32).** NLContextualEmbedding (512 dims, mean pooling in the package's Swift code): nDCG@10 **0.135** [0.104–0.167], recall@10 0.203, against 0.618–0.639 for MiniLM and EmbeddingGemma on the same phone; identical through expo-ai-kit. The vectors are nearly parallel (pairwise cosine of document vectors 0.89–0.98, mean 0.95, unnormalised norm ≈ 2.5): the system model gives contextual token embeddings for downstream fine-tuning, not sentence-similarity embeddings, so cosine retrieval does not work. Speed 19.2 ms per text (batch of 32 docs 613 ms), load 38 ms, peak 89 MB | `bench/results/runs/2026-11-19-d3-embed/` | report it as a feature extractor, not a retrieval embedder; a user needing search on iOS has to ship a model (MiniLM via RNE/llama.rn, EmbeddingGemma via LiteRT-LM) |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B1 (2026-11-06, one subagent + closing run) | ~0.25 h wall (13:05–13:20) + ~5 min (13:55–14:00, llm/structured re-run) | ~75 + ~8 tool calls | 3 (iOS simulator debug, iPhone Release, Android `assembleDebug` check); no rebuild for the re-run | 2 (getting-started, polyfills) | 9 (README, `package.json`/podspec, `src/*.ts` specs + `ai-sdk.ts`, native transcription, embeddings, LLM generation options, speech; `ai` exports; Expo winter `structuredClone`) | 0 | 1 (enable Apple Intelligence on the phone and wait for the model download) |

Notes: the docs site describes a newer release, so the 0.12.0 TypeScript source was the real reference (counted as source lookups). Most time went to the two simulator problems (polyfill crash, Foundation Models host inference), not to the API.

## Known limitations

- iOS only; the JS module throws at import on Android (lazy `require` needed).
- Foundation Models: iOS 26+, Apple Intelligence on, model downloaded; no availability reason in 0.12.0; no token usage; structured output not streamable; no images; sampling greedy unless topK/topP are passed.
- Transcription: whole file only (no live / partial results), first call can return empty (finding 4), unavailable on the iOS 27 simulator.
- Speech: one WAV per call (no streaming, no first-audio time), default system voice for the locale unless a voice id is passed.
- Embeddings: `NLContextualEmbedding` mean-pooled, 512-d for English on the iPhone 17 (max sequence 256 tokens); all texts in one native call; assets not available on the simulator.
- No compute-unit control or report for any family (`backend.kind = system`).
- Structured output needs a `title` on every object of the schema, otherwise nested objects fail to deserialize (finding 10); the adapter adds them.

## Measurement settings (pre-measurement fixes, 2026-11-10)

- `input.params.thinking = 'n/a'` (Foundation Models). Structured: `ttftMs` null with `ttftBasis = 'none'` (the package cannot stream structured output); `maxNewTokens` 512 in measure mode. Embed writes full vectors in measure mode.

## Tool calling (2026-12-11)

Adapter `@react-native-ai/apple/tools` (`adapters/apple/tools.ts`), added after the D3 measurements; run
`2026-12-11-wrapper-tools`, iPhone 17, build `1211u`.

- **API.** Tools are passed twice, as the README shows: `createAppleProvider({ availableTools })` and
  `generateText({ tools })`. Natively each tool becomes a Foundation Models `Tool` (`JSITool`); the framework decides on the
  call, decodes the arguments against a generation schema built from the tool's JSON Schema (guided generation) and calls
  back into JS, where the provider runs the tool's `execute`. The package parses no text. The adapter records calls in
  `execute`; the provider also returns them as `tool-call` / `tool-result` parts (`output.libraryToolCalls`).
- **The framework owns the loop.** After a tool result the model continues inside the same `generateText` call. With the
  stub result used for BFCL (`not executed (single-turn measurement)`) it repeated the same call turn after turn until
  `Exceeded model context window size` (pilot: about 60 calls and 45 s for one case). In measure mode the adapter therefore
  refuses the first call of a later turn, which ends the loop; first-turn calls are `step: 0`. The timed run is the first
  turn, a 150 ms stub wait and, when the model asks again, one more short turn; `params.timeToFirstCallMs` is the time to
  the call.
- **Schema.** Object schemas need a `title` (finding 10), so the adapter adds one to the argument schema of every tool.
- **Tool names with a dot** (63 of the 100 BFCL cases) are accepted. Both spellings are measured (`loadOpts.toolNames`:
  `original`, `underscore`); results always carry the BFCL name. In the pilot on build `1211u` one case with two array
  arguments (`simple_123`) failed with `Failed to deserialize a Generable type from model output` under both spellings;
  expo-ai and expo-local-llm returned a call for the same case.
- **Result:** 80 % with either name spelling. One case of 200 failed in the library (`Failed to deserialize a Generable type from model output`, `simple_123`, BFCL names).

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

The expo-ai-kit rows above were measured on package 0.19.0. On 0.18.2, the version of its other measurements, Qwen3 1.7B
scores 88 % [81, 94] on both phones and Apple Foundation Models 87 % (run `2026-12-15-aikit018-tools`, see
`expo-ai-kit.md`).

All rows other than the two Qwen3 rows run Apple Foundation Models. "Whole run" of the three native-tool wrappers includes
the 150 ms stub wait and whatever the framework generated after the stub result; expo-ai-kit runs exactly one model turn
(plus repairs), so its whole-run time is the time to the call. Library errors count as failed cases. Every Apple
Foundation Models case produced a call or an error; in about a third of the cases the model asked for the tool again
after the stub and the loop was stopped. The differences between the Apple Foundation Models rows of 80 to 87 % are
inside each other's intervals and were not tested pairwise.
