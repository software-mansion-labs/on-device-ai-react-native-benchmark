# Results with 95 % CIs

## SM-S911B (android): TTS, LJ Speech text / passage

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| runanywhere 0.20.27 · piper-en_US-lessac-medium-sherpa · cpu | S | 120 | 0 | 0.188 [0.183, 0.195] | 0.214 | 0.0288 | – | 948 | 317 | intelligibilityWer 1.0 % [0.4 %, 1.5 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.199 [0.193, 0.204] | 0.267 | 0.0506 | – | 1198 | 554 | intelligibilityWer 1.5 % [0.7 %, 2.5 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 1.37 [1.31, 1.42] | 1.82 | 0.372 | – | 7567 | 761 | intelligibilityWer 0.7 % [0.2 %, 1.2 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 1.50 [1.41, 1.55] | 1.98 | 0.457 | – | 8116 | 819 | intelligibilityWer 1.4 % [0.6 %, 2.4 %] |  |

## SM-S911B (android): TTS, LJ Speech text / short

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| runanywhere 0.20.27 · piper-en_US-lessac-medium-sherpa · cpu | S | 120 | 0 | 0.188 [0.183, 0.195] | 0.214 | 0.0288 | – | 948 | 317 | intelligibilityWer 2.3 % [1.3 %, 3.6 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.199 [0.193, 0.204] | 0.267 | 0.0506 | – | 1198 | 554 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 1.37 [1.31, 1.42] | 1.82 | 0.372 | – | 7567 | 761 | intelligibilityWer 1.5 % [0.7 %, 2.5 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 1.50 [1.41, 1.55] | 1.98 | 0.457 | – | 8116 | 819 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |

## iPhone 17 (ios): TTS, LJ Speech text / passage

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-avspeechsynthesizer-system · system | System | 120 | 0 | 0.0141 [0.0138, 0.0146] | 0.0379 | 0.00232 | – | 78.3 | 32.8 | intelligibilityWer 1.6 % [0.6 %, 3.1 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.127 [0.121, 0.134] | 0.167 | 0.0417 | – | 751 | 273 | intelligibilityWer 1.7 % [0.9 %, 2.7 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 0.237 [0.221, 0.251] | 0.317 | 0.0767 | – | 1385 | 573 | intelligibilityWer 1.4 % [0.6 %, 2.4 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 0.519 [0.512, 0.527] | 0.562 | 0.0393 | – | 2653 | 866 | intelligibilityWer 0.7 % [0.2 %, 1.2 %] |  |

## iPhone 17 (ios): TTS, LJ Speech text / short

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| @react-native-ai/apple 0.12.0 · apple-avspeechsynthesizer-system · system | System | 120 | 0 | 0.0141 [0.0138, 0.0146] | 0.0379 | 0.00232 | – | 78.3 | 32.8 | intelligibilityWer 1.7 % [0.9 %, 2.8 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-gpu · gpu [native] | S | 120 | 0 | 0.127 [0.121, 0.134] | 0.167 | 0.0417 | – | 751 | 273 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |
| mediapipe 1.2.2 · kokoro-82m-mediapipe-litertlm-cpu · cpu [native] | S | 120 | 0 | 0.237 [0.221, 0.251] | 0.317 | 0.0767 | – | 1385 | 573 | intelligibilityWer 1.8 % [0.9 %, 2.8 %] |  |
| react-native-sherpa-onnx 0.4.4 · kokoro-en-v0_19-sherpa · cpu [onnx] | S | 120 | 0 | 0.519 [0.512, 0.527] | 0.562 | 0.0393 | – | 2653 | 866 | intelligibilityWer 1.5 % [0.7 %, 2.5 %] |  |
