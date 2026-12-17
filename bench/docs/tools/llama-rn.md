# llama.rn 0.13.0-rc.9: install and adaptation log

> The measurements used in the comparison are on 0.13.0-rc.9. `package.json` currently has rc.12, from a later control run (see the section on rc.12).

Variant: `main`, iOS and Android. Pinned: `llama.rn@0.13.0-rc.9` (build 11960, commit `8642541`, `BuildInfo`), installed with `--save-exact`; no other new dependency. App: Expo SDK 58.0.23, RN 0.88.1, next to react-native-executorch 0.11.0 and whisper.rn 0.7.4 in the same binary. Session B3, 2026-11-06.

Adapter ids: `llama.rn/llm`, `llama.rn/vlm`, `llama.rn/embed`, `llama.rn/structured`, `llama.rn/tools` (files `bench/apps/rn/src/adapters/llama-rn/{common,llm,vlm,embed,structured,tools}.ts`). Same smoke inputs and sanity checks as the RNE counterparts ("Paris", person JSON, `get_weather(Paris)`, MiniLM cosine pair, "Ice Hockey"). Compute mode per run-plan step `backend`: default `gpu` (`n_gpu_layers: 99`, llama.rn picks the device: Metal on iOS, OpenCL on Android when available) and `cpu` (`n_gpu_layers: 0`, `no_gpu_devices: true`). `n_threads: 4` explicitly.

## Definition of Done (see `../PLAN.md`)

- [x] installed at the pinned version in variant `main`; iOS simulator debug, iPhone 17 Release (free Personal Team APPLE_TEAM_1, empty entitlements file on the xcodebuild command line, .app 85 MB, was 67 MB), Android `assembleDebug` (4 ABIs, 459 MB APK) and Android `assembleRelease` with R8 (arm64-v8a only, 161 MB APK) all build and run. whisper.rn and llama.rn link in one binary on both platforms without duplicate-symbol errors (finding 9)
- [x] model files: all four manifest entries load on the simulator and emulator. On both phones Qwen3 Q4_0 / Q4_K_M and MiniLM load; **Gemma 4 E2B + mmproj does not load on either phone** (iPhone: jetsam kill without the memory entitlement; S23: low-memory killer), two attempts each (finding 6)
- [x] adapters: llm, embed, structured, tools pass on all four targets in every mode; vlm passes on the simulator and emulator, fails (process killed) on both phones
- [x] result JSON validates (32 files), `backend` filled from what llama.rn reports, `evidence: library-reported`: `context.gpu` / `devices` / `reasonNoGPU` / `androidLib` cross-checked against the llama.cpp init log line `offloaded N/M layers to GPU`, which is the deciding signal (finding 1)
- [x] runs on the simulator / emulator: **CPU only**. iOS simulator: llama.rn attaches the simulator Metal device but offloads 0 layers (finding 1); Android emulator: no GPU device (`GPU backend is not available`)
- [x] install log (below)
- [x] adaptation log (below)
- [x] known limitations (below)

## Status per family

Single smoke runs, not measurements. Times in ms: load (first load in that app launch), e2e (harness), TTFT (first streamed token), prefill / decode (llama.cpp `timings`), tokens in/out (library). Simulator and emulator numbers are the Mac's CPU; emulator Q4_K_M ran while a Gradle build was using the Mac.

