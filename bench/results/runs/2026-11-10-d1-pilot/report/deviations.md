# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (57 of 928 results incl. 283 warm-ups; 9 of the failures are warm-ups; 3 systems: adapter x model x backend x phone)

| Phone | Adapter | Model | Backend | Failed / attempts | Of which warm-up | Errors (phase) | Newest run | First error / sanity note |
|---|---|---|---|---|---|---|---|---|
| SM-S911B | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | 1 / 106 | 1 | 1 (run) | passes | Inference failed: Task cancelled at com.margelo.nitro.dev.litert.litertlm.LiteRTLMNativeException$Companion.from(r8-map-id-6d037a18bc0cbe3bc8ab3d60a7a0db6b6118… |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | 28 / 111 | 4 | 28 (load) | passes | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | 28 / 108 | 4 | 28 (load) | passes | Failed to load model |

Results with `error` (57):

| Phone | Adapter | Model | Backend | Input | Repeat | Warm-up | Phase | Error |
|---|---|---|---|---|---|---|---|---|
| SM-S911B | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | gsm8k:test-0037 | r2 | warm-up | run | Inference failed: Task cancelled at com.margelo.nitro.dev.litert.litertlm.LiteRTLMNativeException$C… |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-01 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-02 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-03 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | gsm8k:test-0037 | r2 | warm-up | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-01 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-02 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-03 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | gsm8k:test-0037 | r3 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-01 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-02 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-03 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | gsm8k:test-0037 | r4 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-01 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-02 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-03 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | gsm8k:test-0037 | r11 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-01 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-02 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-03 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | gsm8k:test-0037 | r12 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-01 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-02 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | chat-latency:chat-03 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | gsm8k:test-0037 | r17 | no | load | Failed to load model |
| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | r18 | no | load | Failed to load model |

+7 more

## 2. Driver incidents (16 driver log(s))

Plans that did not finish normally (result files / expected as logged in `plan-finished`):

| Log | Target | Plan | Status | Results / expected (driver log) |
|---|---|---|---|---|
| driver-log-2026-11-10-17-13-36.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | app-died | 65 / 460 |
| driver-log-2026-11-10-17-37-31.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | app-died | 18 / 460 |
| driver-log-2026-11-10-17-45-38.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | stalled | 53 / 368 |
| driver-log-2026-11-10-18-50-29.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-18-50-29 | stalled | 21 / 368 |
| driver-log-2026-11-12-10-56-49.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-12-10-56-49 | stalled | 21 / 368 |
| driver-log-2026-11-10-16-14-35.jsonl | iphone-17 | measure-2026-11-10-d1-pilot-ios-160424 | app-died | 19 / 20 |
| driver-log-2026-11-10-16-48-55.jsonl | iphone-17 | measure-2026-11-10-d1-pilot-ios-160424-2026-11-10-16-48-55 | stalled | 67 / 460 |
| driver-log-2026-11-10-16-20-22.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-10-17-13-12.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-10-17-34-30.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-12-10-45-25.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu | no `plan-finished` (driver stopped early or still running) | – |

| Log | Event | Target | Plan | Detail |
|---|---|---|---|---|
| driver-log-2026-11-10-16-20-22.jsonl | locked | galaxy-s23 | – |  |
| driver-log-2026-11-10-16-20-22.jsonl | background | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424 | after 5.8 s |
| driver-log-2026-11-10-17-13-36.jsonl | background | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | after 1168.8 s |
| driver-log-2026-11-10-17-45-38.jsonl | background | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | after 1053.8 s |
| driver-log-2026-11-10-17-45-38.jsonl | stalled | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | no new result (53/368 results, idle 904.7 s) |
| driver-log-2026-11-10-18-50-29.jsonl | stalled | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-18-50-29 | no new result (21/368 results, idle 900.6 s) |
| driver-log-2026-11-12-10-56-49.jsonl | stalled | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-12-10-56-49 | no new result (21/368 results, idle 904.3 s) |
| driver-log-2026-11-12-12-50-01.jsonl | background | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-litert-cpu-2026-11-12-12-50-01 | after 2781.0 s |
| driver-log-2026-11-10-16-48-55.jsonl | stalled | iphone-17 | measure-2026-11-10-d1-pilot-ios-160424-2026-11-10-16-48-55 | no new result (67/460 results, idle 901.6 s) |

## 3. Thermal gate

16 gated block(s); 5 waited.

| Log | Target | Block | Waited (s) | Polls | Max battery °C | Max thermal status | iOS state | Timed out |
|---|---|---|---|---|---|---|---|---|
| driver-log-2026-11-10-17-34-30.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-34-30 | 169 | 12 | 42.2 | 2 | – | no |
| driver-log-2026-11-12-10-56-49.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-12-10-56-49 | 402 | 26 | 43.8 | 3 | – | no |
| driver-log-2026-11-12-11-27-39.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-llamarn-2026-11-12-11-27-39 | 170 | 11 | 40.0 | 1 | – | no |
| driver-log-2026-11-12-12-16-20.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-rne-2026-11-12-12-16-20 | 446 | 29 | 44.0 | 3 | – | no |
| driver-log-2026-11-12-12-50-01.jsonl | galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-litert-cpu-2026-11-12-12-50-01 | 462 | 30 | 44.6 | 3 | – | no |

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-10-17-13-36.jsonl measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36: {'start': 'none'}
- driver-log-2026-11-10-17-37-31.jsonl measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31: {'start': 'moderate'}
- driver-log-2026-11-10-17-45-38.jsonl measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38: {'start': 'moderate'}
- driver-log-2026-11-10-18-23-50.jsonl measure-2026-11-10-d1-pilot-android-160424-litert-gpu-2026-11-10-18-23-50: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-10-18-50-29.jsonl measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-18-50-29: {'start': 'none'}
- driver-log-2026-11-12-10-56-49.jsonl measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-12-10-56-49: {'start': 'none'}
- driver-log-2026-11-12-11-27-39.jsonl measure-2026-11-10-d1-pilot-android-160424-llamarn-2026-11-12-11-27-39: {'start': 'none', 'end': 'severe'}
- driver-log-2026-11-12-12-16-20.jsonl measure-2026-11-10-d1-pilot-android-160424-rne-2026-11-12-12-16-20: {'start': 'none', 'end': 'severe'}
- driver-log-2026-11-12-12-50-01.jsonl measure-2026-11-10-d1-pilot-android-160424-litert-cpu-2026-11-12-12-50-01: {'start': 'none', 'end': 'severe'}
- driver-log-2026-11-10-16-14-35.jsonl measure-2026-11-10-d1-pilot-ios-160424: {'start': 'nominal'}
- driver-log-2026-11-10-16-48-55.jsonl measure-2026-11-10-d1-pilot-ios-160424-2026-11-10-16-48-55: {'start': 'nominal'}
- driver-log-2026-11-10-17-33-20.jsonl measure-2026-11-10-d1-pilot-ios-160424-2026-11-10-17-33-20: {'start': 'nominal', 'end': 'serious'}

## 4. Steps that did not run

- measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36: 65 of 460 expected results (driver log)
- measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31: 18 of 460 expected results (driver log)
- measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38: 53 of 368 expected results (driver log)
- measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-18-50-29: 21 of 368 expected results (driver log)
- measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-12-10-56-49: 21 of 368 expected results (driver log)
- measure-2026-11-10-d1-pilot-ios-160424: 19 of 20 expected results (driver log)
- measure-2026-11-10-d1-pilot-ios-160424-2026-11-10-16-48-55: 67 of 460 expected results (driver log)

Steps x inputs with fewer result files (warm-ups included) than warm-ups + repeats of the plan file as it is now (132):

| Target | Plan | Adapter | Model | Backend | Input | Result files / planned |
|---|---|---|---|---|---|---|
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-01 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-02 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-03 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | gsm8k:test-0037 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | 4 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-01 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-02 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-03 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | gsm8k:test-0037 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | chat-latency:chat-01 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | chat-latency:chat-02 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | chat-latency:chat-03 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | gsm8k:test-0037 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | chat-latency:chat-01 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | chat-latency:chat-02 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | chat-latency:chat-03 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | gsm8k:test-0037 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-01 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-02 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-03 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | gsm8k:test-0037 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-01 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-02 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-03 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | gsm8k:test-0037 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | chat-latency:chat-01 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | chat-latency:chat-02 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | chat-latency:chat-03 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | cpu | gsm8k:test-0037 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | chat-latency:chat-01 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | chat-latency:chat-02 | 1 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | chat-latency:chat-03 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | react-native-litert-lm/llm | qwen3-1.7b-litertlm-wi4b32-rt018 | gpu (opencl) | gsm8k:test-0037 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-01 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-02 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | chat-latency:chat-03 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | default | gsm8k:test-0037 | 0 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-01 | 4 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-02 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | chat-latency:chat-03 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:test-0037 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-01 | 3 / 23 |
| galaxy-s23 | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | opencl | chat-latency:chat-02 | 3 / 23 |

+82 more
- measure-2026-11-10-d1-pilot-android-160424-rne-2026-11-12-12-16-20: plan file `bench/results/runs/2026-11-10-genplan/plans/measure-2026-11-10-d1-pilot-android-160424-rne.json` not found, steps not listed

## 5. Quality bars not met (plan section 6)

| System | Task | Flag | Value | Threshold | Rule |
|---|---|---|---|---|---|
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / cpu / SM-S911B | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / cpu / iPhone 17 | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / metal / iPhone 17 | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| llama.rn/llm / qwen3-1.7b-gguf-q4_0 / opencl / SM-S911B | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / cpu / SM-S911B | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / cpu / iPhone 17 | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / gpu (opencl) / SM-S911B | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |
| react-native-litert-lm/llm / qwen3-1.7b-litertlm-wi4b32-rt018 / gpu (metal) / iPhone 17 | gsm8k gsm8k/all | incomplete | 0.01 | 1.00 | every gold item has a result |

## 6. Measurement gaps

| Gap | System (phone · adapter · model · backend) / plan | Count | Detail |
|---|---|---|---|
| no measured repeat | SM-S911B · react-native-executorch/llm · qwen3-1.7b-rne-xnnpack-8da4w · default | 0 of 0 | planned, no result file at all |
| no measured repeat | iPhone 17 · react-native-executorch/llm · qwen3-1.7b-rne-xnnpack-8da4w · default | 0 of 0 | planned, no result file at all |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-13-36 | – | plan did not finish (start state none) |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-android-160424-2026-11-10-17-37-31 | – | plan did not finish (start state moderate) |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-17-45-38 | – | plan did not finish (start state moderate) |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-10-18-50-29 | – | plan did not finish (start state none) |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-android-160424-nogpu-2026-11-12-10-56-49 | – | plan did not finish (start state none) |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-ios-160424 | – | plan did not finish (start state nominal) |
| thermal.json without `end` | measure-2026-11-10-d1-pilot-ios-160424-2026-11-10-16-48-55 | – | plan did not finish (start state nominal) |
| `finishReason` null | SM-S911B · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | 128 of 128 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | SM-S911B · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 105 of 105 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | iPhone 17 · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | 108 of 108 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | iPhone 17 · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 107 of 107 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `memory.disposedMb` missing | SM-S911B · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · cpu | 40 of 132 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | SM-S911B · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · opencl | 36 of 128 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | SM-S911B · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | 36 of 128 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | SM-S911B · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 104 of 105 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · cpu | 83 of 83 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · metal | 80 of 80 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | 108 of 108 results with a memory block | memory block without `disposedMb` |
| `memory.disposedMb` missing | iPhone 17 · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 106 of 107 results with a memory block | memory block without `disposedMb` |
| `peakMb` < `loadedMb` | SM-S911B · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · cpu | 2 of 82 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |
| `peakMb` < `loadedMb` | SM-S911B · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 80 of 80 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |
| `peakMb` < `loadedMb` | iPhone 17 · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · cpu | 55 of 59 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |
| `peakMb` < `loadedMb` | iPhone 17 · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · metal | 42 of 56 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |
| `peakMb` < `loadedMb` | iPhone 17 · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | 56 of 80 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |
| `peakMb` < `loadedMb` | iPhone 17 · react-native-litert-lm/llm · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | 79 of 80 measured results with a memory block (warm-ups excluded) | peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded) |
