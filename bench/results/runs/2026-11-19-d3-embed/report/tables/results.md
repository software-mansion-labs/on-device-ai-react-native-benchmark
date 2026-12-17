# Results with 95 % CIs

## SM-S911B (android): Embeddings, SciFact retrieval / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · gpu (opencl) | S | 172 | 0 | 3225 [3022, 3317] | 3553 | 557 | – | 453 | ndcg@10 63.6 % [59.0 %, 68.4 %] |  |
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · cpu | S | 172 | 0 | 5328 [5214, 5413] | 6080 | 718 | – | 295 | ndcg@10 63.4 % [58.5 %, 68.2 %] |  |
| llama.rn 0.13.0-rc.9 · all-minilm-l6-v2-gguf-f16 · cpu | S | 172 | 0 | 5609 [5582, 5634] | 5896 | 343 | – | 459 | ndcg@10 61.8 % [57.0 %, 66.5 %] |  |
| expo-ai-kit 0.18.2 · embeddinggemma-300m-mediapipe-aikit · cpu [native] | S | 172 | 0 | 23818 [23806, 23839] | 24314 | 169 | – | 224 | ndcg@10 62.0 % [57.1 %, 66.7 %] |  |

## iPhone 17 (ios): Embeddings, SciFact retrieval / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| llama.rn 0.13.0-rc.9 · all-minilm-l6-v2-gguf-f16 · gpu (metal) | S | 172 | 0 | 124 [123, 125] | 130 | 7.06 | – | 140 | ndcg@10 61.8 % [56.9 %, 66.4 %] |  |
| expo-ai-kit 0.18.2 · apple-nlcontextualembedding-system · system [native] | System | 172 | 0 | 599 [593, 603] | 629 | 47.5 | – | 31.6 | ndcg@10 13.5 % [10.4 %, 16.7 %] |  |
| @react-native-ai/apple 0.12.0 · apple-nlcontextualembedding-system · system | System | 172 | 0 | 612 [603, 614] | 639 | 54.1 | – | 34.2 | ndcg@10 13.5 % [10.4 %, 16.7 %] |  |
| llama.rn 0.13.0-rc.9 · all-minilm-l6-v2-gguf-f16 · cpu | S | 172 | 0 | 622 [617, 629] | 672 | 58.9 | – | 126 | ndcg@10 61.8 % [56.9 %, 66.4 %] |  |
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · gpu (metal) | S | 172 | 0 | 919 [883, 944] | 1034 | 255 | – | 255 | ndcg@10 63.9 % [59.4 %, 68.7 %] |  |
| react-native-litert-lm 0.8.2 · embeddinggemma-2-text-270m-litertlm · cpu | S | 172 | 0 | 2489 [2430, 2541] | 2728 | 328 | – | 230 | ndcg@10 63.4 % [58.5 %, 68.2 %] |  |
