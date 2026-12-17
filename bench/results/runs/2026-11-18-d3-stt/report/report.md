# Benchmark report

Generated 2026-12-17T15:57:19+01:00 by `bench/tools/report` 1.0.0. Input: `../../results/runs/2026-11-18-d3-stt`. 7970 results (0 warm-ups skipped, 89 non-result JSONs, 0 unreadable) in 43 groups (system x dataset). Quality: `../../results/runs/2026-11-18-d3-stt/scores.json`.

## Quality bars (plan section 6)

| Level | Rule | Flag id |
|---|---|---|
| Engine level | A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval for the same model (same phone); otherwise its speed carries a "lower quality" flag | `engine-quality` |
| STT usability | WER on LibriSpeech test-clean <= 10 % | `stt-usable` |
| TTS usability | Intelligibility WER <= 5 % on the short LJ Speech sentences | `tts-usable` |
| Structured output | Schema-valid rate >= 90 % to be listed as "reliable" | `structured-reliable` |
| All tasks | Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed | – |

## Deviations

1 failed results in 1 systems (adapter x model x backend x phone), 0 plans not finished normally, 3 driver incidents, 0 thermal gate waits, 2 quality bars not met. Full list: [deviations.md](deviations.md).

## Developer level (plan section 4)

> Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the conclusion.

- android: [tables/developer-level-android.md](tables/developer-level-android.md) (13 tool(s))
- ios: [tables/developer-level-ios.md](tables/developer-level-ios.md) (14 tool(s))

Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).

## SM-S911B (android)

