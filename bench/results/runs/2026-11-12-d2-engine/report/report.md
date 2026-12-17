# Benchmark report

Generated 2026-12-17T15:56:56+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-12-d2-engine`. 840 results (126 warm-ups skipped, 38 non-result JSONs, 0 unreadable) in 21 groups (system x dataset). Quality: none (no `scores.json`).

## Quality bars (plan section 6)

| Level | Rule | Flag id |
|---|---|---|
| Engine level | A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag | `engine-quality` |
| STT usability | WER on LibriSpeech test-clean <= 10 % | `stt-usable` |
| TTS usability | Intelligibility WER <= 5 % on the short LJ Speech sentences | `tts-usable` |
| Structured output | Schema-valid rate >= 90 % to be listed as "reliable" | `structured-reliable` |
| All tasks | Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed | – |

## Deviations

0 failed results in 0 systems (adapter x model x backend x phone), 1 plans not finished normally, 3 driver incidents, 3 thermal gate waits, 0 quality bars not met. Full list: [deviations.md](deviations.md).

## Developer level (plan section 4)

> Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the conclusion.

- android: [tables/developer-level-android.md](tables/developer-level-android.md) (13 tool(s))
- ios: [tables/developer-level-ios.md](tables/developer-level-ios.md) (14 tool(s))

Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).

## SM-S911B (android)

### Engine level, prompts 128 / 1024 (speed only; compare rows of the same model)

x axis: median time to first token / word (ms); y axis: median decode tok/s, one chart per input (speed only)

![engine prompt-1024](charts/android-sm-s911b__engine__prompt-1024.png) ([svg](charts/android-sm-s911b__engine__prompt-1024.svg))

![engine prompt-128](charts/android-sm-s911b__engine__prompt-128.png) ([svg](charts/android-sm-s911b__engine__prompt-128.svg))

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | prefill tok/s median | decode tok/s median | tokens in median | tokens out median | sustained r1/r10 | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (opencl) | >L | 40 | 0 | 792 [424, 1030] | 1136 | 604 | – | 12564 | 417 (ttftMs) | 21.7 (e2e-ttft) | 584 | 256 | 0.879 (2 inputs) | 2030 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 40 | 0 | 2201 [1376, 3083] | 3241 | 1685 | – | 15949 | 171 (ttftMs) | 18.9 (e2e-ttft) | 570 | 256 | 1.30 (2 inputs) | 3740 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | >L | 40 | 0 | 7199 [2754, 14017] | 14556 | 11259 | – | 27876 | 65.6 (ttftMs) | 11.0 (e2e-ttft) | 584 | 256 | 0.764 (2 inputs) | 1851 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 40 | 0 | 7261 [2543, 17855] | 18870 | 15294 | 5153 | 27829 | 55.8 (ttftMs) | 12.4 (e2e-ttft) | 570 | 255 | 0.726 (2 inputs) | 1513 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 40 | 0 | 7509 [2059, 17357] | 18436 | 15213 | 4596 | 27544 | 59.7 (ttftMs) | 12.7 (e2e-ttft) | 570 | 255 | 0.789 (2 inputs) | 1508 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · cpu | M | 40 | 0 | 10067 [2892, 22542] | 22808 | 19614 | 5625 | 35127 | 45.7 (ttftMs) | 10.2 (e2e-ttft) | 570 | 255 | 0.784 (2 inputs) | 1562 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | M | 40 | 0 | 12823 [1687, 24296] | 28333 | 22575 | 7843 | 44547 | 49.9 (ttftMs) | 8.65 (e2e-ttft) | 570 | 255 | 1.14 (2 inputs) | 336 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · opencl | M | 40 | 0 | 13134 [1871, 24322] | 25219 | 22448 | 8043 | 45268 | 45.8 (ttftMs) | 8.61 (e2e-ttft) | 570 | 255 | 1.19 (2 inputs) | 1596 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · opencl | M | 40 | 0 | 13339 [1862, 25360] | 26019 | 23401 | 8625 | 43401 | 49.6 (ttftMs) | 9.23 (e2e-ttft) | 570 | 255 | 1.08 (2 inputs) | 1644 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 40 | 0 | 22483 [9360, 33924] | 35483 | 24544 | – | 77381 | 18.8 (ttftMs) | 5.54 (e2e-ttft) | 570 | 256 | 0.741 (2 inputs) | 2176 |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 40 | 0 | 33609 [8977, 58518] | 59348 | 49506 | – | 69588 | 16.2 (ttftMs) | 6.99 (e2e-ttft) | 570 | 254 | 0.955 (2 inputs) | 1312 |

Per input (the pooled row above mixes inputs):

| System | Input | n | Fail % | ttftMs median [95 % CI] | prefill tok/s median [95 % CI] | decode tok/s median [95 % CI] | e2eMs median [95 % CI] | tokens in median (min-max) | tokens out median (min-max) | mem MB max(peak, loaded) median |
|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-1024 | 20 | 0 | 17855 [17157, 18694] | 56.1 [53.5, 58.3] | 9.85 [9.59, 10.1] | 43926 [41685, 45012] | 1001 | 255 < 256 | 1545 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-128 | 20 | 0 | 2543 [2168, 2566] | 54.7 [54.2, 64.1] | 14.2 [13.1, 14.5] | 20428 [19699, 22005] | 139 | 255 < 256 | 1503 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · opencl | prompt-1024 | 20 | 0 | 24322 [24126, 24679] | 41.2 [40.6, 41.5] | 6.25 [6.16, 6.29] | 65084 [64679, 66108] | 1001 | 255 < 256 | 1611 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · opencl | prompt-128 | 20 | 0 | 1871 [1856, 1904] | 74.3 [73.0, 74.9] | 13.5 [13.3, 13.7] | 20640 [20419, 21049] | 139 | 255 < 256 | 1592 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-1024 | 20 | 0 | 17357 [16974, 18021] | 57.7 [55.5, 59.0] | 10.0 [9.83, 10.2] | 42548 [41961, 43563] | 1001 | 255 < 256 | 1524 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-128 | 20 | 0 | 2059 [1916, 2325] | 67.7 [59.8, 72.5] | 13.8 [12.8, 14.4] | 20602 [19527, 22263] | 139 | 255 < 256 | 1482 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | prompt-1024 | 20 | 0 | 24296 [23629, 28118] | 41.2 [35.6, 42.4] | 6.15 [6.01, 6.21] | 65336 [64737, 70789] | 1001 | 255 < 256 | 339 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · opencl | prompt-128 | 20 | 0 | 1687 [1679, 1698] | 82.4 [81.9, 82.8] | 13.5 [13.2, 13.6] | 20550 [20380, 20995] | 139 | 255 < 256 | 319 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · cpu | prompt-1024 | 20 | 0 | 22542 [21947, 22793] | 44.4 [43.9, 45.6] | 9.53 [9.38, 9.80] | 49087 [48071, 49745] | 1001 | 255 < 256 | 1603 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · cpu | prompt-128 | 20 | 0 | 2892 [2799, 3019] | 48.1 [46.0, 49.7] | 13.2 [12.0, 13.5] | 22216 [21676, 24253] | 139 | 255 < 256 | 1561 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · opencl | prompt-1024 | 20 | 0 | 25360 [24602, 25907] | 39.5 [38.6, 40.7] | 6.63 [6.57, 6.65] | 63772 [63004, 64030] | 1001 | 255 < 256 | 1661 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · opencl | prompt-128 | 20 | 0 | 1862 [1855, 1883] | 74.7 [73.8, 74.9] | 12.7 [12.6, 12.8] | 21866 [21664, 22058] | 139 | 255 < 256 | 1642 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | prompt-1024 | 20 | 0 | 14017 [13256, 14404] | 73.1 [71.2, 77.4] | 11.1 [10.7, 12.4] | 37053 [33663, 38562] | 1025 | 256 | 1842 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | prompt-128 | 20 | 0 | 2754 [2447, 2813] | 51.9 [50.8, 58.4] | 10.8 [10.6, 12.3] | 26288 [23271, 26833] | 143 | 256 | 1855 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (opencl) | prompt-1024 | 20 | 0 | 1030 [1000, 1107] | 996 [926, 1025] | 21.5 [20.4, 22.8] | 12876 [12172, 13615] | 1025 | 256 | 2030 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (opencl) | prompt-128 | 20 | 0 | 424 [413, 466] | 338 [307, 347] | 21.9 [20.7, 22.6] | 12037 [11707, 12785] | 143 | 256 | 2030 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | prompt-1024 | 20 | 0 | 33924 [33642, 34101] | 29.5 [29.4, 29.8] | 5.72 [5.54, 5.80] | 78050 [77633, 80440] | 1001 | 256 | 2178 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | prompt-128 | 20 | 0 | 9360 [9346, 9400] | 14.8 [14.8, 14.9] | 5.53 [5.32, 5.54] | 55530 [55333, 57120] | 139 | 256 | 2175 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | prompt-1024 | 20 | 0 | 3083 [2939, 3198] | 325 [313, 341] | 18.5 [18.0, 18.9] | 16862 [16393, 17326] | 1001 | 256 | 3740 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | prompt-128 | 20 | 0 | 1376 [1353, 1399] | 101 [99.4, 103] | 19.6 [18.8, 20.2] | 14372 [13993, 14953] | 139 | 256 | 3740 |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-1024 | 20 | 0 | 58518 [57251, 58958] | 17.1 [17.0, 17.5] | 6.55 [6.44, 6.61] | 96835 [95755, 97914] | 1001 | 253 < 256 | 1312 |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-128 | 20 | 0 | 8977 [8696, 9195] | 15.5 [15.1, 16.0] | 8.05 [7.95, 8.11] | 40591 [40344, 40793] | 139 | 255 < 256 | 1313 |

Quality bar `engine-quality` (plan 6, Engine level: A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag) is not evaluated here: these runs are speed only, the GSM8K / IFEval quality of the same model per runtime comes from the task level (gsm8k / ifeval sections).

## iPhone 17 (ios)

### Engine level, prompts 128 / 1024 (speed only; compare rows of the same model)

x axis: median time to first token / word (ms); y axis: median decode tok/s, one chart per input (speed only)

![engine prompt-1024](charts/ios-iphone-17__engine__prompt-1024.png) ([svg](charts/ios-iphone-17__engine__prompt-1024.svg))

![engine prompt-128](charts/ios-iphone-17__engine__prompt-128.png) ([svg](charts/ios-iphone-17__engine__prompt-128.svg))

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | prefill tok/s median | decode tok/s median | tokens in median | tokens out median | sustained r1/r10 | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (metal) | >L | 40 | 0 | 306 [161, 457] | 460 | 296 | – | 7572 | 1566 (ttftMs) | 35.1 (e2e-ttft) | 584 | 256 | 0.967 (2 inputs) | 1420 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 40 | 0 | 762 [144, 1626] | 1665 | 1482 | 371 | 8352 | 842 (ttftMs) | 31.1 (e2e-ttft) | 570 | 255 | 0.752 (2 inputs) | 27.8 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · metal | M | 40 | 0 | 766 [152, 1671] | 1715 | 1519 | 382 | 9509 | 815 (ttftMs) | 27.2 (e2e-ttft) | 570 | 255 | 0.764 (2 inputs) | 26.1 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 40 | 0 | 844 [379, 1326] | 1335 | 947 | – | 8358 | 560 (ttftMs) | 34.0 (e2e-ttft) | 570 | 256 | 1.00 (2 inputs) | 1130 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 40 | 0 | 925 [203, 1792] | 1819 | 1586 | 383 | 9489 | 643 (ttftMs) | 28.8 (e2e-ttft) | 570 | 255 | 1.10 (2 inputs) | 22.5 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | >L | 40 | 0 | 1879 [624, 3310] | 3393 | 2673 | – | 18696 | 263 (ttftMs) | 15.7 (e2e-ttft) | 584 | 256 | 1.09 (2 inputs) | 1292 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 40 | 0 | 3466 [1200, 6471] | 6512 | 5263 | 562 | 17886 | 143 (ttftMs) | 16.9 (e2e-ttft) | 570 | 255 | 0.812 (2 inputs) | 17.0 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · cpu | M | 40 | 0 | 3668 [1431, 6829] | 6857 | 5393 | 548 | 17966 | 134 (ttftMs) | 17.2 (e2e-ttft) | 570 | 255 | 0.805 (2 inputs) | 17.7 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 40 | 0 | 4330 [1681, 6896] | 7136 | 5204 | 266 | 21511 | 117 (ttftMs) | 14.9 (e2e-ttft) | 570 | 255 | 1.08 (2 inputs) | 19.7 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | M | 40 | 0 | 6426 [2430, 10709] | 10958 | 8216 | – | 45678 | 74.0 (ttftMs) | 6.49 (e2e-ttft) | 570 | 256 | 1.00 (2 inputs) | 1181 |

Per input (the pooled row above mixes inputs):

| System | Input | n | Fail % | ttftMs median [95 % CI] | prefill tok/s median [95 % CI] | decode tok/s median [95 % CI] | e2eMs median [95 % CI] | tokens in median (min-max) | tokens out median (min-max) | mem MB max(peak, loaded) median |
|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-1024 | 20 | 0 | 6896 [6810, 7027] | 145 [142, 147] | 13.8 [13.7, 13.9] | 25276 [25087, 25663] | 1001 | 255 < 256 | 1.52 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-128 | 20 | 0 | 1681 [1654, 1756] | 82.7 [79.2, 84.0] | 16.9 [16.7, 17.1] | 16691 [16519, 16890] | 139 | 255 < 256 | 45.0 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | prompt-1024 | 20 | 0 | 1792 [1749, 1815] | 559 [552, 572] | 25.8 [25.3, 26.3] | 11590 [11431, 11859] | 1001 | 255 < 256 | 19.2 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | prompt-128 | 20 | 0 | 203 [203, 204] | 684 [683, 686] | 30.1 [29.5, 30.5] | 8649 [8528, 8817] | 139 | 255 < 256 | 26.6 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-1024 | 20 | 0 | 6471 [6202, 6509] | 155 [154, 161] | 13.8 [13.8, 14.7] | 24853 [23451, 24911] | 1001 | 255 < 256 | 0.352 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | prompt-128 | 20 | 0 | 1200 [1154, 1302] | 116 [107, 120] | 17.2 [17.0, 17.8] | 16106 [15513, 16150] | 139 | 255 < 256 | 36.3 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | prompt-1024 | 20 | 0 | 1626 [1591, 1650] | 616 [607, 629] | 26.9 [26.7, 31.3] | 11114 [9854, 11182] | 1001 | 255 < 256 | 25.5 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | prompt-128 | 20 | 0 | 144 [144, 145] | 962 [962, 966] | 31.3 [31.0, 32.9] | 8263 [7872, 8326] | 139 | 255 < 256 | 40.2 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · cpu | prompt-1024 | 20 | 0 | 6829 [6560, 6846] | 147 [146, 153] | 13.8 [13.8, 14.2] | 25280 [24431, 25335] | 1001 | 255 < 256 | 0 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · cpu | prompt-128 | 20 | 0 | 1431 [1352, 1464] | 97.2 [95.0, 103] | 17.3 [17.3, 17.9] | 16066 [15637, 16114] | 139 | 255 < 256 | 41.4 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · metal | prompt-1024 | 20 | 0 | 1671 [1588, 1697] | 599 [590, 631] | 24.0 [23.6, 25.9] | 12277 [11381, 12467] | 1001 | 255 < 256 | 22.0 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_k_m · metal | prompt-128 | 20 | 0 | 152 [151, 152] | 915 [912, 919] | 27.4 [27.3, 29.4] | 9430 [8803, 9464] | 139 | 255 < 256 | 40.7 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | prompt-1024 | 20 | 0 | 3310 [3224, 3382] | 310 [303, 318] | 15.4 [15.0, 15.7] | 19742 [19465, 20443] | 1025 | 256 | 1292 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | prompt-128 | 20 | 0 | 624 [622, 629] | 229 [227, 230] | 15.9 [15.5, 16.1] | 16702 [16484, 17042] | 143 | 256 | 1292 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (metal) | prompt-1024 | 20 | 0 | 457 [456, 460] | 2241 [2230, 2250] | 34.0 [33.9, 34.1] | 7957 [7947, 7978] | 1025 | 256 | 1420 |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (metal) | prompt-128 | 20 | 0 | 161 [160, 161] | 890 [887, 895] | 35.3 [35.2, 35.4] | 7382 [7360, 7396] | 143 | 256 | 1420 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | prompt-1024 | 20 | 0 | 10709 [10454, 10933] | 93.5 [91.6, 95.7] | 6.49 [6.49, 6.49] | 49984 [49725, 50241] | 1001 | 256 | 1182 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · cpu | prompt-128 | 20 | 0 | 2430 [2424, 2519] | 57.2 [55.2, 57.4] | 6.49 [6.48, 6.49] | 41764 [41740, 41802] | 139 | 256 | 1181 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | prompt-1024 | 20 | 0 | 1326 [1320, 1334] | 755 [750, 758] | 32.1 [32.1, 32.3] | 9264 [9204, 9283] | 1001 | 256 | 1130 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | prompt-128 | 20 | 0 | 379 [375, 381] | 367 [365, 371] | 35.9 [35.6, 36.0] | 7493 [7461, 7543] | 139 | 256 | 1130 |

Quality bar `engine-quality` (plan 6, Engine level: A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag) is not evaluated here: these runs are speed only, the GSM8K / IFEval quality of the same model per runtime comes from the task level (gsm8k / ifeval sections).

## Formulas

- Latency statistics use runs without `error` (a sanity fail is still timed); warm-ups (`repeat.warmup`) are dropped.
- Median, p90 (linear interpolation) and IQR = p75 - p25 over all timed runs of a group; 95 % CI of the median: percentile bootstrap, 1000 resamples, numpy default_rng seed 0; the resampling unit is the input item when a group has >= 2 items (repeats of one input are correlated), else the run. No CI with fewer than 2 values.
- Failures % = runs with `error` or `sanity: fail` / all non-warm-up runs of the group.
- Words per second = whitespace words of the answer (`output.text`; structured `output.raw`; `<think>` removed) / generation time, generation time = e2eMs - ttftMs (harness clock) when ttftMs exists, else library decodeMs, else e2eMs; the basis is listed per group. Words, never tokens (plan 3).
- Token speeds (engine task only; tokens/s is fair there between rows of the same model, because those runtimes share the model and tokenizer, plan 2; across models the tokenizers differ): prefill tok/s = `tokens.in` / ttft s, else / library `prefillMs` when ttftMs is missing; decode tok/s = (`tokens.out` - 1) / (e2eMs - ttftMs) s, else / library `decodeMs` when ttftMs is missing (the first token belongs to the prefill); the basis is listed per group. Not computed when `tokens.source` is `estimate`, `tokens.in` is missing (prefill) or `tokens.out` < 2 (decode). `tokens in` / `tokens out` = recorded counts, median (min-max per input), so an output shorter than the planned 256 new tokens is visible; `< 256` marks an input where any run produced fewer.
- RTF = e2eMs / audio length (`input.durationMs`, else `output.audioDurationMs`; TTS: synthesised audio length).
- Sustained (column `sustained r1/r10`, CSV `sustained`) = e2e(run 1) / e2e(run 10) of one input with >= 10 timed repeats in `repeat.index` order, median over inputs (plan 1: speed of run 10 / run 1; < 1 = run 10 slower); shown when a group has such an input.
- Per input (latency-only tasks): the pooled row of a group mixes inputs; `tables/results.md` lists each input under the pooled table and `tables/results-by-input.csv` has every group x input, with the same statistics (one item: the CI resamples the runs). Charts stay pooled.
- Memory = loaded / peak / disposed minus `memory.baselineMb` of the same result (iOS phys_footprint, Android PSS). The `mem MB max(peak, loaded)` column (CSV `memPeakMb`) is max(peakMb, loadedMb) - baseline per result: the sampled `peakMb` is below `loadedMb` in many results (probe cadence misses the load spike; counted in deviations.md), so the raw peak understates memory; the raw value is CSV `memPeakRawMb`.
- Size class (plan 3): S <= 1B params (or <= 700 MB on disk), M <= 2.5B (<= 1.8 GB), L <= 4B (<= 3 GB), System = OS model; params from `bench/data/models/manifest.json`, file size when params are missing; > 4B is shown as `>L`.
- Quality = the scorer's primary metric with its bootstrap CI (`scores.json`); flags failing in any subset of the same scorer task mark the system in every chart of that task (hollow marker, `[!flag]` suffix).
- Pareto front: points not dominated in (lower latency, better quality), drawn as a step line; computed over all points including flagged ones.
