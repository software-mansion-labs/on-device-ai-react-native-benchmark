# Results with 95 % CIs

## SM-S911B (android): STT, FLEURS en_us / test

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 200 | 0 | 0.126 [0.123, 0.129] | 0.153 | 0.0247 | – | 1185 | 829 | wer 10.1 % [8.5 %, 11.8 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.171 [0.162, 0.176] | 0.222 | 0.0562 | – | 1577 | 117 | wer 36.4 % [30.6 %, 43.1 %] | stt-usable |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 200 | 0 | 0.178 [0.174, 0.182] | 0.219 | 0.042 | – | 1657 | 743 | wer 9.9 % [8.3 %, 11.8 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.188 [0.177, 0.2] | 0.256 | 0.0697 | – | 1714 | 226 | wer 16.6 % [14.5 %, 19.1 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 200 | 0 | 0.291 [0.264, 0.305] | 0.442 | 0.13 | – | 2666 | 368 | wer 9.8 % [8.2 %, 11.5 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 200 | 0 | 1.03 [1.03, 1.03] | 1.04 | 0.00884 | – | 9902 | 27.5 | wer 12.6 % [10.9 %, 14.5 %] |  |

## SM-S911B (android): STT, LibriSpeech / test-clean

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.111 [0.0948, 0.123] | 0.213 | 0.103 | – | 618 | 127 | wer 18.3 % [14.8 %, 22.4 %] | stt-usable |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.138 [0.135, 0.141] | 0.172 | 0.0309 | – | 724 | 803 | wer 4.6 % [3.6 %, 5.9 %] |  |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 400 | 0 | 0.226 [0.222, 0.232] | 0.287 | 0.0493 | – | 1219 | 706 | wer 4.4 % [3.5 %, 5.4 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.246 [0.232, 0.254] | 0.362 | 0.103 | – | 1338 | 230 | wer 7.5 % [6.1 %, 8.8 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 400 | 0 | 0.494 [0.458, 0.53] | 0.964 | 0.388 | – | 2663 | 362 | wer 4.5 % [3.5 %, 5.5 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 399 | 0.25 | 1.04 [1.04, 1.04] | 1.07 | 0.0237 | 38.8 | 5494 | 20.4 | wer 5.9 % [4.9 %, 7.0 %] |  |

## SM-S911B (android): STT, LibriSpeech / test-other

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.111 [0.0948, 0.123] | 0.213 | 0.103 | – | 618 | 127 | wer 54.9 % [47.5 %, 62.8 %] | stt-usable |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.138 [0.135, 0.141] | 0.172 | 0.0309 | – | 724 | 803 | wer 10.6 % [8.5 %, 12.9 %] |  |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 400 | 0 | 0.226 [0.222, 0.232] | 0.287 | 0.0493 | – | 1219 | 706 | wer 10.1 % [8.4 %, 12.2 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.246 [0.232, 0.254] | 0.362 | 0.103 | – | 1338 | 230 | wer 17.4 % [14.8 %, 20.1 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 400 | 0 | 0.494 [0.458, 0.53] | 0.964 | 0.388 | – | 2663 | 362 | wer 10.0 % [8.2 %, 12.2 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 399 | 0.25 | 1.04 [1.04, 1.04] | 1.07 | 0.0237 | 38.8 | 5494 | 20.4 | wer 13.5 % [11.6 %, 15.6 %] |  |

## SM-S911B (android): stt-live, librispeech-longform (latency only)

| System | Size | n | Fail % | tailLatencyMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 68.6 [61.4, 75.0] | 80.8 | 10.9 | – | 225374 | 422 |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 10 | 0 | 2016 [1700, 2983] | 3532 | 1003 | – | 263763 | 517 |

Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):

| System | Input | n | Fail % | e2eMs median [95 % CI] | ttftMs median [95 % CI] | wps median [95 % CI] |
|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 1221-135766 | 1 | 0 | 185768 | 749 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 1688-142285 | 1 | 0 | 302669 | 1346 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 1998-29455 | 1 | 0 | 227694 | 10826 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 2961-961 | 1 | 0 | 215146 | 3435 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 3528-168669 | 1 | 0 | 302045 | 3140 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 367-130732 | 1 | 0 | 260667 | 8681 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 4970-29093 | 1 | 0 | 224625 | 2438 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 61-70970 | 1 | 0 | 226124 | 3804 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 7021-85628 | 1 | 0 | 203393 | 6417 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 8131-117017 | 1 | 0 | 193585 | 11909 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 1221-135766 | 1 | 0 | 216283 | 10380 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 1688-142285 | 1 | 0 | 351845 | 10802 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 1998-29455 | 1 | 0 | 264864 | 10012 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 2961-961 | 1 | 0 | 250608 | 9732 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 3528-168669 | 1 | 0 | 351737 | 10611 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 367-130732 | 1 | 0 | 305501 | 10299 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 4970-29093 | 1 | 0 | 264680 | 9990 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 61-70970 | 1 | 0 | 262846 | 10089 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 7021-85628 | 1 | 0 | 238498 | 10316 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | 8131-117017 | 1 | 0 | 225537 | 9628 | – |

## SM-S911B (android): STT, long-form LibriSpeech / all

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 0.0349 [0.0318, 0.0359] | 0.0366 | 0.00328 | – | 7346 | 859 | wer 88.4 % [86.1 %, 90.5 %] |  |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 10 | 0 | 0.0372 [0.0335, 0.0385] | 0.0391 | 0.00239 | – | 8074 | 808 | wer 88.4 % [86.1 %, 90.4 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 10 | 0 | 0.163 [0.156, 0.175] | 0.185 | 0.0112 | – | 37358 | 566 | wer 6.1 % [3.3 %, 9.4 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.222 [0.213, 0.253] | 0.273 | 0.0313 | – | 52917 | 129 | wer 59.4 % [38.4 %, 79.7 %] | stt-usable |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.572 [0.535, 0.612] | 0.642 | 0.0686 | – | 137017 | 242 | wer 11.1 % [7.4 %, 15.6 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 10 | 0 | 1.01 [1.01, 1.01] | 1.01 | 0.000551 | – | 225686 | 98.7 | wer 9.1 % [6.0 %, 13.1 %] |  |

## iPhone 17 (ios): STT, FLEURS en_us / test

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 200 | 0 | 0.0236 [0.0229, 0.0247] | 0.0301 | 0.00643 | – | 222 | 329 | wer 9.7 % [8.2 %, 11.5 %] |  |
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 200 | 0 | 0.0242 [0.0232, 0.0248] | 0.0292 | 0.00544 | – | 223 | 27.6 | wer 9.6 % [8.0 %, 11.4 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 200 | 0 | 0.0252 [0.0245, 0.0257] | 0.0303 | 0.00522 | – | 232 | 32.5 | wer 9.6 % [8.0 %, 11.4 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 200 | 0 | 0.0375 [0.0365, 0.0391] | 0.052 | 0.0133 | – | 348 | 267 | wer 9.8 % [8.2 %, 11.5 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.0589 [0.0567, 0.0614] | 0.0804 | 0.0202 | – | 547 | 218 | wer 16.6 % [14.5 %, 19.1 %] |  |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 200 | 0 | 0.0764 [0.073, 0.0806] | 0.101 | 0.0268 | – | 676 | 834 | wer 9.9 % [8.3 %, 11.7 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.164 [0.16, 0.171] | 0.224 | 0.0612 | – | 1566 | 68.6 | wer 39.4 % [32.8 %, 47.1 %] | stt-usable |

## iPhone 17 (ios): STT, LibriSpeech / test-clean

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 400 | 0 | 0.0288 [0.0282, 0.0295] | 0.0351 | 0.00619 | – | 148 | 39.8 | wer 1.9 % [1.4 %, 2.6 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 400 | 0 | 0.0298 [0.0294, 0.0303] | 0.0369 | 0.00635 | – | 157 | 46.9 | wer 1.9 % [1.4 %, 2.6 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 400 | 0 | 0.0392 [0.0375, 0.0409] | 0.0607 | 0.0191 | – | 210 | 338 | wer 4.5 % [3.5 %, 5.5 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 400 | 0 | 0.0625 [0.0592, 0.0664] | 0.103 | 0.0351 | – | 336 | 294 | wer 4.4 % [3.5 %, 5.4 %] |  |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.0905 [0.0888, 0.0927] | 0.114 | 0.0197 | – | 474 | 811 | wer 4.3 % [3.4 %, 5.3 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.099 [0.0962, 0.102] | 0.134 | 0.0315 | – | 536 | 235 | wer 7.5 % [6.1 %, 8.8 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.103 [0.0845, 0.114] | 0.195 | 0.0953 | – | 568 | 93.8 | wer 19.2 % [15.4 %, 24.0 %] | stt-usable |

## iPhone 17 (ios): STT, LibriSpeech / test-other

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 400 | 0 | 0.0288 [0.0282, 0.0295] | 0.0351 | 0.00619 | – | 148 | 39.8 | wer 4.2 % [3.2 %, 5.4 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 400 | 0 | 0.0298 [0.0294, 0.0303] | 0.0369 | 0.00635 | – | 157 | 46.9 | wer 4.2 % [3.2 %, 5.4 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 400 | 0 | 0.0392 [0.0375, 0.0409] | 0.0607 | 0.0191 | – | 210 | 338 | wer 10.0 % [8.2 %, 12.2 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 400 | 0 | 0.0625 [0.0592, 0.0664] | 0.103 | 0.0351 | – | 336 | 294 | wer 9.8 % [8.1 %, 11.8 %] |  |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.0905 [0.0888, 0.0927] | 0.114 | 0.0197 | – | 474 | 811 | wer 10.7 % [8.5 %, 13.5 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.099 [0.0962, 0.102] | 0.134 | 0.0315 | – | 536 | 235 | wer 17.4 % [14.8 %, 20.1 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.103 [0.0845, 0.114] | 0.195 | 0.0953 | – | 568 | 93.8 | wer 54.2 % [46.7 %, 62.4 %] | stt-usable |

## iPhone 17 (ios): stt-live, librispeech-longform (latency only)

| System | Size | n | Fail % | tailLatencyMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 55.1 [48.7, 59.1] | 63.5 | 8.11 | – | 223980 | 522 |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 10 | 0 | 313 [225, 360] | 393 | 107 | – | 248335 | 679 |

Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):

| System | Input | n | Fail % | e2eMs median [95 % CI] | ttftMs median [95 % CI] | wps median [95 % CI] |
|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 1221-135766 | 1 | 0 | 185108 | 736 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 1688-142285 | 1 | 0 | 300934 | 1332 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 1998-29455 | 1 | 0 | 226542 | 1045 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 2961-961 | 1 | 0 | 214071 | 1334 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 3528-168669 | 1 | 0 | 300927 | 1041 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 367-130732 | 1 | 0 | 259677 | 1349 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 4970-29093 | 1 | 0 | 223376 | 757 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 61-70970 | 1 | 0 | 224584 | 1048 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 7021-85628 | 1 | 0 | 202679 | 1041 | – |
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | 8131-117017 | 1 | 0 | 192287 | 1348 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 1221-135766 | 1 | 0 | 206378 | 2310 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 1688-142285 | 1 | 0 | 334908 | 3099 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 1998-29455 | 1 | 0 | 251411 | 2590 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 2961-961 | 1 | 0 | 238592 | 2589 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 3528-168669 | 1 | 0 | 335630 | 3070 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 367-130732 | 1 | 0 | 289237 | 2776 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 4970-29093 | 1 | 0 | 249371 | 2625 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 61-70970 | 1 | 0 | 247299 | 2711 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 7021-85628 | 1 | 0 | 226066 | 2492 | – |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | 8131-117017 | 1 | 0 | 214957 | 2416 | – |

## iPhone 17 (ios): STT, long-form LibriSpeech / all

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 0.015 [0.0138, 0.0169] | 0.0171 | 0.00229 | – | 3411 | 897 | wer 88.4 % [86.1 %, 90.4 %] |  |
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 10 | 0 | 0.019 [0.0181, 0.0203] | 0.0206 | 0.0019 | – | 4196 | 118 | wer 2.9 % [1.6 %, 4.5 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 10 | 0 | 0.0202 [0.0189, 0.0231] | 0.0247 | 0.00394 | – | 4511 | 552 | wer 6.0 % [3.3 %, 9.5 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 10 | 0 | 0.0208 [0.0198, 0.0222] | 0.023 | 0.00187 | – | 4565 | 193 | wer 2.9 % [1.6 %, 4.5 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 10 | 0 | 0.0413 [0.0373, 0.0462] | 0.0493 | 0.00798 | – | 8806 | 527 | wer 6.3 % [3.3 %, 9.8 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.211 [0.202, 0.25] | 0.264 | 0.0344 | – | 51174 | 141 | wer 59.6 % [38.6 %, 79.4 %] | stt-usable |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.218 [0.205, 0.233] | 0.247 | 0.0246 | – | 52496 | 255 | wer 11.1 % [7.4 %, 15.6 %] |  |
