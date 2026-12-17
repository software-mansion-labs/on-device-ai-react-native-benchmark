# D4 log: developer-level snapshot (2026-11-20)

Work item D4 (plan section 4): 4.1 readiness metrics and 4.2 rubric for the 14 tools, per platform, plus the 4.4
adaptation data. Rules: `D4-protocol.md`. Results: `bench/data/developer-level/*.json` (27 files), summary tables
`D4-summary.md`, full tables with notes and evidence `D4-tables-ios.md` / `D4-tables-android.md`.

## What was done

- 27 files: 13 tools on iOS, 14 on Android minus `@react-native-ai/apple` (iOS only). Three files record a failed
  platform: `runanywhere.ios` (does not link next to react-native-executorch, 791 duplicate symbols),
  `expo-ai.android` and `expo-local-llm.android` (Gemini Nano not available on the Galaxy S23).
- Sources per value: the tool logs in `bench/docs/tools/`, the installed packages at the pinned versions, official
  docs and model hubs opened on the snapshot date, backends recorded in the measurement results.
- `bench/tools/devlevel/`: `backends.py` (backends per tool, platform and family from 41 448 result files),
  `maintenance.py` (npm publish dates, GitHub issues), `validate.py` (schema, file names, fixed feature and backend
  keys, evidence present), `render.py` (the summary and table files).
- Report loader: a scoped npm name is written with `__` in the file name (`@react-native-ai__apple.ios.json`).
- Filled by five assistant passes (one per tool group) against the same protocol, then checked across tools.

## Decisions taken while filling

- Releases: `releasesLast12Months` counts stable versions only. react-native-executorch published 346 nightlies and
  llama.rn 39 pre-releases in the same window; they are in `_snapshot/maintenance-2026-11-20.json`.
- First response time leaves out bot accounts; issues with no reply from anyone but the author are left out of the
  median and counted (`unanswered`). For several tools no issue in the window had a reply, so the median is unknown.
- Monorepo packages (`@react-native-ai/*`, RunAnywhere, expo-ai) are counted through a text filter on the issue title,
  body and labels: a rough lower bound.
- A feature that exists in the package API but was not run by the bench is scored from the API, and the note says
  "not exercised". Nothing ran = unknown.
- `backendsReady` is `no` for a backend that needs a build flag even when it then produced results
  (react-native-fast-tflite: Core ML through the Podfile flag, Android GPU through the plugin option). The note in the
  file says so.
- Vision models of a system wrapper are counted per task the package exposes (expo-ai-kit: 4 on both platforms).
- Catalogue counts: one model = one architecture and size. Counted from model constants in the package source
  (react-native-executorch, react-native-litert-lm, expo-ai-kit), from the licence lists the package ships
  (react-native-sherpa-onnx: the sherpa-onnx release assets), from files the README links (whisper.rn, llama.rn,
  `@react-native-ai/llama`), from the vendor's example-app list at the pinned tag (RunAnywhere), from the official task
  pages (MediaPipe).

## Not established in this snapshot

- `exampleAppRuns`: no package's own example app was built (27 builds on two phones; not done).
- `buildTimeClean`, `appSizeDelta`: every bench binary links several libraries, so there is no clean per-library
  build; a fresh template build per tool and platform is needed. Known native binary sizes are in the notes.
- `conversionEffort` was executed only for vision (C4: YOLO26n and RF-DETR Nano to LiteRT and ONNX); other families
  are from the docs, and several have no documented path (steps unknown).
- onnxruntime-react-native issue statistics: `github.com/microsoft/onnxruntime` returned 404 on the snapshot date
  (web and API, also `onnxruntime-genai` and `onnxruntime-extensions`). `mrousavy/react-native-fast-tflite` redirects
  to `margelo/react-native-fast-tflite`.
- 4.2 second check (items with link or screenshot evidence) is open: `secondChecker` is null in every file.
- 4.3 timed pass from a fresh template: not run (`not-run` in every file).

## Where a tool log disagrees with the package (found while filling; logs and manifest corrected 2026-11-27)

- react-native-fast-tflite log says "No unload API": `TfliteModel` inherits Nitro's `dispose()` and the adapter calls it.
- react-native-executorch log and manifest name the Whisper constant `WHISPER_BASE_EN`; in 0.11.0 it is
  `models.speechToText.WHISPER.EN.BASE`, and the fp32 export used is marked deprecated. Finding 1 treats `resetOnTurn`
  as a defect; the package docs describe the observed behaviour.
- onnxruntime-react-native log, install step 4, still mentions `ios: null` in `react-native.config.js` (removed in B6).
- RunAnywhere log finding 7 says TTS is VITS / Piper only; the backend binary has Kokoro, Supertonic and Matcha config
  symbols, so the Kokoro crash may be a layout-detection problem. Not re-tested.
- `@react-native-ai/llama` 0.13.0 (2026-11-11) accepts llama.rn 0.13: the peer conflict of the pinned 0.12.0 is fixed
  upstream.

