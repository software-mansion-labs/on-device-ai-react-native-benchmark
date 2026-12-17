# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (6 of 1900 results incl. 0 warm-ups; 0 of the failures are warm-ups; 4 systems: adapter x model x backend x phone)

| Phone | Adapter | Model | Backend | Failed / attempts | Of which warm-up | Errors (phase) | Newest run | First error / sanity note |
|---|---|---|---|---|---|---|---|---|
| SM-S911B | runanywhere/tools | qwen3-1.7b-gguf-q4_0 | cpu | 2 / 100 | 0 | 2 (run) | passes | Argument 'features' must be array |
| iPhone 17 | @react-native-ai/apple/structured | apple-foundation-models-system | system | 1 / 100 | 0 | 1 (run) | passes | Detected content likely to be unsafe |
| iPhone 17 | expo-ai/structured | apple-foundation-models-system | system | 2 / 100 | 0 | 2 (run) | passes | expo-ai/structured generateStream: ERR_RESPONSE_INVALID: Calling the 'generateAsync' function has failed → Caused by: Failed to deserialize a Generable type fr… |
| iPhone 17 | expo-local-llm/structured | apple-foundation-models-system | system | 1 / 100 | 0 | 1 (run) | passes | expo-local-llm/structured streamResponse: ERR_REFUSAL: Calling the 'streamResponse' function has failed → Caused by: Detected content likely to be unsafe |

Results with `error` (6):

| Phone | Adapter | Model | Backend | Input | Repeat | Warm-up | Phase | Error |
|---|---|---|---|---|---|---|---|---|
| SM-S911B | runanywhere/tools | qwen3-1.7b-gguf-q4_0 | cpu | bfcl:multiple_78 | r0 | no | run | Argument 'features' must be array |
| SM-S911B | runanywhere/tools | qwen3-1.7b-gguf-q4_0 | cpu | bfcl:multiple_143 | r0 | no | run | Unknown tool: point1 |
| iPhone 17 | @react-native-ai/apple/structured | apple-foundation-models-system | system | structured-output:so-event-022 | r0 | no | run | Detected content likely to be unsafe |
| iPhone 17 | expo-ai/structured | apple-foundation-models-system | system | structured-output:so-event-009 | r0 | no | run | expo-ai/structured generateStream: ERR_RESPONSE_INVALID: Calling the 'generateAsync' function has f… |
| iPhone 17 | expo-ai/structured | apple-foundation-models-system | system | structured-output:so-event-022 | r0 | no | run | expo-ai/structured generateStream: ERR_MODEL_REFUSAL: Calling the 'generateAsync' function has fail… |
| iPhone 17 | expo-local-llm/structured | apple-foundation-models-system | system | structured-output:so-event-022 | r0 | no | run | expo-local-llm/structured streamResponse: ERR_REFUSAL: Calling the 'streamResponse' function has fa… |

## 2. Driver incidents (24 driver log(s))

No adapter-crash / stalled / disconnected / driver-error / gate-timeout / background / locked events.

## 3. Thermal gate