| Family | Model | iOS 27.0 simulator (debug) | Android emulator (debug, arm64, 8 GB) | iPhone 17, iOS 26.5.2 (Release) | Galaxy S23, Android 16 (release) |
|---|---|---|---|---|---|
| llm | Qwen3 1.7B Q4_0 | **pass** `cpu` (0/29 offloaded): load 480, e2e 605, TTFT 550, 26/1 tok | **pass** `cpu`: load 8405, e2e 166, TTFT 125 | **Metal pass**: load 979 (10.0 s in the discarded first launch after install, finding 4), e2e 109, TTFT 71, prefill 70; **CPU pass**: e2e 537, TTFT 483 | **OpenCL pass** (default, Adreno 740, 29/29 offloaded): load 22 174, e2e 1179, TTFT 1068, prefill 985; **CPU pass**: load 6706, e2e 432, TTFT 344 |
| llm | Qwen3 1.7B Q4_K_M | **pass** `cpu`: e2e 599, TTFT 571 | **pass** `cpu`: e2e 8233, prefill 6431 (Mac busy) | **Metal pass**: e2e 251, prefill 229; **CPU pass**: e2e 490 | **OpenCL pass**: load 16 060, e2e 2103, prefill 1950; **CPU pass**: e2e 426, prefill 379 |
| structured | Qwen3 1.7B Q4_0 | **pass** `{"name":"Anna","age":34,"city":"Kraków"}`, grammar, `parse: extracted` (finding 3), e2e 3720 | **pass**, e2e 871 | **Metal pass** e2e 800, TTFT 88; **CPU pass** e2e 1886 | **OpenCL pass** e2e 3008; **CPU pass** e2e 2281 |
| tools | Qwen3 1.7B Q4_0 | **pass** `get_weather({"city":"Paris","unit":"celsius"})`, 2 generation steps, 271/41 tok, final answer has 18 °C, e2e 9051 | **pass**, e2e 1883 | **Metal pass** e2e 1056; **CPU pass** e2e 3238 | **OpenCL pass** e2e 6046; **CPU pass** e2e 5909 |
| embed | all-MiniLM-L6-v2 f16 | **pass** dim 384, cos 0.622, e2e 13 (2 texts) | **pass**, e2e 43 | **Metal pass** (7/7 offloaded) e2e 11; **CPU pass** e2e 8 | **OpenCL pass** e2e 482; **CPU pass** e2e 49 |
| vlm | Gemma 4 E2B QAT Q4_0 + mmproj | **pass** "Ice hockey", `cpu`, mmproj on CPU (finding 2), load 1983, e2e 62 570 (image encode on the Mac CPU), 321/2 tok | **pass** "Ice hockey", load 19 497 (mmproj init 11.8 s), e2e 94 137 | **fail**: killed by jetsam during model load (signal 9, `TRIM_MEMORY_RUNNING_CRITICAL`), twice (second with `no_extra_bufts`, `n_ctx 2048`); no result JSON | **fail**: foreground app reaped by lmkd (`min2x watermark is breached`, 2.6 GB swap) during load, in `gpu` and `cpu` mode; no result JSON |

Text answers are the same as RNE's on every target ("Paris." / "Paris", the same person JSON, the same tool call). The MiniLM cosine (0.622) is identical on all four targets; the RNE int8 file gives a different value for the same pair (it is a different quantization).

Evidence (all schema-valid): `bench/results/smoke/ios-simulator/smoke-2026-11-06-b3-llama-sim-{gpu-2,q4km}__*` (6), `bench/results/smoke/android-emulator/smoke-2026-11-06-b3-llama-emu-{default,q4km}__*` (6), `bench/results/smoke/ios-iphone-17/smoke-2026-11-06-b3-llama-iphone17-{metal-2,q4km,cpu,cpu-q4km}__*` (10), `bench/results/smoke/android-galaxy-s23/smoke-2026-11-06-b3-llama-s23-{default,cpu,q4km,cpu-q4km}__*` (10). The S23 `default` and `cpu` plans and the iPhone `metal-2` plan were not marked consumed because the process died in their last (vlm) step; their other results are complete. Q4_K_M has its own plans because two steps with the same adapter and input would get the same run id.

Discarded runs (deleted or never copied into the repo): `smoke-2026-11-06-b3-llama-sim-default` (first simulator plan: the Q4_K_M llm result overwrote the Q4_0 one (same run id), tools failed on null tool-call ids (blocker 3), the vlm step crashed the app (blocker 2), and the backend was wrongly reported as `metal` (blocker 4)); `smoke-2026-11-06-b3-llama-iphone17-metal` (first phone plan, same four passes as `metal-2` but built before the log-filter and `contextParams` change; its vlm step was killed; only its first-launch load time of 9989 ms is quoted, in finding 4); `smoke-2026-11-06-b3-llama-iphone17-metal-vlm` (vlm alone with the console attached, killed, no results).

## Install log

Official guide (README of the 0.13.0-rc.9 tarball): 1) `npm install llama.rn` (postinstall downloads the prebuilt `ios/rnllama.xcframework` and `android/src/main/jniLibs` from the GitHub release, SHA-256 checked); 2) iOS: `npx pod-install` (prebuilt framework, `RNLLAMA_BUILD_FROM_SOURCE=1` to build from source); 3) Android: ProGuard keep rule `-keep class com.rnllama.** { *; }`; OpenCL: `<uses-native-library android:name="libOpenCL.so" android:required="false"/>` and `n_gpu_layers > 0` (Adreno 700+); Hexagon: `libcdsprpc.so` + `devices: ['HTP0']`; 4) Expo: add the `llama.rn` config plugin (`enableEntitlements`, `entitlementsProfile`, `forceCxx20`, `enableOpenCL`, defaults on). The README also recommends the Extended Virtual Addressing and Increased Memory Limit entitlements on iOS.

