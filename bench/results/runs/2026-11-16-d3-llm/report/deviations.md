# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (25 of 4160 results incl. 390 warm-ups; 0 of the failures are warm-ups; 4 systems: adapter x model x backend x phone)

| Phone | Adapter | Model | Backend | Failed / attempts | Of which warm-up | Errors (phase) | Newest run | First error / sanity note |
|---|---|---|---|---|---|---|---|---|
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | 6 / 320 | 0 | 6 (run) | passes | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | 7 / 320 | 0 | 7 (run) | passes | Detected content likely to be unsafe |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | 6 / 320 | 0 | 6 (run) | passes | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Caused by: Detected content likely to be unsafe |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | 6 / 320 | 0 | 6 (run) | passes | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function has failed → Caused by: Detected content likely to be unsafe |

Results with `error` (25):

| Phone | Adapter | Model | Backend | Input | Repeat | Warm-up | Phase | Error |
|---|---|---|---|---|---|---|---|---|
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | gsm8k:test-0727 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | ifeval:1964 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | ifeval:2929 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | ifeval:3425 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | ifeval:3691 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | @react-native-ai/apple/llm | apple-foundation-models-system | system | ifeval:3719 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | gsm8k:test-0727 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | ifeval:1964 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | ifeval:209 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | ifeval:2929 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | ifeval:3425 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | ifeval:3691 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai-kit/llm | apple-foundation-models-system | system | ifeval:3719 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | gsm8k:test-0727 | r0 | no | run | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Ca… |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | ifeval:1964 | r0 | no | run | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Ca… |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | ifeval:2929 | r0 | no | run | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Ca… |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | ifeval:3425 | r0 | no | run | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Ca… |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | ifeval:3691 | r0 | no | run | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Ca… |
| iPhone 17 | expo-ai/llm | apple-foundation-models-system | system | ifeval:3719 | r0 | no | run | expo-ai/llm generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has failed → Ca… |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | gsm8k:test-0727 | r0 | no | run | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function h… |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | ifeval:1964 | r0 | no | run | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function h… |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | ifeval:2929 | r0 | no | run | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function h… |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | ifeval:3425 | r0 | no | run | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function h… |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | ifeval:3691 | r0 | no | run | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function h… |
| iPhone 17 | expo-local-llm/llm | apple-foundation-models-system | system | ifeval:3719 | r0 | no | run | expo-local-llm/llm streamResponse: ERR_GUARDRAIL_VIOLATION: Calling the 'streamResponse' function h… |

## 2. Driver incidents (37 driver log(s))

Plans that did not finish normally (result files / expected as logged in `plan-finished`):

| Log | Target | Plan | Status | Results / expected (driver log) |
|---|---|---|---|---|
| driver-log-2026-11-16-09-52-14.jsonl | galaxy-s23 | measure-2026-11-16-d3-gsm8k-android-llamarn-083020 | stalled | 4 / 100 |
| driver-log-2026-11-16-12-01-50.jsonl | iphone-17 | measure-2026-11-16-d3-ifeval-ios-litert-083021 | no `plan-finished` (driver stopped early or still running) | – |

| Log | Event | Target | Plan | Detail |
|---|---|---|---|---|
| driver-log-2026-11-16-09-52-14.jsonl | stalled | galaxy-s23 | measure-2026-11-16-d3-gsm8k-android-llamarn-083020 | no new result (4/100 results, idle 900.9 s) |
| driver-log-2026-11-16-13-29-02.jsonl | background | galaxy-s23 | measure-2026-11-16-d3-ifeval-android-llamarn-083022 | after 6.0 s |

## 3. Thermal gate

