# expo-ai 0.1.2: install and adaptation log

Variant: `main` (existing binary "Bench main", `com.swmansion.bench.main` on both platforms). Pinned: `expo-ai@0.1.2` (npm, published
2026-10-27; source `expo/expo` `packages/expo-ai`; peers `expo *`, `react-native *`; no JS dependencies; npm `latest` is already
0.2.0 from 2026-11-03, not used). App: Expo SDK 58.0.23, RN 0.88.1, Xcode 27.1. Session B11, 2026-11-09.

Engines: the OS model only, no model choice ("Third-party model backends are not included"). iOS = Apple Foundation Models
(`SystemLanguageModel.default`, iOS 26+, weak-linked `FoundationModels`; pod `ExpoAI`, platform iOS 16.4). Android = ML Kit GenAI
Prompt API `com.google.mlkit:genai-prompt:1.0.0-beta4` (Gemini Nano via AICore) plus `kotlinx-coroutines-android:1.11.0`. B7/B8 use
`1.0.0-beta2` of the same artifact (finding 6). The package does not use the Vercel AI SDK, so `apps/rn/polyfills.ts` is not involved.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `main`. Builds, all on the first try: iOS simulator debug (4 min 04 s, full
  rebuild after a fresh prebuild), iPhone 17 Release (arm64, team APPLE_TEAM_1, existing profile `com.swmansion.bench.main` valid to
  2026-11-13, empty entitlements, 4 min 17 s, .app 151 MB, the same as B10), Android debug (arm64, 4 min 19 s, APK 255 MB) and
  Android release (arm64, R8, 4 min, APK 188 MB; both sizes the same as B10 after rounding). The release APK runs on the
  Galaxy S23 and reaches ML Kit: the package's consumer ProGuard rule (ML Kit `CommonComponentRegistrar` constructor) is enough
- [x] model files: none. Manifest entries reused: `apple-foundation-models-system` (B1) on iOS and
  `mlkit-genai-prompt-gemini-nano-system` (B7) on Android. It is the same OS-managed Gemini Nano; only the ML Kit client version
  differs (beta4), so no new entry
- [x] one adapter per family with a passing smoke: **llm and structured pass on the iPhone 17** (Apple FM, constrained structured
  output, both streamed). On the iOS 27 simulator they fail at generation (as B1 (a) / B8 (a)). On Android both fail at load:
  `unavailable(model-unavailable)` (no Gemini Nano / AICore) on the emulator and on the S23
- [x] result JSON validates (21 files), `backend` = `system` + `evidence: config` (the package reports provider and model id
  only: `apple-foundation-models`, `model: null`)
- [x] simulator / emulator: **no** on both. iOS sim: availability `available`, generation `ERR_GENERATION_FAILED`
  (`LanguageModelError -1`). Android emulator: `model-unavailable`
- [x] install log, adaptation log, known limitations (below)

## Status per family

Plans `smoke-2026-11-09-b11-expo-ai-<target>[-control|-locked|-release-locked]`. Load = `loadWarmMs` (availability check only,
there is no model to load). All times are in ms, from single smoke runs.

| Family | Adapter id | Model | iOS 27 simulator (debug) | Android emulator (debug) | Galaxy S23 (debug / release) | iPhone 17, iOS 26.5.2 (Release) |
|---|---|---|---|---|---|---|
| llm | `expo-ai/llm` | Apple FM / Gemini Nano | **fail at run**: `ERR_GENERATION_FAILED: Calling the 'generateAsync' function has failed → Caused by: … (FoundationModels.LanguageModelError error -1.)` (load passed, `available`, `contextTokens` 4096) | **fail at load**: `getAvailabilityAsync()` = `unavailable(model-unavailable)`; `createSessionAsync()` rejects `ERR_MODEL_UNAVAILABLE` | debug (phone locked): **fail at load** `ERR_APP_BACKGROUND` (finding 5); release: **fail at load** `model-unavailable`, as on the emulator | **pass** "Paris", load 1.0, e2e 1499, TTFT 1449 (first FM call of the process); control (after B1 and B8 adapters): e2e 206, TTFT 160 |
| structured | `expo-ai/structured` | same | **fail at run**: same `LanguageModelError -1` | **fail at load**: same `model-unavailable` | same as llm on each build | **pass** `{"city":"Krakow","age":34,"name":"Anna"}`, `format: constrained`, schema-valid, e2e 412, **TTFT 253** (2 raw JSON text snapshots); control: e2e 392, TTFT 238 |