| # | Step | Outside app code? | Notes |
|---|---|---|---|
| 1 | `npm install llama.rn@0.13.0-rc.9 --save-exact` in `bench/apps/rn` | no | already listed for `main` in `variants.json`; postinstall downloaded 990 MB xcframework (iOS + tvOS slices) and 120 MB of Android `.so` (7 arm64 CPU-feature variants incl. `_hexagon_opencl`, 2 x86_64), plus `bin/arm64-v8a` (OpenCL stub, Hexagon HTP v73–v85 skeletons) |
| 2 | `'llama.rn'` in `app.config.ts` `plugins` (defaults) | **yes (Expo config)** | the plugin writes, at prebuild: `CLANG_CXX_LANGUAGE_STANDARD = gnu++20` on all targets and a `LLAMA_RN_CXX20` block in the Podfile `post_install` (C++20 for every pod); `<uses-native-library>` for `libOpenCL.so` and `libcdsprpc.so` in `AndroidManifest.xml`; the two iOS memory entitlements only when `NODE_ENV=production` / EAS profile (they are already in `app.config.ts` since A6, and the phone build overrides them with an empty file anyway) |
| 3 | ProGuard rules `-keep class com.rnllama.** { *; }` and `-keep class com.rnwhisper.** { *; }` | **yes (ProGuard)** | via `expo-build-properties` `android.extraProguardRules` in `app.config.ts` (the `android/` folder is generated and gitignored); the release build runs R8 (`android.enableMinifyInReleaseBuilds=true`); the whisper.rn rule is the B2 leftover |
| 4 | `BENCH_VARIANT=main expo prebuild --platform ios` | — | pod `llama-rn (0.13.0-rc.9)`, prebuilt `rnllama.framework`; no hand edit of the Podfile |
| 5 | iOS simulator `expo run:ios` (debug) | — | builds first time, no warnings from llama.rn |
| 6 | iPhone Release (xcodebuild, empty entitlements, `DerivedData /tmp/bench-ios-iphone-dd-b3`) | — | builds, no duplicate symbols; built twice (second after the JS change for the VLM retry) |
| 7 | `expo prebuild --platform android`, `./gradlew assembleDebug` | — | `BUILD SUCCESSFUL in 11m 14s`. Not prebuilt only: the JNI/JSI glue is compiled from source per CPU variant per ABI (`android/.cxx/Debug` 6.7 GB) |
| 8 | `./gradlew assembleRelease` | — | **blocker 5** (disk full in the llama.rn CMake step), then `-PreactNativeArchitectures=arm64-v8a` (CLI flag) → `BUILD SUCCESSFUL`, 161 MB APK. A second debug APK for arm64 only (seeding channel) built in 4 min |
| 9 | TypeScript | no | the package has `main`/`types` and no `exports`, so no `tsconfig` paths were needed (unlike whisper.rn) |

Edits outside app code: 2, both in `app.config.ts`: the llama.rn config plugin (which itself edits the Xcode project, the Podfile `post_install`, `AndroidManifest.xml`, and conditionally the entitlements) and the ProGuard keep rules (llama.rn + whisper.rn). No hand edit of Podfile, Gradle, Info.plist, entitlements or min SDK. One device setting during the S23 run (`svc power stayon usb`, reverted).

Blockers (in order):

1. **Q4_K_M overwrote Q4_0 (ours).** Two plan steps with the same adapter and input id produce the same `runId`, so the second file replaced the first. Fix: separate plans per quantization.
2. **iOS simulator crash in `initMultimodal`.** `initMultimodal({ path: mmproj, use_gpu: true })` on the simulator ends the process with `EXC_BREAKPOINT` (SIGTRAP) in `_xpc_api_misuse` ← `_xpc_shmem_create_with_prot` ← `-[MTLSimDevice newBufferWithLength:…]` ← `ggml_metal_buffer_set_tensor` ← `clip_model_loader::load_tensors` (crash report `Benchmain-2026-11-06-143733.ips`). The text model never gets GPU layers on the simulator (finding 1), but the mmproj path still uploads to the simulator Metal device. No JS error, the app dies. Fix (own, from the crash report): the adapter passes `use_gpu: true` only if the text model offloaded more than 0 layers.
3. **Tool loop: `Failed to parse messages: [json.exception.type_error.302] type must be string, but is null`.** `result.tool_calls[i].id` is `null` for Qwen3 (Hermes-style template has no ids); sending the assistant `tool_calls` back as returned makes llama.cpp's OAI message parser reject the second turn. Fix: the adapter fills ids (`call_<turn>_<i>`) and uses them as `tool_call_id`.
4. **Wrong backend in the first results (ours).** `context.gpu = true`, `devices = ['MTL0']` on the simulator, but the init log says `offloaded 0/29 layers to GPU`. The adapter first trusted `context.gpu`; fixed to decide by the offload line (finding 1).
5. **Android release: `ninja: build stopped: Error writing to build log: No space left on device`** in `:llama.rn:buildCMakeRelWithDebInfo[arm64-v8a]`. The Mac disk went from 38 GB to 0.5 GB free during the session: GGUF downloads (6.5 GB), the 990 MB xcframework, the debug `.cxx` trees of llama.rn (6.7 GB) and whisper.rn, and the emulator's data image after seeding ~6.5 GB of models. Fix: deleted own build artefacts (the B1 iPhone DerivedData, the Benchmain simulator DerivedData, `node_modules/{llama.rn,whisper.rn}/android/.cxx/Debug`, `android/app/build`) and built the release for arm64-v8a only. Lost along the way: a copy of the 4-ABI debug APK made while the disk was full was truncated (`INSTALL_PARSE_FAILED_NOT_APK` on the S23), so an arm64 debug APK was rebuilt.
6. **Gemma VLM killed on both phones** (finding 6). Not fixed: the iOS fix needs the Increased Memory Limit entitlement, which the free team cannot sign (RNE doc finding 27).

