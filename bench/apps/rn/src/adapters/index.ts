import { Platform } from 'react-native';
import { AdapterRegistry, DummyEchoAdapter } from '@bench/harness-ts';
import { BENCH_EXCLUDED, BENCH_VARIANT } from '../variant';

/** Native packages per variant (B12: gates the RunAnywhere adapters on the package being linked). */
const VARIANTS = require('../../variants.json') as Record<string, string[] | undefined> & { _ios_exclude?: Record<string, string[]> };
/** B12: packages linked on Android only in `main` (variants.json `_ios_exclude`). */
const IOS_EXCLUDED: string[] = Platform.OS === 'ios' ? (VARIANTS._ios_exclude?.main ?? []) : [];

/**
 * Every adapter linked into this binary. Phase A adds the react-native-executorch adapters here;
 * phase B adds one file per package under src/adapters/<tool>/ and registers it for its variant.
 *
 * Adapters are required lazily per variant: a package excluded from autolinking in this variant has no native module,
 * and some packages throw at import time when their native side is missing (B4: the `onnx` binary has no
 * react-native-executorch / llama.rn / whisper.rn).
 */
export function createRegistry(): AdapterRegistry {
  const registry = new AdapterRegistry();
  registry.register(new DummyEchoAdapter());
  if (BENCH_VARIANT === 'main') {
    const { WhisperRnSttAdapter, WhisperRnSttLiveAdapter, WhisperRnSttNoFallbackAdapter, WhisperRnSttLiveNoFallbackAdapter } = require('./whisper-rn') as typeof import('./whisper-rn');
    const llama = require('./llama-rn') as typeof import('./llama-rn');
    // B12: BENCH_EXCLUDE=react-native-executorch builds `main` without RNE (iOS: its XNNPACK / cpuinfo static libraries
    // collide with RunAnywhere's ONNX backend at link time, docs/tools/runanywhere.md).
    if (!BENCH_EXCLUDED.includes('react-native-executorch')) {
      const { RneLlmAdapter } = require('./rne/llm') as typeof import('./rne/llm');
      const { RneSttAdapter, RneSttLiveAdapter } = require('./rne/stt') as typeof import('./rne/stt');
      const { RneEmbedAdapter } = require('./rne/embed') as typeof import('./rne/embed');
      const { RneTtsAdapter } = require('./rne/tts') as typeof import('./rne/tts');
      const { RneReverbTtsAdapter } = require('./rne/reverb') as typeof import('./rne/reverb');
      const { RneToolsAdapter, RneToolsExampleAdapter, RneToolsLenientAdapter, RneToolsHammerAdapter, RneToolsHammerLenientAdapter } = require('./rne/tools') as typeof import('./rne/tools');
      const { RneToolsGrammarAdapter } = require('./rne/toolsGrammar') as typeof import('./rne/toolsGrammar');
      const { RneStructuredAdapter, RneStructuredGrammarAdapter, RneStructuredBuiltinAdapter } = require('./rne/structured') as typeof import('./rne/structured');
      const { RneVlmAdapter } = require('./rne/vlm') as typeof import('./rne/vlm');
      const { RneRfDetrAdapter, RneYoloAdapter, RneYoloMediumAdapter, RneYoloLargeAdapter, RneYoloXLargeAdapter } = require('./rne/detect') as typeof import('./rne/detect');
      const extra = require('./rne/visionExtra') as typeof import('./rne/visionExtra');
      const { RneSdxsAdapter } = require('./rne/sdxs') as typeof import('./rne/sdxs');
      const { RneSupertonicTtsAdapter } = require('./rne/supertonic') as typeof import('./rne/supertonic');
      const { RneBlazeFaceAdapter, RneFaceMeshAdapter } = require('./rne/face') as typeof import('./rne/face');
      const { RneSelfieSegAdapter } = require('./rne/segment') as typeof import('./rne/segment');
      const { RneOcrAdapter } = require('./rne/ocr') as typeof import('./rne/ocr');
      registry.register(new RneLlmAdapter());
      registry.register(new RneSttAdapter());
      registry.register(new RneSttLiveAdapter());
      registry.register(new RneEmbedAdapter());
      registry.register(new RneTtsAdapter());
      registry.register(new RneReverbTtsAdapter()); // Reverb TTS, RNE 0.11.1 (2026-11-30)
      registry.register(new RneToolsAdapter()); // A5
      registry.register(new RneToolsExampleAdapter()); // parser + stop pattern of RNE's own example app (2026-12-01)
      registry.register(new RneToolsLenientAdapter()); // parser as tolerant as llama.cpp's built-in one (2026-12-01)
      registry.register(new RneToolsGrammarAdapter()); // tolerant parser + lazy grammar on the call via SamplingConfig.constraints (2026-12-01)
      registry.register(new RneToolsHammerAdapter()); // Hammer 2.1 1.5B with the example app's parser (2026-12-01)
      registry.register(new RneToolsHammerLenientAdapter()); // Hammer 2.1 1.5B, parser that also unwraps { type, function } (2026-12-01)
      registry.register(new RneStructuredAdapter()); // A5
      registry.register(new RneStructuredGrammarAdapter()); // constrained decoding on SamplingConfig.constraints (2026-11-30)
      registry.register(new RneStructuredBuiltinAdapter()); // the library's own JSON Schema constraints (RNE 1.0.0, 2026-12-07)
      registry.register(new RneVlmAdapter()); // A6
      registry.register(new RneYoloAdapter()); // A10
      registry.register(new RneRfDetrAdapter()); // A10
      registry.register(new RneBlazeFaceAdapter()); // A10
      registry.register(new RneFaceMeshAdapter()); // A10
      registry.register(new RneSelfieSegAdapter()); // A10
      registry.register(new RneOcrAdapter()); // A10
      // Vulkan time-limit checks (2026-12-03, run 2026-12-03-vulkan-timeout): heavier models, not measured systems.
      registry.register(new RneYoloMediumAdapter());
      registry.register(new RneYoloLargeAdapter());
      registry.register(new RneYoloXLargeAdapter());
      registry.register(new extra.RneYoloSegXLargeAdapter());
      registry.register(new extra.RneFastSamXAdapter());
      registry.register(new extra.RneStyleTransferAdapter());
      registry.register(new extra.RneDepthAdapter());
      registry.register(new extra.RneInpaintAdapter());
      registry.register(new RneSdxsAdapter());
      registry.register(new RneSupertonicTtsAdapter());
    }
    // A10: EfficientNetV2-S classification (models.classification.EFFICIENTNET_V2_S) is skipped until licence
    // question Q3 is answered (decision 11 in `bench/docs/PLAN.md`).
    registry.register(new WhisperRnSttAdapter()); // B2
    registry.register(new WhisperRnSttLiveAdapter()); // B2
    registry.register(new WhisperRnSttNoFallbackAdapter()); // STT decoding alignment (2026-11-30)
    registry.register(new WhisperRnSttLiveNoFallbackAdapter());
    registry.register(new llama.LlamaRnLlmAdapter()); // B3
    registry.register(new llama.LlamaRnVlmAdapter()); // B3
    registry.register(new llama.LlamaRnEmbedAdapter()); // B3
    registry.register(new llama.LlamaRnStructuredAdapter()); // B3
    registry.register(new llama.LlamaRnToolsAdapter()); // B3
    registry.register(new llama.LlamaRnTtsAdapter()); // TTS through initVocoder (OuteTTS 0.3 + WavTokenizer), 2026-12-14
    if (Platform.OS === 'ios') {
      // B1: @react-native-ai/apple is iOS-only and throws at import on Android, hence the lazy require.
      const apple = require('./apple') as typeof import('./apple');
      registry.register(new apple.AppleLlmAdapter());
      registry.register(new apple.AppleStructuredAdapter());
      registry.register(new apple.AppleSttAdapter());
      registry.register(new apple.AppleTtsAdapter());
      registry.register(new apple.AppleEmbedAdapter());
      registry.register(new apple.AppleToolsAdapter()); // tool calling through the AI SDK provider (2026-12-11)
    }
    // B8: expo-local-llm on both platforms (Apple FM on iOS, Gemini Nano via ML Kit on Android). The module loads on any
    // OS version; unavailability is reported by the adapters as a load error, so Android records it instead of crashing.
    if (!BENCH_EXCLUDED.includes('expo-local-llm')) {
      const localLlm = require('./expo-local-llm') as typeof import('./expo-local-llm');
      registry.register(new localLlm.LocalLlmLlmAdapter());
      registry.register(new localLlm.LocalLlmStructuredAdapter());
      registry.register(new localLlm.LocalLlmToolsAdapter()); // tool calling, iOS (2026-12-11)
    }
    // B11: expo-ai (Expo SDK system-LLM package) on both platforms: Apple FM on iOS, Gemini Nano via ML Kit Prompt on
    // Android. The JS uses requireOptionalNativeModule, so a binary without the native module reports module-unavailable.
    if (!BENCH_EXCLUDED.includes('expo-ai')) {
      const expoAi = require('./expo-ai') as typeof import('./expo-ai');
      registry.register(new expoAi.ExpoAiLlmAdapter());
      registry.register(new expoAi.ExpoAiStructuredAdapter());
      registry.register(new expoAi.ExpoAiToolsAdapter()); // tool calling (2026-12-11)
    }
    // B9: @react-native-ai/llama (AI SDK provider, JS only) on the same llama.rn 0.13.0-rc.9 as B3, both platforms. It was
    // planned as its own `callstack` variant because of its llama.rn ^0.10.1 peer; it was merged into `main` since the
    // conflict is npm-only (installed with --legacy-peer-deps).
    if (!BENCH_EXCLUDED.includes('@react-native-ai/llama')) {
      const rnai = require('./rnai-llama') as typeof import('./rnai-llama');
      registry.register(new rnai.RnaiLlamaLlmAdapter());
      registry.register(new rnai.RnaiLlamaVlmAdapter());
      registry.register(new rnai.RnaiLlamaStructuredAdapter());
      registry.register(new rnai.RnaiLlamaToolsAdapter());
      registry.register(new rnai.RnaiLlamaEmbedAdapter()); // embeddings through the provider's embedding model (2026-12-14)
      registry.register(new rnai.RnaiLlamaTtsAdapter()); // speech through the provider's speech model (2026-12-14)
    }
    // B10: react-native-litert-lm (Nitro module, LiteRT-LM 0.18.1) on both platforms; needs react-native-nitro-modules,
    // which `main` links since B10 (variants.json).
    if (!BENCH_EXCLUDED.includes('react-native-litert-lm')) {
      const litert = require('./litert-lm') as typeof import('./litert-lm');
      registry.register(new litert.LitertLlmAdapter());
      registry.register(new litert.LitertVlmAdapter());
      registry.register(new litert.LitertEmbedAdapter());
      registry.register(new litert.LitertStructuredAdapter());
      registry.register(new litert.LitertToolsAdapter());
    }
    // B12: RunAnywhere 0.20.27 (@runanywhere/core + llamacpp + onnx, patched with patch-package for nitro 0.37.2), registered
    // when variants.json links it; `main` links it on Android only (iOS link conflict with RNE, docs/tools/runanywhere.md).
    if ((VARIANTS.main ?? []).includes('@runanywhere/core') && !BENCH_EXCLUDED.includes('@runanywhere/core') && !IOS_EXCLUDED.includes('@runanywhere/core')) {
      const ra = require('./runanywhere') as typeof import('./runanywhere');
      registry.register(new ra.RunAnywhereLlmAdapter());
      registry.register(new ra.RunAnywhereToolsAdapter());
      registry.register(new ra.RunAnywhereVlmAdapter());
      registry.register(new ra.RunAnywhereSttAdapter());
      registry.register(new ra.RunAnywhereTtsAdapter());
      registry.register(new ra.RunAnywhereStructuredAdapter()); // generateStructured, validation only (2026-12-14)
      registry.register(new ra.RunAnywhereEmbedAdapter()); // ONNX embeddings backend (2026-12-14)
    }
  }
  if (BENCH_VARIANT === 'ra') {
    // 2026-12-14: RunAnywhere alone (variants.json `ra`), the iOS binary for it; same adapters as in `main` on Android.
    const ra = require('./runanywhere') as typeof import('./runanywhere');
    registry.register(new ra.RunAnywhereLlmAdapter());
    registry.register(new ra.RunAnywhereToolsAdapter());
    registry.register(new ra.RunAnywhereVlmAdapter());
    registry.register(new ra.RunAnywhereSttAdapter());
    registry.register(new ra.RunAnywhereTtsAdapter());
    registry.register(new ra.RunAnywhereStructuredAdapter());
    registry.register(new ra.RunAnywhereEmbedAdapter());
  }
  if (BENCH_VARIANT === 'onnx') {
    // B6: on Android a binary links either onnxruntime-react-native or react-native-sherpa-onnx (BENCH_EXCLUDE).
    if (!BENCH_EXCLUDED.includes('onnxruntime-react-native')) {
      const ort = require('./onnxruntime') as typeof import('./onnxruntime');
      registry.register(new ort.OrtYoloAdapter()); // B4
      registry.register(new ort.OrtRfDetrAdapter()); // B4
      // B4: EfficientNetV2-S is skipped until licence question Q3 is answered (decision 11 in `bench/docs/PLAN.md`).
    }
    if (!BENCH_EXCLUDED.includes('react-native-sherpa-onnx')) {
      const sherpa = require('./sherpa-onnx') as typeof import('./sherpa-onnx');
      registry.register(new sherpa.SherpaSttAdapter()); // B6
      registry.register(new sherpa.SherpaSttLiveAdapter()); // B6
      registry.register(new sherpa.SherpaTtsAdapter()); // B6
    }
    if (!BENCH_EXCLUDED.includes('react-native-fast-tflite')) {
      const tflite = require('./fast-tflite') as typeof import('./fast-tflite');
      registry.register(new tflite.TfliteYoloAdapter()); // B5
      registry.register(new tflite.TfliteRfDetrAdapter()); // B5
    }
  }
  if (BENCH_VARIANT === 'native') {
    // B7: expo-ai-kit (cactus-react-native is not installed yet). Both platforms; the
    // engines differ per OS (Apple FM / Speech / Vision / NaturalLanguage on iOS, ML Kit / MediaPipe / LiteRT-LM on
    // Android), see adapters/expo-ai-kit/common.ts.
    if (!BENCH_EXCLUDED.includes('expo-ai-kit')) {
      const aikit = require('./expo-ai-kit') as typeof import('./expo-ai-kit');
      registry.register(new aikit.AikitLlmAdapter());
      registry.register(new aikit.AikitStructuredAdapter());
      registry.register(new aikit.AikitToolsAdapter()); // generateText({ tools }) (2026-12-11)
      registry.register(new aikit.AikitSttAdapter());
      registry.register(new aikit.AikitEmbedAdapter());
      registry.register(new aikit.AikitOcrAdapter());
      registry.register(new aikit.AikitLabelsAdapter());
      registry.register(new aikit.AikitFacesAdapter());
    }
    // B13: our own MediaPipe Tasks 1.2.2 bridge (bench/native/mediapipe-bridge, local Expo module): FaceDetector,
    // FaceLandmarker, ImageSegmenter, AudioTranscriber, TextToSpeech, TextEmbedder on both platforms; load / inference timed natively.
    if (!BENCH_EXCLUDED.includes('bench-mediapipe-bridge')) {
      const mp = require('./mediapipe') as typeof import('./mediapipe');
      registry.register(new mp.MpFaceAdapter());
      registry.register(new mp.MpFaceMeshAdapter());
      registry.register(new mp.MpSelfieSegAdapter());
      registry.register(new mp.MpSttAdapter());
      registry.register(new mp.MpTtsAdapter());
      registry.register(new mp.MpEmbedAdapter()); // 2026-12-11: TextEmbedder + EmbeddingGemma 300M
      registry.register(new mp.MpObjectAdapter()); // 2026-12-14: ObjectDetector (EfficientDet-Lite0)
    }
  }
  return registry;
}
