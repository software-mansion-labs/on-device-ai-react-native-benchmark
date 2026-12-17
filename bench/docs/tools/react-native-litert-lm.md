# react-native-litert-lm 0.8.2: install and adaptation log

Variant: **`main`** (binary "Bench main", `com.swmansion.bench.main` on both platforms). Pinned: `react-native-litert-lm@0.8.2`
(hung-yueh/react-native-litert-lm, latest on npm, published 2026-11-03), installed with `--save-exact --legacy-peer-deps`.
Peer `react-native-nitro-modules ^0.37.1`, satisfied by the workspace's `react-native-nitro-modules@0.37.2` (B5), now linked in
`main` as well as `onnx`. App: Expo SDK 58.0.23, RN 0.88.1, Xcode 27.2. Session B10, 2026-11-09.

**Bundled LiteRT-LM runtime: 0.18.1 on both platforms** (`package.json` → `litertLm: { version, androidMavenVersion,
iosGitTag }`):

- Android: `com.google.ai.edge.litertlm:litertlm-android:0.18.1` from Maven (`android/build.gradle`), `abiFilters 'arm64-v8a'`,
  minSdk 26, Java 21 bytecode, Kotlin 2.4 metadata (hence the plugin's `kotlinVersion` ≥ 2.3.0).
- iOS: Google's `CLiteRTLM.xcframework` from the LiteRT-LM GitHub release `v0.18.1` (dynamic framework, arm64 device + arm64
  simulator, no x86_64), fetched by the package's `postinstall` into `ios/Frameworks` (119 MB, stamped `.engine-tag`).
- Compare B7 expo-ai-kit 0.18.2: litertlm-android 0.10.0 / CLiteRTLM 0.12.0. The two packages sit in different variants
  (`main` / `native`), and the iOS frameworks are dynamic, so no symbol clash.

Adapter ids `react-native-litert-lm/{llm,vlm,embed,structured,tools}` (files
`bench/apps/rn/src/adapters/litert-lm/{common,llm,vlm,embed,structured,tools,index}.ts`, registered in the `main` block of
`adapters/index.ts`, `variant = 'main'`). Compute per run-plan step `backend`: `cpu` | `gpu` | `npu` (→ `LLMConfig.backend`) or
`auto` (omitted: the package picks). Sampling greedy (`temperature 0, topK 1, topP 1`), `maxContextTokens 4096`,
`numThreads 4`, **thinking off** through the package's `thinking: { enabled: false }`. Same smoke inputs and sanity checks as
B3 / B9 (llm, structured, tools, vlm) and B7 (embed).

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `main`. Builds: iOS simulator debug (2:33 failed on an Expo module-scan
  timeout under host load, rebuilt in 18 s), Android debug (arm64, 7 min 6 s, APK 255 MB), **Android release** (arm64, R8,
  6 min 9 s, APK 188 MB, no extra keep rules: the package's consumer rules suffice), **iPhone 17 Release** (arm64, team
  APPLE_TEAM_1, real bundle id `com.swmansion.bench.main`, empty entitlements, 94 s, .app 151 MB). All built from one fresh
  `prebuild:main`
- [x] model files: all three new manifest entries load on all four targets: `qwen3-1.7b-litertlm-wi4b32-rt018`,
  `embeddinggemma-2-text-270m-litertlm`, `gemma-4-e2b-it-litertlm` (Gemma only with `forceLoad`, finding 7). B7's pinned
  pre-0.18 Qwen3 file was not used (finding 2)
- [x] adapters: **all five families pass on all four targets**: llm, structured, tools, embed with the defaults; vlm after
  overriding the package's memory pre-flight (`loadOpts.config.forceLoad: true`, a documented package option)
- [x] result JSON validates (39 files), `backend` filled: requested backend with `evidence: config` (the package has no
  "backend in use" API and falls back to CPU silently), confirmed per run from the device log (finding 4)
- [x] simulator / emulator: iOS simulator = **CPU and Metal** (GPU really runs: Metal shader compilation in the log, 1.6×
  faster); Android emulator = **CPU only** (GPU request crashes the process, finding 5)
- [x] install log, adaptation log, known limitations (below)

## Status per family