## API used per family

| Family | Call | Notes |
|---|---|---|
| load (all) | `getBackendDevicesInfo()`, then `initLlama({ model, n_ctx: 2048, n_threads: 4, use_mlock: false, n_gpu_layers: 99 \| 0, no_gpu_devices? })` with `toggleNativeLog(true)` + `addNativeLogListener` during init | backend from `ctx.gpu`, `ctx.devices`, `ctx.reasonNoGPU`, `ctx.androidLib` and the init log (`offloaded N/M layers to GPU`); filtered log in `input.params.initLog`; `step.loadOpts.contextParams` is passed through to `initLlama` |
| llm | `ctx.completion({ messages, temperature: 0, top_k: 1, enable_thinking: false, jinja: true, n_predict }, onToken)` | Jinja chat template from the GGUF; `clearCache(false)` before each run (untimed); TTFT from the first token callback; `engineMs = timings.prompt_ms + timings.predicted_ms` |
| structured | same + `response_format: { type: 'json_schema', json_schema: { strict: true, schema } }` | **native constrained decoding**: llama.rn converts the schema into a GBNF grammar (through llama.cpp's chat params with the json schema); then the RNE adapter's `parseStructured` + `jsonschema` validation for comparable fields |
| tools | same + `tools: [get_weather]`, `tool_choice: 'auto'`; loop: append `{ role: 'assistant', content, tool_calls }` and `{ role: 'tool', tool_call_id, name, content }`, call `completion` again, up to 3 turns | **native tool-call parsing**: llama.cpp chat format 2 (Hermes 2 Pro) for Qwen3, `result.tool_calls` with JSON-string arguments; the tool loop itself is the adapter's (the package has none) |
| embed | `initLlama({ embedding: true, pooling_type: 'mean', n_ctx: 512 })`, `ctx.embedding(text)` per text | no batch API; vectors arrive as `Float32Array` natively and are converted to `number[]` by the package |
| vlm | `initLlama({ n_ctx: 4096, ctx_shift: false })`, `ctx.initMultimodal({ path: mmproj, use_gpu })`, `ctx.getMultimodalSupport()`; `completion({ messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'file://…' } }, { type: 'text', text }] }] })` | the JPEG is decoded natively (mtmd), inside the timed run, unlike RNE where the harness decodes it in JS before the timer. mmproj init time is in `params.mmproj.initMsInLoad`. Gemma 4's mmproj reports vision and audio support |

Backend: `{ kind: 'metal' | 'opencl' | 'cpu', threads: 4, evidence: 'library-reported', detail }`; `detail` lists the used and available devices, the Android library variant and the offload count.

## Manifest

| id | file(s) | bytes | sha256 (prefix) | source (HF revision) | licence |
|---|---|---|---|---|---|
| `qwen3-1.7b-gguf-q4_0` | `Qwen3-1.7B-Q4_0.gguf` | 1 056 782 912 | `c876f159…` | `unsloth/Qwen3-1.7B-GGUF` @ `d7f544ee` | Apache-2.0 |
| `qwen3-1.7b-gguf-q4_k_m` | `Qwen3-1.7B-Q4_K_M.gguf` | 1 107 409 472 | `b139949c…` | same | Apache-2.0 |
| `gemma-4-e2b-it-qat-gguf-q4_0` | `gemma-4-E2B_q4_0-it.gguf` (model) + `gemma-4-E2B-it-mmproj.gguf` (mmproj) | 3 349 516 256 + 986 833 664 | `fa401b55…`, `021059cc…` | `google/gemma-4-E2B-it-qat-q4_0-gguf` @ `675cff42` (not gated, so the unsloth fallback was not needed) | Apache-2.0 (HF card) |
| `all-minilm-l6-v2-gguf-f16` | `all-MiniLM-L6-v2-ggml-model-f16.gguf` | 45 949 216 | `797b70c4…` | `second-state/All-MiniLM-L6-v2-Embedding-GGUF` @ `544f204f` | Apache-2.0 |

Every hash was computed with `shasum -a 256` after downloading and matches the HF LFS sha256. Files are in `bench/data/models/files/<id>/` (gitignored) and were pre-seeded into the app sandbox on all four targets.

## Findings

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | **`context.gpu` is not proof of GPU use.** It is true whenever a GPU device is attached to the model. On the iOS simulator llama.rn attaches the simulator Metal device ("Apple iOS simulator GPU … 0 MiB free"), `gpu = true`, `devices = ['MTL0']`, `reasonNoGPU = ''`, but llama.cpp offloads `0/29` layers, so all compute is on the CPU. The README says Metal is "not supported in iOS simulator"; the package no longer refuses it (whisper.rn does). The same happens in our `cpu` mode on the phones: with `n_gpu_layers: 0` and `no_gpu_devices: true`, the iPhone still reports `gpu = true`, `devices = ['MTL0']` and the S23 `gpu = true` (OpenCL device attached), with `0/29` offloaded | `initLog` and `backend.detail` in the sim and `*-cpu` results | backend is decided by the `offloaded N/M layers to GPU` log line; the adapter reports `cpu` when N = 0. A tool that trusts `context.gpu` would report Metal/OpenCL for CPU runs |
| 2 | Multimodal on the simulator crashes the process (blocker 2) instead of failing: `initMultimodal({ use_gpu: true })` hits an XPC shared-memory misuse trap in the simulator's Metal driver. The text model is fine because it gets no GPU layers | crash report, stack in blocker 2 | adapter puts the mmproj on the CPU whenever the text model got no GPU layers |
| 3 | **Structured output (native grammar) returns the role header in the text.** With `response_format: json_schema`, `result.text` starts with `<|im_start|>assistant\n` followed by the JSON, and `result.content` is missing, on all four targets. The JSON itself is valid and schema-conforming every time; only the extraction step of the shared parser (`parse: extracted`) is needed. Out tokens include the header (35 on iOS, 28 on Android, where the model chose compact JSON) | `output.resultText` / `resultContent` in the structured results | report structured results as "valid by construction, needs prefix strip"; the extra ~5 tokens are counted in decode |
| 4 | First load after install is slow on both phones: iPhone 17 Metal 9989 ms for Qwen3 (next launch 979 ms), like whisper.rn's Metal kernel compilation from source (B2 finding 3); S23 OpenCL 22 174 ms for the first model in the process (OpenCL kernel build; next models 7.7–8.0 s; Q4_K_M 16 s), CPU 6.7 s for the first model and 2.9–4.9 s after | first and second iPhone plans, S23 plans | warm-up launch before load-time measurements; S23 OpenCL load time is a cost of its own |
| 5 | **The S23 defaults to OpenCL without asking**: llama.rn loads `librnllama_jni_v8_2_dotprod_i8mm_hexagon_opencl` and selects `GPUOpenCL` because the Adreno 740 has it and `n_gpu_layers > 0`. In these smokes OpenCL is slower than its CPU mode for every family (llm e2e 1179 vs 432 ms, structured 3008 vs 2281, embed 482 vs 49) and loads much longer. The README says OpenCL is limited to Q4_0 / Q6_K, yet Q4_K_M also reports `29/29` offloaded (prefill 1950 vs 379 ms on CPU) | `backend.detail`, `androidLib` | the "best backend" on the S23 is not the default; measurements need both modes, and OpenCL with Q4_K_M probably falls back per op (not checked) |
| 6 | **Gemma 4 E2B GGUF does not fit on either phone in this setup.** llama.cpp allocates a 2152 MB CPU buffer (Gemma 4's per-layer embeddings stay on the CPU) plus 1342 MB on Metal before the 987 MB mmproj; on the iPhone the process gets `TRIM_MEMORY_RUNNING_CRITICAL` and is killed during `load_all_data` (no increased-memory-limit entitlement: free team); `no_extra_bufts` and `n_ctx 2048` did not change the buffers. On the S23 lmkd reaped the foreground app in both modes. RNE's Gemma `.pte` loaded on both phones (A6: iPhone footprint peak 2640 MB; S23 PSS 2.93 GB) | console log of the iPhone run, S23 logcat (`lmkd: Reclaim 'com.swmansion.bench.main' … reason: min2x watermark is breached`) | phone VLM for llama.rn needs the paid Apple team (memory entitlement) and, on the S23, probably a smaller mmproj/`n_ctx` or `use_mmap` tuning; recorded as "does not work in the pinned setup" |
| 7 | Tool calling is native but the loop is not: llama.rn parses Qwen3's `<tool_call>` blocks into `result.tool_calls` (chat format 2), so no adapter parser was needed (RNE needed one), but the ids are null (blocker 3) and the caller runs the tools and the follow-up turn. 271 in / 41 out tokens, close to RNE's 267 / 41 | tools results | comparable to RNE; the id fix belongs in any client |
| 8 | Library timings do not always fit inside the harness's wall clock: on the iPhone `engineMs` (prompt + predicted ms) is sometimes larger than `e2eMs` (llm 159 vs 109 ms, tools 1239 vs 1056 ms); and a one-token answer ("Paris") reports `predicted_n` 0–1 with decode 0 ms because the first token comes from the prefill logits | Metal results | use harness e2e/TTFT for comparisons; treat `prefill`/`decode` from llama.cpp as indicative |
| 9 | **ggml symbols coexist with whisper.rn.** iOS: `rnllama.framework` is a separate dynamic framework that keeps the upstream `ggml_*` names but makes them local (`ios/unexported-symbols.txt`: "Another ggml-based framework in the same app (e.g. whisper.rn) exports the same names…"); only 1 exported symbol is shared with `rnwhisper.framework` (a libc++ weak symbol), whose ggml is prefixed `wsp_ggml_*`. Android: `librnllama*.so` export plain `ggml_*` (1425 dynamic `ggml` symbols), `librnwhisper*.so` use `wsp_ggml_*`, separate libraries. Both link and both ran in the same S23 release APK and iPhone build (whisper.rn S23 run below) | `nm -gU`, `llvm-nm -D`, release APK listing | the `main` variant can keep both packages |
| 10 | The Android build is heavier than "prebuilt" suggests: the JNI glue is compiled from source for each of the 7 arm64 CPU variants (and the other ABIs), `android/.cxx/Debug` reached 6.7 GB and the 4-ABI debug build took 11 min; the APK grew to 459 MB (debug, 4 ABIs) / 161 MB (release, arm64). iOS .app 67 → 85 MB | build logs, `du` | build disk and time budget; limit ABIs for phone builds |
| 11 | Gemma 4's mmproj loads in 11.8 s on the emulator (CPU) and image encoding dominates the VLM run on the Mac CPU (prefill 62–92 s for 321 tokens); decode is fast (2 tokens) | vlm results | the simulator/emulator VLM numbers say nothing about the phones |
| 12 | Structured output on the Galaxy S23 (CPU): the known hang (300 % CPU, no error) hit the 5th item of the C2 run (900 s stall watchdog); the first four results were fine (e2e 16-21 s). The run was deferred; the rerun is split into two plans (25 + 75 items) so a second hang costs less | `/tmp/s30/superseded/s23-llamarn-structured/` (4 results + driver log), `measure-2026-11-17-d3-structured-android-llamarn-chunk{1,2}` plans | S23 structured numbers for llama.rn arrive with the rerun; BFCL tools on the S23 ran 100/100 without a hang |
| 13 | **Embeddings on D3 3.5 (2026-11-19, SciFact 5183 docs + 300 claims, batch 32).** all-MiniLM-L6-v2 GGUF f16: nDCG@10 0.618 [0.569–0.664], recall@10 0.773 on both phones and both backends (Metal and CPU give bit-identical rankings). iPhone 17 Metal: **3.9 ms per text** (batch 125 ms, load 113 ms, peak 194 MB) — fastest embedder of the run; CPU 19.5 ms. Galaxy S23 CPU (4 threads): **176 ms per text** (batch 5.6 s, peak 632 MB) — 13× slower than the same model as int8 XNNPACK in react-native-executorch (13 ms) and 9× slower than its own iPhone CPU path; `backend.detail` says `requested cpu; used devices [GPUOpenCL]` (finding a: the device list is not evidence of use) | `bench/results/runs/2026-11-19-d3-embed/` | on Android an int8/Q8 GGUF or the OpenCL backend should be tried before using llama.rn for embeddings at scale |
| 14 | **D3 3.6 VLM (2026-11-19): Gemma 4 E2B GGUF still cannot load on the iPhone 17, in either mode.** Control plans (3 TextVQA items, `maxNewTokens` 64): `metal` offloads 36/36 layers (CPU model buffer 2152 MiB + MTL0 1342 MiB), `cpu` keeps everything in one 3494 MiB CPU buffer; both times `TRIM_MEMORY_RUNNING_CRITICAL` arrives mid `load_all_data` and iOS kills the process with SIGKILL (`App terminated due to signal 9`), 0 results, ~70 s until the driver reports APP-DIED. Same file loads under RNE (`.pte`, 3.65 GB) and LiteRT-LM (`.litertlm`, 2.59 GB) in the same app. Not run on the S23 (1.7 GB free, the 4.34 GB GGUF + mmproj does not fit; B3 smoke already showed lmkd kills) | `/tmp/c7-logs/console-iphone-17-check-2026-11-19-d3-vlm-ios-llamarn-{gpu,cpu}-*.txt`, `check-2026-11-19-d3-vlm-ios-llamarn-*` plans | llama.rn has no 3.6 result on either phone; the only Gemma 4 VLM numbers come from RNE and LiteRT-LM. A smaller GGUF (Q2/Q3) or a VLM under 2 GB would be needed to measure llama.cpp vision on these phones |

## B2 leftover: whisper.rn on the Galaxy S23

Run with the same release APK (it links whisper.rn and llama.rn), plan `smoke-2026-11-06-b2-whisper-s23-cpu`: stt **pass** (`cpu`, `librnwhisper_v8fp16_va_2`, load 967 ms, e2e 1836 ms, transcript identical to the other targets); stt-live **pass** (49 partials, TTFT 4725 ms, tail 80.1 s after the 9.6 s feed: B2 finding 5, the no-VAD queue on CPU). Results in `bench/results/smoke/android-galaxy-s23/smoke-2026-11-06-b2-whisper-s23-cpu__*` (2). The ProGuard keep rule `-keep class com.rnwhisper.** { *; }` is now in `app.config.ts` and the R8 release build works with it.

## Adaptation log (data for 4.4, one pass)

| Element | Session time | Turns (tool calls, grouped) | Native builds | Docs lookups | Source lookups | Non-existent API calls | Human interventions |
|---|---|---|---|---|---|---|---|
| B3 (2026-11-06, one subagent) | ~1.4 h wall (14:26–15:50), of which ~45 min native builds and model copies (Android debug 11 min, phone copies ~10 min) | ~150 tool calls | 7 successful (iOS simulator debug; iPhone Release ×2; Android debug 4 ABIs; Android release arm64; Android debug arm64 for seeding; plus 1 Android release started then stopped by me after the JS change) + 1 failed (Android release, disk full) | 2 (README of the tarball, read in three parts; the `ContextParams` / completion typings) | 11 (`src/index.ts` LlamaContext/initLlama/getFormattedChat/completion, `src/types.ts`, `cpp/jsi/RNLlamaJSI.cpp` init + device selection + reasonNoGPU, `cpp/jsi/JSIParams.cpp` threads + grammar, `cpp/rn-llama.cpp` chat formatting, `cpp/rn-completion.cpp` chat output parsing, `src/expo-plugin/withLlamaRN.ts`, `android/build.gradle`, `android/src/main/CMakeLists.txt`, `ios/unexported-symbols.txt`, `install/native-artifacts.json`) | 0 | 0 |

Notes: the API was used as documented; no guessed call failed. Two package behaviours cost one extra simulator plan each (null tool-call ids, simulator multimodal crash), one own bug (`context.gpu` trusted) cost a rerun, and one own bug (same run id for Q4_K_M) cost a plan. Most wall time went to native builds, model copies to the phones and the disk-full recovery.

## Known limitations

- iOS simulator and Android emulator: CPU only (simulator: 0 layers offloaded despite `gpu = true`; emulator: no GPU device).
- Gemma 4 E2B VLM does not load on the iPhone 17 (no memory entitlement with the free team) or the Galaxy S23 (lmkd); VLM works only on the simulator/emulator in this setup.
- `context.gpu` / `devices` overstate GPU use; only the native log's offload count is reliable (finding 1). The adapter depends on log text.
- Structured output text carries the `<|im_start|>assistant` prefix (finding 3); `content` is empty.
- Tool-call ids are null for Qwen3 (blocker 3); the tool loop is the caller's.
- Hexagon NPU was not tried (opt-in via `devices: ['HTP0']`); OpenCL was used only as the default selection on the S23.
- No batch embedding API; one call per text.
- `engineMs` from llama.cpp timings can exceed the harness e2e (finding 8).
- Android phone runs need a debug APK of the same keystore for seeding and pulling (release has no `run-as`); completion of a plan on the release build was detected by process CPU idling, not by a file.
- Models on the S23 are seeded for all four entries; the phones were not cleaned (see the session report).

## Measurement settings (pre-measurement fixes, 2026-11-10)

- Thinking: off through the API (`enable_thinking: false` in `completion()`, chat-template kwarg); results record `input.params.thinking = 'off:api'` and `thinkStrip` (empty `<think></think>` removed from `text`, the block's tokens stay in `tokens.out`).
- Structured: `raw` no longer starts with `<|im_start|>assistant` (llama.rn wrapper artefact, B3 finding 3); the untouched string is in `output.rawUnstripped`, `params.rawCleanup` says what was removed; generation limit `maxNewTokens` 512 in measure mode (`params.maxNewTokens`).
- TTFT: llm, vlm, structured and tools stream tokens (`params.ttftBasis = 'stream'`; tools = first token of the first turn). Embed: measure mode writes full vectors to `results/<planId>/vectors/<runId>.f32` (`output.vectorsPath`, `dim`, `ids`).

## Load test on 0.13.0-rc.12 (2026-11-30)

llama.rn 0.13.0-rc.9 -> rc.12 to re-check the one open blocker: Gemma 4 E2B GGUF (Q4_0 QAT) on the phones. iPhone 17: the app
is still killed during load (APP-DIED, as on rc.9). Galaxy S23: the same, APP-DIED 40 s into the load. Run `2026-11-30-new-versions`. Nothing else was rerun on rc.12.

## Tool calling and quantization (2026-12-01)

Run `2026-12-01-tools-quantization`, llama.rn 0.13.0-rc.12, BFCL 100, cool phones, Q4_0 and Q4_K_M of the same unsloth
repository on one build. iPhone Metal: Q4_0 95 %, Q4_K_M 90 %. Galaxy S23 CPU: Q4_0 93 %, Q4_K_M 89 %. The loss is prose
instead of a call (6 answers with Q4_K_M, 1 to 2 with Q4_0); no call text was malformed with either file. Q4_0 on rc.12
scores what it scored on rc.9.

## Text-to-speech (2026-12-14)

Adapter `llama.rn/tts` (`adapters/llama-rn/tts.ts`), added to close the "offered, not measured" cell of the coverage table.
Protocol of D3 3.4: LJ Speech text, 100 sentences + 20 passages, one batch call per text, quality scored off-device
(Whisper large-v3 WER, UTMOSv2).

- **Model.** OuteTTS 0.3 500M (Q4_K_M) + WavTokenizer: the first TTS entry of the example app at v0.13.0-rc.9
  (`example/src/utils/constants.ts`, `OuteAI/OuteTTS-0.3-500M-GGUF` + `BricksDisplay/codec.cpp-gguf`), manifest entry
  `outetts-0.3-500m-gguf-q4_k_m`, licence CC-BY-SA-4.0 (codec MIT). The README marks TTS experimental and lists many
  families; this is the one both this library's example and the `@react-native-ai/llama` docs show.
- **Flow (rc.9).** `initLlama(backbone, n_ctx 4096)`, `initVocoder({ path, n_batch: 4096 })`, per text
  `clearCache(false)`, `getFormattedAudioCompletion({ prompt })` (default voice, 891 prompt tokens),
  `completion({ prompt, grammar, embedding, n_predict 4096, temperature 0.7, top_p 0.9, top_k 4, seed 42, stop })`,
  `decodeAudioTokens`. Sampling is the example app's for OuteTTS 0.x; the fixed seed is ours.
- **Result on 0.13.0-rc.9** (run `2026-12-14-llama-tts`, 480 results, 0 errors):

| Phone, backend | WER [95 % CI] | UTMOSv2 | e2e sentence / passage | RTF | Peak memory | Thermal |
|---|---|---|---|---|---|---|
| iPhone 17, Metal | 51.8 % [44.1, 59.8] | 2.82 | 10.8 s / 40.0 s | 2.0 | 1.20 GB | nominal to fair |
| iPhone 17, CPU | 54.0 % [46.8, 60.9] | 2.77 | 17.7 s / 61.7 s | 3.2 | 1.10 GB | nominal |
| Galaxy S23, CPU | 55.1 % [47.6, 62.7] | 2.82 | 36.9 s / 135.6 s | 6.5 | 1.57 GB | none |
| Galaxy S23, OpenCL | 48.0 % [41.3, 55.4] | 2.79 | 33.1 s / 111.1 s | 5.9 | 2.32 GB | none to light |

  The speech follows the text but about half of the words come out wrong (3 of 100 sentences on the iPhone are
  transcribed without an error); the other TTS systems of the benchmark score 1 to 2 %. It is also slower than real
  time on every backend. Passages come out at a median of 18 to 23 s of audio.
- **Control on 0.13.0-rc.12** (run `2026-12-14-llama-tts-rc12`, iPhone 17, Metal, 120 results): with the file set the
  rc.12 README points to (`BricksDisplay/OuteTTS-0.3-500M-GGUF`, backbone Q4_K_M + `codec-q4_k_m.gguf`, whose codec
  carries the builtin voices; manifest entry `outetts-0.3-500m-bricks-gguf-q4_k_m`) and the rc.12 README call shape
  (`completionParams` + seed + `n_predict`, the GGUF's own sampling): WER 3.1 % [2.2, 4.1], UTMOSv2 3.19, 6.5 s per
  sentence, RTF 1.2, peak 0.91 GB. Release and files changed together, so which of the two fixes the speech is not
  separated; rc.12 states that OuteTTS codecs without builtin voices are no longer supported.
- **Hexagon.** The plans with `devices: ['HTP0']` ran on OpenCL: on 2026-12-14 the Galaxy S23 lists only
  `GPUOpenCL` and `CPU`, with rc.9 as well and with an APK built without legacy packaging. The earlier note that rc.12
  dropped HTP0 is therefore wrong about the cause; the November NPU numbers cannot be reproduced today.
