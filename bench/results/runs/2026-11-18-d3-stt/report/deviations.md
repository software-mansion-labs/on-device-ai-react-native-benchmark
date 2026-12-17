# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (1 of 7970 results incl. 0 warm-ups; 0 of the failures are warm-ups; 1 systems: adapter x model x backend x phone)

| Phone | Adapter | Model | Backend | Failed / attempts | Of which warm-up | Errors (phase) | Newest run | First error / sanity note |
|---|---|---|---|---|---|---|---|---|
| SM-S911B | expo-ai-kit/stt | mlkit-genai-speech-recognition-system | system | 1 / 610 | 0 | 1 (run) | passes | Speech recognition engine is closed due to internal error: ERROR_TYPE_NO_SPEECH_DETECTED |

Results with `error` (1):

| Phone | Adapter | Model | Backend | Input | Repeat | Warm-up | Phase | Error |
|---|---|---|---|---|---|---|---|---|
| SM-S911B | expo-ai-kit/stt | mlkit-genai-speech-recognition-system | system | librispeech:3764-168671-0024 | r0 | no | run | Speech recognition engine is closed due to internal error: ERROR_TYPE_NO_SPEECH_DETECTED |

## 2. Driver incidents (43 driver log(s))

| Log | Event | Target | Plan | Detail |
|---|---|---|---|---|
| driver-log-2026-11-18-10-31-25.jsonl | background | galaxy-s23 | measure-2026-11-18-d3-stt-ls-android-whisperrn-091955 | after 470.4 s |
| driver-log-2026-11-18-13-33-30.jsonl | background | galaxy-s23 | measure-2026-11-18-d3-stt-longform-android-aikit-091949 | after 2346.8 s |
| driver-log-2026-11-18-14-13-01.jsonl | background | galaxy-s23 | measure-2026-11-18-d3-stt-ls-android-mp-whisper-091954 | after 64.0 s |

## 3. Thermal gate

