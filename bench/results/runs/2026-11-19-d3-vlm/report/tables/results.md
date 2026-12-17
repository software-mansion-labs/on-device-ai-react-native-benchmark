# Results with 95 % CIs

## SM-S911B (android): VLM, TextVQA (200) / all

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (opencl) | >L | 200 | 0 | 9024 [9019, 9043] | 9285 | 108 | – | 9109 | 28.2 (e2e/e2e-ttft) | 2766 | accuracy 59.5 % [53.1 %, 65.8 %] |  |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | >L | 200 | 0 | 11085 [11028, 11151] | 11803 | 451 | – | 11243 | 10.7 (e2e/e2e-ttft) | 2077 | accuracy 62.0 % [55.6 %, 68.1 %] |  |

## iPhone 17 (ios): VLM, TextVQA (200) / all

| System | Size | n | Fail % | ttftMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | words/s | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · gpu (metal) | >L | 200 | 0 | 2937 [2908, 2973] | 3187 | 193 | – | 2977 | 36.6 (e2e/e2e-ttft) | 1772 | accuracy 61.2 % [54.6 %, 67.2 %] |  |
| react-native-litert-lm 0.8.2 · gemma-4-e2b-it-litertlm · cpu | >L | 200 | 0 | 3637 [3608, 3662] | 3831 | 197 | – | 3759 | 11.3 (e2e/e2e-ttft) | 1544 | accuracy 62.0 % [55.6 %, 68.1 %] |  |
