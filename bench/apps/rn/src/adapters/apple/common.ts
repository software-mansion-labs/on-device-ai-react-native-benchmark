import { apple } from '@react-native-ai/apple';
import type { BackendInfo } from '@bench/harness-ts';

export const APPLE_TOOL = '@react-native-ai/apple';
export const APPLE_VERSION = '0.12.0';

/** Locale passed to the speech / embedding models (the package defaults to the device locale otherwise). */
export const APPLE_LOCALE = 'en-US';

/**
 * Apple's models are OS-provided: the package does not choose (or report) a compute unit, the OS schedules
 * Foundation Models / SpeechAnalyzer / NLContextualEmbedding / AVSpeechSynthesizer on CPU, GPU or ANE itself.
 * So the backend is `system`, evidence `config` (what the package's native code calls), detail = framework.
 */
export function appleBackend(framework: string): BackendInfo {
  return { kind: 'system', threads: null, evidence: 'config', detail: `${framework} (OS-managed; compute unit not exposed by @react-native-ai/apple ${APPLE_VERSION})` };
}

/** Foundation Models availability (`SystemLanguageModel.default.availability == .available` in the native code). */
export function assertFoundationModelsAvailable(): void {
  if (!apple.isAvailable()) {
    throw new Error(
      'Apple Foundation Models unavailable (apple.isAvailable() = false): needs iOS 26+, an Apple Intelligence capable device ' +
        'with Apple Intelligence enabled and the model downloaded. 0.12.0 exposes no availability reason.',
    );
  }
}
