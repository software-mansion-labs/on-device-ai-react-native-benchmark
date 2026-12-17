# bench-mediapipe-bridge

Local Expo module (Kotlin + Swift) that exposes MediaPipe Tasks **1.2.2** to the benchmark app (variant `native`):
FaceDetector, FaceLandmarker, ImageSegmenter, ObjectDetector, AudioTranscriber, TextToSpeech and TextEmbedder (text
embeddings, one `embed` call per text). Load and inference times are measured
in native code with a monotonic clock and returned to JS (see `index.ts`). Install / adaptation log:
`bench/docs/tools/mediapipe-bridge.md`.

- Android: Maven `com.google.mediapipe:tasks-vision:1.2.2`, `tasks-audio:1.2.2` and `tasks-text:1.2.2`
  (`android/build.gradle`). In variant `native`, `tasks-text:1.2.2` replaces the 1.0.0 that expo-ai-kit asks for.
- iOS: the xcframeworks of the SwiftPM package `MediaPipeTasks` at tag `v1.2.2`, vendored by `ios/MediapipeBridge.podspec`.
  They are not in git (`ios/Frameworks/` is ignored, ~430 MB unpacked): `scripts/fetch-ios-frameworks.sh` downloads them
  from the URLs in that Package.swift and checks each zip against its SHA-256 checksum. The podspec runs it during
  `pod install` when `ios/Frameworks/.version` is missing (CocoaPods skips `prepare_command` for `:path` pods); run it by
  hand with `bash bench/native/mediapipe-bridge/scripts/fetch-ios-frameworks.sh`.
- iOS linking: the seven MediaPipe archives are force-loaded into the app (`-force_load`, the scoped equivalent of the
  package's `-all_load`), not vendored through CocoaPods; see the comment at the top of the podspec.
- Android release: `android/consumer-rules.pro` keeps MediaPipe, protobuf-lite messages and Flogger for R8.

Linked into `bench/apps/rn` as `"bench-mediapipe-bridge": "file:../../native/mediapipe-bridge"`; the variants mechanism
(`variants.json`, `scripts/variant.js`) excludes it from every variant but `native`.
