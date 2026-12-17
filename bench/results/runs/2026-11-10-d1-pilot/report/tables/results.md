# Results with 95 % CIs

## SM-S911B (android): LLM, short chat prompts (latency only)

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 62 | 0 | 425 [414, 443] | 474 | 59.3 | 4996 | 15160 | 9.75 (e2e-ttft) | 0.716 (3 inputs) | 1506 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 60 | 0 | 719 [717, 720] | 861 | 166 | – | 6934 | 15.2 (e2e-ttft) | 0.801 (3 inputs) | 3758 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | M | 60 | 0 | 1062 [1011, 1083] | 1350 | 140 | 10644 | 14571 | 9.88 (e2e-ttft) | 1.09 (3 inputs) | 1595 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 60 | 0 | 4905 [4901, 4908] | 4972 | 15.1 | – | 33264 | 4.19 (e2e-ttft) | 0.907 (3 inputs) | 2175 |

Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):

| System | Input | n | Fail % | e2eMs median [95 % CI] | ttftMs median [95 % CI] | wps median [95 % CI] |
|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-01 | 22 | 0 | 1366 [1327, 1514] | 418 [384, 438] | 10.5 [9.37, 10.6] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-02 | 20 | 0 | 17435 [17296, 18443] | 414 [406, 447] | 10.7 [10.1, 10.8] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-03 | 20 | 0 | 15427 [14488, 15648] | 443 [420, 462] | 8.62 [8.50, 9.17] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | chat-01 | 20 | 0 | 2113 [2067, 2348] | 1034 [1001, 1131] | 10.0 [9.17, 10.4] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | chat-02 | 20 | 0 | 17654 [17129, 18374] | 1011 [997, 1093] | 10.8 [10.5, 11.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | chat-03 | 20 | 0 | 14571 [14207, 14973] | 1083 [1049, 1119] | 9.19 [8.93, 9.48] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | chat-01 | 20 | 0 | 12126 [12116, 12154] | 4908 [4901, 4916] | 4.43 [4.43, 4.44] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | chat-02 | 20 | 0 | 50776 [50242, 50971] | 4901 [4898, 4905] | 3.68 [3.67, 3.73] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | chat-03 | 20 | 0 | 33264 [33207, 33675] | 4906 [4904, 4913] | 4.20 [4.15, 4.21] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-01 | 20 | 0 | 1431 [1400, 1702] | 717 [704, 852] | 15.4 [12.9, 15.8] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-02 | 20 | 0 | 13276 [12737, 13841] | 718 [691, 852] | 14.6 [13.9, 15.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-03 | 20 | 0 | 6934 [6871, 7923] | 720 [707, 847] | 15.5 [13.6, 15.6] |

## SM-S911B (android): LLM, GSM8K (100) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 20 | 0 | 9392 [9281, 10271] | 11236 | 1447 | – | 10.7 (e2e-ttft) | 0.808 (1 input) | 3758 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | M | 20 | 0 | 11940 [11561, 12387] | 12844 | 949 | 10644 | 8.90 (e2e-ttft) | 0.987 (1 input) | 1598 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 20 | 0 | 12869 [12740, 12911] | 13068 | 250 | 4941 | 8.41 (e2e-ttft) | 0.825 (1 input) | 1511 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 20 | 0 | 39071 [38964, 39579] | 40791 | 740 | – | 3.20 (e2e-ttft) | 0.907 (1 input) | 2175 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |

## iPhone 17 (ios): LLM, short chat prompts (latency only)

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 42 | 30.0 | 80.0 [76.1, 170] | 171 | 86.3 | 593 | 5583 | 23.2 (e2e-ttft) | 0.912 (3 inputs) | 2099 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 60 | 0 | 301 [228, 787] | 788 | 238 | 2201 | 4133 | 29.7 (e2e-ttft) | 0.939 (3 inputs) | 1008 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 45 | 28.6 | 610 [488, 684] | 685 | 187 | 900 | 10115 | 13.9 (e2e-ttft) | 0.89 (3 inputs) | 1733 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 60 | 0 | 1847 [1691, 3101] | 3166 | 366 | 1185 | 24967 | 4.84 (e2e-ttft) | 0.971 (3 inputs) | 2618 |

Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):

| System | Input | n | Fail % | e2eMs median [95 % CI] | ttftMs median [95 % CI] | wps median [95 % CI] |
|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-01 | 15 | 28.6 | 1256 [1248, 1278] | 488 [482, 491] | 18.2 [17.9, 18.3] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-02 | 15 | 28.6 | 13395 [13197, 13510] | 612 [603, 619] | 13.9 [13.8, 14.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-03 | 15 | 28.6 | 10115 [9826, 10210] | 684 [648, 685] | 12.1 [12.0, 12.4] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-01 | 14 | 30.0 | 355 [354, 356] | 76.1 [76.0, 76.1] | 35.9 [35.7, 36.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-02 | 14 | 30.0 | 7459 [7253, 7608] | 80.0 [78.7, 80.7] | 22.8 [22.3, 23.4] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-03 | 14 | 30.0 | 5583 [5383, 5802] | 170 [164, 171] | 21.6 [20.8, 22.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | chat-01 | 20 | 0 | 9036 [8383, 9168] | 3101 [2532, 3177] | 5.40 [5.37, 5.46] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | chat-02 | 20 | 0 | 40451 [40266, 40658] | 1847 [1756, 1877] | 4.75 [4.68, 4.83] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | chat-03 | 20 | 0 | 24967 [24176, 25879] | 1691 [1655, 1726] | 4.80 [4.76, 4.81] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-01 | 20 | 0 | 1627 [1473, 1629] | 787 [634, 788] | 41.7 [41.7, 41.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-02 | 20 | 0 | 6918 [6858, 6982] | 228 [224, 231] | 27.1 [26.8, 27.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-03 | 20 | 0 | 4133 [4107, 4159] | 302 [300, 305] | 29.7 [29.6, 29.9] |

## iPhone 17 (ios): LLM, GSM8K (100) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | sustained r1/r10 | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 20 | 0 | 4820 [4782, 4866] | 4879 | 102 | 2201 | 20.4 (e2e-ttft) | 0.938 (1 input) | 1008 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 14 | 30.0 | 4963 [4807, 5079] | 5115 | 290 | 593 | 19.8 (e2e-ttft) | 0.774 (1 input) | 2096 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 14 | 30.0 | 8804 [8595, 8865] | 8942 | 268 | 901 | 12.6 (e2e-ttft) | 0.971 (1 input) | 1733 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 20 | 0 | 36880 [36246, 38703] | 39948 | 3833 | 1185 | 3.64 (e2e-ttft) | 0.892 (1 input) | 2618 | accuracy 0.0 % [0.0 %, 0.0 %] | incomplete |