Full Android error (emulator, S23 release): `expo-ai llm: model not available (getAvailabilityAsync() sequence
unavailable(model-unavailable); createSessionAsync() rejected: ERR_MODEL_UNAVAILABLE: The requested system language model is
unavailable. The device provides no on-device model, or its system configuration is not ready. (reason: model-unavailable).)`.
The Kotlin backend maps every ML Kit `FeatureStatus` other than AVAILABLE / DOWNLOADABLE / DOWNLOADING to `model-unavailable`.
Neither device has `com.google.android.aicore` (`pm list packages --user 0`).

Control (`ios-iphone-17-control`, same binary, one plan): `@react-native-ai/apple/llm` (B1) e2e 354 / TTFT 321 (the first FM call
of that process), `expo-local-llm/llm` (B8) 201 / 170, `expo-ai/llm` 206 / 160, `expo-local-llm/structured` 334 / 258,
`expo-ai/structured` 392 / 238. Three Foundation Models wrappers coexist in `main`. On Android every plan also ran the two B8
adapters: they still report `notEligible` and `ERR_RESPONSE_FORMAT_NOT_SUPPORTED`, now on ML Kit beta4 (finding 6).

Evidence: `bench/results/smoke/{ios-simulator,ios-iphone-17,android-emulator,android-galaxy-s23}/smoke-2026-11-09-b11-expo-ai-*`
(21 JSONs, all valid). Simulator console log with the host error (`unknown special token: com.apple.fm.language.safety_guardrail`,
`UnifiedAssetFramework Code=5000`): `/tmp/b11-logs/sim-console-smoke-2026-11-09-b11-expo-ai-ios-simulator.log`.

## Install log

