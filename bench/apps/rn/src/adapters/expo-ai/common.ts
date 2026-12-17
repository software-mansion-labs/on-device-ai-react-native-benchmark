import { Platform } from 'react-native';
import {
  LanguageModelError,
  createSessionAsync,
  getAvailabilityAsync,
  prepareAsync,
  type GenerationUsage,
  type ModelAvailability,
  type ModelCapabilities,
} from 'expo-ai';
import type { BackendInfo } from '@bench/harness-ts';

export const EXPO_AI_TOOL = 'expo-ai';
export const EXPO_AI_VERSION = '0.1.2';

/** The package has no model choice: the OS model (Apple FM on iOS 26+, Gemini Nano via ML Kit Prompt on Android). */
export const EXPO_AI_ENGINE =
  Platform.OS === 'ios'
    ? 'FoundationModels SystemLanguageModel.default'
    : 'ML Kit GenAI Prompt API com.google.mlkit:genai-prompt 1.0.0-beta4 (Gemini Nano via AICore)';

/**
 * Manifest ids reused from B1 (Apple FM) and B7/B8 (ML Kit Prompt API, Gemini Nano). expo-ai pins genai-prompt 1.0.0-beta4
 * (B7/B8: beta2), but the model is the same OS-managed Gemini Nano, so the system entry (files: []) is reused.
 */
export const EXPO_AI_MODEL_ID = Platform.OS === 'ios' ? 'apple-foundation-models-system' : 'mlkit-genai-prompt-gemini-nano-system';

/** OS-managed engine: the package neither chooses nor reports a compute unit (decision 6 in `bench/docs/PLAN.md`). */
export function expoAiBackend(capabilities: ModelCapabilities | null, extra = ''): BackendInfo {
  const provider = capabilities ? `; provider ${capabilities.provider}, model ${capabilities.model ?? 'null'}` : '';
  return {
    kind: 'system',
    threads: null,
    evidence: 'config',
    detail: `${EXPO_AI_ENGINE}${extra}${provider} (OS-managed; compute unit not exposed by ${EXPO_AI_TOOL} ${EXPO_AI_VERSION})`,
  };
}

/**
 * Readiness via `getAvailabilityAsync()` (never downloads). On Android a `downloadable` model is prepared once with
 * `prepareAsync({ allowDownload: true })`, the package's explicit preparation (Apple manages it in Settings).
 */
export async function assertReady(what: string): Promise<{ capabilities: ModelCapabilities; availabilityHistory: string[] }> {
  const history: string[] = [];
  const fmt = (a: ModelAvailability) =>
    a.status === 'unavailable' ? `unavailable(${a.reason})` : a.status === 'available' ? 'available' : `${a.status}(${a.progress})`;
  let a: ModelAvailability;
  try {
    a = await getAvailabilityAsync();
  } catch (e) {
    rethrowWithCode(e, `${EXPO_AI_TOOL} ${what} getAvailabilityAsync`);
  }
  history.push(fmt(a));
  if (Platform.OS === 'android' && a.status === 'downloadable') {
    history.push('prepareAsync({ allowDownload: true })');
    try {
      a = await prepareAsync({ allowDownload: true });
      history.push(fmt(a));
    } catch (e) {
      history.push(`prepareAsync failed: ${describeError(e)}`);
    }
  }
  if (a.status !== 'available') {
    // Record the package's own rejection (stable code + plain-language reason) for the result JSON.
    let sessionError = 'createSessionAsync() unexpectedly succeeded';
    try {
      (await createSessionAsync()).dispose();
    } catch (e) {
      sessionError = `createSessionAsync() rejected: ${describeError(e)}`;
    }
    throw new Error(
      `${EXPO_AI_TOOL} ${what}: model not available (getAvailabilityAsync() sequence ${history.join(' -> ')}; ${sessionError}). ` +
        (Platform.OS === 'ios'
          ? 'Apple FM needs iOS 26+, Apple Intelligence enabled and the model downloaded.'
          : 'ML Kit GenAI Prompt API: model-unavailable = FeatureStatus.UNAVAILABLE (no Gemini Nano / AICore on this device).'),
    );
  }
  return { capabilities: a.capabilities, availabilityHistory: history };
}

/** Provider-reported token counts (iOS 27 + Xcode 27 build only; null elsewhere). */
export function usageTokens(usage: GenerationUsage): { in: number | null; out: number | null; source: 'library' } | undefined {
  if (usage.inputTokens == null && usage.outputTokens == null) return undefined;
  return { in: usage.inputTokens, out: usage.outputTokens, source: 'library' };
}

export function describeError(e: unknown): string {
  if (e instanceof LanguageModelError) return `${e.code}: ${e.message}`;
  if (e instanceof Error) {
    const code = (e as { code?: string }).code;
    return code ? `${code}: ${e.message}` : e.message;
  }
  return String(e);
}

/** Re-throws a package error with its stable `code` in the message (the result JSON keeps only name/message/stack). */
export function rethrowWithCode(e: unknown, prefix: string): never {
  const err = new Error(`${prefix}: ${describeError(e)}`);
  if (e instanceof Error) err.stack = e.stack;
  throw err;
}
