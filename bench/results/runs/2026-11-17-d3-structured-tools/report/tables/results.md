# Results with 95 % CIs

## SM-S911B (android): Tool calling, BFCL simple + multiple / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 3328 [3026, 3468] | 4147 | 993 | – | 0 (e2e-ttft) | 3855 | accuracy 32.0 % [23.0 %, 42.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 7974 [7166, 8491] | 12655 | 4094 | – | 0 (e2e-ttft) | 1926 | accuracy 93.0 % [88.0 %, 97.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 8203 [7526, 9178] | 12696 | 3756 | – | 0 (e2e-ttft) | 1948 | accuracy 94.0 % [89.0 %, 98.0 %] |  |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 98 | 2.00 | 36821 [35721, 38081] | 49997 | 10042 | 4230 | 0.449 (e2e) | 1300 | accuracy 85.0 % [77.0 %, 92.0 %] |  |

## SM-S911B (android): Structured output (100 cases) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 5466 [5157, 6396] | 7671 | 2109 | – | 1.29 (e2e-ttft) | 3799 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 12626 [12290, 13209] | 16714 | 3550 | – | 0.864 (e2e-ttft) | 1942 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 13803 [13084, 14533] | 17794 | 5084 | – | 1644 (e2e-ttft) | 1969 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 55722 [48656, 61320] | 143610 | 62043 | – | 0.15 (e2e) | 2763 | schemaValidRate 76.0 % [68.0 %, 84.0 %] | structured-reliable |

## iPhone 17 (ios): Tool calling, BFCL simple + multiple / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 1320 [1214, 1417] | 2426 | 558 | – | 0 (e2e/e2e-ttft) | 1052 | accuracy 89.0 % [82.0 %, 95.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 1498 [1421, 1593] | 2163 | 625 | – | 0 (e2e-ttft) | 1650 | accuracy 95.0 % [90.0 %, 99.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 2125 [2015, 2324] | 3235 | 811 | – | 0 (e2e-ttft) | 1658 | accuracy 93.0 % [88.0 %, 97.0 %] |  |

## iPhone 17 (ios): Structured output (100 cases) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 99 | 1.00 | 1534 [1462, 1618] | 1947 | 376 | 0.683 | 15.6 (e2e) | 42.6 (stale) | schemaValidRate 99.0 % [97.0 %, 100.0 %] |  |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 99 | 1.00 | 1683 [1595, 1788] | 2229 | 586 | 1.65 | 23.3 (e2e-ttft) | 42.6 | schemaValidRate 99.0 % [97.0 %, 100.0 %] |  |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 100 | 0 | 1747 [1677, 1840] | 2173 | 503 | – | 3.20 (e2e) | 1401 | schemaValidRate 98.0 % [95.0 %, 100.0 %] |  |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 98 | 2.00 | 1869 [1757, 1947] | 2340 | 661 | 1.01 | 21.2 (e2e-ttft) | 32.5 | schemaValidRate 98.0 % [95.0 %, 100.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 3075 [2969, 3220] | 4462 | 881 | – | 2.40 (e2e-ttft) | 1652 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 3358 [3290, 3461] | 4225 | 760 | – | 2.73 (e2e-ttft) | 927 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 4051 [3830, 4236] | 5837 | 1484 | – | 5590 (e2e-ttft) | 1654 | schemaValidRate 100.0 % [100.0 %, 100.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 32408 [25109, 36617] | 95558 | 35928 | – | 0.294 (e2e) | 2147 | schemaValidRate 77.0 % [68.0 %, 85.0 %] | structured-reliable |