Single smoke runs, not measurements. Plans `smoke-2026-11-09-b10-litert-<target>-<cfg>`. Times in ms: load = `loadWarmMs`
(`createLLM()` + `loadModel()`, incl. the package's pre-flight; GPU loads include kernel compilation), e2e and TTFT from the
harness. iPhone = Release, S23 = release APK (R8), sim / emu = debug + Metro. The Mac was heavily loaded during the emulator
runs (load average 100–300, parallel Gradle), so emulator times are noise.

| Family | Model | iOS 27 simulator | Android emulator (CPU) | iPhone 17, iOS 26.5.2 | Galaxy S23 (release) |
|---|---|---|---|---|---|
| llm | Qwen3 1.7B wi4b32 (rt018) | **CPU pass** "Paris.", load 858, e2e 1374, TTFT 1330; **Metal pass** load 5927, e2e 865 | **pass** load 2756, e2e 1705, TTFT 1646 | **Metal pass** load 5980, e2e 697, TTFT 677; **CPU pass** load 1007, e2e 1748 | **OpenCL pass** load 21 139, e2e 1492, TTFT 1453; **CPU pass** load 9388, e2e 5472 |
| structured | same | **CPU pass** `{"name":"Anna","age":34,"city":"Kraków"}` `parse: constrained`, e2e 2481, TTFT 1775; **Metal pass** e2e 1204 | **pass** e2e 2434 | **Metal pass** e2e 958; **CPU pass** e2e 3825 | **OpenCL pass** e2e 2215; **CPU pass** e2e 5808 |
| tools | same | **CPU pass** `get_weather({"city":"Paris","unit":"celsius"})`, 2 executes, "…cloudy with a temperature of 18°C", e2e 4375; **Metal pass** e2e 1805 | **pass** e2e 5508 | **Metal pass** e2e 1292; **CPU pass** e2e 8596 | **OpenCL pass** e2e 3602; **CPU pass** e2e 14 317 |
| embed | EmbeddingGemma 2 text 270M | **CPU pass** dim 768, cos 0.933 > 0.713, e2e 161; **Metal pass** e2e 138 | **pass** e2e 199 | **Metal pass** e2e 57; **CPU pass** e2e 177 | **OpenCL pass** e2e 194; **CPU pass** e2e 293 |
| vlm | Gemma 4 E2B (text+vision+audio) | default: **fail at load** (package pre-flight: "exceeds available memory by ~43 MB"); `forceLoad` **CPU pass** "Ice hockey", load 2157, e2e 1787; **Metal pass** e2e 4169 | **pass** (no refusal) load 4867, e2e 3423 | default **fail at load** (~1310 MB over); `forceLoad` **Metal pass** load 6615, e2e 2399; **CPU pass** e2e 3447 | default **fail at load** (~1863 MB over); `forceLoad` **OpenCL pass** load 18 335, e2e 6578; **CPU pass** e2e 9487 |

Probe: `ios-simulator-think` (llm, CPU, `loadOpts.thinking: true`) **fails sanity on purpose**: the engine spends all 32
output tokens on Qwen3's thought channel and the package returns an empty text (finding 3).

Evidence (39 files, all schema-valid): `bench/results/smoke/ios-simulator/smoke-2026-11-09-b10-litert-ios-simulator-{cpu2,gpu,think,vlm-cpu-forceload,vlm-gpu-forceload}__*`
plus `-cpu__…_vlm__…` (the pre-flight refusal), `android-emulator/…-android-emulator-{cpu,vlm-cpu}__*`,
`ios-iphone-17/…-ios-iphone-17-{metal,cpu,vlm-metal,vlm-metal-forceload,vlm-cpu-forceload}__*`,
`android-galaxy-s23/…-android-galaxy-s23-{gpu,cpu,vlm-gpu,vlm-gpu-forceload,vlm-cpu-forceload}__*`. Device logs:
`/tmp/b10-logs/{sim-console,logcat-*,iphone-console}-<planId>.*`.

Discarded: the first simulator plan's llm / structured / tools results (`…-ios-simulator-cpu`, same answers as `-cpu2`) fail
schema validation because `tokens.in` was the package's fractional chars/4 estimate (15.5); the adapter was fixed (finding 6)
and the plan re-run as `-cpu2`. The emulator GPU probe produced no JSON (process crash, finding 5). A first S23 debug GPU
plan never started because the phone was on its lock screen (no results).

## Install log

Official guide: the npm README (Installation, Quick Start, Inference, Tool calling, Structured output, Embeddings,
Requirements, iOS Entitlements). It matched 0.8.2 in every API used here.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install react-native-litert-lm@0.8.2 --save-exact --legacy-peer-deps -w bench/apps/rn` (Node 22, package `engines: node >= 22`) | — | 31 s. `postinstall` downloaded `CLiteRTLM.xcframework` v0.18.1 from the LiteRT-LM GitHub release. No peer conflict of its own; `--legacy-peer-deps` is the workspace rule since B9 |
| 2 | Lockfile repaired by hand: npm again dropped 27 auto-installed peer entries of other variants (−488 lines); restored the pre-install lock + the app dependency line + the one new `packages` entry (+28 lines) | **yes (lockfile)** | same procedure as B9; `npm ci --dry-run --legacy-peer-deps` passes |
| 3 | `variants.json`: `react-native-nitro-modules` added to `main` (was `onnx` only, so it was excluded from `main` autolinking) | config | `_comment` updated; `scripts/variant.js main` now leaves it linked |
| 4 | Config plugin `'react-native-litert-lm'` in `app.config.ts` (only for variants listing the package) | config | sets `android.kotlinVersion=2.3.0` (litertlm-android 0.18 AAR has Kotlin 2.4 metadata) and minSdk ≥ 26 (already 26). Its opt-in iOS entitlements (extended VA, increased memory) are not enabled: the app config already declares both and phone builds sign with an empty entitlements file (Personal Team) |
| 5 | `npm run prebuild:main` (clean, both platforms) | — | 28 s; pods `NitroModules (0.37.2)`, `react-native-litert-lm (0.8.2)` |
| 6 | iOS simulator debug | — | first try failed: `Scanning for @ExpoModule classes didn't complete … ExpoModulesMacros scan-modules timed out after 5000 ms` while Gradle ran in parallel (host load ~270); plain rebuild passed (18 s). Not a package issue |
| 7 | Android `assembleDebug` / `assembleRelease`, `-PreactNativeArchitectures=arm64-v8a` | — | first try each; no keep rules needed (package's `consumer-rules.pro` keeps `com.google.ai.edge.litertlm.**`, its Nitro classes and `dev.litert.litertlm.**`); libOpenCL.so is declared by the package's own AndroidManifest (`uses-native-library`, required=false), so B7's `withOpenClLibrary` plugin was not needed |
| 8 | iPhone Release (`BENCH_VARIANT=main`, `DEVELOPMENT_TEAM=APPLE_TEAM_1`, `CODE_SIGN_ENTITLEMENTS=/tmp/bench-ios-none.entitlements`, `ARCHS=arm64`, DerivedData `/tmp/bench-ios-iphone-dd-b10`) | — | first try, 94 s, existing profile `APPLE_TEAM_1.com.swmansion.bench.main` (expires 2026-11-13); installed over B8's Bench main, launched headless without prompts |

Edits outside app code: 3 (lockfile hand-merge; `variants.json` nitro-modules in `main`; package config plugin in
`app.config.ts`, which writes `android.kotlinVersion`). No Podfile, Gradle file, Info.plist, entitlements, ProGuard or minSdk edit
by hand.

Blockers (in order):

1. **npm lockfile pruning** (workspace issue from B9, not this package): hand-merged.
2. **Package memory pre-flight refuses Gemma 4 E2B** on the simulator, iPhone and S23 (finding 7). Fix (own, from the error
   text and README): `forceLoad: true` for vlm plans; the engine then loads and answers on every target.
3. **Emulator GPU crash** (finding 5): no fix; the emulator stays CPU.
4. **Fractional `promptTokens`** broke schema validation (finding 6). Fix (own, from the native source): `tokens` keeps only
   real counts.

## API used per family

| Family | Call | Notes |
|---|---|---|
| load (llm, structured, tools, vlm) | `inspectModel(path)` + `recommendBackend(info, { device: getDeviceInfo() })` (reported only), `createLLM()`, `llm.loadModel(localPath, { backend?, temperature: 0, topK: 1, topP: 1, maxContextTokens: 4096, maxOutputTokens: 256, numThreads: 4, thinking: { enabled: false }, … })`; `getModelInfo()` after load | the harness file is loaded in place (any local path; no copy into the package cache, unlike B7). The JS wrapper runs a pre-flight (bundle type, runtime version, context clamp, backend pick when none given, **memory estimate**). `resetConversation()` before each run (untimed); `unload()` + `close()` |
| llm | `executeWithEvents([{ type: 'text', text }], onEvent, { maxOutputTokens, thinking })` | typed events `token` / `thinking` / `toolCall`; harness TTFT = first `token` event; `getStats()` → `engineMs` (native total time); real token counts see finding 6 |
| structured | `loadModel(…, { enableStructuredOutput: true })`, then `execute(parts, onToken, { responseSchema: JSON.stringify(schema), maxOutputTokens })` | **constrained decoding (LLGuidance) in the engine**, one generation, no repair loop; prompt = task + "Answer with a JSON object that conforms to this JSON schema: …" (B9 wording); output parses as is on every target (`parse: constrained`), jsonschema re-validation |
| tools | `loadModel(…, { tools: [{ name, description, parametersJson }] })`; loop: `execute([{type:'text'}])` → `parseToolCalls(reply)` → `execute([toolResultPart(name, result)])`, max 3 executes; `stripToolCalls`, `getHistory()` | **native**: LiteRT-LM renders the tools through the bundle's chat template and parses Qwen3's calls; the package returns them as `<tool_call>{"name","arguments"}</tool_call>` markers and keeps structured history (`toolCalls`, `'tool'` turns) |
| vlm | `loadModel(…, { multimodal: true })`, `executeWithEvents([{ type: 'image', path }, { type: 'text', text }], …)` | image file path, decoded and resized (≤ 1024 px) natively inside the timed call; encoders run on the backends the bundle declares (Gemma 4: vision and audio `cpu` only, so with `gpu` the text decoder is on GPU and the vision encoder on CPU, logcat `Backend config: main=GPU, vision=CPU, audio=CPU`) |
| embed | `createEmbedder()`, `loadModel(path, { backend?, maxInputLength: 256 })`, `embedBatch(texts.map(EmbeddingTask.sentenceSimilarity), { normalize: true })` | LiteRT-LM EmbeddingEngine; one engine call per batch; Float32Array over native memory; task prompt from the package (EmbeddingGemma 2 is trained with prompts); 768 dims |

## Manifest

Added (all `tool: react-native-litert-lm`, real sha256 + bytes, URLs pinned to HF revisions, local copies in
`bench/data/models/files/<id>/`):

| id | file | bytes | sha256 | revision |
|---|---|---|---|---|
| `qwen3-1.7b-litertlm-wi4b32-rt018` | `Qwen3-1.7B_dynamic_wi4b32_afp32.litertlm` | 977 184 032 | `2a72330b…` | `e3496c77` (file last changed `87603f0f`, 2026-10-11) |
| `gemma-4-e2b-it-litertlm` | `gemma-4-E2B-it.litertlm` | 2 588 147 712 | `18193810…` | `3d48132a` |
| `embeddinggemma-2-text-270m-litertlm` | `embeddinggemma-2-text-270m.litertlm` | 164 626 432 | `2d079ee2…` | `9be6e8b9` |

B7's `qwen3-1.7b-litertlm-wi4b32` entry is untouched. Manifest validates.

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | **API covers all five families natively**: load from any local path, `backend` cpu/gpu/npu, LLGuidance constrained JSON (`responseSchema`), native tool calling (tools at load, markers + `toolResultPart` loop), multimodal parts (image/audio path or buffer), `createEmbedder()` (EmbeddingEngine), per-message `thinking`, `maxOutputTokens`, penalties; plus `inspectModel` / `recommendBackend` / `getDeviceInfo`, memory estimate / forecast. No prompt tricks needed for any family | `src/specs/*.nitro.ts`, README | the most complete RN LLM wrapper adapted so far; no workaround in any adapter except `forceLoad` for vlm |
| 2 | **Runtime 0.18.1 needs the current Qwen3 metadata**: B7's pinned revision `73fbc3fe` predates the 2026-10-11 "LlmMetadata for litert-lm 0.18.0" update (chat template with content parts, `supports_thinking`, `supports_function_calling`, "weights unchanged"). Old and new wi4b32 files are the same size and differ only in the first ~20 KB (`cmp`: 3029 bytes, last at offset 19 705) → same weights as B7, new metadata. New manifest entry `-rt018`; the B7 file was not tried | `cmp`, HF commit list | Qwen3 numbers are weight-comparable with B7 |
| 3 | **Thinking control works**: `thinking: { enabled: false }` (engine ThinkingConfig → `enable_thinking` in the bundle template) → "Paris." with 3 output tokens (iPhone Metal e2e 697 ms; sim CPU 1374 ms vs B7's 7224 ms with hidden thinking). With thinking on (probe), all 32 output tokens go to the thought channel and the text is empty: LiteRT-LM routes reasoning to a separate channel and **the package drops it** (no `thinking` events, despite the `executeWithEvents` docs), so the reasoning text is not observable | `ios-simulator-think`, `ios-simulator-cpu2` llm | no-think policy (B7 f) applied through the API, no `/no_think` suffix; prompts differ from B9 by that suffix |
| 4 | **Backend: requested = used on every phone and the simulator; GPU works for Qwen3 now.** The package has no "backend in use" API and falls back to CPU silently on engine-creation failure (logged only). Device logs: S23 OpenCL: `Replacing 994 out of 994 node(s) with delegate (LITERT_CL)` (prefill), 936/936 (decode), `Engine created and initialized successfully`, no `Loaded with the fallback`; EmbeddingGemma encoder 1011/1011 `LITERT_CL`; Gemma 4 text decoder 2068/2068 + 1107/1107 `LITERT_CL`. iPhone Metal: only GPU runs log `Metal sampler not available, falling back to statically linked C API` and `Failed to get CpuConfig to set num threads … Backend config is not valid` (GPU config, so `numThreads` unused), no fallback NSLog; CPU runs log neither. Simulator: 306 "Metal Compiling Shader" lines in GPU runs, no fallback. GPU is 2–4× faster than CPU on both phones for Qwen3. **B7's GPU failure (LiteRT-LM 0.10.0 / 0.12.0: 34/994 ops, `odml.rope`) is gone with 0.18.1 on the same weights** | `/tmp/b10-logs/*`, timings | `evidence: config` in JSON (schema has no `log` value), device-log check recorded here. Decision 6 satisfied with log evidence |
| 5 | **Android emulator GPU crashes the process**: no OpenCL → LiteRT picks WebGPU on SwiftShader (Vulkan, CPU adapter), delegates 994/994 ops, then `SIGSEGV (SEGV_ACCERR)` in engine creation; the package's CPU fallback chain never runs. `getDeviceInfo().gpuAvailable` is false there and `recommendBackend` would avoid GPU, but an explicit `backend: 'gpu'` is passed through | logcat `…android-emulator-gpu.txt` | emulator = CPU only; on devices without OpenCL an explicit GPU request is unsafe (a package issue worth reporting) |
| 6 | **Stats are partly heuristic**: `getStats().promptTokens` = characters / 4 on both platforms (fractional, e.g. 15.5), Android `completionTokens` also chars / 4 (StreamingCallbackListener: "heuristic token counts"); iOS `completionTokens` comes from the engine's benchmark info. `timeToFirstToken` and `totalTime` are native timings. The adapter records `tokens.out` only on iOS, `tokens.in` null, keeps the raw stats plus `getContextTokenCount()` (real KV-cache tokens after the message) in `input.params` | `HybridLiteRTLM+Execute.swift` l. 473, `StreamingCallbackListener.kt` l. 56 | token-based throughput for this tool must come from `contextTokens` or a tokenizer, not from `getStats()` |
| 7 | **The package's memory pre-flight refuses Gemma 4 E2B (2.59 GB) by default** on the simulator (~43 MB short), iPhone 17 (~1.3 GB) and S23 (~1.9 GB), with `MemoryError … Pass { forceLoad: true } to override`. With `forceLoad` the engine loads and answers on all three (CPU and GPU), including the iPhone **without** the extended-virtual-addressing entitlement the README says models > 2 GB need (the file is memory-mapped; Release build, free Personal Team). The emulator (8 GB AVD) passed without the override. The estimate is file-size based and conservative | vlm results `-vlm-*` | vlm plans pass `loadOpts.config.forceLoad: true` (recorded in `input.params.config`); the default refusal is recorded as a fail per device |
| 8 | **Default backend is CPU**: `recommendBackend` keeps the bundle's declared order and all three bundles declare `cpu` first, so `backend` omitted (`auto`) = CPU even where GPU is 2–4× faster. `inspectModel` reports `supportsThinking: false` and `supportsFunctionCalling: false` for Qwen3 rt018 and Gemma 4, although both features work | `input.params.modelInfo`, `recommendBackend` | plans set `backend` explicitly; capability flags from `inspectModel` are not reliable |
| 9 | **Release / R8: no issue**. The package ships consumer keep rules for `com.google.ai.edge.litertlm.**` and its Nitro classes (B7's JNI `mid == null` abort does not occur); release APK passes all families on the S23 with only the existing `main` rules | S23 results | no app-side keep rules |
| 10 | **Conflicts in `main`**: none at build or runtime with react-native-executorch, llama.rn, whisper.rn, @react-native-ai/*, expo-local-llm (iOS LiteRT-LM is a dynamic framework; Android `libLiteRTLM.so` + `litertlm-android` coexist). `react-native-nitro-modules` 0.37.2 is now linked in `main`; RunAnywhere 0.20.27 (B12, peer `^0.33.9`) will have to accept 0.37 or move variants (plan 1.2 (build variants) risk, not tested here). APK grew 165 → 255 MB debug / 122 → 188 MB release; .app 151 MB Release | builds | B12 must check nitro 0.37 compatibility |
| 11 | On-device caches: LiteRT-LM writes XNNPACK weight caches next to the app cache dir (`cache/<model>_<mtime>_<size>.xnnpack_cache`, ~930 MB for Qwen3 on CPU, 213 MB for Gemma's vision encoder) and an OpenCL program cache; disk need on a phone ≈ 2× the model for CPU runs | S23 `run-as du` | budget phone storage before measurements; first CPU load includes cache creation |
| 12 | Tools: per-step `getStats()` after the tool-result `execute()` repeats the first step's `timeToFirstToken` on iOS (benchmark info of the conversation, not of the turn); totals are fine | tools `perStep` | use harness TTFT only |
| 13 | Android logs `Backend config: main=CPU(threadCount=null…)` although `numThreads: 4` is passed: the logged object is built separately; the engine is created with `attempt.main.toSdk(numThreads)` | `HybridLiteRTLM.kt` l. 418, 444 | threads are applied; the log line is misleading |
| 14 | adb: `cat file \| adb shell run-as … 'cat > …'` and `adb exec-in` are not reliable for GB files (exec-in truncated 3 files on the emulator; the shell pipe crashed the adb server twice at ~450 MB on the S23, though a 165 MB pipe was byte-exact). Seeding that works: 400 MB `split` chunks → `adb push` to `/data/local/tmp` → `run-as … cat >>` → sha256 check | session | tooling note for the driver (C7) |
| 15 | Tools, Android: the native tool-call parser returns every **numeric** argument as `null` (112 of 261 argument values on the Galaxy S23 BFCL run were null; strings, booleans, lists and objects survive). The iPhone run of the same plan has 0 nulls (103 ints, 6 floats). BFCL AST accuracy 0.32 on the S23 vs 0.89 on the iPhone with the same model and prompts, so the gap is the binding, not Qwen3 (D3 3.2) | `bench/results/runs/2026-11-17-d3-structured-tools/{android-galaxy-s23,ios-iphone-17}/*litert-lm_tools*` (`output.toolCalls[].arguments`, `stepTexts` already carry `null`) | function calling on Android unusable for numeric parameters until the package fixes the JNI/Nitro argument conversion; report it upstream |
| 16 | Tools, iOS: the engine is re-created before every run (tools are set at load, finding D0 (c)); after 17 reloads the app dies at the 18th (`signal 11` once, `signal 9` on the rerun), 80 s into the plan, with `phys_footprint` flat at 1090 MB (same pattern as the D1 address-space exhaustion, section 8 D1 (b)) | `/tmp/c7-logs/console-iphone-17-measure-2026-11-17-d3-bfcl-ios-litert-*.txt`, driver logs in `/tmp/s30/superseded/ios-litert-tools/` | BFCL on the iPhone measured in 7 plans of <= 15 items (`measure-2026-11-17-d3-bfcl-ios-litert-chunk{1..7}`), one app start each: 100/100, 0 crashes. A reload-free tools API or an engine `dispose` that unmaps the file would remove the limit |
| 17 | **Embeddings on D3 3.5 (2026-11-19, SciFact 5183 docs + 300 claims, batch 32, `EmbeddingTask.sentenceSimilarity` prompt for queries and documents, `normalize: true`, 768 dims).** EmbeddingGemma 2 text 270M: best quality of the run, nDCG@10 0.634 cpu / 0.636–0.639 gpu [0.585–0.687], recall@10 0.752–0.758, identical on both phones. Speed per text: iPhone 17 Metal 29 ms (batch 931 ms, load 263 ms, peak 303 MB), CPU 78 ms; Galaxy S23 OpenCL 102 ms (batch 3.3 s, load 3.0 s, peak 631 MB), CPU 167 ms (load 0.86 s, peak 472 MB). Caveat: the model card's retrieval prompts (`task: search result | query:` / `title: none | text:`) were not used, so nDCG is a lower bound for this model | `bench/results/runs/2026-11-19-d3-embed/` | GPU halves the per-text cost on both phones; adapters should expose the retrieval prompt pair for a fair EmbeddingGemma retrieval number |
| 18 | **VLM on D3 3.6 (2026-11-19, TextVQA val 200, `maxNewTokens` 64, `LLMConfig.forceLoad`, both phones).** Gemma 4 E2B `.litertlm` answers TextVQA at **62.0 % [55.6–68.1]** on the iPhone 17 CPU and the Galaxy S23 CPU (identical accuracy, so the mobile QAT bundle is deterministic across platforms), 61.2 % on Metal and 59.5 % on OpenCL (within the CI). The same Gemma 4 E2B through react-native-executorch's omni `.pte` scores 43.6 % on the iPhone (RNE finding 36): LiteRT-LM's image path keeps up to 1024 px, RNE letterboxes to 640×448, and most of the gap is misread scene text. Speed (median TTFT / e2e per image, ~295 prompt tokens incl. image): iPhone Metal **2.9 s / 3.0 s**, CPU 3.6 s / 3.8 s; S23 OpenCL 9.0 s / 9.1 s, CPU 11.1 s / 11.2 s. Cold load: iPhone 1.0 s (CPU) / 1.5 s (Metal), S23 5.7 s (CPU) / 17.3 s (OpenCL kernel build). Peak memory: iPhone 1.67 / 1.84 GB, S23 2.43 / 2.99 GB. The whole answer time is the image + prompt prefill (TTFT ≈ e2e, 2–4 output tokens), so the image encoder dominates; GPU helps less than for text (iPhone 1.2×, S23 1.2× vs 2–4× prefill speed-ups in D2). Gap: on Android `tokens.in`/`tokens.out` are null for the vlm adapter (the llm adapter counts `token` events, the vlm adapter does not) – fix before D5. Thermal: iPhone `serious` for the whole CPU plan, S23 `severe` (gate not enforced) | `bench/results/runs/2026-11-19-d3-vlm/` (`scores.json`, `report/`) | the fastest and most accurate Gemma 4 vision path on both phones in this benchmark; 3 s per image on the iPhone, 9 s on the S23 |

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B10 (2026-11-09, one subagent) | ~1 h 15 min wall (13:10–14:25), of which ~17 min native builds (partly parallel) and ~15 min model seeding | ~120 tool calls | 5: iOS sim debug 2 (1 failed on an Expo scan timeout under host load, 1 OK), Android debug 1, Android release 1, iPhone Release 1, all package-wise first-time; prebuilds: 1 (`--clean`, both platforms) | 3 (npm README; HF model cards of Qwen3-1.7B and Gemma 4 E2B for runtime/GPU notes) | ~12 (`package.json` litertLm, podspec, `framework-source.js`, `build.gradle`, `consumer-rules.pro`, AndroidManifest, `app.plugin.js`, `src/index.ts`, `specs/LiteRTLM.nitro.ts` + `Embedder.nitro.ts`, `modelFactory.ts`, `embedder.ts`, `core/tools.ts` + `streamEvents.ts` + `modelInfo.ts`, native `HybridLiteRTLM.kt` / `.swift` / `+Execute.swift` / `StreamingCallbackListener.kt` for fallback, stats, threads) | 0 (tsc passed first time) | 0 (S23 lock screen dismissed over adb, no PIN) |

## Known limitations

- No "backend in use" API; GPU→CPU fallback is silent (log only). Backend evidence comes from device logs.
- Explicit `backend: 'gpu'` on an Android device without OpenCL can crash the process (emulator).
- Token counts from `getStats()` are chars/4 estimates (prompt on both OS, completion on Android).
- Thought-channel text is discarded by the package; thinking cost is visible only as time / output tokens.
- vlm needs `forceLoad` on every target with < ~6 GB free memory by the package's estimate.
- Gemma 4 vision / audio encoders run on CPU (bundle declaration), even with `backend: 'gpu'`.
- Model caches roughly double on-device storage for CPU runs.
- NPU (`backend: 'npu'`, per-SoC bundles such as `embeddinggemma-2-text-270m_Qualcomm_SM8550` for the S23) not tried.

## Device state after B10

- iPhone 17: Bench main = **B10 Release** (`com.swmansion.bench.main`, team APPLE_TEAM_1, profile expires 2026-11-13; replaced
  B8's build); its container holds Qwen3 rt018 (977 MB), Gemma 4 E2B LiteRT-LM (2.59 GB), EmbeddingGemma 2 (165 MB) next to the
  older RNE / GGUF models. Bench onnx and the z5 app unchanged.
- Galaxy S23: Bench main = **B10 debug APK** (the release APK was installed for each run and the debug APK re-installed after,
  same keystore); sandbox keeps EmbeddingGemma 2 only (Qwen3 rt018, Gemma 4 and LiteRT-LM caches deleted); ~5.4 GB free.
  `svc power stayon usb` set during the session (reverted at the end).
- Emulator: Bench main B10 debug with the three models. Simulator: Bench main B10 debug with the three models (APFS clones).
- Mac: 36 GB free (from 64 GB at start: three new models 3.7 GB, DerivedData `/tmp/bench-ios-{sim,iphone}-dd-b10` 3.3 + 2.6 GB,
  Android build intermediates). Temp: `/tmp/b10scripts`, `/tmp/b10-plans`, `/tmp/b10-out`, `/tmp/b10-logs`, `/tmp/b10-apk`,
  `/tmp/b10-npm` (lockfile / manifest backups).

## Measurement settings (pre-measurement fixes, 2026-11-10)

- System prompt (2026-11-16): a per-input `payload.system` goes to the fresh conversation through `resetConversation(undefined, systemPrompt)` in `beforeRun(input)` (the session-level `systemPrompt` override, Android and iOS native; no engine reload). Without one the conversation keeps the load-time default (`loadOpts.system` -> `LLMConfig.systemPrompt`, else none), as before. `params.systemPrompt` (bool), `systemPromptMode: 'api'`, `systemPromptApi`.
- Thinking: off through the API (`thinking: { enabled: false }`): `input.params.thinking = 'off:api'` (`'on'` only for `loadOpts.thinking: true` probes). Structured `maxNewTokens` 512 in measure mode (smoke default stays 128). Every LLM-family adapter streams (`ttftBasis = 'stream'`).
- Embed: measure mode writes full vectors (`output.vectorsPath` -> `results/<planId>/vectors/<runId>.f32`, `dim`, `ids`). `smoke-all` passes `loadOpts.config.forceLoad = true` to the vlm step through the catalog `overrides` map (driver C7 l).