Official guide (https://docs.expo.dev/versions/unversioned/sdk/ai/, read 2026-11-09; the package's `homepage`
https://docs.expo.dev/versions/latest/sdk/ai returns 404, finding 9): 1) `npx expo install expo-ai`; 2) a new development build
(Xcode 26.4+; iOS deployment target 16.4+, generation needs iOS 26 at runtime; not in Expo Go); 3) Android: install
`expo-build-properties`; 4) `expo-build-properties` with Android `minSdkVersion` 26 and `kotlinVersion` "2.2.21" ("keep higher
compatible versions"). The README adds that the private preview "requires the corrected Android template from this checkout" so the
Kotlin version setting reaches the compiler.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install --workspace bench/apps/rn --save-exact --legacy-peer-deps expo-ai@0.1.2` | no | the package was already listed under `main` in `variants.json`. npm again dropped 488 lockfile lines (auto-installed peers of other variants, B9 (a)); lockfile restored from git and the `expo-ai` entries merged by hand (+11 lines) |
| 2 | Deployment targets / minSdk | no change | app already on iOS 17.0 and Android minSdk 26 |
| 3 | Kotlin ≥ 2.2.21 | no change | B10's `react-native-litert-lm` config plugin already sets `android.kotlinVersion=2.3.0`, and the generated `android/build.gradle` reads it (that is the "corrected template") |
| 4 | `node scripts/variant.js main`, `BENCH_VARIANT=main expo prebuild --clean` | — | pod `ExpoAI (0.1.2)`, no script phase, no download |
| 5 | iOS simulator debug (xcodebuild, DerivedData `/tmp/bench-ios-sim-dd-b11`) | — | first try |
| 6 | iPhone Release (xcodebuild, `BENCH_VARIANT=main`, `ARCHS=arm64`, `DEVELOPMENT_TEAM=APPLE_TEAM_1`, `CODE_SIGN_ENTITLEMENTS=/tmp/empty.entitlements`, DerivedData `/tmp/bench-ios-iphone-dd-b11`) | — | first try; installed over the B10 Release with `devicectl` |
| 7 | Android `assembleDebug` / `assembleRelease` (`-PreactNativeArchitectures=arm64-v8a`) | — | first try each; no keep rule needed (`consumerProguardFiles`). The AGP 9 warning "The 'org.jetbrains.kotlin.android' plugin in project ':expo-ai' is no longer required" is harmless |

Edits outside app code: 0 (no Podfile, Gradle, Info.plist, entitlements, ProGuard or min SDK change).

Blockers: none in the build. Operational issues:
1. Metro served the previous bundle after an adapter edit (broken watchman, known toolchain issue): restart with `expo start --clear`.
2. Galaxy S23 debug run with the phone locked (PIN bouncer): `ERR_APP_BACKGROUND` already from `getAvailabilityAsync()` (finding 5).
   It cannot be fixed from the host without the PIN (`wm dismiss-keyguard` stops at the bouncer). The release run on the same
   locked phone happened to win the lifecycle race and read the real status (`model-unavailable`).

## API used per family

| Family | Call | Notes |
|---|---|---|
| both (load) | `getAvailabilityAsync()` (+ `prepareAsync({ allowDownload: true })` if Android reports `downloadable`); when not `available`, `createSessionAsync()` is called once to record the package's own error code and text | `getAvailabilityAsync` never downloads; Apple manages preparation in Settings. Result: `{ status, capabilities: { provider, model, constrainedOutput, runtimeToolDeclarations, images, imageTools, contextTokens } }` or `{ status: 'unavailable', reason }` |
| llm | `createSessionAsync({ instructions })`, `for await (event of session.generateStream(prompt, { maximumOutputTokens }))`, `session.dispose()` | one fresh session per run (like the one-shot `generateAsync`). `text` events are cumulative snapshots; the adapter passes the new suffix to `onPartial`, so TTFT = first non-empty snapshot. The stream ends with one `result` event: `{ value, provider, model, format, usage }` |
| structured | `createSessionAsync()` + `session.generateStream(prompt, { schema, maximumOutputTokens })` | the schema is a closed JSON Schema subset (finding 3), converted by `toModelSchema`. Apple: `constrainedOutput: supported` → `DynamicGenerationSchema`, `format: 'constrained'`, raw JSON text snapshots stream. Android (not reachable here): library validation with bounded repairs, `format: 'validated'`. The validated `result.value` is re-validated with `jsonschema` |

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | iPhone 17: both families pass. llm cold e2e 1499 / TTFT 1449 (first FM call of the process; one text snapshot "Paris"), warm 206 / 160; structured 412 / 253 and 392 / 238 warm, constrained and streamed (2 raw JSON text snapshots) | iPhone results | same order as B8 (warm llm 195 / 169, structured 390 / 278); warm-up needed before measurements (B8 (g)) |
| 2 | **No sampling control at all**: request options are only `images`, `signal`, `timeoutMs`, `maximumToolCalls`, `maximumSteps`, `maximumRetries`, `maximumOutputTokens`, `beforeTool`; any other key rejects with `ERR_OPTIONS_INVALID`. Swift passes `GenerationOptions(maximumResponseTokens:)` only, so Apple's default (random) sampling at its default temperature. B1 = greedy, B8 = temperature 0 | `src/LanguageModelSession.ts validateRequestOptions`, `ios/FoundationModelsBackend.swift` | the only one of the three FM wrappers without a deterministic mode; must be noted next to every FM comparison |
| 3 | Schema dialect: a closed JSON Schema subset (`additionalProperties: false` required on every object, `required` supported, `enum`, numeric `minimum`/`maximum`, `minItems`/`maxItems`; no null, unions, `$ref`, patterns; unknown keywords → `ERR_SCHEMA_UNSUPPORTED`; ≤ 32 levels, ≤ 1024 nodes). Closer to the bench's JSON Schema than B8's field map; the adapter only adds `additionalProperties: false` | `src/LanguageModels.types.ts`, `src/schema.ts` | conversion for C2 is mechanical; optional fields work (unlike B8) |
| 4 | Token usage: on iOS 26.5 `inputTokens` / `outputTokens` are `null` (measured counts need iOS 27 **and** an Xcode 27 build, `#if compiler(>=6.4)`); `usage.contextTokens` is filled (24 for llm, 127 for structured: transcript size after the turn, not output tokens) and `capabilities.contextTokens` = 4096. The adapters store `usage` in `input.params` and set `tokens` only when the provider reports input/output | iPhone results | first FM wrapper that can return token counts, but not on the phone's iOS 26.5; recheck on iOS 27 |
| 5 | **Android foreground gate**: every native call (also `getAvailabilityAsync`) throws `ERR_APP_BACKGROUND` unless the module's flag says the Activity is RESUMED (set in `OnCreate` from `lifecycleState`, then by `OnActivityEntersForeground/Background`). With the phone locked, the debug run (bundle loaded from Metro, slow) failed with it, the release run (fast start) read the real status. B8 has no such gate | `android/.../ExpoAIModule.kt` `requireForeground`; S23 `-locked` vs `-release-locked` results | the C7 host driver must keep Android phones awake and unlocked (`svc power stayon usb` + no secure lock) for expo-ai, or results are timing-dependent |
| 6 | **Dependency side effect in `main`**: `genai-prompt:1.0.0-beta2` (expo-local-llm) resolves to `1.0.0-beta4`, and `kotlinx-coroutines-android` 1.6.4–1.10.2 resolves to 1.11.0 for the whole APK (Gradle highest-version). The B8 adapters still give the same results (`notEligible`, structured refused) on both Android devices | `./gradlew :app:dependencies --configuration releaseRuntimeClasspath` | B8 Android results in `main` are now on ML Kit beta4; record this for measurements. Not a version bump made by us, but a consequence of linking both packages in one binary |
| 7 | iOS 27 simulator: `available` with capabilities, generation fails (`ERR_GENERATION_FAILED`, `LanguageModelError -1`; host log `unknown special token: com.apple.fm.language.safety_guardrail`, `UnifiedAssetFramework Code=5000`). Same as B1 (a) and B8 (a) | sim results + console log | the simulator is not usable for Apple FM in this setup |
| 8 | Android: Gemini Nano `model-unavailable` on the emulator and the S23 (no AICore), so generation could not be exercised. Unlike B8, structured output and tools are not refused on Android: they would run in library mode (validate + up to `maximumRetries` repairs, default 1; tools via a bounded library loop) | Android results, `src/LanguageModelSession.ts` (`compatibility`) | a Gemini Nano phone is needed; on Android structured would be `validated`, not constrained, and costs extra model calls on repair |
| 9 | Docs: the package's `homepage` (`docs.expo.dev/versions/latest/sdk/ai`) is 404 because the page exists only under `unversioned`; the README still says "This package is unpublished" and "private preview", links the docs as a repo-relative `.mdx` path, and the guide's alpha banner warns of frequent breaking changes (0.2.0 followed a week later) | curl, README | docs lookups went to the GitHub source of the mdx page |
| 10 | Availability reasons are explicit (`unsupported-device`, `intelligence-disabled`, `not-ready`, `unsupported-language`, `unsupported-os`, `model-unavailable`, `module-unavailable`) with plain-language text in the errors; the JS uses `requireOptionalNativeModule`, so importing it without the native module is safe | `ios/ExpoAIModule.swift`, `src/availability.ts` | better diagnostics than B1 (boolean) and B8 (enum without text) |
| 11 | No backend report: `provider: "apple-foundation-models"`, `model: null`; compute unit not exposed | results | backend recorded as `system` + `evidence: config` (decision 6 in `bench/docs/PLAN.md`) |
| 12 | Each session creation calls `getAvailabilityAsync` again, and so does the one-shot `generateAsync`; with a fresh session per run that check is inside `e2eMs` (≈ 1 ms on the iPhone, the measured load time) | `src/LanguageModels.ts openSessionAsync` | negligible on iOS; on Android it is an ML Kit `checkStatus()` call, to be checked on a Nano device |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B11 (2026-11-09, one subagent) | ~35 min wall (14:15–14:50) | ~70 tool calls | 4: iOS sim debug, iPhone Release, Android debug, Android release (all first try); prebuilds: 1 full | 2 (README; guide page `ai.mdx` from GitHub after the 404) | 8 (package.json / module config / podspec / build.gradle + ProGuard; `index.ts`, `LanguageModels.ts` + types, `generate.ts`, `LanguageModelSession.ts`, `schema.ts`, `availability.ts`; Swift `FoundationModelsBackend` + `ExpoAIModule`; Kotlin `ExpoAIModule` + `LanguageModelBackend`) | 0 (tsc passed first time) | 0 done, 1 wanted (unlock the S23 for a clean debug run, optional) |

Notes: one self-inflicted false lead: a truncated file listing (`find … | head -100`) made the Android sources look missing from the
tarball. The successful Gradle build showed they are present (11 files in `android/src/main`). No time lost to builds.

## Known limitations

- OS model only; no downloadable models, no model or compute-unit choice, no backend report.
- No sampling options (no temperature, top-K or greedy): every run uses the provider's default sampling.
- iOS needs iOS 26+ with Apple Intelligence enabled and the model ready; the simulator fails in this setup (finding 7). Token counts
  need iOS 27 and an Xcode 27 build; on iOS 26.5 only `contextTokens`.
- Android needs a Gemini Nano / AICore device (none available here) and a foreground, resumed Activity for every call
  (`ERR_APP_BACKGROUND`, finding 5). Structured output and tools on Android are library-validated, not constrained.
- Alpha / private preview: frequent breaking changes announced; 0.2.0 already out.

## Comparison with B1 and B8 (Apple FM wrappers)

| | B1 `@react-native-ai/apple` 0.12.0 | B8 `expo-local-llm` 0.8.1 | B11 `expo-ai` 0.1.2 |
|---|---|---|---|
| Android | no code | Gemini Nano (ML Kit beta2, now beta4 in `main`); structured and tools refused | Gemini Nano (ML Kit beta4); structured and tools in library mode; foreground gate |
| llm streaming / TTFT | yes (AI SDK `fullStream`) | yes (`token` deltas) | yes (cumulative snapshots) |
| structured mode | constrained, **no streaming** (no TTFT) | constrained, streamed partial JSON | constrained, streamed raw JSON text |
| schema input | JSON Schema (AI SDK `jsonSchema`) | own field map, all fields required | closed JSON Schema subset, `required` supported |
| sampling | greedy (temperature 0, no topK/topP) | temperature 0 + Apple default mode; topK → random | none exposed (Apple default) |
| token counts | 0/0 hard-coded | none | input/output on iOS 27 + Xcode 27 only; `contextTokens` on iOS 26.4+ |
| availability detail | boolean | enum | status + reason + capabilities |
| thinking | n/a (Apple FM has no thinking mode) | n/a | n/a (`reasoningTokens` field exists, iOS 27) |
| iPhone 17 llm e2e / TTFT (control runs) | 354 / 321 (first FM call of the B11 control; 590 in the B8 control) | 195 / 169 (B8), 201 / 170 (B11) | 206 / 160 |
| iPhone 17 structured e2e / TTFT | 363 / – | 390 / 278 | 392 / 238 |

## Measurement settings (pre-measurement fixes, 2026-11-10)

- `input.params.thinking = 'n/a'` (system models). Structured `maxNewTokens` (`maximumOutputTokens`) 512 in measure mode; llm and structured stream (`ttftBasis = 'stream'`).

## Tool calling (2026-12-11)

Adapter `expo-ai/tools` (`adapters/expo-ai/tools.ts`), added after the D3 measurements; run `2026-12-11-wrapper-tools`,
iPhone 17, build `1211u`.

- **API.** `createSessionAsync({ tools })` + `session.generateStream(prompt, { maximumToolCalls })`. On Apple
  (`runtimeToolDeclarations: supported`) the tools are Foundation Models tools; the package validates the decoded arguments
  and calls the tool's `execute(input, context)`, where the adapter records the call. `tool-start` / `tool-end` events
  carry the tool name only.
- **Two package rules shape the BFCL input.** Tool names must match `^[A-Za-z_][A-Za-z0-9_]{0,63}$` (`src/tools.ts`), so a
  name with a dot is rejected with `ERR_OPTIONS_INVALID`; the adapter sends `a_b` for `a.b` (63 of the 100 cases) and
  reports the BFCL name. The argument schema must be the package's closed subset: `toModelSchema` drops `default` /
  `optional`, adds `additionalProperties: false` and keeps `required` only for declared properties.
- **Loop and timing** as for the other Apple wrappers: the framework owns the loop, the adapter refuses the first call of a
  later turn in measure mode (the package then throws `ERR_TOOL_FAILED`, kept out of the result as `loopStopped`). Without
  that stop one pilot case ended in `ERR_TOOL_CALL_LIMIT` after 4 calls.
- **No sampling control** (finding 2), so two runs can differ; the full plan is run twice.
- **Result:** 82 % and 81 % in the two passes. Three cases of 200 ended in `ERR_RESPONSE_INVALID` from the package.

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