37 gated block(s); 0 waited.

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-16-08-31-06.jsonl measure-2026-11-16-d3-gsm8k-android-aikit-083020: {'start': 'none', 'end': 'critical'}
- driver-log-2026-11-16-09-52-14.jsonl measure-2026-11-16-d3-gsm8k-android-llamarn-083020: {'start': 'severe'}
- driver-log-2026-11-16-10-08-45.jsonl measure-2026-11-16-d3-gsm8k-android-rnai-083020: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-12-16-22.jsonl measure-2026-11-16-d3-ifeval-android-aikit-083022: {'start': 'severe', 'end': 'critical'}
- driver-log-2026-11-16-13-29-02.jsonl measure-2026-11-16-d3-ifeval-android-llamarn-083022: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-13-55-56.jsonl measure-2026-11-16-d3-ifeval-android-rnai-083022: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-14-48-33.jsonl measure-2026-11-16-d3-gsm8k-android-llamarn-083020: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-15-27-52.jsonl measure-2026-11-16-d3-gsm8k-android-litert-083020-2026-11-16-15-27-52: {'start': 'severe', 'end': 'critical'}
- driver-log-2026-11-16-15-41-33.jsonl measure-2026-11-16-d3-gsm8k-android-runanywhere-083020-2026-11-16-15-41-33: {'start': 'critical', 'end': 'severe'}
- driver-log-2026-11-16-16-50-53.jsonl measure-2026-11-16-d3-ifeval-android-litert-083022-2026-11-16-16-50-53: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-17-05-53.jsonl measure-2026-11-16-d3-ifeval-android-runanywhere-083022-2026-11-16-17-05-53: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-18-04-49.jsonl measure-2026-11-16-d3-chat-latency-android-litert-083025-2026-11-16-18-04-49: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-18-12-12.jsonl measure-2026-11-16-d3-chat-latency-android-runanywhere-083025-2026-11-16-18-12-12: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-18-28-39.jsonl measure-2026-11-16-d3-chat-latency-android-llamarn-083024-2026-11-16-18-28-39: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-18-36-17.jsonl measure-2026-11-16-d3-chat-latency-android-rnai-083024-2026-11-16-18-36-17: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-18-44-39.jsonl measure-2026-11-16-d3-chat-latency-android-aikit-083025-2026-11-16-18-44-39: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-16-08-31-06.jsonl measure-2026-11-16-d3-gsm8k-ios-aikit-083019: {'start': 'nominal', 'end': 'serious'}
- driver-log-2026-11-16-09-24-35.jsonl measure-2026-11-16-d3-gsm8k-ios-apple-083019: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-09-29-34.jsonl measure-2026-11-16-d3-gsm8k-ios-expoai-083019: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-09-34-29.jsonl measure-2026-11-16-d3-gsm8k-ios-expolocal-083019: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-09-50-50.jsonl measure-2026-11-16-d3-gsm8k-ios-llamarn-083018: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-09-57-46.jsonl measure-2026-11-16-d3-gsm8k-ios-rnai-083018: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-10-32-24.jsonl measure-2026-11-16-d3-ifeval-ios-aikit-083022: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-11-37-38.jsonl measure-2026-11-16-d3-ifeval-ios-apple-083021: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-11-45-14.jsonl measure-2026-11-16-d3-ifeval-ios-expoai-083021: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-11-53-56.jsonl measure-2026-11-16-d3-ifeval-ios-expolocal-083021: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-12-01-50.jsonl measure-2026-11-16-d3-ifeval-ios-llamarn-083021: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-12-12-52.jsonl measure-2026-11-16-d3-ifeval-ios-rnai-083021: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-12-51-46.jsonl measure-2026-11-16-d3-chat-latency-ios-aikit-083024: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-13-15-04.jsonl measure-2026-11-16-d3-chat-latency-ios-apple-083023: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-13-19-49.jsonl measure-2026-11-16-d3-chat-latency-ios-expoai-083023: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-13-24-41.jsonl measure-2026-11-16-d3-chat-latency-ios-expolocal-083024: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-13-46-43.jsonl measure-2026-11-16-d3-chat-latency-ios-llamarn-083023: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-13-50-14.jsonl measure-2026-11-16-d3-chat-latency-ios-rnai-083023: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-15-00-39.jsonl measure-2026-11-16-d3-gsm8k-ios-litert-083019-2026-11-16-15-00-39: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-15-30-09.jsonl measure-2026-11-16-d3-ifeval-ios-litert-083021-2026-11-16-15-30-09: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-16-15-47-35.jsonl measure-2026-11-16-d3-chat-latency-ios-litert-083023-2026-11-16-15-47-35: {'start': 'serious', 'end': 'serious'}
- ../../results/runs/2026-11-16-d3-llm/android-galaxy-s23/thermal/measure-2026-11-16-d3-gsm8k-android-litert-083020/thermal.json: {'start': 'critical', 'end': 'severe'}
- ../../results/runs/2026-11-16-d3-llm/android-galaxy-s23/thermal/measure-2026-11-16-d3-gsm8k-android-runanywhere-083020/thermal.json: {'start': 'severe', 'end': 'severe'}
- ../../results/runs/2026-11-16-d3-llm/android-galaxy-s23/thermal/measure-2026-11-16-d3-ifeval-android-litert-083022/thermal.json: {'start': 'critical'}
- ../../results/runs/2026-11-16-d3-llm/ios-iphone-17/thermal/measure-2026-11-16-d3-chat-latency-ios-litert-083023/thermal.json: {'start': 'serious', 'end': 'serious'}
- ../../results/runs/2026-11-16-d3-llm/ios-iphone-17/thermal/measure-2026-11-16-d3-gsm8k-ios-litert-083019/thermal.json: {'start': 'serious', 'end': 'serious'}
- ../../results/runs/2026-11-16-d3-llm/ios-iphone-17/thermal/measure-2026-11-16-d3-ifeval-ios-litert-083021/thermal.json: {'start': 'serious', 'end': 'serious'}

