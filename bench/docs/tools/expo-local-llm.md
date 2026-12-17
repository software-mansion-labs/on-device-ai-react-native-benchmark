# expo-local-llm 0.8.1: install and adaptation log

Variant: `main` (existing binary "Bench main", `com.swmansion.bench.main` on both platforms). Pinned: `expo-local-llm@0.8.1`
(GitHub `GijungKim/expo-local-llm`; zero runtime dependencies; peers `expo >=52`, `react >=18`, `react-native >=0.76`).
App: Expo SDK 58.0.23, RN 0.88.1, Xcode 27.2. Session B8, 2026-11-09.

Engines: the OS model only, no model choice. iOS = Apple Foundation Models (`SystemLanguageModel.default`, iOS 26+, weak-linked
`FoundationModels`; the module loads from iOS 16.4). Android = ML Kit GenAI Prompt API `com.google.mlkit:genai-prompt:1.0.0-beta2`
(Gemini Nano via AICore), flagged `experimental: true` by the package itself. It is the same Maven artifact expo-ai-kit (B7) uses
for its `mlkit` built-in model. The package does not use the Vercel AI SDK, so `apps/rn/polyfills.ts` is not involved.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `main`. Builds: iOS simulator debug (64 s), iPhone 17 Release (arm64, team
  APPLE_TEAM_1, existing profile `com.swmansion.bench.main` valid to 2026-11-13, empty entitlements, .app 87 MB, was 85 MB after B3),
  Android debug (arm64, 230 MB) and Android release (arm64, R8, 162 MB). The release APK runs on the Galaxy S23 with the same result as
  debug: the package's consumer ProGuard rule (ML Kit `ComponentRegistrar` constructors) is enough
- [x] model files: none. Manifest entries reused: `apple-foundation-models-system` (B1) on iOS and
  `mlkit-genai-prompt-gemini-nano-system` (B7) on Android
- [x] one adapter per family with a passing smoke: **llm and structured pass on the iPhone 17** (Apple FM, constrained structured
  output). They fail on the iOS 27 simulator (host inference, as B1 (a)). On Android they fail with the exact package errors:
  Gemini Nano `notEligible` on both devices, and structured output is refused by the package on Android whatever the model state
- [x] result JSON validates (13 files), `backend` = `system` + `evidence: config` (the package reports nothing)
- [x] simulator / emulator: **no** on both. iOS sim: availability says `available`, generation fails (finding 1). Android emulator:
  `notEligible` (no AICore)
- [x] install log, adaptation log, known limitations (below)

## Status per family

Plans `smoke-2026-11-09-b8-local-llm-<target>[-control|-release]`. Load = `loadWarmMs` (availability check only, no model to load).
All times are in ms, from single cold smoke runs.

| Family | Adapter id | Model | iOS 27 simulator (debug) | Android emulator (debug) | Galaxy S23 (debug / release) | iPhone 17, iOS 26.5.2 (Release) |
|---|---|---|---|---|---|---|
| llm | `expo-local-llm/llm` | Apple FM / Gemini Nano | **fail at run**: `ERR_GENERATION_FAILED: … (FoundationModels.LanguageModelError error -1.)` (load passed: `getAvailability() = available`) | **fail at load**: `getAvailability() = notEligible` (sequence `unknown -> notEligible`) | **fail at load**, the same `notEligible`, debug and release | **pass** "Paris", load 0.6, e2e 1437, TTFT 1409 (first FM call of the process); control run after the B1 adapter: e2e 195, TTFT 169 |
| structured | `expo-local-llm/structured` | same | **fail at run**: same `LanguageModelError -1` | **fail at load**: `ERR_RESPONSE_FORMAT_NOT_SUPPORTED: Call to function 'LLMSession.constructor' has been rejected. → Caused by: Structured JSON output is not supported on Android yet` | **fail at load**, same error, debug and release | **pass** `{"name":"Anna","city":"Krakow","age":34}` parse native, e2e 436, **TTFT 305** (3 partial JSON events); control: e2e 390, TTFT 278 |

Full Android llm error: `expo-local-llm llm: model not available (getAvailability() = notEligible; sequence unknown -> notEligible;
getCapabilities() = {"platform":"android","backend":"geminiNano","status":"available","text":true,"streaming":true,"tools":false,
"structuredOutput":false,"structuredOutputMode":"unsupported","experimental":true}). ML Kit GenAI Prompt API: notEligible =
FeatureStatus.UNAVAILABLE (no Gemini Nano / AICore on this device).` Neither the emulator (Pixel 9 Pro XL image, API 36) nor the S23
has the `com.google.android.aicore` package installed.

Control (`ios-iphone-17-control`): `@react-native-ai/apple/llm` (B1) and both expo-local-llm adapters in one plan, same binary: all pass
(B1 llm e2e 590). Two Foundation Models wrappers coexist in `main`.

Evidence: `bench/results/smoke/{ios-simulator,ios-iphone-17,android-emulator,android-galaxy-s23}/smoke-2026-11-09-b8-local-llm-*`
(13 JSONs, all valid). Simulator console log with the host error: `/tmp/b8-logs/sim-console-smoke-2026-11-09-b8-local-llm-ios-simulator.log`.