24 gated block(s); 0 waited.

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-17-08-50-56.jsonl measure-2026-11-17-d3-structured-android-aikit-084404: {'start': 'moderate', 'end': 'severe'}
- driver-log-2026-11-17-11-08-43.jsonl measure-2026-11-17-d3-structured-android-litert-084405: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-17-11-39-50.jsonl measure-2026-11-17-d3-structured-android-rnai-084405: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-17-12-37-32.jsonl measure-2026-11-17-d3-bfcl-android-litert-084407: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-17-13-07-58.jsonl measure-2026-11-17-d3-bfcl-android-llamarn-084406: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-17-13-42-39.jsonl measure-2026-11-17-d3-bfcl-android-rnai-084406: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-17-14-24-35.jsonl measure-2026-11-17-d3-bfcl-android-runanywhere-084407: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-17-19-35-27.jsonl measure-2026-11-17-d3-structured-android-llamarn-full-193527: {'start': 'none', 'end': 'moderate'}
- driver-log-2026-11-17-09-17-07.jsonl measure-2026-11-17-d3-structured-ios-apple-084402: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-09-20-18.jsonl measure-2026-11-17-d3-structured-ios-expoai-084402: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-09-24-01.jsonl measure-2026-11-17-d3-structured-ios-expolocal-084403: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-09-27-30.jsonl measure-2026-11-17-d3-structured-ios-litert-084404: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-09-34-00.jsonl measure-2026-11-17-d3-structured-ios-llamarn-084404: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-09-40-04.jsonl measure-2026-11-17-d3-structured-ios-rnai-084404: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-10-07-58.jsonl measure-2026-11-17-d3-bfcl-ios-llamarn-084405: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-10-11-16.jsonl measure-2026-11-17-d3-bfcl-ios-rnai-084406: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-10-29-06.jsonl measure-2026-11-17-d3-structured-ios-aikit-084403-2026-11-17-10-29-06: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-11-53-21.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk1-103016: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-11-54-42.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk2-103017: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-11-56-11.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk3-103017: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-11-57-40.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk4-103017: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-11-59-16.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk5-103017: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-12-00-45.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk6-103017: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-17-12-02-21.jsonl measure-2026-11-17-d3-bfcl-ios-litert-chunk7-103018: {'start': 'serious', 'end': 'serious'}
- ../../results/runs/2026-11-17-d3-structured-tools/android-galaxy-s23/thermal/measure-2026-11-17-d3-structured-android-llamarn-084405/thermal.json: {'start': 'severe'}
- ../../results/runs/2026-11-17-d3-structured-tools/ios-iphone-17/thermal/measure-2026-11-17-d3-bfcl-ios-litert-084406/thermal.json: {'start': 'serious'}
- ../../results/runs/2026-11-17-d3-structured-tools/ios-iphone-17/thermal/measure-2026-11-17-d3-bfcl-ios-litert-084406-2026-11-17-10-27-38/thermal.json: {'start': 'serious'}

## 4. Steps that did not run

Every plan delivered its results.

## 5. Quality bars not met (plan section 6)

| System | Task | Flag | Value | Threshold | Rule |
|---|---|---|---|---|---|
| expo-ai-kit/structured / qwen3-1.7b-litertlm-wi4b32 / cpu / SM-S911B | structured structured-output/all | structured-reliable | 0.76 | 0.9 | schema-valid rate >= 90 % (plan 3.2 / 6) |
| expo-ai-kit/structured / qwen3-1.7b-litertlm-wi4b32 / cpu / iPhone 17 | structured structured-output/all | structured-reliable | 0.77 | 0.9 | schema-valid rate >= 90 % (plan 3.2 / 6) |

## 6. Measurement gaps

| Gap | System (phone · adapter · model · backend) / plan | Count | Detail |
|---|---|---|---|
| thermal.json without `end` | measure-2026-11-17-d3-bfcl-ios-litert-084406 | – | plan did not finish (start state serious) |
| thermal.json without `end` | measure-2026-11-17-d3-bfcl-ios-litert-084406-2026-11-17-10-27-38 | – | plan did not finish (start state serious) |
| thermal.json without `end` | measure-2026-11-17-d3-structured-android-llamarn-084405 | – | plan did not finish (start state severe) |
| `finishReason` null | SM-S911B · react-native-litert-lm/structured · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 100 of 100 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | SM-S911B · react-native-litert-lm/tools · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 100 of 100 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | iPhone 17 · react-native-litert-lm/structured · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 100 of 100 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | iPhone 17 · react-native-litert-lm/tools · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 100 of 100 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `memory.disposedMb` missing | SM-S911B · expo-ai-kit/structured · qwen3-1.7b-litertlm-wi4b32 · cpu | 99 of 100 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · expo-ai-kit/structured · apple-foundation-models-system · system | 99 of 100 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · expo-ai-kit/structured · qwen3-1.7b-litertlm-wi4b32 · cpu | 100 of 100 results with a memory block | memory block without `disposedMb` |
| `peakMb` < `loadedMb` | iPhone 17 · expo-ai-kit/structured · apple-foundation-models-system · system | 100 of 100 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |

- Memory probe returned the baseline for loaded and peak (Android probe bug, RNE finding 29) in 1 group(s); those memory columns are not real: @react-native-ai/apple/structured (iPhone 17)
