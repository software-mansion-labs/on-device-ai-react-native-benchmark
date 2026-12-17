# Results with 95 % CIs

## SM-S911B (android): LLM, short chat prompts (latency only)

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 90 | 0 | 506 [504, 508] | 777 | 185 | – | 1934 | 18.8 (e2e-ttft) | 3730 |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 90 | 0 | 723 [714, 739] | 787 | 41.1 | – | 3096 | 9.97 (e2e-ttft) | 1952 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 90 | 0 | 947 [936, 961] | 1020 | 54.0 | – | 3276 | 9.87 (e2e-ttft) | 1949 |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 90 | 0 | 3290 [3181, 3350] | 3555 | 300 | – | 6498 | 7.08 (e2e-ttft) | 1300 |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 90 | 0 | 4507 [4139, 4525] | 4663 | 588 | – | 8285 | 4.89 (e2e-ttft) | 2057 |

Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):

| System | Input | n | Fail % | e2eMs median [95 % CI] | ttftMs median [95 % CI] | wps median [95 % CI] |
|---|---|---|---|---|---|---|
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-01 | 3 | 0 | 3542 [3499, 3609] | 934 [921, 934] | 9.92 [9.72, 10.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-02 | 3 | 0 | 3126 [3066, 3153] | 965 [947, 998] | 4.64 [4.63, 4.72] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-03 | 3 | 0 | 7968 [7914, 8323] | 929 [925, 1064] | 7.67 [7.44, 7.73] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-04 | 3 | 0 | 4530 [4490, 4638] | 923 [903, 924] | 10.3 [9.96, 10.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-05 | 3 | 0 | 4097 [4090, 4196] | 946 [933, 957] | 9.82 [9.57, 9.84] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-06 | 3 | 0 | 3148 [3125, 3202] | 947 [934, 963] | 10.4 [10.3, 10.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-07 | 3 | 0 | 1522 [1492, 1547] | 936 [922, 949] | 6.83 [6.69, 7.01] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-08 | 3 | 0 | 4074 [4037, 4157] | 926 [910, 941] | 10.8 [10.6, 10.9] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-09 | 3 | 0 | 4638 [4577, 4649] | 977 [973, 983] | 10.9 [10.9, 11.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-10 | 3 | 0 | 2539 [2539, 2551] | 937 [935, 956] | 9.37 [9.35, 9.40] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-11 | 3 | 0 | 5284 [5188, 5391] | 1005 [982, 1019] | 9.58 [9.38, 9.75] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-12 | 3 | 0 | 8298 [8164, 8813] | 927 [920, 929] | 7.87 [7.35, 8.02] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-13 | 3 | 0 | 2359 [2340, 2371] | 952 [948, 963] | 9.21 [9.16, 9.44] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-14 | 3 | 0 | 9494 [9323, 9514] | 959 [950, 968] | 8.44 [8.42, 8.60] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-15 | 3 | 0 | 2384 [2352, 2437] | 1062 [1057, 1095] | 9.08 [8.94, 9.27] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-16 | 3 | 0 | 2136 [2125, 2136] | 946 [938, 966] | 10.1 [10.1, 10.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-17 | 3 | 0 | 3273 [3208, 3287] | 851 [843, 869] | 10.8 [10.7, 11.0] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-18 | 3 | 0 | 3875 [3866, 3932] | 1011 [1005, 1023] | 10.1 [9.97, 10.2] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-19 | 3 | 0 | 3227 [3158, 3279] | 958 [927, 959] | 10.6 [10.3, 10.8] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-20 | 3 | 0 | 1593 [1588, 1609] | 1012 [993, 1012] | 6.70 [6.67, 6.94] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-21 | 3 | 0 | 2713 [2705, 2750] | 1033 [1026, 1038] | 10.1 [9.90, 10.2] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-22 | 3 | 0 | 2674 [2626, 2675] | 954 [951, 960] | 11.1 [11.0, 11.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-23 | 3 | 0 | 4867 [4533, 4994] | 941 [927, 958] | 12.2 [11.8, 13.4] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-24 | 3 | 0 | 4898 [4258, 4920] | 910 [838, 938] | 8.54 [8.53, 9.94] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-25 | 3 | 0 | 2551 [2184, 2577] | 837 [768, 864] | 10.5 [10.5, 12.7] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-26 | 3 | 0 | 11456 [9790, 11872] | 943 [825, 953] | 8.75 [8.43, 10.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-27 | 3 | 0 | 3117 [3052, 3487] | 915 [876, 953] | 11.0 [9.33, 11.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-28 | 3 | 0 | 3397 [3395, 3866] | 998 [997, 1010] | 9.16 [7.67, 9.22] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-29 | 3 | 0 | 2137 [2105, 2228] | 942 [935, 993] | 10.9 [10.5, 11.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | chat-30 | 3 | 0 | 2105 [2092, 2292] | 931 [918, 1061] | 8.42 [8.12, 8.61] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-01 | 3 | 0 | 5572 [5549, 6398] | 3993 [3950, 4565] | 4.38 [3.82, 4.43] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-02 | 3 | 0 | 5945 [5935, 6785] | 3948 [3945, 4511] | 5.00 [4.40, 5.03] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-03 | 3 | 0 | 12566 [12269, 12972] | 3974 [3941, 4241] | 5.10 [5.04, 5.30] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-04 | 3 | 0 | 11048 [10807, 12034] | 3952 [3657, 4510] | 5.59 [5.32, 5.64] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-05 | 3 | 0 | 7456 [7112, 8128] | 3948 [3937, 4498] | 4.85 [4.68, 5.35] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-06 | 3 | 0 | 8335 [7539, 8659] | 4514 [3944, 4545] | 5.76 [5.35, 6.12] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-07 | 3 | 0 | 4880 [4875, 5687] | 3955 [3943, 4607] | 4.29 [3.70, 4.32] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-08 | 3 | 0 | 10476 [10161, 10493] | 3944 [3942, 4107] | 5.97 [5.95, 6.44] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-09 | 3 | 0 | 7270 [6880, 7358] | 3939 [3854, 3997] | 4.89 [4.68, 5.29] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-10 | 3 | 0 | 6873 [6455, 7558] | 4216 [4004, 4652] | 4.14 [3.79, 4.49] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-11 | 3 | 0 | 6498 [6468, 7386] | 3966 [3941, 4505] | 5.13 [4.51, 5.15] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-12 | 3 | 0 | 20335 [19445, 20686] | 4016 [3944, 4506] | 5.07 [5.02, 5.29] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-13 | 3 | 0 | 7865 [7835, 7973] | 4523 [4511, 4620] | 4.79 [4.77, 4.81] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-14 | 3 | 0 | 26805 [26394, 26832] | 4519 [4513, 4542] | 4.80 [4.80, 4.89] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-15 | 3 | 0 | 8338 [8322, 8439] | 4543 [4536, 4590] | 4.74 [4.68, 4.75] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-16 | 3 | 0 | 6546 [6524, 6980] | 4541 [4533, 4577] | 4.54 [3.68, 4.57] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-17 | 3 | 0 | 13931 [13824, 14967] | 4545 [4493, 4550] | 5.33 [4.77, 5.39] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-18 | 3 | 0 | 9242 [9205, 10462] | 4529 [4507, 4757] | 4.67 [3.86, 4.68] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-19 | 3 | 0 | 7587 [7543, 8715] | 4550 [4507, 5325] | 5.27 [4.72, 5.27] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-20 | 3 | 0 | 5289 [5255, 5985] | 4525 [4499, 5152] | 2.62 [2.40, 2.65] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-21 | 3 | 0 | 9950 [9234, 12127] | 4454 [3953, 5311] | 6.00 [4.84, 6.25] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-22 | 3 | 0 | 6460 [6337, 8238] | 4002 [3927, 5224] | 6.10 [4.98, 6.22] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-23 | 3 | 0 | 9410 [8823, 10893] | 3971 [3934, 5167] | 5.33 [5.06, 5.93] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-24 | 3 | 0 | 11538 [10786, 12584] | 4563 [3936, 4586] | 5.32 [4.61, 5.40] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-25 | 3 | 0 | 7271 [7257, 8341] | 3960 [3938, 4536] | 5.72 [4.99, 5.74] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-26 | 3 | 0 | 21775 [21509, 23902] | 3961 [3939, 4570] | 4.49 [4.14, 4.56] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-27 | 3 | 0 | 7581 [7566, 8262] | 4543 [4523, 5155] | 4.93 [4.83, 4.94] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-28 | 3 | 0 | 8307 [8197, 8397] | 4615 [4543, 4759] | 4.10 [4.06, 4.12] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-29 | 3 | 0 | 9826 [9811, 9854] | 4508 [4505, 4539] | 5.64 [5.64, 5.65] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-30 | 3 | 0 | 6984 [6292, 7252] | 4540 [4170, 4796] | 4.50 [4.48, 5.19] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-01 | 3 | 0 | 3381 [3297, 3994] | 687 [675, 702] | 10.1 [8.17, 10.3] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-02 | 3 | 0 | 2726 [2665, 2732] | 722 [719, 738] | 5.03 [4.98, 5.14] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-03 | 3 | 0 | 6965 [6690, 6982] | 730 [717, 733] | 8.82 [8.80, 9.21] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-04 | 3 | 0 | 3607 [3592, 3610] | 697 [691, 711] | 9.65 [9.61, 9.67] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-05 | 3 | 0 | 3845 [3841, 3899] | 716 [714, 729] | 9.91 [9.78, 9.91] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-06 | 3 | 0 | 2869 [2858, 2888] | 719 [710, 729] | 10.7 [10.7, 10.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-07 | 3 | 0 | 1241 [1237, 1306] | 741 [724, 788] | 7.74 [7.73, 8.07] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-08 | 3 | 0 | 3816 [3754, 3834] | 716 [709, 721] | 10.9 [10.9, 11.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-09 | 3 | 0 | 3374 [3339, 3455] | 773 [757, 790] | 11.5 [11.2, 11.8] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-10 | 3 | 0 | 2285 [2280, 2390] | 734 [724, 743] | 9.64 [9.11, 9.67] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-11 | 3 | 0 | 3409 [3313, 3476] | 796 [759, 807] | 10.4 [10.1, 10.6] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-12 | 3 | 0 | 8127 [8123, 8368] | 709 [688, 717] | 7.94 [7.71, 7.95] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-13 | 3 | 0 | 1890 [1871, 1922] | 739 [722, 743] | 11.3 [11.0, 11.3] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-14 | 3 | 0 | 8993 [8989, 9217] | 714 [698, 725] | 8.94 [8.69, 8.95] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-15 | 3 | 0 | 2212 [2196, 2230] | 850 [839, 853] | 9.47 [9.44, 9.66] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-16 | 3 | 0 | 1812 [1799, 1830] | 724 [713, 739] | 11.1 [10.9, 11.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-17 | 3 | 0 | 3226 [3129, 3230] | 657 [642, 667] | 11.3 [11.2, 11.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-18 | 3 | 0 | 3766 [3746, 3813] | 776 [754, 784] | 10.7 [10.5, 10.8] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-19 | 3 | 0 | 3776 [3707, 3868] | 740 [717, 742] | 9.88 [9.60, 10.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-20 | 3 | 0 | 1294 [1290, 1294] | 776 [772, 791] | 7.72 [7.67, 8.02] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-21 | 3 | 0 | 2399 [2390, 2414] | 787 [771, 805] | 10.4 [10.4, 10.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-22 | 3 | 0 | 2344 [2339, 2353] | 725 [717, 750] | 11.7 [11.7, 12.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-23 | 3 | 0 | 4492 [4416, 4589] | 713 [708, 727] | 12.5 [12.1, 12.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-24 | 3 | 0 | 5046 [4924, 5104] | 697 [685, 700] | 9.44 [9.28, 9.70] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-25 | 3 | 0 | 2879 [2820, 2929] | 633 [630, 648] | 11.7 [11.3, 11.9] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-26 | 3 | 0 | 10854 [10848, 11168] | 699 [695, 705] | 8.27 [8.03, 8.28] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-27 | 3 | 0 | 2726 [2726, 2732] | 709 [703, 740] | 11.9 [11.9, 12.1] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-28 | 3 | 0 | 3026 [3023, 3063] | 781 [779, 785] | 9.82 [9.63, 9.82] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-29 | 3 | 0 | 1836 [1766, 1850] | 728 [709, 746] | 11.8 [11.7, 12.3] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | chat-30 | 3 | 0 | 2308 [2298, 2316] | 698 [684, 717] | 9.27 [9.24, 9.49] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-01 | 3 | 0 | 924 [859, 1096] | 505 [476, 605] | 19.1 [16.3, 20.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-02 | 3 | 0 | 1232 [1188, 1581] | 500 [472, 682] | 15.0 [12.2, 15.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-03 | 3 | 0 | 4474 [4338, 5615] | 508 [474, 696] | 16.9 [13.6, 17.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-04 | 3 | 0 | 3713 [3639, 4665] | 505 [484, 685] | 19.9 [16.1, 20.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-05 | 3 | 0 | 1549 [1490, 1964] | 506 [470, 673] | 21.1 [17.0, 21.6] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-06 | 3 | 0 | 1587 [1491, 2027] | 504 [475, 684] | 21.2 [17.1, 22.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-07 | 3 | 0 | 693 [656, 922] | 502 [478, 683] | 20.9 [16.7, 22.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-08 | 3 | 0 | 1984 [1858, 2508] | 512 [470, 682] | 19.7 [15.9, 20.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-09 | 3 | 0 | 2098 [2013, 2681] | 503 [478, 685] | 22.6 [18.0, 23.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-10 | 3 | 0 | 1113 [1054, 1455] | 496 [484, 679] | 17.8 [14.2, 19.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-11 | 3 | 0 | 1118 [1081, 1424] | 506 [483, 664] | 19.6 [15.8, 20.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-12 | 3 | 0 | 6056 [5759, 7635] | 503 [483, 670] | 19.4 [15.5, 20.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-13 | 3 | 0 | 1866 [1718, 2362] | 504 [475, 682] | 22.8 [18.5, 24.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-14 | 3 | 0 | 5491 [5121, 7930] | 506 [477, 693] | 16.0 [11.1, 17.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-15 | 3 | 0 | 1390 [1343, 2095] | 505 [498, 779] | 20.2 [13.7, 21.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-16 | 3 | 0 | 1195 [1193, 1807] | 501 [501, 782] | 18.7 [12.7, 18.8] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-17 | 3 | 0 | 2633 [2626, 3889] | 510 [507, 765] | 21.7 [14.7, 21.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-18 | 3 | 0 | 1673 [1644, 2501] | 505 [504, 783] | 19.7 [13.4, 20.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-19 | 3 | 0 | 1079 [1054, 1645] | 507 [502, 787] | 22.7 [15.2, 23.6] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-20 | 3 | 0 | 728 [727, 1127] | 498 [492, 786] | 17.0 [11.8, 17.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-21 | 3 | 0 | 2170 [2106, 3257] | 508 [494, 790] | 21.1 [14.2, 21.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-22 | 3 | 0 | 1192 [1127, 1806] | 500 [477, 777] | 24.6 [16.5, 26.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-23 | 3 | 0 | 1947 [1921, 2962] | 500 [479, 789] | 24.2 [16.1, 24.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-24 | 3 | 0 | 2259 [2235, 3381] | 503 [503, 795] | 18.8 [12.8, 19.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-25 | 3 | 0 | 1463 [1456, 2232] | 541 [507, 801] | 22.0 [14.7, 22.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-26 | 3 | 0 | 5572 [5474, 7318] | 496 [456, 775] | 17.7 [13.8, 17.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-27 | 3 | 0 | 2208 [2071, 2695] | 564 [474, 685] | 22.5 [18.4, 23.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-28 | 3 | 0 | 2397 [2304, 2898] | 522 [511, 686] | 18.1 [15.4, 19.0] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-29 | 3 | 0 | 2086 [1767, 2278] | 606 [495, 668] | 20.3 [18.6, 23.6] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | chat-30 | 3 | 0 | 1323 [1156, 1482] | 597 [500, 688] | 17.9 [16.4, 19.8] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-01 | 3 | 0 | 6511 [6333, 6918] | 3008 [2895, 3219] | 7.42 [7.03, 7.56] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-02 | 3 | 0 | 5999 [5587, 6311] | 3333 [3041, 3516] | 3.75 [3.58, 3.93] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-03 | 3 | 0 | 12155 [12075, 12660] | 3509 [3321, 3608] | 6.05 [5.79, 6.20] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-04 | 3 | 0 | 8597 [8352, 9547] | 2944 [2869, 3080] | 6.63 [5.88, 7.03] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-05 | 3 | 0 | 7461 [7452, 8135] | 3016 [2995, 3508] | 6.51 [6.27, 6.53] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-06 | 3 | 0 | 6413 [6330, 7347] | 3288 [3145, 3419] | 7.22 [5.86, 7.36] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-07 | 3 | 0 | 3710 [3679, 3720] | 3347 [3328, 3356] | 11.0 [11.0, 11.4] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-08 | 3 | 0 | 7911 [7395, 7986] | 2936 [2725, 2961] | 6.83 [6.77, 7.28] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-09 | 3 | 0 | 8839 [8701, 9582] | 3243 [3228, 3314] | 7.13 [6.38, 7.33] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-10 | 3 | 0 | 5096 [4722, 5181] | 3339 [3125, 3461] | 8.14 [7.97, 8.77] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-11 | 3 | 0 | 9775 [9148, 9904] | 3451 [3244, 3470] | 6.48 [6.37, 6.95] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-12 | 3 | 0 | 14515 [14501, 14599] | 3130 [3118, 3181] | 5.09 [5.08, 5.10] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-13 | 3 | 0 | 5032 [5013, 5046] | 3369 [3300, 3372] | 7.77 [7.59, 7.82] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-14 | 3 | 0 | 16213 [16129, 16347] | 3292 [3259, 3430] | 5.57 [5.57, 5.59] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-15 | 3 | 0 | 5306 [5253, 5328] | 3590 [3578, 3650] | 7.15 [6.99, 7.16] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-16 | 3 | 0 | 4794 [4756, 5734] | 3469 [3430, 4428] | 9.05 [9.05, 9.19] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-17 | 3 | 0 | 6632 [6568, 7143] | 2887 [2834, 3396] | 7.21 [7.20, 7.23] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-18 | 3 | 0 | 7550 [7544, 7856] | 3423 [3404, 3553] | 7.00 [6.74, 7.03] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-19 | 3 | 0 | 5177 [4820, 5311] | 3136 [2901, 3144] | 7.38 [6.89, 7.82] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-20 | 3 | 0 | 4005 [3902, 4424] | 3640 [3526, 4058] | 10.9 [10.6, 11.0] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-21 | 3 | 0 | 5757 [5748, 5901] | 3344 [3258, 3350] | 6.83 [6.65, 7.06] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-22 | 3 | 0 | 5483 [5455, 5626] | 3204 [3166, 3383] | 9.22 [9.17, 9.36] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-23 | 3 | 0 | 8840 [8783, 9063] | 3121 [3106, 3386] | 8.46 [8.39, 8.46] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-24 | 3 | 0 | 8146 [7973, 8183] | 2841 [2825, 3027] | 6.60 [6.37, 6.64] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-25 | 3 | 0 | 5994 [5962, 6265] | 2953 [2879, 3060] | 8.43 [8.11, 8.55] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-26 | 3 | 0 | 20562 [20145, 24238] | 3598 [3030, 7392] | 5.13 [5.08, 5.16] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-27 | 3 | 0 | 6394 [6371, 6485] | 3383 [3369, 3418] | 7.93 [7.82, 8.03] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-28 | 3 | 0 | 6769 [6656, 7024] | 3221 [3194, 3531] | 6.30 [6.20, 6.35] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-29 | 3 | 0 | 4782 [4764, 4822] | 3322 [3282, 3338] | 8.77 [8.76, 8.91] |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | chat-30 | 3 | 0 | 4617 [4582, 4637] | 3178 [3150, 3207] | 6.98 [6.85, 7.09] |

## SM-S911B (android): LLM, GSM8K (100) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 5764 [5240, 6251] | 10487 | 3506 | – | 11.7 (e2e-ttft) | 3730 | accuracy 64.0 % [54.0 %, 73.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 8874 [8433, 9462] | 14660 | 3806 | – | 7.48 (e2e-ttft) | 1892 | accuracy 60.0 % [50.0 %, 69.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 9236 [8634, 10284] | 14048 | 4480 | – | 7.29 (e2e-ttft) | 1943 | accuracy 66.0 % [56.0 %, 75.0 %] |  |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 19843 [18528, 21349] | 31627 | 6431 | – | 4.66 (e2e-ttft) | 1290 | accuracy 64.0 % [55.0 %, 73.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 21588 [19221, 27213] | 48260 | 16330 | – | 3.52 (e2e-ttft) | 2879 | accuracy 63.0 % [54.0 %, 72.0 %] |  |

## SM-S911B (android): LLM, IFEval (100) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (opencl) | M | 100 | 0 | 4090 [3782, 5996] | 17066 | 6568 | – | 15.4 (e2e-ttft) | 3750 | promptStrict 60.0 % [50.0 %, 69.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 9561 [7794, 13599] | 43857 | 16811 | – | 9.19 (decodeMs/e2e-ttft) | 1925 | promptStrict 66.0 % [57.0 %, 75.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 10768 [7814, 12283] | 43970 | 15170 | – | 9.56 (e2e-ttft) | 1907 | promptStrict 64.0 % [54.0 %, 73.0 %] | engine-quality |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 17746 [15366, 20231] | 52999 | 17681 | – | 4.37 (e2e-ttft) | 2854 | promptStrict 55.0 % [45.0 %, 65.0 %] | engine-quality |
| runanywhere 0.20.27 · qwen3-1.7b-gguf-q4_0 · cpu | M | 100 | 0 | 18309 [15510, 22502] | 66648 | 29168 | – | 6.27 (e2e/e2e-ttft) | 1289 | promptStrict 62.0 % [53.0 %, 71.0 %] | engine-quality |

## iPhone 17 (ios): LLM, short chat prompts (latency only)

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 90 | 0 | 187 [185, 190] | 218 | 12.7 | – | 1263 | 22.5 (e2e-ttft) | 1632 |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 90 | 0 | 234 [222, 250] | 293 | 42.0 | – | 890 | 36.1 (e2e-ttft) | 1054 |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 90 | 0 | 296 [294, 300] | 327 | 20.5 | – | 1434 | 20.7 (e2e-ttft) | 1633 |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 90 | 0 | 317 [309, 328] | 360 | 25.3 | – | 975 | 68.7 (e2e-ttft) | 464 |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 90 | 0 | 372 [365, 385] | 426 | 37.5 | – | 1206 | 51.1 (e2e-ttft) | 42.0 |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 90 | 0 | 377 [366, 399] | 465 | 53.5 | – | 1240 | 49.4 (e2e-ttft) | 45.1 |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 90 | 0 | 392 [377, 398] | 448 | 37.4 | – | 1276 | 49.5 (e2e-ttft) | 46.3 |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 90 | 0 | 1556 [1552, 1560] | 1612 | 23.5 | – | 5487 | 4.45 (e2e-ttft) | 1173 |

Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):

| System | Input | n | Fail % | e2eMs median [95 % CI] | ttftMs median [95 % CI] | wps median [95 % CI] |
|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-01 | 3 | 0 | 896 [842, 929] | 397 [374, 404] | 58.9 [54.5, 62.0] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-02 | 3 | 0 | 1276 [1209, 1283] | 366 [347, 368] | 30.8 [30.6, 32.5] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-03 | 3 | 0 | 1891 [1837, 1942] | 389 [362, 390] | 41.3 [39.9, 42.0] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-04 | 3 | 0 | 987 [980, 1054] | 364 [363, 404] | 52.9 [50.7, 53.6] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-05 | 3 | 0 | 3393 [3342, 3536] | 397 [382, 399] | 37.7 [36.0, 38.2] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-06 | 3 | 0 | 1276 [1246, 1277] | 390 [372, 396] | 50.8 [49.8, 53.0] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-07 | 3 | 0 | 432 [413, 444] | 395 [377, 405] | 107 [103, 110] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-08 | 3 | 0 | 1287 [1207, 1367] | 426 [398, 438] | 47.6 [44.2, 50.7] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-09 | 3 | 0 | 3985 [3826, 4032] | 362 [343, 365] | 35.6 [35.2, 37.0] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-10 | 3 | 0 | 566 [558, 606] | 393 [388, 419] | 75.0 [69.4, 76.5] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-11 | 3 | 0 | 533 [516, 545] | 452 [440, 468] | 130 [125, 132] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-12 | 3 | 0 | 6058 [5890, 6072] | 400 [389, 400] | 39.7 [39.7, 41.0] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-13 | 3 | 0 | 777 [775, 806] | 498 [497, 499] | 75.6 [67.9, 75.8] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-14 | 3 | 0 | 3982 [3916, 4018] | 402 [401, 414] | 33.8 [33.6, 34.4] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-15 | 3 | 0 | 1144 [1139, 1179] | 382 [380, 397] | 48.4 [47.3, 48.9] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-16 | 3 | 0 | 765 [740, 765] | 495 [470, 496] | 74.0 [73.9, 74.2] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-17 | 3 | 0 | 1475 [1436, 1521] | 397 [394, 398] | 53.9 [51.6, 55.7] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-18 | 3 | 0 | 1270 [1237, 1292] | 362 [352, 364] | 47.4 [45.8, 49.3] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-19 | 3 | 0 | 1761 [1692, 1780] | 395 [372, 398] | 49.9 [49.1, 51.5] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-20 | 3 | 0 | 428 [426, 431] | 390 [389, 394] | 135 [128, 139] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-21 | 3 | 0 | 4535 [4496, 4690] | 346 [345, 371] | 38.9 [37.7, 39.3] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-22 | 3 | 0 | 731 [717, 812] | 334 [333, 368] | 65.6 [58.6, 67.7] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-23 | 3 | 0 | 4376 [4330, 4383] | 412 [404, 429] | 42.9 [42.7, 43.6] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-24 | 3 | 0 | 4079 [3967, 4108] | 345 [340, 356] | 37.1 [36.7, 38.0] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-25 | 3 | 0 | 617 [611, 633] | 400 [395, 411] | 76.8 [76.6, 80.6] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-26 | 3 | 0 | 8654 [8583, 8695] | 386 [376, 386] | 32.1 [31.9, 32.3] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-27 | 3 | 0 | 6209 [6150, 6217] | 356 [356, 407] | 42.0 [41.7, 42.1] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-28 | 3 | 0 | 810 [807, 851] | 379 [376, 399] | 57.5 [55.4, 58.4] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-29 | 3 | 0 | 1616 [1591, 1689] | 448 [433, 465] | 48.8 [46.6, 49.2] |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | chat-30 | 3 | 0 | 364 [358, 369] | 322 [318, 331] | 130 [110, 141] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-01 | 3 | 0 | 1489 [1397, 1707] | 313 [274, 355] | 22.1 [19.2, 23.2] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-02 | 3 | 0 | 1198 [1153, 1203] | 303 [281, 308] | 11.2 [11.2, 11.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-03 | 3 | 0 | 2933 [2829, 2941] | 296 [294, 297] | 18.9 [18.9, 19.7] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-04 | 3 | 0 | 2187 [1933, 2200] | 295 [280, 303] | 20.6 [20.4, 23.8] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-05 | 3 | 0 | 1730 [1655, 1732] | 321 [283, 327] | 20.6 [20.6, 21.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-06 | 3 | 0 | 1299 [1184, 1319] | 295 [291, 298] | 23.0 [22.5, 25.7] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-07 | 3 | 0 | 571 [555, 639] | 305 [300, 317] | 15.0 [12.4, 15.7] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-08 | 3 | 0 | 1699 [1634, 1714] | 297 [280, 334] | 24.6 [23.9, 25.4] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-09 | 3 | 0 | 2069 [1964, 2298] | 359 [285, 363] | 23.4 [20.7, 23.8] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-10 | 3 | 0 | 1012 [963, 1029] | 286 [266, 295] | 20.7 [20.4, 21.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-11 | 3 | 0 | 2326 [2239, 2328] | 287 [279, 297] | 20.1 [20.0, 21.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-12 | 3 | 0 | 4281 [4078, 4301] | 308 [290, 348] | 16.4 [16.2, 17.4] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-13 | 3 | 0 | 946 [930, 963] | 303 [300, 311] | 20.1 [19.9, 20.7] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-14 | 3 | 0 | 4449 [4268, 4458] | 294 [268, 310] | 18.6 [18.5, 19.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-15 | 3 | 0 | 897 [880, 913] | 294 [287, 303] | 19.7 [19.7, 20.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-16 | 3 | 0 | 796 [771, 808] | 295 [287, 298] | 23.6 [23.5, 25.2] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-17 | 3 | 0 | 1472 [1365, 1478] | 282 [278, 285] | 24.3 [24.3, 26.9] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-18 | 3 | 0 | 1588 [1540, 1827] | 308 [296, 318] | 22.4 [19.2, 23.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-19 | 3 | 0 | 1561 [1284, 1584] | 353 [289, 389] | 20.5 [19.5, 24.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-20 | 3 | 0 | 552 [534, 585] | 299 [289, 305] | 15.8 [14.2, 16.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-21 | 3 | 0 | 1083 [1076, 1112] | 284 [268, 297] | 22.1 [22.1, 22.7] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-22 | 3 | 0 | 1078 [1035, 1112] | 293 [278, 311] | 26.7 [26.2, 27.8] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-23 | 3 | 0 | 2025 [1990, 2148] | 291 [277, 298] | 26.5 [24.6, 27.2] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-24 | 3 | 0 | 2198 [1926, 2221] | 331 [313, 405] | 19.0 [17.8, 21.3] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-25 | 3 | 0 | 1129 [1117, 1145] | 304 [299, 306] | 24.2 [23.8, 24.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-26 | 3 | 0 | 5610 [5494, 5622] | 288 [285, 291] | 17.1 [17.1, 17.5] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-27 | 3 | 0 | 1247 [1196, 1247] | 290 [274, 315] | 25.8 [25.1, 26.0] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-28 | 3 | 0 | 1492 [1489, 1522] | 295 [290, 296] | 20.0 [19.6, 20.1] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-29 | 3 | 0 | 826 [737, 859] | 296 [272, 308] | 24.5 [23.6, 28.0] |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | chat-30 | 3 | 0 | 789 [734, 968] | 295 [269, 326] | 20.2 [15.6, 21.5] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-01 | 3 | 0 | 778 [698, 950] | 371 [358, 405] | 59.6 [53.2, 70.4] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-02 | 3 | 0 | 1359 [736, 1736] | 402 [369, 432] | 32.2 [28.3, 59.3] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-03 | 3 | 0 | 2138 [1199, 2617] | 366 [336, 399] | 43.8 [41.3, 52.5] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-04 | 3 | 0 | 1877 [1664, 3961] | 362 [329, 364] | 45.6 [37.7, 46.8] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-05 | 3 | 0 | 3480 [992, 5157] | 408 [363, 447] | 37.1 [35.8, 47.7] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-06 | 3 | 0 | 1205 [1166, 1372] | 379 [359, 381] | 53.4 [53.2, 61.0] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-07 | 3 | 0 | 377 [375, 400] | 314 [311, 338] | 63.2 [62.9, 64.4] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-08 | 3 | 0 | 1470 [1257, 1689] | 412 [398, 432] | 50.3 [44.6, 54.5] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-09 | 3 | 0 | 3991 [3299, 4160] | 341 [340, 371] | 35.9 [35.3, 36.5] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-10 | 3 | 0 | 590 [562, 687] | 365 [361, 456] | 70.1 [69.3, 71.0] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-11 | 3 | 0 | 502 [499, 535] | 365 [329, 368] | 80.6 [65.8, 88.3] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-12 | 3 | 0 | 3897 [3775, 7056] | 334 [327, 365] | 38.7 [38.4, 45.9] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-13 | 3 | 0 | 780 [528, 800] | 466 [412, 497] | 66.0 [51.6, 113] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-14 | 3 | 0 | 1433 [987, 2505] | 388 [346, 473] | 38.6 [34.4, 43.4] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-15 | 3 | 0 | 1292 [1045, 2031] | 393 [360, 401] | 43.1 [41.5, 47.5] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-16 | 3 | 0 | 683 [643, 687] | 477 [429, 544] | 78.7 [67.0, 84.0] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-17 | 3 | 0 | 1417 [1222, 1771] | 400 [392, 405] | 52.3 [50.5, 56.6] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-18 | 3 | 0 | 653 [591, 1008] | 394 [392, 420] | 55.7 [52.1, 60.2] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-19 | 3 | 0 | 4796 [4642, 6605] | 369 [325, 394] | 42.6 [42.5, 43.4] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-20 | 3 | 0 | 370 [360, 438] | 306 [291, 374] | 62.5 [43.6, 78.0] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-21 | 3 | 0 | 4181 [704, 6415] | 345 [340, 369] | 46.0 [44.8, 69.7] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-22 | 3 | 0 | 790 [746, 1165] | 375 [346, 401] | 65.2 [43.0, 75.5] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-23 | 3 | 0 | 4366 [1626, 6923] | 399 [369, 438] | 42.9 [42.5, 48.6] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-24 | 3 | 0 | 3616 [2909, 6079] | 334 [333, 364] | 34.9 [34.6, 35.7] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-25 | 3 | 0 | 624 [557, 724] | 396 [390, 473] | 74.6 [67.8, 89.9] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-26 | 3 | 0 | 7891 [6935, 11211] | 465 [449, 474] | 32.9 [31.9, 33.9] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-27 | 3 | 0 | 4821 [4683, 7643] | 369 [364, 403] | 38.1 [36.8, 39.3] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-28 | 3 | 0 | 837 [806, 880] | 330 [329, 337] | 54.5 [51.6, 57.2] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-29 | 3 | 0 | 1947 [1550, 2142] | 444 [422, 450] | 42.6 [41.2, 48.2] |
| expo-ai 0.1.2 · apple-foundation-models-system · system | chat-30 | 3 | 0 | 585 [579, 690] | 471 [434, 477] | 102 [54.7, 102] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-01 | 3 | 0 | 763 [747, 764] | 326 [324, 335] | 75.4 [75.2, 80.2] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-02 | 3 | 0 | 1120 [1087, 1121] | 316 [303, 317] | 36.1 [36.0, 37.0] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-03 | 3 | 0 | 1550 [1537, 1604] | 309 [306, 310] | 57.3 [54.7, 57.8] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-04 | 3 | 0 | 653 [640, 660] | 307 [304, 314] | 76.8 [73.0, 78.0] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-05 | 3 | 0 | 3589 [3501, 3724] | 307 [307, 319] | 47.1 [45.1, 48.2] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-06 | 3 | 0 | 922 [919, 923] | 324 [323, 328] | 80.6 [80.1, 80.7] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-07 | 3 | 0 | 1059 [1040, 1067] | 289 [289, 292] | 54.5 [54.2, 55.9] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-08 | 3 | 0 | 864 [846, 884] | 331 [328, 331] | 71.4 [68.7, 73.4] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-09 | 3 | 0 | 2608 [2566, 2656] | 285 [284, 291] | 46.1 [45.2, 46.9] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-10 | 3 | 0 | 457 [453, 460] | 330 [328, 332] | 101 [100, 107] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-11 | 3 | 0 | 410 [409, 414] | 351 [349, 352] | 166 [162, 169] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-12 | 3 | 0 | 3528 [3488, 3602] | 309 [306, 311] | 54.9 [53.7, 55.7] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-13 | 3 | 0 | 560 [560, 563] | 368 [367, 379] | 109 [109, 114] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-14 | 3 | 0 | 1864 [1827, 1884] | 309 [305, 315] | 55.3 [54.8, 56.5] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-15 | 3 | 0 | 871 [861, 884] | 309 [308, 309] | 67.6 [66.1, 68.7] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-16 | 3 | 0 | 701 [696, 704] | 372 [371, 373] | 87.8 [87.5, 89.4] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-17 | 3 | 0 | 1065 [1044, 1072] | 326 [326, 329] | 80.1 [79.1, 82.1] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-18 | 3 | 0 | 1033 [1028, 1048] | 327 [326, 330] | 68.3 [66.5, 68.4] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-19 | 3 | 0 | 3153 [3117, 3160] | 332 [331, 337] | 53.6 [53.4, 54.2] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-20 | 3 | 0 | 341 [340, 346] | 314 [312, 317] | 178 [175, 183] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-21 | 3 | 0 | 434 [421, 437] | 289 [283, 289] | 111 [104, 121] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-22 | 3 | 0 | 615 [596, 622] | 287 [283, 287] | 78.2 [77.8, 84.4] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-23 | 3 | 0 | 3069 [2939, 3084] | 329 [327, 335] | 59.5 [59.2, 62.6] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-24 | 3 | 0 | 2686 [2645, 2755] | 285 [285, 290] | 54.3 [52.6, 55.1] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-25 | 3 | 0 | 439 [437, 441] | 330 [328, 333] | 136 [136, 145] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-26 | 3 | 0 | 3978 [3969, 3993] | 369 [367, 376] | 48.5 [48.4, 48.6] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-27 | 3 | 0 | 3029 [3005, 3032] | 309 [305, 311] | 54.1 [54.0, 54.4] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-28 | 3 | 0 | 2217 [2133, 2238] | 312 [309, 317] | 56.2 [55.5, 58.9] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-29 | 3 | 0 | 518 [513, 533] | 353 [349, 359] | 115 [109, 116] |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | chat-30 | 3 | 0 | 314 [310, 319] | 281 [280, 285] | 148 [148, 172] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-01 | 3 | 0 | 3480 [3449, 3552] | 1559 [1553, 1593] | 3.64 [3.57, 3.69] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-02 | 3 | 0 | 3958 [3947, 4023] | 1552 [1549, 1579] | 4.15 [4.09, 4.18] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-03 | 3 | 0 | 12072 [12036, 12261] | 1572 [1546, 1573] | 4.19 [4.12, 4.19] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-04 | 3 | 0 | 10118 [10067, 10286] | 1545 [1542, 1570] | 4.66 [4.59, 4.69] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-05 | 3 | 0 | 5379 [5357, 5470] | 1550 [1541, 1564] | 4.46 [4.33, 4.47] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-06 | 3 | 0 | 5930 [5927, 5986] | 1568 [1560, 1571] | 5.03 [4.98, 5.05] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-07 | 3 | 0 | 2636 [2629, 2683] | 1544 [1539, 1565] | 3.65 [3.58, 3.68] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-08 | 3 | 0 | 9524 [9509, 9623] | 1561 [1556, 1640] | 4.90 [4.84, 4.95] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-09 | 3 | 0 | 5263 [5235, 5280] | 1559 [1542, 1572] | 4.33 [4.28, 4.35] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-10 | 3 | 0 | 4444 [4437, 4499] | 1560 [1559, 1569] | 3.81 [3.75, 3.82] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-11 | 3 | 0 | 4597 [4576, 4643] | 1552 [1547, 1564] | 4.26 [4.22, 4.30] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-12 | 3 | 0 | 20105 [20059, 20401] | 1563 [1555, 1566] | 4.42 [4.35, 4.43] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-13 | 3 | 0 | 5044 [5039, 5102] | 1542 [1539, 1551] | 4.57 [4.49, 4.59] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-14 | 3 | 0 | 24734 [24686, 25067] | 1563 [1557, 1568] | 4.62 [4.55, 4.63] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-15 | 3 | 0 | 5537 [5524, 5587] | 1541 [1540, 1547] | 4.50 [4.45, 4.53] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-16 | 3 | 0 | 3638 [3607, 3652] | 1552 [1551, 1565] | 4.31 [4.31, 4.38] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-17 | 3 | 0 | 11368 [11365, 11486] | 1554 [1542, 1560] | 5.09 [5.04, 5.09] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-18 | 3 | 0 | 6531 [6477, 6571] | 1534 [1532, 1621] | 4.44 [4.40, 4.45] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-19 | 3 | 0 | 4780 [4719, 4815] | 1547 [1535, 1633] | 5.03 [4.95, 5.03] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-20 | 3 | 0 | 2350 [2339, 2397] | 1563 [1552, 1599] | 2.51 [2.50, 2.58] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-21 | 3 | 0 | 8052 [7992, 8076] | 1601 [1552, 1622] | 5.13 [5.06, 5.16] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-22 | 3 | 0 | 4400 [4384, 4493] | 1551 [1533, 1630] | 5.24 [5.23, 5.30] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-23 | 3 | 0 | 7566 [7481, 7570] | 1587 [1547, 1610] | 4.85 [4.82, 4.94] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-24 | 3 | 0 | 9950 [9879, 10000] | 1542 [1535, 1647] | 4.43 [4.40, 4.43] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-25 | 3 | 0 | 5559 [5504, 5602] | 1548 [1543, 1614] | 4.77 [4.73, 4.80] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-26 | 3 | 0 | 21551 [21506, 21652] | 1562 [1546, 1615] | 4.01 [3.98, 4.01] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-27 | 3 | 0 | 4735 [4731, 4811] | 1554 [1540, 1612] | 4.70 [4.69, 4.72] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-28 | 3 | 0 | 5411 [5399, 5436] | 1565 [1539, 1597] | 3.87 [3.87, 3.95] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-29 | 3 | 0 | 7189 [7187, 7195] | 1556 [1542, 1605] | 5.32 [5.31, 5.37] |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | chat-30 | 3 | 0 | 4094 [4067, 4182] | 1554 [1527, 1654] | 4.33 [4.33, 4.35] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-01 | 3 | 0 | 862 [811, 926] | 371 [358, 393] | 59.0 [54.4, 63.9] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-02 | 3 | 0 | 1278 [1178, 1286] | 357 [328, 365] | 30.4 [30.4, 32.9] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-03 | 3 | 0 | 1814 [1750, 1838] | 366 [355, 378] | 42.8 [42.5, 44.4] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-04 | 3 | 0 | 981 [976, 1022] | 363 [352, 374] | 52.9 [51.0, 53.4] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-05 | 3 | 0 | 3374 [3303, 3514] | 378 [369, 382] | 37.6 [36.0, 38.7] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-06 | 3 | 0 | 1204 [1165, 1250] | 369 [366, 396] | 53.9 [52.7, 56.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-07 | 3 | 0 | 406 [394, 409] | 370 [359, 373] | 113 [112, 115] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-08 | 3 | 0 | 1198 [1147, 1211] | 394 [390, 395] | 51.1 [50.1, 54.2] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-09 | 3 | 0 | 3864 [3853, 3912] | 325 [325, 350] | 36.5 [36.0, 36.8] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-10 | 3 | 0 | 562 [553, 588] | 390 [381, 407] | 75.6 [71.8, 76.0] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-11 | 3 | 0 | 492 [490, 524] | 420 [418, 444] | 139 [124, 141] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-12 | 3 | 0 | 5811 [5724, 5817] | 359 [356, 372] | 41.4 [41.2, 41.9] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-13 | 3 | 0 | 782 [738, 795] | 493 [466, 515] | 75.1 [72.8, 77.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-14 | 3 | 0 | 3843 [3795, 3869] | 396 [384, 404] | 35.2 [34.7, 35.6] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-15 | 3 | 0 | 1149 [1065, 1228] | 366 [357, 395] | 47.3 [44.4, 52.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-16 | 3 | 0 | 723 [710, 768] | 474 [460, 502] | 80.1 [75.0, 80.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-17 | 3 | 0 | 1381 [1377, 1466] | 374 [368, 392] | 57.2 [54.0, 57.8] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-18 | 3 | 0 | 1167 [1165, 1208] | 327 [324, 331] | 51.0 [49.0, 51.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-19 | 3 | 0 | 1733 [1704, 1774] | 375 [374, 393] | 50.0 [49.3, 51.2] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-20 | 3 | 0 | 430 [412, 432] | 393 [377, 395] | 135 [134, 142] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-21 | 3 | 0 | 4441 [4288, 4490] | 349 [339, 364] | 40.0 [39.4, 41.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-22 | 3 | 0 | 727 [712, 759] | 326 [326, 332] | 64.8 [60.8, 67.4] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-23 | 3 | 0 | 4324 [4230, 4343] | 399 [389, 424] | 43.2 [43.1, 44.7] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-24 | 3 | 0 | 3957 [3931, 3986] | 326 [321, 328] | 38.0 [37.7, 38.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-25 | 3 | 0 | 635 [588, 639] | 419 [387, 421] | 79.4 [77.5, 84.2] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-26 | 3 | 0 | 8433 [8403, 8501] | 371 [361, 384] | 32.9 [32.6, 33.0] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-27 | 3 | 0 | 6075 [5996, 6146] | 365 [358, 366] | 42.7 [42.2, 43.3] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-28 | 3 | 0 | 786 [760, 831] | 365 [358, 383] | 59.3 [55.8, 62.2] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-29 | 3 | 0 | 1591 [1544, 1608] | 435 [415, 442] | 49.3 [48.9, 50.5] |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | chat-30 | 3 | 0 | 345 [343, 359] | 310 [308, 321] | 140 [131, 143] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-01 | 3 | 0 | 1384 [1238, 1389] | 178 [171, 183] | 22.4 [22.4, 25.3] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-02 | 3 | 0 | 1100 [1012, 1106] | 189 [183, 190] | 11.0 [10.9, 12.1] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-03 | 3 | 0 | 2853 [2731, 3014] | 181 [179, 189] | 19.8 [18.8, 20.8] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-04 | 3 | 0 | 1855 [1763, 1887] | 190 [184, 207] | 23.7 [23.0, 24.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-05 | 3 | 0 | 1558 [1530, 1695] | 182 [180, 195] | 22.5 [20.7, 23.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-06 | 3 | 0 | 1072 [999, 1150] | 188 [183, 189] | 26.0 [23.9, 28.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-07 | 3 | 0 | 428 [373, 560] | 202 [183, 251] | 17.7 [12.9, 21.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-08 | 3 | 0 | 1614 [1554, 1668] | 207 [194, 212] | 24.3 [23.1, 25.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-09 | 3 | 0 | 1471 [1380, 1531] | 193 [184, 195] | 24.3 [23.2, 25.9] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-10 | 3 | 0 | 882 [861, 924] | 188 [186, 193] | 21.5 [20.5, 22.3] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-11 | 3 | 0 | 2013 [1920, 2095] | 183 [180, 186] | 22.4 [21.5, 23.6] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-12 | 3 | 0 | 3805 [3637, 3923] | 193 [190, 261] | 16.3 [16.1, 17.1] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-13 | 3 | 0 | 707 [682, 747] | 188 [183, 192] | 25.0 [23.4, 26.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-14 | 3 | 0 | 4154 [3964, 4264] | 179 [178, 186] | 19.6 [19.1, 20.6] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-15 | 3 | 0 | 827 [784, 887] | 202 [185, 208] | 20.8 [19.2, 21.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-16 | 3 | 0 | 613 [599, 704] | 179 [178, 190] | 27.7 [23.3, 28.5] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-17 | 3 | 0 | 1262 [1211, 1265] | 179 [176, 188] | 26.9 [26.8, 28.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-18 | 3 | 0 | 1458 [1400, 1539] | 187 [187, 218] | 22.8 [22.0, 23.9] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-19 | 3 | 0 | 1514 [1440, 1822] | 187 [184, 281] | 22.6 [19.5, 23.9] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-20 | 3 | 0 | 543 [432, 545] | 230 [192, 255] | 13.8 [12.8, 16.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-21 | 3 | 0 | 1005 [930, 1027] | 206 [187, 213] | 22.5 [22.1, 24.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-22 | 3 | 0 | 886 [871, 899] | 180 [177, 181] | 29.7 [29.1, 30.4] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-23 | 3 | 0 | 1658 [1569, 1663] | 180 [177, 181] | 22.3 [22.3, 23.7] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-24 | 3 | 0 | 1736 [1718, 1848] | 186 [186, 188] | 21.9 [20.5, 22.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-25 | 3 | 0 | 1173 [977, 1240] | 206 [188, 219] | 24.1 [22.2, 29.1] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-26 | 3 | 0 | 5120 [5113, 5175] | 209 [181, 229] | 17.8 [17.7, 18.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-27 | 3 | 0 | 1075 [1043, 1284] | 187 [183, 237] | 26.9 [22.9, 28.0] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-28 | 3 | 0 | 1332 [1105, 1397] | 203 [182, 234] | 19.5 [18.9, 23.9] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-29 | 3 | 0 | 706 [664, 713] | 192 [186, 200] | 25.3 [25.3, 27.2] |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | chat-30 | 3 | 0 | 820 [816, 885] | 181 [180, 182] | 23.5 [21.3, 23.6] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-01 | 3 | 0 | 441 [438, 465] | 218 [216, 243] | 36.0 [35.9, 36.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-02 | 3 | 0 | 589 [585, 590] | 206 [206, 208] | 28.8 [28.8, 29.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-03 | 3 | 0 | 1553 [1519, 1579] | 209 [205, 217] | 30.7 [29.9, 31.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-04 | 3 | 0 | 2310 [2254, 2358] | 310 [306, 324] | 21.7 [21.0, 22.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-05 | 3 | 0 | 959 [876, 961] | 305 [284, 308] | 33.6 [33.6, 37.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-06 | 3 | 0 | 797 [793, 808] | 234 [229, 236] | 40.8 [40.2, 40.8] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-07 | 3 | 0 | 317 [306, 321] | 217 [207, 222] | 40.3 [39.9, 40.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-08 | 3 | 0 | 1035 [1030, 1036] | 204 [203, 204] | 37.3 [37.3, 37.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-09 | 3 | 0 | 826 [805, 844] | 243 [235, 249] | 36.0 [35.3, 36.8] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-10 | 3 | 0 | 673 [611, 688] | 285 [260, 292] | 28.8 [27.3, 31.3] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-11 | 3 | 0 | 553 [545, 568] | 226 [222, 237] | 36.7 [36.2, 37.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-12 | 3 | 0 | 4982 [4977, 5093] | 210 [207, 218] | 21.8 [21.3, 21.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-13 | 3 | 0 | 949 [945, 958] | 261 [259, 264] | 36.2 [36.0, 36.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-14 | 3 | 0 | 4993 [4919, 5028] | 231 [226, 231] | 18.7 [18.5, 19.0] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-15 | 3 | 0 | 735 [728, 736] | 254 [251, 258] | 37.6 [37.4, 37.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-16 | 3 | 0 | 488 [488, 515] | 210 [208, 234] | 39.3 [39.1, 39.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-17 | 3 | 0 | 2155 [2126, 2196] | 205 [204, 211] | 36.0 [35.2, 36.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-18 | 3 | 0 | 1215 [1199, 1251] | 355 [351, 369] | 26.7 [26.1, 27.1] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-19 | 3 | 0 | 1290 [1269, 1291] | 257 [256, 260] | 34.9 [34.8, 35.6] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-20 | 3 | 0 | 373 [356, 378] | 248 [233, 252] | 32.2 [31.7, 32.5] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-21 | 3 | 0 | 1199 [1195, 1235] | 205 [204, 215] | 43.3 [42.1, 43.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-22 | 3 | 0 | 622 [612, 657] | 238 [231, 253] | 44.3 [42.0, 44.6] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-23 | 3 | 0 | 1091 [1079, 1101] | 233 [232, 242] | 40.7 [40.7, 41.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-24 | 3 | 0 | 2984 [2829, 3158] | 263 [250, 267] | 17.3 [16.3, 18.2] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-25 | 3 | 0 | 862 [842, 877] | 292 [286, 302] | 36.8 [36.5, 37.8] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-26 | 3 | 0 | 5565 [5449, 5626] | 222 [222, 227] | 21.0 [20.7, 21.4] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-27 | 3 | 0 | 1149 [1146, 1179] | 262 [242, 268] | 41.0 [40.6, 41.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-28 | 3 | 0 | 827 [809, 836] | 236 [221, 238] | 35.5 [35.1, 35.7] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-29 | 3 | 0 | 885 [880, 895] | 215 [212, 220] | 44.8 [44.4, 44.9] |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | chat-30 | 3 | 0 | 534 [532, 554] | 231 [224, 247] | 39.1 [39.1, 39.6] |

## iPhone 17 (ios): LLM, GSM8K (100) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 99 | 1.00 | 2022 [1878, 2213] | 2986 | 1156 | 6.55 | 53.5 (e2e-ttft) | 1467 | accuracy 63.0 % [54.0 %, 73.0 %] | engine-quality |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 99 | 1.00 | 2199 [2043, 2486] | 4433 | 1243 | 0.719 | 40.5 (e2e-ttft) | 16.3 | accuracy 68.0 % [59.0 %, 78.0 %] |  |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 99 | 1.00 | 2296 [2130, 2652] | 4053 | 1327 | 0.927 | 37.0 (e2e-ttft) | 17.7 | accuracy 60.0 % [50.0 %, 69.0 %] | engine-quality |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 99 | 1.00 | 2473 [2215, 2796] | 4544 | 1389 | 0.804 | 37.0 (e2e-ttft) | 21.8 (stale) | accuracy 68.0 % [59.0 %, 78.0 %] |  |
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 2922 [2484, 3343] | 6420 | 2220 | – | 20.8 (e2e-ttft) | 1051 | accuracy 62.0 % [53.0 %, 71.0 %] | engine-quality |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 3550 [3171, 3838] | 5470 | 1610 | – | 16.2 (e2e-ttft) | 1629 | accuracy 61.0 % [51.0 %, 70.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 3678 [3416, 4124] | 5583 | 1877 | – | 16.2 (e2e-ttft) | 1635 | accuracy 67.0 % [57.0 %, 76.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 18886 [16541, 22315] | 35186 | 12175 | – | 3.51 (e2e-ttft) | 2202 | accuracy 63.0 % [54.0 %, 72.0 %] | engine-quality |

## iPhone 17 (ios): LLM, IFEval (100) / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · qwen3-1.7b-litertlm-wi4b32-rt018 · gpu (metal) | M | 100 | 0 | 1838 [1509, 3206] | 10490 | 4918 | – | 30.0 (e2e-ttft) | 1051 | promptStrict 60.0 % [51.0 %, 69.0 %] | engine-quality |
| expo-ai-kit 0.18.2 · apple-foundation-models-system · system [native] | System | 94 | 6.00 | 2849 [2378, 3325] | 4081 | 2060 | 7.40 | 55.7 (e2e-ttft) | 46.9 | promptStrict 55.0 % [46.0 %, 64.0 %] | engine-quality |
| @react-native-ai/llama 0.12.0 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 4065 [3086, 6320] | 17437 | 6861 | – | 20.8 (decodeMs/e2e-ttft) | 1636 | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| llama.rn 0.13.0-rc.9 · qwen3-1.7b-gguf-q4_0 · metal | M | 100 | 0 | 4122 [3052, 5460] | 17231 | 7651 | – | 22.1 (e2e-ttft) | 1633 | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| @react-native-ai/apple 0.12.0 · apple-foundation-models-system · system | System | 95 | 5.00 | 4138 [2924, 5169] | 8882 | 4725 | 0.713 | 45.5 (e2e-ttft) | 6.81 (stale) | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| expo-local-llm 0.8.1 · apple-foundation-models-system · system | System | 95 | 5.00 | 4496 [3026, 5475] | 9043 | 4920 | 0.787 | 44.4 (e2e-ttft) | 5.98 (stale) | promptStrict 65.0 % [56.0 %, 74.0 %] |  |
| expo-ai 0.1.2 · apple-foundation-models-system · system | System | 95 | 5.00 | 4784 [3287, 6329] | 9401 | 5510 | 0.951 | 41.5 (e2e-ttft) | 6.41 | promptStrict 62.0 % [52.0 %, 71.0 %] |  |
| expo-ai-kit 0.18.2 · qwen3-1.7b-litertlm-wi4b32 · cpu [native] | M | 100 | 0 | 13653 [11241, 16021] | 46984 | 16689 | – | 4.55 (e2e-ttft) | 2205 | promptStrict 55.0 % [45.0 %, 65.0 %] | engine-quality |
