# @react-native-ai/llama 0.12.0: install and adaptation log

> The measurements used in the comparison are on 0.12.0. `package.json` currently has 0.13.0, from a later control run (see the section on 0.13.0).

Variant: **`main`** since 2026-11-09 (merged; the B9 smoke below ran in the planned `callstack` binary "Bench callstack", `com.swmansion.bench.callstack`, see "Merge into main"). Pinned:
`@react-native-ai/llama@0.12.0` (callstackincubator/ai; the latest on npm, published 2026-01-28), installed with `--save-exact`.
Package deps: `@ai-sdk/provider ^3.0.5`, `@ai-sdk/provider-utils ^4.0.1` (AI SDK v6 provider spec `LanguageModelV3`, matching the
installed `ai@6.0.323`), `zod ^4`, `react-native-blob-util ^0.24.5`; peers `llama.rn ^0.10.1`, `react-native >=0.76`.
**Run against llama.rn 0.13.0-rc.9** (the workspace pin from B3), not its peer range (finding 1; fixed upstream: `@react-native-ai/llama` 0.13.0 of 2026-11-11 accepts llama.rn 0.13). App: Expo SDK 58.0.23,
RN 0.88.1, Xcode 27.2. Session B9, 2026-11-09.

Adapter ids: `@react-native-ai/llama/{llm,vlm,structured,tools}` (files
`bench/apps/rn/src/adapters/rnai-llama/{common,llm,vlm,structured,tools,index}.ts`, registered for `BENCH_VARIANT === 'callstack'`).
Same models, smoke inputs and sanity checks as B3 llama.rn (Qwen3 1.7B Q4_0 for llm / structured / tools; Gemma 4 E2B QAT Q4_0 +
mmproj for vlm). Compute mode per run-plan step `backend`, as B3: default `gpu` (the provider's own default `n_gpu_layers: 99`) and
`cpu` (`n_gpu_layers: 0`, `no_gpu_devices: true`), both passed through the provider's `contextParams`; `n_threads: 4`.

The package is **JS only** (`src/` + `lib/`, no `ios/` / `android/` folders, no podspec, no Gradle module, no config plugin): every
native line in this binary is llama.rn's (plus react-native-blob-util, already in every variant). plan 1.2 (build variants) put it in its own
variant because of the llama.rn 0.10.x peer pin; in practice it runs on llama.rn 0.13 (finding 1), so the separate binary is
needed only while npm refuses the peer (it could live in `main` with the same install workaround).

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `callstack` (new; scripts `ios:callstack[:release]`, `android:callstack[:release]`).
  Builds: iOS simulator debug (51 s), **iPhone 17 Release** (arm64, team APPLE_TEAM_2, bundle id overridden to
  `com.swmansion.bench.onnx.z5`, empty entitlements, .app 55 MB: blocker 2), Android debug (arm64, 165 MB) and **Android release**
  (arm64, R8, 122 MB) all built first time and run. No keep rule beyond B3's `com.rnllama.**` (the package adds no Java)
- [x] model files: `qwen3-1.7b-gguf-q4_0` loads on all four targets (sim/emu CPU, iPhone Metal + CPU, S23 OpenCL + CPU);
  `gemma-4-e2b-it-qat-gguf-q4_0` (model + mmproj) loads on the simulator and emulator. **Not tried on the phones** (not copied):
  the provider calls the same `initLlama` + `initMultimodal` as B3, which was memory-killed on both phones (llama-rn.md finding 6),
  and nothing in the wrapper changes the buffers
- [x] adapters: **llm, structured, vlm pass** everywhere they ran; **tools fails with the package as shipped on all four targets**
  (the model calls `get_weather({})`: the provider drops the tool's parameter schema, finding 3) and **passes on all four** with a
  12-line AI SDK middleware (`loadOpts.toolSchemaFix: true`, plans `-toolfix`). Structured passes as `parse: extracted` (the AI SDK
  itself throws `NoObjectGeneratedError`, finding 4)
- [x] result JSON validates (24 files), `backend` filled from llama.rn's own report read through the provider's `getContext()`
  plus the native init log (`offloaded N/M layers to GPU`), `evidence: library-reported`; the provider itself reports nothing
- [x] simulator / emulator: **CPU only** (simulator: Metal device attached, `0/29` offloaded, as B3; emulator: "GPU backend is not
  available")
- [x] install log, adaptation log, known limitations (below)

## Status per family

Single smoke runs, not measurements. Plans `smoke-2026-11-09-b9-rnai-llama-<target>[-suffix]`. Times in ms: load = `loadWarmMs`
(provider `prepare()`), e2e and TTFT from the harness, prefill = llama.cpp `timings.prompt_ms` (from the provider's
`providerMetadata.llama.timings`). The Mac was loaded by other processes and by parallel builds during the emulator runs (load
average ~10–20), so emulator numbers are noise.

| Family | Model | iOS 27 simulator (debug) | Android emulator (debug, arm64) | iPhone 17, iOS 26.5.2 (Release) | Galaxy S23 (release, R8) |
|---|---|---|---|---|---|
| llm | Qwen3 1.7B Q4_0 | **pass** "Paris." `cpu` (0/29): load 411, e2e 751, TTFT 657, 26/5 tok | **pass** `cpu`: load 10 738, e2e 15 639 (Mac busy) | **Metal pass** (29/29): load 491, e2e 205, TTFT 147, prefill 74; **CPU pass**: e2e 701, TTFT 614 | **OpenCL pass** (29/29, Adreno): load 21 366, e2e 1367, TTFT 1223; **CPU pass**: load 5030, e2e 531, TTFT 428 |
| structured | Qwen3 1.7B Q4_0 | **pass** `{"name":"Anna","age":34,"city":"Kraków"}`, `parse: extracted` (finding 4), e2e 3318, 82/20 tok | **pass** (extracted), e2e 15 967 | **Metal pass** e2e 534; **CPU pass** e2e 1550 | **OpenCL pass** e2e 2414; **CPU pass** e2e 1603 |
| tools (as shipped) | Qwen3 1.7B Q4_0 | **fail**: `get_weather({})`, 2 steps, final text "The current weather in Paris is 18°C" (finding 3), e2e 6809, 183/37 tok | **fail**, same call | **fail** Metal and CPU, same call (e2e 1004 / 3070) | **fail** OpenCL and CPU, same call (e2e 4546 / 3243) |
| tools (`toolSchemaFix`) | Qwen3 1.7B Q4_0 | **pass** `get_weather({"city":"Paris","unit":"celsius"})`, 2 steps, 267/49 tok, e2e 9270 | **pass**, e2e 93 845 (Mac busy) | **Metal pass** e2e 1573 (load 10 782: first launch after install, Metal kernels, B3 finding 4) | **OpenCL pass** e2e 6591 |
| vlm | Gemma 4 E2B QAT Q4_0 + mmproj | **pass** "Ice hockey", `cpu`, mmproj on CPU (`projectorUseGpu: false`), load 1121, e2e 67 541 (prefill 63 230 for 333 tokens), **110 out tokens** (thinking, finding 5) | **pass** "Ice hockey", load 62 514, e2e 412 410 (Mac busy), 131 out tokens | not run (expected fail per B3 finding 6) | not run (expected fail per B3 finding 6) |

Text answers equal B3's (same "Paris.", same person JSON; the tool call equals B3's once the schema reaches the template, and the
`toolSchemaFix` prompt is 267 tokens like B3's ~271). Backend matches B3 on every target: CPU on sim/emu, Metal 29/29 on the iPhone,
OpenCL 29/29 (`librnllama_jni_v8_2_dotprod_i8mm_hexagon_opencl`) on the S23 by default.

Evidence (all schema-valid, 24 files): `bench/results/smoke/ios-simulator/smoke-2026-11-09-b9-rnai-llama-ios-simulator-{2,toolfix}__*` (5),
`bench/results/smoke/android-emulator/smoke-2026-11-09-b9-rnai-llama-android-emulator{,-vlm,-toolfix}__*` (5),
`bench/results/smoke/ios-iphone-17/smoke-2026-11-09-b9-rnai-llama-ios-iphone-17-{metal,cpu,toolfix}__*` (7),
`bench/results/smoke/android-galaxy-s23/smoke-2026-11-09-b9-rnai-llama-android-galaxy-s23-{opencl,cpu,toolfix}__*` (7).
The emulator `vlm` step has its own plan because the first emulator plan's vlm step was killed by my next plan's `force-stop`
(own mistake, its 3 other results are kept).

Discarded runs (not copied): `smoke-2026-11-09-b9-rnai-llama-ios-simulator` (first plan, before the structured extraction fallback
and the Gemma thought-channel handling: structured `NoObjectGeneratedError`, vlm cut at 16 tokens inside Gemma's thinking with
text `<|channel>thought\n1. **Analyze the image:** …`; llm and tools identical to `-2`). Two accidental iPhone launches without a
new plan (a shell quoting error in my loop) produced no results.

## Install log

Official docs: the npm README of 0.12.0 (install `@react-native-ai/llama`, `llama.languageModel(...)`, `model.download()`,
`prepare()`, "Vercel AI SDK v5", "llama.rn >= 0.10.0-rc.0") and the docs site www.react-native-ai.dev/docs/llama
(`npm install @react-native-ai/llama llama.rn ai`, Expo plugin `llama.rn`, polyfills page, "llama.rn 0.13.0-rc.8 or newer, AI SDK
v7", `downloadModel()`, `projectorImageMaxTokens`). The README link `react-native-ai.com/docs/llama` does not resolve (DNS). The
docs site describes the unreleased next version, not 0.12.0 (finding 2).

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install @react-native-ai/llama@0.12.0 --save-exact` in `bench/apps/rn` | — | **blocker 1**: `ERESOLVE … peer llama.rn@"^0.10.1" from @react-native-ai/llama@0.12.0` (found `llama.rn@0.13.0-rc.9`) |
| 2 | Root `overrides` (`{"@react-native-ai/llama": {"llama.rn": "0.13.0-rc.9"}}`, then a top-level `"llama.rn"` override) | (reverted) | still `ERESOLVE` in the npm 10.9.8 workspace; removed |
| 3 | `--force` | (reverted) | installs **llama.rn 0.10.1 at the root** and moves our 0.13.0-rc.9 to `bench/apps/rn/node_modules`: two llama.rn copies, the provider would import 0.10's JS against 0.13's native module. Reverted |
| 4 | `--legacy-peer-deps` | — | installs correctly (`@react-native-ai/llama` + nested `react-native-blob-util@0.24.13`, llama.rn 0.13 stays single), but rewrites `package-lock.json` without every auto-installed peer (−488 lines: `@kesha-antonov/react-native-background-downloader` (B6), `@react-native/babel-preset`, `metro-config`, …) |
| 5 | Lockfile repaired by hand: the pre-install lock + the app dependency line + the two new `packages` entries | **yes (lockfile)** | `npm ci --dry-run` passes; `npm ls` reports `llama.rn@0.13.0-rc.9 invalid: "^0.10.1"` (expected). Any future `npm install` in this workspace needs `--legacy-peer-deps` or the same hand merge (known limitation) |
| 6 | `react-native-blob-util` | no change | the package's `^0.24.5` cannot dedupe with the app's `^0.25.0` (0.x caret), so npm nests 0.24.13 under the package; autolinking links only the top-level **0.25.1** (Podfile.lock `react-native-blob-util (0.25.1)`), and the 0.24.13 JS (used only by the package's `storage.ts`, imported at module load for `fs.dirs.DocumentDir`) runs against 0.25.1's native module without error on both platforms |
| 7 | AI SDK polyfills | no change | `apps/rn/polyfills.ts` (B1) already provides what the docs list; `ReadableStream` comes from Expo |
| 8 | Config plugin | no change | the package has none; `'llama.rn'` plugin and the `com.rnllama.**` keep rule already apply to variants that list llama.rn (B3) |
| 9 | `node scripts/variant.js callstack`, `BENCH_VARIANT=callstack expo prebuild --platform ios --clean`, then `--platform android --clean` | — | new native projects `Benchcallstack` / `com.swmansion.bench.callstack`; `llama-rn (0.13.0-rc.9)` pod; 16 packages excluded from autolinking |
| 10 | **D3 3.6 VLM (2026-11-19): `llama.languageModel(gguf, { projectorPath })` with Gemma 4 E2B q4_0 dies on the iPhone 17 the same way as llama.rn (B3 finding 14): 36/36 layers to Metal, CPU buffer 2152 MiB + MTL0 1342 MiB, `TRIM_MEMORY_RUNNING_CRITICAL`, SIGKILL during `load_all_data`, 0 results in the 3-item control plan. The provider adds nothing on top of llama.rn here (same engine, same buffers) | `/tmp/c7-logs/console-iphone-17-check-2026-11-19-d3-vlm-ios-rnai-gpu-173823.txt` | no 3.6 result for `@react-native-ai/llama` on either phone |
| 10 | iOS simulator debug (xcodebuild, DerivedData `/tmp/bench-ios-sim-dd-b9`) | — | first try, 51 s. The first `simctl openurl` raised iOS's "Open in "Bench callstack"?" dialog, tapped once through argent |
| 11 | Android `assembleDebug` / `assembleRelease`, `-PreactNativeArchitectures=arm64-v8a` | — | first try each (4 min 30 s / 3 min 20 s) |
| 12 | iPhone Release (xcodebuild, `BENCH_VARIANT=callstack`, `ARCHS=arm64`, `DEVELOPMENT_TEAM=APPLE_TEAM_2`, `CODE_SIGN_ENTITLEMENTS=/tmp/bench-ios-none.entitlements`, DerivedData `/tmp/bench-ios-iphone-dd-b9`) | — | **blocker 2** (no profile for the new bundle id); generated `PRODUCT_BUNDLE_IDENTIFIER` patched to `com.swmansion.bench.onnx.z5` (B7's recipe), 1 min 5 s, installed over B7's Bench native, launched headless without any prompt |
| 13 | TypeScript | no | `main`/`types` resolve; the package's `.d.ts` reference llama.rn's types, which resolve to 0.13 without errors |

Edits outside app code: 1 (hand-merged `package-lock.json`). No Podfile, Gradle, Info.plist, entitlements, ProGuard or min SDK change.

Blockers (in order):

1. **npm peer conflict**: `npm error ERESOLVE unable to resolve dependency tree … Could not resolve dependency: peer llama.rn@"^0.10.1"
   from @react-native-ai/llama@0.12.0`. Fix (own, from npm's own suggestion + inspection of the result): `--legacy-peer-deps`, then a
   hand-merged lockfile so the other variants' auto-installed peers stay locked (steps 2–5). An npm alias for a second llama.rn is not
   possible: the provider imports the bare specifier `llama.rn` and React Native can link one native `llama.rn` per binary.
2. **iPhone signing**: no Apple account in Xcode, so no profile can be created for `com.swmansion.bench.callstack`. Workaround as B7:
   built as `com.swmansion.bench.onnx.z5` (team APPLE_TEAM_2, Xcode-managed profile valid to 2026-11-13, developer already trusted on
   the phone), replacing B7's app. Not a fix: before measurements the user signs in to Xcode and the variant is rebuilt with its real
   bundle id.
3. **Tools: the model never sees the tool's arguments** (finding 3). Fix (own, from the provider and llama.cpp sources): optional AI
   SDK middleware in the adapter.
4. **Structured: `NoObjectGeneratedError: No object generated: could not parse the response.`** on valid JSON (finding 4). Fix (own):
   cut the object out of the raw text, recorded as `parse: extracted`.
5. **Thinking cannot be turned off through the provider** (finding 5). Workarounds (own): Qwen3 `/no_think`; Gemma 4 thinks, so
   `maxNewTokens` 512 and the thought channel is stripped.

## API used per family

| Family | Call | Notes |
|---|---|---|
| load (all) | `llama.languageModel(path, { contextParams: { n_threads: 4, use_mlock: false, [n_gpu_layers: 0, no_gpu_devices: true] }, [projectorPath, projectorUseGpu] })`, `await model.prepare()` (provider: `initLlama({ model, [ctx_shift: false], n_ctx: 2048 \| 4096, n_gpu_layers: 99, ...contextParams })` + `initMultimodal`) | llama.rn's `getBackendDevicesInfo`, `toggleNativeLog` + `addNativeLogListener` around `prepare()`; backend from `model.getContext()` (`gpu`, `devices`, `reasonNoGPU`, `androidLib`) + the offload line (same rule as B3); `clearCache(false)` on that context before each run; `model.unload()` |
| llm | `streamText({ model, system?, prompt: prompt + ' /no_think', temperature: 0, topK: 1, maxOutputTokens })`, `fullStream` | provider → `completion({ messages, temperature, n_predict, top_k, … }, onToken)`; tokens split into `text-delta` / `reasoning-delta` by the `<think>` / `</think>` token strings; TTFT = first `text-delta`; timings from `finish-step.providerMetadata.llama.timings` |
| structured | `streamText({ …, output: Output.object({ schema: jsonSchema(schema) }) })`, then `await result.output` | AI SDK `responseFormat: { type: 'json', schema }` → provider `response_format: { type: 'json_object', schema }` → llama.rn → GBNF grammar (constrained, like B3's `json_schema`); fallback extraction on `NoObjectGeneratedError`; jsonschema re-validation |
| tools | `generateText({ model, prompt, tools: { get_weather: tool({ description, inputSchema: jsonSchema(…), execute }) }, stopWhen: stepCountIs(3) })` | the AI SDK runs the loop; provider → `completion({ tools: [{ type, function: { name, description, inputSchema } }], tool_choice: 'auto', reasoning_format: 'auto' })` and maps `result.tool_calls` back (generates ids when llama.rn returns null: B3 blocker 3 is handled by the provider). Non-streaming. Optional `wrapLanguageModel` middleware (`toolSchemaFix`) copies `inputSchema` to `parameters` |
| vlm | `streamText({ messages: [{ role: 'user', content: [{ type: 'image', image: 'file://…', mediaType: 'image/jpeg' }, { type: 'text', text }] }] })` | `supportedUrls` (with a projector) accepts `file://` and `data:image/`, so the URL is passed as is; the provider turns **each content part into a separate user message** (`[image_url]`, then the text), not one message with two parts. `getMultimodalSupport()` through `getContext()`: vision + audio |

## Manifest

No change. Reused B3 entries (`bench/data/models/manifest.json`):

| id | file(s) | bytes | where seeded |
|---|---|---|---|
| `qwen3-1.7b-gguf-q4_0` | `Qwen3-1.7B-Q4_0.gguf` | 1 056 782 912 | sim (APFS clone from `bench/data/models/files`), emulator and S23 (piped from the Bench main sandbox: `run-as main cat … \| run-as callstack sh -c 'cat > …'`; `/data/local/tmp` is not writable for app uids under SELinux), iPhone (`devicectl copy to`, 29 s) |
| `gemma-4-e2b-it-qat-gguf-q4_0` | `gemma-4-E2B_q4_0-it.gguf` + `gemma-4-E2B-it-mmproj.gguf` | 3 349 516 256 + 986 833 664 | sim and emulator only |

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | **0.12.0 works on llama.rn 0.13.0-rc.9 despite its `^0.10.1` peer.** The JS calls only `initLlama`, `LlamaContext.completion(params, onToken)`, `initMultimodal`, `releaseMultimodal`, `release`, `stopCompletion`, `embedding`, `rerank`, `initVocoder`; all exist in 0.13 with the same shapes (0.13 moved the native bridge to JSI, invisible to the wrapper). All four families run on all targets. The peer pin is the only incompatibility, and it is an npm-level one | `src/ai-sdk.ts`, llama.rn `src/index.ts`, all results | the plan 1.2 (build variants) reason for a separate `callstack` binary (llama.rn 0.10.x) does not hold technically; the variant could merge into `main` if the lockfile workaround is accepted |
| 2 | **Docs and package disagree.** The README of 0.12.0 shows `llama.languageModel('owner/repo/file.gguf')` + `model.download()` (no `download` method exists in 0.12.0; `downloadModel()` is a separate export and `languageModel` takes a local path) and says AI SDK v5 (the code implements the v6 `LanguageModelV3` spec). The docs site documents a newer, unpublished version (llama.rn ≥ 0.13.0-rc.8, AI SDK v7, `embeddingModel`/`rerankingModel` names, `projectorImageMaxTokens`, a `state_cache_budget_mb` warning); 0.12.0 has `textEmbeddingModel`/`rerankModel` and no image-token option | README, docs site, `src/ai-sdk.ts` | read the source, not the docs, for 0.12.0; the next release will likely drop the 0.10 peer (and need AI SDK v7) |
| 3 | **Tool calling is broken as shipped**: the provider maps each AI SDK tool to `{ type, function: { name, description, inputSchema, … } }`, but llama.cpp reads `function.parameters` (`common_chat_tools_parse_oaicompat`: `function.value("parameters", json::object())`), so the template renders `get_weather` with **no arguments**. Qwen3 then calls `get_weather({})` (prompt 139 tokens vs 208 with the schema); the AI SDK's `jsonSchema()` has no validator, so `execute` runs with `{}` and the model still answers "Paris … 18°C" from context. Same on all four targets and both compute modes. A 12-line `wrapLanguageModel` middleware copying `inputSchema` to `parameters` fixes it everywhere | `toolCalls[0].arguments`, `perStep` in the tools results | the `-toolfix` results are the comparable tools numbers; upstream bug worth reporting; also `toolChoice: { type: 'tool' }` would be passed to llama.rn as `'tool'` (not checked) |
| 4 | **Structured output is constrained but the AI SDK cannot parse it**: llama.rn 0.13 emits the grammar output after a `<|im_start|>assistant\n` role header (B3 finding 3) and the provider streams it as text, so `Output.object` throws `NoObjectGeneratedError` on `<|im_start|>assistant\n\n\n\n\n\n\n{"name":"Anna","age":34,"city":"Kraków"}`. The JSON itself is valid on every target. Side effect: the AI SDK holds text deltas back until its partial-JSON parser succeeds (`createOutputTransformStream`), which never happens with the prefix, so **TTFT ≈ e2e** for structured (e.g. iPhone Metal 533 / 534 ms) while B3 measured TTFT 88 ms with llama.rn directly | `raw`, `sdkError`, `ttftMs` in the structured results | structured results are `parse: extracted`; TTFT is not usable for this stack |
| 5 | **No way to pass `enable_thinking` (or any other llama.rn completion parameter)**: the provider maps only the standard AI SDK call options and ignores `providerOptions`; llama.rn 0.13 defaults `enable_thinking` to true. Qwen3: the `/no_think` soft switch in the user turn works (empty `<think>` block, `reasoning` = "\n\n", 5 output tokens as B3). Gemma 4 thinks in a `<|channel>thought … <channel|>` block that the provider streams as normal text (it only recognises `<think>`): 110–131 tokens before "Ice hockey", so B3's 16-token budget cut it mid-thought; the adapter raised it to 512 and strips the block | llm `output.reasoning`, vlm `output.raw` | prompts differ from B3 by the `/no_think` tokens; VLM decode cost includes thinking; `jinja` is left at llama.rn's default (true) |
| 6 | **Backend is not reported by the provider**; llama.rn's context is reachable through `getContext()` after `prepare()`, and llama.rn's native log listener works around the provider's `prepare()`, so the B3 offload rule applies unchanged. Same picture as B3: sim `gpu = true` with 0/29 offloaded, iPhone Metal 29/29, S23 OpenCL 29/29 by default and slower than CPU in this smoke (llm e2e 1367 vs 531 ms) | `backend.detail`, `initLog` | `evidence: library-reported` (llama.rn), not the wrapper |
| 7 | Provider defaults differ from B3's adapter: `n_gpu_layers: 99` always (B3 the same in `gpu` mode), `n_ctx` 2048 / 4096 with a projector (same), `projectorUseGpu: true` (B3 decided after the text model's offload count). Text model and mmproj are initialised in one `prepare()` call, so the B3 simulator workaround cannot read the offload count first; the adapter passes `projectorUseGpu: false` when `expo-device` says not a real device or in `cpu` mode | vlm `params.mmproj` | without that the simulator would crash in `initMultimodal` (B3 blocker 2) |
| 8 | Each content part of a user message becomes its own llama.rn message (`[image]`, then `text`): Gemma 4 still answers correctly; prompt 333 tokens, as B3 | `prepareMessagesWithMedia` | small prompt difference vs B3 |
| 9 | The package imports `react-native-blob-util` at module load (`storage.ts`, `DocumentDir`) even if the storage helpers are unused; a nested 0.24.13 JS copy against the app's 0.25.1 native module works | install step 6 | none observed; one more native dependency than the engine needs |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B9 (2026-11-09, one subagent) | ~55 min wall (12:06–13:00), of which ~10 min native builds and ~12 min emulator VLM runs on a busy Mac | ~85 tool calls | 4, all first try: iOS sim debug, iPhone Release, Android debug arm64, Android release arm64; prebuilds: 2 (iOS, Android, `--clean`) | 3 (npm README; docs site getting-started + model-management; the README's docs URL does not resolve) | 6 (provider `src/index.ts`, `src/storage.ts`, `src/ai-sdk.ts`; llama.rn `src/index.ts` completion/getFormattedChat defaults; llama.cpp `common/chat.cpp` tools parser; AI SDK `createOutputTransformStream`) | 0 in code (tsc passed first time); the README's `model.download()` would have been one, caught by reading the source | 0 (one iOS "Open in Bench callstack?" dialog tapped via argent) |

Notes: three npm attempts (overrides ×2, `--force`) were reverted before the `--legacy-peer-deps` + lockfile merge. Two package
defects (tool schema, structured parse) and the thinking default cost one extra simulator plan; the tool-schema fix was added as an
option so the as-shipped behaviour stays on record.

## Device state after B9

- iPhone 17: "Bench callstack" installed **as `com.swmansion.bench.onnx.z5`** (replaces B7's Bench native; B7's LiteRT-LM model
  931 MB is still in that container next to the Qwen3 GGUF). Bench main and Bench onnx untouched.
- Galaxy S23: `com.swmansion.bench.callstack` debug APK installed (Qwen3 GGUF in its sandbox); the Gemma 4 GGUF files were deleted
  from the Bench main sandbox to free space (authorised; ~4.5 GB free after). `svc power stayon` reverted.
- Simulator / emulator: Bench callstack debug with Qwen3 + Gemma GGUF seeded (sim as APFS clones).

## Merge into main (2026-11-09)

Because the package is JS only and runs on llama.rn 0.13.0-rc.9 (finding 1), the separate `callstack` binary was dropped the same
day: `@react-native-ai/llama` moved to `main` in `variants.json`, the `callstack` entries were removed from `app.config.ts`,
`variant.ts`, `scripts/variant.js` and the `package.json` scripts, and the four adapters register in the `main` block of
`adapters/index.ts` (`variant = 'main'`). No native rebuild was needed: the B8 debug `main` builds on the simulator and emulator
already link llama.rn and react-native-blob-util, only the JS bundle changed (Metro dev client). Re-run in `main`: llm, structured
and tools (`toolSchemaFix`) pass on the iOS simulator (llm e2e 746 ms, structured 3450 ms, tools 9221 ms) and the Android emulator
(298 / 873 / 2035 ms), CPU, same answers as in `callstack`; results
`bench/results/smoke/{ios-simulator,android-emulator}/smoke-2026-11-09-b9-rnai-llama-main-*` (6 files, `variant: main`). The 24
`callstack` results stay as the record of the B9 pass (the result schema keeps `callstack` in its `variant` enum for them). Phones
were not re-run: their `main` builds are rebuilt anyway before measurements (Xcode sign-in), and the phone `callstack` apps
(iPhone under `com.swmansion.bench.onnx.z5`, S23 `com.swmansion.bench.callstack`) can be uninstalled then. The simulator's Bench
main sandbox now also holds the Qwen3 Q4_0 GGUF.

## Known limitations

- npm peer conflict: installs and future `npm install` runs need `--legacy-peer-deps` or the hand-merged lockfile; `npm ls` reports
  llama.rn as invalid.
- The iPhone B9 smoke ran under a borrowed bundle id and free-team profile expiring 2026-11-13; after the merge the adapters ship
  in Bench main, so the iPhone `main` Release must be rebuilt (Xcode sign-in) before measurements and the z5 app uninstalled.
- Tool calling needs the adapter middleware (finding 3); structured needs extraction and has no usable TTFT (finding 4).
- No llama.rn completion parameters beyond the AI SDK's standard ones: thinking stays on (finding 5), no `enable_thinking`,
  `chat_template_kwargs`, `n_probs`, grammar, `jinja` choice. Context parameters are available through `contextParams`.
- No backend report from the provider; the adapter depends on llama.rn's context and log text (as B3).
- VLM not run on the phones (expected memory kill, B3 finding 6); sim/emu CPU only.
- Emulator timings were taken on a busy Mac and say nothing about speed.

## Measurement settings (pre-measurement fixes, 2026-11-10)

- Thinking: off through the prompt (`/no_think` appended; the provider has no `enable_thinking` passthrough): `input.params.thinking = 'off:prompt'`. VLM (Gemma 4) records `'n/a'`.
- Structured: `raw` stripped of the `<|im_start|>assistant` header (`output.rawUnstripped` keeps the streamed text); `maxNewTokens` 512 in measure mode; `ttftBasis = 'stream-buffered'` (Output.object withholds deltas, TTFT is close to e2e: do not chart it as a first token).
- Tools: now `streamText` (provider doStream) instead of `generateText`, so `ttftMs` = first provider stream event (Qwen3's empty think block arrives as reasoning-start before any text; tokens inside `<tool_call>` are not streamed by the provider).

## Rerun on 0.13.0 with AI SDK 7 (2026-11-30)

`@react-native-ai/llama` 0.12.0 -> 0.13.0, `ai` 6.0.323 -> 7.0.185 (`@react-native-ai/apple` stays on 0.12.0: 0.13.0 removes
`apple.isAvailable`, `AppleEmbeddings.getInfo` and `AppleTranscription.isAvailable`, which three adapters call). iPhone 17 (Metal)
and Galaxy S23 (CPU), cool, run `2026-11-30-new-versions`.

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| N1 | Chat latency is unchanged against 0.12.0: median answer 0.89 s against 0.94 s (iPhone, Metal), 2.11 s against 1.90 s (S23, CPU); TTFT 199 / 211 ms and 556 / 551 ms | `scores.json` of the run | no new row needed for speed |
| N2 | **Tool calling regressed: BFCL 0 %.** While streaming, the provider emits every partial argument string as a tool call of its own (20 to 30 calls per question). Keeping only the last complete call gives 87 % on the iPhone; 0.12.0 scored 93 %. Same on the S23: 0 % against 94 % on 0.12.0 | per-item outputs of the BFCL plan | candidate upstream report; the 0.12.0 row stays the published one |
| N3 | Tool parameter schemas now reach the model without the adapter's schema middleware (finding 3 of the 0.12.0 pass) | run `2026-11-30-new-versions-rnai-nofix` | the `toolSchemaFix` workaround is not needed on 0.13.0 |

## Embeddings and text-to-speech (2026-12-14)

Adapters `@react-native-ai/llama/embed` and `@react-native-ai/llama/tts`, added to close the "offered, not measured"
cells of the coverage table. Measured on the pinned 0.12.0 (build `1214p`: llama.rn 0.13.0-rc.9, `ai` 6.0.323) and, for
speech, also on 0.13.0.

- **Embeddings** (run `2026-12-14-llama-embed`, full SciFact, 688 results, 0 errors): `llama.textEmbeddingModel(path,
  { contextParams })` driven by the AI SDK's `embedMany({ maxParallelCalls: 1 })`; same GGUF (all-MiniLM-L6-v2 f16),
  pooling, context size and threads as `llama.rn/embed`. nDCG@10 0.618 on every system. Median per text: iPhone 17
  Metal 3.92 ms, CPU 19.7 ms; Galaxy S23 CPU 136.6 ms, OpenCL 105.2 ms (llama.rn row: 3.87 / 19.96 / 135.5 ms). The
  provider's defaults stay: `n_parallel: 8` (no truncation seen: the vectors have cosine 1.000 with the llama.rn vectors
  on 96 pilot texts) and `embd_normalize: -1`, so vectors are not unit length (norm 2.3 to 2.8); the scorer normalises.
  Without `maxParallelCalls: 1` `embedMany` would send chunks of 8 in parallel to one context.
- **Speech on 0.12.0: does not work** on llama.rn 0.13.0-rc.9. `generateSpeech` fails on every text on both phones
  (480 of 480, run `2026-12-14-llama-tts`) with `Cannot read property 'language' of null`: `LlamaSpeechModel.doGenerate`
  calls `getFormattedAudioCompletion(null, text)` and `getAudioCompletionGuideTokens`, the llama.rn 0.10 API.
- **Speech on 0.13.0** (same llama.rn rc.9 and files as `llama.rn/tts`; run `2026-12-14-llama-tts-rnai013`, 480
  results, 0 errors). The provider exposes no sampling, voice, length or stop option; it runs `temperature 0.8` on
  `n_ctx 2048`.

| Phone, backend | WER [95 % CI] | UTMOSv2 | e2e sentence / passage | RTF | Passage audio (median) |
|---|---|---|---|---|---|
| iPhone 17, Metal | 71.5 % [65.6, 77.3] | 2.69 | 11.1 s / 22.6 s | 1.9 | 11.6 s |
| iPhone 17, CPU | 68.5 % [63.9, 72.8] | 2.64 | 18.2 s / 36.9 s | 3.2 | 11.6 s |
| Galaxy S23, CPU | 68.8 % [61.7, 78.4] | 2.70 | 35.2 s / 68.2 s | 6.2 | 11.6 s |
| Galaxy S23, OpenCL | 71.3 % [66.3, 76.0] | 2.68 | 32.9 s / 59.4 s | 5.7 | 11.5 s |

  Passages stop at about 11.6 s of audio (the llama.rn adapter with `n_ctx 4096` gives 18 to 23 s for the same texts),
  which fits the provider's 2048-token context minus the 891-token voice prompt at 75 audio tokens per second; the
  cause was not verified further. On llama.rn rc.12 with the BricksDisplay file set (run `2026-12-14-llama-tts-rc12`,
  iPhone 17 Metal): WER 30.0 % [20.7, 40.7] (sentences 12.5 %, passages 49.1 %), UTMOSv2 2.92, RTF 1.2.