## 4. Steps that did not run

- measure-2026-11-16-d3-gsm8k-android-llamarn-083020: 4 of 100 expected results (driver log)

## 5. Quality bars not met (plan section 6)

| System | Task | Flag | Value | Threshold | Rule |
|---|---|---|---|---|---|
| expo-ai-kit/llm / apple-foundation-models-system / system / iPhone 17 | gsm8k gsm8k/all | engine-quality | 0.05 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| expo-ai-kit/llm / qwen3-1.7b-litertlm-wi4b32 / cpu / iPhone 17 | gsm8k gsm8k/all | engine-quality | 0.04 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| expo-ai/llm / apple-foundation-models-system / system / iPhone 17 | gsm8k gsm8k/all | engine-quality | 0.08 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / cpu / SM-S911B | gsm8k gsm8k/all | engine-quality | 0.06 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / metal / iPhone 17 | gsm8k gsm8k/all | engine-quality | 0.06 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / gpu (metal) / iPhone 17 | gsm8k gsm8k/all | engine-quality | 0.05 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| expo-ai-kit/llm / apple-foundation-models-system / system / iPhone 17 | ifeval ifeval/all | engine-quality | 0.1 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| expo-ai-kit/llm / qwen3-1.7b-litertlm-wi4b32 / cpu / SM-S911B | ifeval ifeval/all | engine-quality | 0.13 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| expo-ai-kit/llm / qwen3-1.7b-litertlm-wi4b32 / cpu / iPhone 17 | ifeval ifeval/all | engine-quality | 0.12 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / cpu / SM-S911B | ifeval ifeval/all | engine-quality | 0.04 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / gpu (opencl) / SM-S911B | ifeval ifeval/all | engine-quality | 0.08 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / gpu (metal) / iPhone 17 | ifeval ifeval/all | engine-quality | 0.07 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |
| runanywhere/llm / qwen3-1.7b-gguf-q4_0 / cpu / SM-S911B | ifeval ifeval/all | engine-quality | 0.06 | 0.03 | within 3 percentage points of the best runtime for the same model and phone (plan 6) |

## 6. Measurement gaps

| Gap | System (phone · adapter · model · backend) / plan | Count | Detail |
|---|---|---|---|
| thermal.json without `end` | measure-2026-11-16-d3-ifeval-android-litert-083022 | – | plan did not finish (start state critical) |
| `ttftMs` null | SM-S911B · @react-native-ai/llama/llm · qwen3-1.7b-gguf-q4_0 · cpu | 3 of 320 results without error (incl. warm-ups) | `timing.ttftMs` missing or null |
| `ttftMs` null | SM-S911B · runanywhere/llm · qwen3-1.7b-gguf-q4_0 · cpu | 3 of 320 results without error (incl. warm-ups) | `timing.ttftMs` missing or null |
| `ttftMs` null | iPhone 17 · @react-native-ai/llama/llm · qwen3-1.7b-gguf-q4_0 · metal | 4 of 320 results without error (incl. warm-ups) | `timing.ttftMs` missing or null |
| `memory.disposedMb` missing | SM-S911B · expo-ai-kit/llm · qwen3-1.7b-litertlm-wi4b32 · cpu | 317 of 320 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · expo-ai-kit/llm · apple-foundation-models-system · system | 310 of 313 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · expo-ai-kit/llm · qwen3-1.7b-litertlm-wi4b32 · cpu | 320 of 320 results with a memory block | memory block without `disposedMb` |
| `peakMb` < `loadedMb` | iPhone 17 · expo-ai-kit/llm · apple-foundation-models-system · system | 188 of 283 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |

- Memory probe returned the baseline for loaded and peak (Android probe bug, RNE finding 29) in 3 group(s); those memory columns are not real: @react-native-ai/apple/llm (iPhone 17), expo-local-llm/llm (iPhone 17)