## Install log

Official guide (README, "Quick start" + "Requirements"): 1) `npx expo install expo-local-llm expo-dev-client expo-build-properties`;
2) `expo-build-properties` with iOS `deploymentTarget` 16.4 and Android `minSdkVersion` 26; 3) a development build
(`npx expo run:ios --device`); 4) Expo SDK 57 only: `enableSceneSupport` for Xcode 27 (SDK 58 adopts the scene lifecycle by default).

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install --workspace bench/apps/rn --save-exact expo-local-llm@0.8.1` | no | `expo-dev-client` and `expo-build-properties` were already in the app. The package was already listed under `main` in `variants.json` |
| 2 | Deployment targets | no change | the app already targets iOS 17.0 and Android minSdk 26 (`app.config.ts`) |
| 3 | Scene support | no change | Expo SDK 58 default; the Xcode 27 build launched |
| 4 | `node scripts/variant.js main`, `BENCH_VARIANT=main expo prebuild --clean`, `pod install` | — | `ExpoLocalLlm (0.8.1)` pod, no script phase, no download |
| 5 | iOS simulator debug (xcodebuild, DerivedData `/tmp/bench-ios-sim-dd-b8`) | — | first try |
| 6 | iPhone Release (xcodebuild, `BENCH_VARIANT=main`, `ARCHS=arm64`, `DEVELOPMENT_TEAM=APPLE_TEAM_1`, `CODE_SIGN_ENTITLEMENTS=/tmp/empty.entitlements`, DerivedData `/tmp/bench-ios-iphone-dd-b8`) | — | first try; the existing Xcode-managed profile for `com.swmansion.bench.main` (expires 2026-11-13) is used without an Xcode account |
| 7 | Android `assembleDebug` / `assembleRelease` (arm64) | — | first try each; no keep rule needed (the package ships `consumerProguardFiles`) |

Edits outside app code: 0 (no Podfile, Gradle, Info.plist, entitlements, ProGuard or min SDK change).

## API used per family

| Family | Call | Notes |
|---|---|---|
| both (load) | `getModuleDiagnostics()`, `getCapabilities()`, `ExpoLocalLlmModule.getAvailability()` (+ `availabilityChange` event on Android, `downloadModel()` if `downloadRequired`) | iOS reads availability synchronously. On Android the first call returns the cached `unknown` and refreshes it asynchronously, so the adapter waits for the event, as the README asks low-level callers to do |
| llm | `createLLMSession({ instructions?, options: { temperature: 0, maxTokens } })`, `session.addListener('token', …)`, `session.streamResponse(prompt)`, `session.release()` | one fresh session per run (like the package's one-shot `generate()`); `token` events carry the delta, so TTFT is measured |
| structured | `createLLMSession({ responseFormat: 'json', schema, options })` + `streamResponse`, listeners on `partial` and `token`; `JSON.parse` + `validateStructuredOutput` + `jsonschema` re-validation | the package takes its own schema format (field map, every field required), not JSON Schema, so the adapter converts the bench's JSON Schema subset (`toLocalSchema`) and checks it with `validateSchema`. iOS: the schema becomes a `DynamicGenerationSchema` (guided generation, constrained). `load` creates and releases one JSON-mode session first, so on Android the result records the package's structural refusal and not just "Gemini Nano unavailable" |

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | iOS 27 simulator on the macOS 26.6.2 host: `getAvailability()` returns `available` (and the B1 `apple.isAvailable()` agrees), but every generation fails with `LanguageModelError -1`. The host log shows the cause already known from B1 (a): `Encountered an unknown special token: com.apple.fm.language.safety_guardrail` and `UnifiedAssetFramework Code=5000 "There are no underlying assets…"`. The package maps it to `ERR_GENERATION_FAILED`. The README says "An iPhone simulator can run Foundation Models when the host Mac has Apple Intelligence enabled"; that does not hold for this runtime/host pair | sim results + console log | the simulator is no use for Apple FM here; availability is not a readiness proof |
| 2 | Android structured output and tools are refused in the native `LLMSession` constructor (`ERR_RESPONSE_FORMAT_NOT_SUPPORTED`, `ERR_TOOL_NOT_SUPPORTED`) whatever the model state, and `getCapabilities()` says `structuredOutput: false` up front. The JS `generateObject()` refuses earlier, before native code | Android results, `android/.../ExpoLocalLlmModule.kt` | expo-local-llm structured is iOS-only by design; on Android it is "not supported", not "Nano unavailable" |
| 3 | Gemini Nano `notEligible` (`FeatureStatus.UNAVAILABLE`) on the emulator and the Galaxy S23 (Android 17), in debug and in release (R8). `com.google.android.aicore` is not installed on either. This is the same ML Kit artifact (`genai-prompt 1.0.0-beta2`) as expo-ai-kit B7, with the same outcome | `pm list packages --user 0` | Android generation in this package could not be exercised on any device we have. A Pixel 9+ / Galaxy S25+ class phone would be needed |
| 4 | Android availability is asynchronous: the first `getAvailability()` returns `unknown` (cached), the real status arrives via `availabilityChange` (~0.1–1 s here). A caller that trusts the first synchronous read sees `unknown` | `availability` sequence in the error text | the adapter waits for the event (20 s timeout) |
| 5 | Structured output **streams** on iOS (partial JSON `partial` events: 3 for the smoke), so TTFT is measurable (305 ms of 436 ms), unlike B1 (`@react-native-ai/apple`: "Streaming JSON responses is not yet supported") and B7 (prompt + repair loop, no streaming). Constrained decoding like B1, but the package's schema has no `required` and rejects extra properties | iPhone structured result | the first structured TTFT on Apple FM; schema conversion needed for the shared structured dataset (C2) |
| 6 | Sampling: only `temperature`, `maxTokens`, `topK` (topK switches to `.random(top:)`). There is no greedy mode, so `temperature: 0` with Apple's default sampling mode is the closest (B1 got `.greedy` from its native defaults). Android passes the same three to ML Kit | `ios/FoundationModelBridge.swift` `makeOptions` | note for parity with B1 / B7 at measurement time |
| 7 | First FM call of the process is slow: llm TTFT 1409 ms cold vs 169 ms in the control run after another FM adapter had run; structured 305 → 278 ms | iPhone runs | warm-up before measurements (as B1 / B7) |
| 8 | No token counts, no engine timings, no backend report: FM and ML Kit are OS-managed; backend recorded as `system` + `config` | package API | as decision 6 in `bench/docs/PLAN.md` |
| 9 | The package documents Android history replay (last 10 exchanges) and that iOS never trims the context; irrelevant for one-shot runs, relevant for a multi-turn task | README | — |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B8 (2026-11-09, one subagent) | ~20 min wall (11:43–12:03) | ~50 tool calls | 4: iOS sim debug, iPhone Release, Android debug, Android release (all first try); prebuilds: 1 full + 1 `pod install` | 1 (README; it covers the API, errors, platform table) | 7 (JS `src/` index / LLMSession / capabilities / module / errors / types / validateSchema; iOS module + podspec + `FoundationModelBridge` + `GenerationSchemaBuilder` + `LLMSession` streaming; Android `build.gradle` + proguard + module + `LLMSession`) | 0 (tsc passed first time) | 0 |

## Known limitations

- OS model only; no downloadable models, no model or compute-unit choice, no backend report.
- iOS needs iOS 26+ with Apple Intelligence enabled and the model downloaded. The simulator fails in this setup (finding 1).
- Android is experimental (package flag) and needs a Gemini Nano / AICore device; structured output and tool calling are refused on Android.
- No greedy sampling option; no token counts or engine timings.
- One generation per session (`ERR_SESSION_BUSY`); the adapters use one fresh session per run.

## Measurement settings (pre-measurement fixes, 2026-11-10)

- `input.params.thinking = 'n/a'` (system models). Structured `maxTokens` 512 in measure mode; llm and structured stream (`ttftBasis = 'stream'`).

## Tool calling (2026-12-11)

Adapter `expo-local-llm/tools` (`adapters/expo-local-llm/tools.ts`), added after the D3 measurements; run
`2026-12-11-wrapper-tools`, iPhone 17, build `1211u`. iOS only: Android refuses tools at session creation (finding 2).

- **API.** The low-level path the README describes for callers outside the `useLocalLLM` hook:
  `createLLMSession({ tools })`, a listener on `toolCall` (`{ callId, toolName, arguments }`), `resolveToolCall` /
  `rejectToolCall`, `respond(prompt)`. Each tool is a Foundation Models `Tool` (`DynamicTool`) with a generation schema
  built from `parameters` (guided generation).
- **Parameter types.** The public type is a flat map of `string` (with `enum`), `number` and `boolean`
  (`ToolParameterType`), and every declared parameter is required. Against BFCL: 17 of the 100 expected calls have an
  array or object argument, which cannot be declared, and 83 cases have optional parameters, which the model must fill.
  The adapter measures two settings (`loadOpts.paramTypes`): `documented` (integer as `number`, an array or object argument
  declared as a plain `string`, listed in `params.undeclarableParams`) and `native` (the JSON Schema types passed through;
  the iOS `GenerationSchemaBuilder` also builds `integer`, `array` and nested `object`, although the TypeScript types and
  the README do not offer them). In the `documented` pilot the model wrote `"John and Alice"` for a list of two names.
- **Tool names with a dot** are accepted; both spellings are measured (`loadOpts.toolNames`).
- **Loop and timing** as for the other Apple wrappers: framework-owned loop, the adapter rejects the first call of a later
  turn in measure mode (`rejectToolCall`), `params.timeToFirstCallMs` is the time to the call.
- **Result:** 70 to 72 % with the documented parameter types and 83 to 84 % with the JSON Schema types passed through; the name spelling makes no visible difference.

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