### STT, FLEURS en_us / test

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-fleurs test](charts/android-sm-s911b__stt-fleurs__test.png) ([svg](charts/android-sm-s911b__stt-fleurs__test.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 200 | 0 | 0.126 [0.123, 0.129] | 0.153 | 0.0247 | – | 1185 | 829 | wer 10.1 % [8.5 %, 11.8 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.171 [0.162, 0.176] | 0.222 | 0.0562 | – | 1577 | 117 | wer 36.4 % [30.6 %, 43.1 %] | stt-usable |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 200 | 0 | 0.178 [0.174, 0.182] | 0.219 | 0.042 | – | 1657 | 743 | wer 9.9 % [8.3 %, 11.8 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.188 [0.177, 0.2] | 0.256 | 0.0697 | – | 1714 | 226 | wer 16.6 % [14.5 %, 19.1 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 200 | 0 | 0.291 [0.264, 0.305] | 0.442 | 0.13 | – | 2666 | 368 | wer 9.8 % [8.2 %, 11.5 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 200 | 0 | 1.03 [1.03, 1.03] | 1.04 | 0.00884 | – | 9902 | 27.5 | wer 12.6 % [10.9 %, 14.5 %] |  |

### STT, LibriSpeech / test-clean

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-librispeech test-clean](charts/android-sm-s911b__stt-librispeech__test-clean.png) ([svg](charts/android-sm-s911b__stt-librispeech__test-clean.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.111 [0.0948, 0.123] | 0.213 | 0.103 | – | 618 | 127 | wer 18.3 % [14.8 %, 22.4 %] | stt-usable |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.138 [0.135, 0.141] | 0.172 | 0.0309 | – | 724 | 803 | wer 4.6 % [3.6 %, 5.9 %] |  |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 400 | 0 | 0.226 [0.222, 0.232] | 0.287 | 0.0493 | – | 1219 | 706 | wer 4.4 % [3.5 %, 5.4 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.246 [0.232, 0.254] | 0.362 | 0.103 | – | 1338 | 230 | wer 7.5 % [6.1 %, 8.8 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 400 | 0 | 0.494 [0.458, 0.53] | 0.964 | 0.388 | – | 2663 | 362 | wer 4.5 % [3.5 %, 5.5 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 399 | 0.25 | 1.04 [1.04, 1.04] | 1.07 | 0.0237 | 38.8 | 5494 | 20.4 | wer 5.9 % [4.9 %, 7.0 %] |  |

### STT, LibriSpeech / test-other

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-librispeech test-other](charts/android-sm-s911b__stt-librispeech__test-other.png) ([svg](charts/android-sm-s911b__stt-librispeech__test-other.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.111 [0.0948, 0.123] | 0.213 | 0.103 | – | 618 | 127 | wer 54.9 % [47.5 %, 62.8 %] | stt-usable |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.138 [0.135, 0.141] | 0.172 | 0.0309 | – | 724 | 803 | wer 10.6 % [8.5 %, 12.9 %] |  |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 400 | 0 | 0.226 [0.222, 0.232] | 0.287 | 0.0493 | – | 1219 | 706 | wer 10.1 % [8.4 %, 12.2 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.246 [0.232, 0.254] | 0.362 | 0.103 | – | 1338 | 230 | wer 17.4 % [14.8 %, 20.1 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 400 | 0 | 0.494 [0.458, 0.53] | 0.964 | 0.388 | – | 2663 | 362 | wer 10.0 % [8.2 %, 12.2 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 399 | 0.25 | 1.04 [1.04, 1.04] | 1.07 | 0.0237 | 38.8 | 5494 | 20.4 | wer 13.5 % [11.6 %, 15.6 %] |  |

### stt-live, librispeech-longform (latency only)

x axis: median tail latency, end of audio feed to final text (ms); latency only

![stt-live/librispeech-longform ](charts/android-sm-s911b__stt-live_librispeech-longform.png) ([svg](charts/android-sm-s911b__stt-live_librispeech-longform.svg))

| System | Size | n | Fail % | tailLatencyMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 68.6 [61.4, 75.0] | 80.8 | 10.9 | – | 225374 | 422 |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 10 | 0 | 2016 [1700, 2983] | 3532 | 1003 | – | 263763 | 517 |

### STT, long-form LibriSpeech / all

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-longform all](charts/android-sm-s911b__stt-longform__all.png) ([svg](charts/android-sm-s911b__stt-longform__all.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 0.0349 [0.0318, 0.0359] | 0.0366 | 0.00328 | – | 7346 | 859 | wer 88.4 % [86.1 %, 90.5 %] |  |
| runanywhere 0.20.27 · whisper-base.en-sherpa-int8 · cpu | S | 10 | 0 | 0.0372 [0.0335, 0.0385] | 0.0391 | 0.00239 | – | 8074 | 808 | wer 88.4 % [86.1 %, 90.4 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · cpu | S | 10 | 0 | 0.163 [0.156, 0.175] | 0.185 | 0.0112 | – | 37358 | 566 | wer 6.1 % [3.3 %, 9.4 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.222 [0.213, 0.253] | 0.273 | 0.0313 | – | 52917 | 129 | wer 59.4 % [38.4 %, 79.7 %] | stt-usable |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.572 [0.535, 0.612] | 0.642 | 0.0686 | – | 137017 | 242 | wer 11.1 % [7.4 %, 15.6 %] |  |
| expo-ai-kit 0.18.2 · mlkit-genai-speech-recognition-system · system [native] | System | 10 | 0 | 1.01 [1.01, 1.01] | 1.01 | 0.000551 | – | 225686 | 98.7 | wer 9.1 % [6.0 %, 13.1 %] |  |

## iPhone 17 (ios)

### STT, FLEURS en_us / test

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-fleurs test](charts/ios-iphone-17__stt-fleurs__test.png) ([svg](charts/ios-iphone-17__stt-fleurs__test.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 200 | 0 | 0.0236 [0.0229, 0.0247] | 0.0301 | 0.00643 | – | 222 | 329 | wer 9.7 % [8.2 %, 11.5 %] |  |
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 200 | 0 | 0.0242 [0.0232, 0.0248] | 0.0292 | 0.00544 | – | 223 | 27.6 | wer 9.6 % [8.0 %, 11.4 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 200 | 0 | 0.0252 [0.0245, 0.0257] | 0.0303 | 0.00522 | – | 232 | 32.5 | wer 9.6 % [8.0 %, 11.4 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 200 | 0 | 0.0375 [0.0365, 0.0391] | 0.052 | 0.0133 | – | 348 | 267 | wer 9.8 % [8.2 %, 11.5 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.0589 [0.0567, 0.0614] | 0.0804 | 0.0202 | – | 547 | 218 | wer 16.6 % [14.5 %, 19.1 %] |  |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 200 | 0 | 0.0764 [0.073, 0.0806] | 0.101 | 0.0268 | – | 676 | 834 | wer 9.9 % [8.3 %, 11.7 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 200 | 0 | 0.164 [0.16, 0.171] | 0.224 | 0.0612 | – | 1566 | 68.6 | wer 39.4 % [32.8 %, 47.1 %] | stt-usable |

### STT, LibriSpeech / test-clean

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-librispeech test-clean](charts/ios-iphone-17__stt-librispeech__test-clean.png) ([svg](charts/ios-iphone-17__stt-librispeech__test-clean.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 400 | 0 | 0.0288 [0.0282, 0.0295] | 0.0351 | 0.00619 | – | 148 | 39.8 | wer 1.9 % [1.4 %, 2.6 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 400 | 0 | 0.0298 [0.0294, 0.0303] | 0.0369 | 0.00635 | – | 157 | 46.9 | wer 1.9 % [1.4 %, 2.6 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 400 | 0 | 0.0392 [0.0375, 0.0409] | 0.0607 | 0.0191 | – | 210 | 338 | wer 4.5 % [3.5 %, 5.5 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 400 | 0 | 0.0625 [0.0592, 0.0664] | 0.103 | 0.0351 | – | 336 | 294 | wer 4.4 % [3.5 %, 5.4 %] |  |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.0905 [0.0888, 0.0927] | 0.114 | 0.0197 | – | 474 | 811 | wer 4.3 % [3.4 %, 5.3 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.099 [0.0962, 0.102] | 0.134 | 0.0315 | – | 536 | 235 | wer 7.5 % [6.1 %, 8.8 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.103 [0.0845, 0.114] | 0.195 | 0.0953 | – | 568 | 93.8 | wer 19.2 % [15.4 %, 24.0 %] | stt-usable |

### STT, LibriSpeech / test-other

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-librispeech test-other](charts/ios-iphone-17__stt-librispeech__test-other.png) ([svg](charts/ios-iphone-17__stt-librispeech__test-other.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 400 | 0 | 0.0288 [0.0282, 0.0295] | 0.0351 | 0.00619 | – | 148 | 39.8 | wer 4.2 % [3.2 %, 5.4 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 400 | 0 | 0.0298 [0.0294, 0.0303] | 0.0369 | 0.00635 | – | 157 | 46.9 | wer 4.2 % [3.2 %, 5.4 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 400 | 0 | 0.0392 [0.0375, 0.0409] | 0.0607 | 0.0191 | – | 210 | 338 | wer 10.0 % [8.2 %, 12.2 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 400 | 0 | 0.0625 [0.0592, 0.0664] | 0.103 | 0.0351 | – | 336 | 294 | wer 9.8 % [8.1 %, 11.8 %] |  |
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 400 | 0 | 0.0905 [0.0888, 0.0927] | 0.114 | 0.0197 | – | 474 | 811 | wer 10.7 % [8.5 %, 13.5 %] |  |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.099 [0.0962, 0.102] | 0.134 | 0.0315 | – | 536 | 235 | wer 17.4 % [14.8 %, 20.1 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 400 | 0 | 0.103 [0.0845, 0.114] | 0.195 | 0.0953 | – | 568 | 93.8 | wer 54.2 % [46.7 %, 62.4 %] | stt-usable |

### stt-live, librispeech-longform (latency only)

x axis: median tail latency, end of audio feed to final text (ms); latency only

![stt-live/librispeech-longform ](charts/ios-iphone-17__stt-live_librispeech-longform.png) ([svg](charts/ios-iphone-17__stt-live_librispeech-longform.svg))

| System | Size | n | Fail % | tailLatencyMs median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) |
|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · zipformer-streaming-en-2023-06-21-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 55.1 [48.7, 59.1] | 63.5 | 8.11 | – | 223980 | 522 |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 10 | 0 | 313 [225, 360] | 393 | 107 | – | 248335 | 679 |

### STT, long-form LibriSpeech / all

x axis: median real-time factor (e2e / audio length); y axis: `stt` primary metric

![stt-longform all](charts/ios-iphone-17__stt-longform__all.png) ([svg](charts/ios-iphone-17__stt-longform__all.svg))

| System | Size | n | Fail % | rtf median [95 % CI] | p90 | IQR | load warm ms | e2e ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|---|
| react-native-sherpa-onnx 0.4.4 · whisper-base.en-sherpa-int8 · cpu [onnx] | S | 10 | 0 | 0.015 [0.0138, 0.0169] | 0.0171 | 0.00229 | – | 3411 | 897 | wer 88.4 % [86.1 %, 90.4 %] |  |
| expo-ai-kit 0.18.2 · apple-speech-transcriber-system · system [native] | System | 10 | 0 | 0.019 [0.0181, 0.0203] | 0.0206 | 0.0019 | – | 4196 | 118 | wer 2.9 % [1.6 %, 4.5 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16 · metal | S | 10 | 0 | 0.0202 [0.0189, 0.0231] | 0.0247 | 0.00394 | – | 4511 | 552 | wer 6.0 % [3.3 %, 9.5 %] |  |
| @react-native-ai/apple 0.12.0 · apple-speech-transcriber-system · system | System | 10 | 0 | 0.0208 [0.0198, 0.0222] | 0.023 | 0.00187 | – | 4565 | 193 | wer 2.9 % [1.6 %, 4.5 %] |  |
| whisper.rn 0.7.4 · whisper-base.en-ggml-f16-coreml · coreml | S | 10 | 0 | 0.0413 [0.0373, 0.0462] | 0.0493 | 0.00798 | – | 8806 | 527 | wer 6.3 % [3.3 %, 9.8 %] |  |
| mediapipe 1.2.2 · moonshine-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.211 [0.202, 0.25] | 0.264 | 0.0344 | – | 51174 | 141 | wer 59.6 % [38.6 %, 79.4 %] | stt-usable |
| mediapipe 1.2.2 · whisper-tiny-mediapipe-litertlm-i8 · cpu [native] | S | 10 | 0 | 0.218 [0.205, 0.233] | 0.247 | 0.0246 | – | 52496 | 255 | wer 11.1 % [7.4 %, 15.6 %] |  |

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