43 gated block(s); 0 waited.

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-18-10-31-25.jsonl measure-2026-11-18-d3-stt-ls-android-whisperrn-091955: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-10-50-43.jsonl measure-2026-11-18-d3-stt-fleurs-android-whisperrn-091947: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-11-00-17.jsonl measure-2026-11-18-d3-stt-longform-android-whisperrn-091950: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-11-06-48.jsonl measure-2026-11-18-d3-stt-ls-android-runanywhere-091955: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-11-18-07.jsonl measure-2026-11-18-d3-stt-fleurs-android-runanywhere-091947: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-11-24-36.jsonl measure-2026-11-18-d3-stt-longform-android-runanywhere-091950: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-12-08-23.jsonl measure-2026-11-18-d3-stt-longform-android-sherpa-091950: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-12-09-53.jsonl measure-2026-11-18-d3-stt-ls-android-aikit-091954: {'start': 'moderate', 'end': 'none'}
- driver-log-2026-11-18-12-58-34.jsonl measure-2026-11-18-d3-stt-fleurs-android-aikit-091946: {'start': 'none', 'end': 'none'}
- driver-log-2026-11-18-13-33-30.jsonl measure-2026-11-18-d3-stt-longform-android-aikit-091949: {'start': 'none', 'end': 'none'}
- driver-log-2026-11-18-14-13-01.jsonl measure-2026-11-18-d3-stt-ls-android-mp-whisper-091954: {'start': 'none', 'end': 'moderate'}
- driver-log-2026-11-18-14-24-41.jsonl measure-2026-11-18-d3-stt-fleurs-android-mp-whisper-091947: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-14-31-16.jsonl measure-2026-11-18-d3-stt-longform-android-mp-whisper-091950: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-14-53-37.jsonl measure-2026-11-18-d3-stt-ls-android-mp-moonshine-091954: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-15-01-44.jsonl measure-2026-11-18-d3-stt-fleurs-android-mp-moonshine-091946: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-15-08-09.jsonl measure-2026-11-18-d3-stt-longform-android-mp-moonshine-091949: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-19-25-57.jsonl measure-2026-11-18-d3-sttlive-android-whisperrn-p6000-140218: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-18-20-11-45.jsonl measure-2026-11-18-d3-sttlive-android-sherpa-091957: {'start': 'moderate', 'end': 'none'}
- driver-log-2026-11-18-20-51-09.jsonl measure-2026-11-18-d3-stt-ls-android-sherpa-091955-2026-11-18-20-51-09: {'start': 'none', 'end': 'light'}
- driver-log-2026-11-18-20-58-21.jsonl measure-2026-11-18-d3-stt-fleurs-android-sherpa-091947-2026-11-18-20-58-21: {'start': 'light', 'end': 'moderate'}
- driver-log-2026-11-18-09-26-32.jsonl measure-2026-11-18-d3-stt-ls-ios-apple-091955: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-18-09-29-21.jsonl measure-2026-11-18-d3-stt-fleurs-ios-apple-091948: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-18-09-31-07.jsonl measure-2026-11-18-d3-stt-longform-ios-apple-091951: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-18-10-08-57.jsonl measure-2026-11-18-d3-stt-ls-ios-whisperrn-metal-091957: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-12-04.jsonl measure-2026-11-18-d3-stt-fleurs-ios-whisperrn-metal-091949: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-13-49.jsonl measure-2026-11-18-d3-stt-longform-ios-whisperrn-metal-091952: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-15-04.jsonl measure-2026-11-18-d3-stt-ls-ios-whisperrn-coreml-091956: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-19-09.jsonl measure-2026-11-18-d3-stt-fleurs-ios-whisperrn-coreml-091949: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-21-23.jsonl measure-2026-11-18-d3-stt-longform-ios-whisperrn-coreml-091952: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-23-25.jsonl measure-2026-11-18-d3-stt-ls-ios-sherpa-091956: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-29-10.jsonl measure-2026-11-18-d3-stt-fleurs-ios-sherpa-091949: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-32-33.jsonl measure-2026-11-18-d3-stt-longform-ios-sherpa-091951: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-33-20.jsonl measure-2026-11-18-d3-stt-ls-ios-mp-whisper-091956: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-38-48.jsonl measure-2026-11-18-d3-stt-fleurs-ios-mp-whisper-091948: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-41-24.jsonl measure-2026-11-18-d3-stt-longform-ios-mp-whisper-091951: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-49-56.jsonl measure-2026-11-18-d3-stt-ls-ios-mp-moonshine-091956: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-10-57-53.jsonl measure-2026-11-18-d3-stt-fleurs-ios-mp-moonshine-091948: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-11-04-20.jsonl measure-2026-11-18-d3-stt-longform-ios-mp-moonshine-091951: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-18-12-15-15.jsonl measure-2026-11-18-d3-sttlive-ios-sherpa-091958: {'start': 'serious', 'end': 'nominal'}
- driver-log-2026-11-18-12-54-22.jsonl measure-2026-11-18-d3-stt-ls-ios-aikit-091955-2026-11-18-12-54-22: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-18-12-56-56.jsonl measure-2026-11-18-d3-stt-fleurs-ios-aikit-091948-2026-11-18-12-56-56: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-18-12-58-28.jsonl measure-2026-11-18-d3-stt-longform-ios-aikit-091950-2026-11-18-12-58-28: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-18-14-02-24.jsonl measure-2026-11-18-d3-sttlive-ios-whisperrn-metal-p1000-140219: {'start': 'nominal', 'end': 'nominal'}

## 4. Steps that did not run

Every plan delivered its results.

## 5. Quality bars not met (plan section 6)

| System | Task | Flag | Value | Threshold | Rule |
|---|---|---|---|---|---|
| mediapipe/stt / moonshine-tiny-mediapipe-litertlm-i8 / cpu / SM-S911B | stt librispeech/test-clean | stt-usable | 0.183 | 0.1 | WER <= 10 % on LibriSpeech test-clean (plan 6) |
| mediapipe/stt / moonshine-tiny-mediapipe-litertlm-i8 / cpu / iPhone 17 | stt librispeech/test-clean | stt-usable | 0.192 | 0.1 | WER <= 10 % on LibriSpeech test-clean (plan 6) |

## 6. Measurement gaps

None.