## Build time and size probes (2026-11-20 and 2026-11-23)

`buildTimeClean` and `appSizeDelta` are now measured for every tool and platform with `bench/tools/devlevel/buildprobe/`
(method in its README, raw results in `bench/data/developer-level/_snapshot/buildprobe/`, deltas in
`_snapshot/buildprobe-summary.json`). Base app with no AI library: iOS 52.9 s, 11.63 MB; Android 75.1 s, 26.48 MB.

- Size added (iOS IPA-equivalent / Android arm64 APK, MB): llama.rn 5.7 / 95.6; react-native-executorch 8.2 / 37.3;
  react-native-litert-lm 19.0 / 24.6; RunAnywhere n/a / 58.3; onnxruntime-react-native 8.4 / 26.2;
  react-native-sherpa-onnx 10.1 / 38.4; whisper.rn 1.2 / 5.2; react-native-fast-tflite 2.6 / 8.3; expo-ai-kit 12.3 / 73.4;
  MediaPipe bridge 15.3 / 31.8; `@react-native-ai/apple` 0.1; expo-ai 0.1 / 0.5; expo-local-llm 0.1 / 0.4.
- Build time: only three probes differ from the base by more than noise (about 5 s): llama.rn on Android +87 s (seven
  CPU-variant libraries compiled from source), react-native-executorch +15 s iOS / +24 s Android, MediaPipe bridge on iOS
  +70 s. Everything else ships prebuilt binaries.
- RunAnywhere alone on iOS failed at the link step (staged `librac_commons.a` not found); cause not investigated, values
  stay `null`.
- The llama.rn Android probe of 2026-11-20 (471 s) was taken while another agent loaded the machine; it was rebuilt on
  2026-11-23 (162 s, consistent with the 159 s of the `@react-native-ai/llama` probe that compiles the same code).
  whisper.rn Android rebuilt as a repeatability check: 70.1 s vs 72.8 s, identical APK size.
- Caveats: one build per library (base twice); global Gradle and CocoaPods caches warm; Android size is an arm64 APK,
  not an AAB; iOS is unsigned and not App Store thinned.

## Example apps (`exampleAppRuns`, 2026-11-23)

Each package's own example app was built at the pinned tag by three agents in parallel (simulator / emulator, unsigned
iOS device build; not on the phones). Results in `_snapshot/examples/`, screenshots in `bench/docs/data/d4-examples/`.

| Tool | iOS | Android |
|---|---|---|
| llama.rn | yes | after-fixes (documented build needs a running Docker daemon for the Hexagon step) |
| whisper.rn | after-fixes (UIScene) | yes |
| react-native-fast-tflite | after-fixes (pod deployment target, UIScene) | after-fixes (undocumented example install; release APK cannot load the bundled model, debug works) |
| react-native-litert-lm | after-fixes (root npm install, `npx nitrogen`) | after-fixes (same) |
| react-native-executorch | after-fixes (git submodule, UIScene; no documented steps) | after-fixes (git submodule) |
| react-native-sherpa-onnx | after-fixes (deployment target, C++17 for fmt, iOS 18.6 simulator) | yes |
| `@react-native-ai/llama` | after-fixes (4) | after-fixes (worklets library path, iOS-only package blanks the app) |
| `@react-native-ai/apple` | after-fixes (same app) | no Android code |
| RunAnywhere | no (ONNX Runtime download fails TLS) | after-fixes (7) |
| onnxruntime-react-native | after-fixes (5; source only from Software Heritage) | after-fixes (2) |
| expo-local-llm | yes | yes |
| expo-ai-kit | after-fixes (Expo patch bump for Swift 6.4, iOS 18.6 simulator) | yes |
| MediaPipe vendor sample | yes (resolves Tasks 1.2.3) | yes (1.2.2) |
| expo-ai (Expo test app) | after-fixes (Swift compiler crash patch) | after-fixes (Gradle metaspace) |

Cross-cutting findings:
- Apps built with the iOS 27 SDK that do not adopt the UIScene life cycle are killed at launch on iOS 27. Group A
  patched the app delegate and ran on the 27.0 simulator; groups B and C ran those apps on an 18.6 simulator instead.
  The values are comparable (both count as a fix or a note), but the simulator runtime differs per tool (in each note).
- Xcode 27 rejects pods with a deployment target below 15.0 and breaks `yarn ios` / `expo run:ios` (Simulator.app lookup).
- `github.com/microsoft/onnxruntime` is still 404 and `download.onnxruntime.ai` fails TLS on 2026-11-23.
- The machine was heavily overloaded while three agents built at once (emulator restarted three times); nothing here is
  timed. Optional inference was tried only where cheap (whisper.rn, onnxruntime, fast-tflite debug, RNE tokenizer).
- Simulators created for this and left shut down: "iPhone 17 Pro D4-B", "iPhone 16 Pro 18.6 D4-B", "iPhone 17 Pro Max
  D4-C", "iPhone 16 Pro Max D4-C iOS18". NDK 27.3 and 29 were added to the Android SDK.

