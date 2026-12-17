import { Platform } from 'react-native';
import {
  ExpoLocalLlmModule,
  getCapabilities,
  getLocalLLMErrorCode,
  getModuleDiagnostics,
  type LocalLLMCapabilities,
  type ModelAvailability,
} from 'expo-local-llm';
import type { BackendInfo } from '@bench/harness-ts';

export const LOCAL_LLM_TOOL = 'expo-local-llm';
export const LOCAL_LLM_VERSION = '0.8.1';

/** The package has no model choice: the OS model of the platform (Apple FM on iOS 26+, Gemini Nano via ML Kit on Android). */
export const LOCAL_LLM_ENGINE =
  Platform.OS === 'ios'
    ? 'FoundationModels SystemLanguageModel.default'
    : 'ML Kit GenAI Prompt API com.google.mlkit:genai-prompt 1.0.0-beta2 (Gemini Nano via AICore)';

/** Manifest ids reused from B1 (Apple FM) and B7 (ML Kit Prompt API, the same Maven artifact as expo-ai-kit). */
export const LOCAL_LLM_MODEL_ID = Platform.OS === 'ios' ? 'apple-foundation-models-system' : 'mlkit-genai-prompt-gemini-nano-system';

/** OS-managed engine: the package neither chooses nor reports a compute unit (decision 6 in `bench/docs/PLAN.md`). */
export function localLlmBackend(extra = ''): BackendInfo {
  return {
    kind: 'system',
    threads: null,
    evidence: 'config',
    detail: `${LOCAL_LLM_ENGINE}${extra} (OS-managed; compute unit not exposed by ${LOCAL_LLM_TOOL} ${LOCAL_LLM_VERSION})`,
  };
}

/** Greedy-ish sampling: the package exposes only temperature / maxTokens / topK; topK would switch to random top-K. */
export function generationOptions(maxTokens: number): { temperature: number; maxTokens: number } {
  return { temperature: 0, maxTokens };
}

/**
 * Model readiness. iOS: `getAvailability()` is synchronous (SystemLanguageModel.default.availability). Android: it returns
 * the cached ML Kit status (initially `unknown`) and refreshes it asynchronously, emitting `availabilityChange`; the package
 * README asks low-level callers to wait for that event. `downloadRequired` triggers the package's `downloadModel()` once.
 */
export async function waitForAvailability(timeoutMs = 20000): Promise<{ availability: ModelAvailability; history: string[] }> {
  const mod = ExpoLocalLlmModule;
  if (!mod) return { availability: 'moduleUnavailable', history: ['moduleUnavailable'] };
  const history: string[] = [];
  const first = mod.getAvailability() as ModelAvailability;
  history.push(first);
  if (Platform.OS === 'ios') return { availability: first, history };

  const next = (ms: number) =>
    new Promise<ModelAvailability | null>((resolve) => {
      const timer = setTimeout(() => {
        sub.remove();
        resolve(null);
      }, ms);
      const sub = mod.addListener('availabilityChange', (e: { availability: ModelAvailability }) => {
        clearTimeout(timer);
        sub.remove();
        resolve(e.availability);
      });
    });
  // The refresh launched by the first getAvailability() call emits the real status.
  let current = (await next(timeoutMs)) ?? first;
  history.push(current);
  if (current === 'downloadRequired') {
    history.push('downloadModel()');
    try {
      await mod.downloadModel();
    } catch (e) {
      history.push(`downloadModel failed: ${describeError(e)}`);
    }
    const p = next(timeoutMs);
    mod.getAvailability();
    current = (await p) ?? current;
    history.push(current);
  }
  return { availability: current, history };
}

/** Throws with the availability, capabilities and native diagnostics unless the OS model can generate now. */
export async function assertReady(what: string): Promise<{ capabilities: LocalLLMCapabilities; availabilityHistory: string[] }> {
  const diagnostics = getModuleDiagnostics();
  if (!diagnostics.available) throw new Error(`${LOCAL_LLM_TOOL}: ${diagnostics.message}`);
  const capabilities = getCapabilities();
  const { availability, history } = await waitForAvailability();
  if (availability !== 'available') {
    throw new Error(
      `${LOCAL_LLM_TOOL} ${what}: model not available (getAvailability() = ${availability}; sequence ${history.join(' -> ')}; ` +
        `getCapabilities() = ${JSON.stringify(capabilities)}). ` +
        (Platform.OS === 'ios'
          ? 'Apple FM needs iOS 26+, Apple Intelligence enabled and the model downloaded.'
          : 'ML Kit GenAI Prompt API: notEligible = FeatureStatus.UNAVAILABLE (no Gemini Nano / AICore on this device).'),
    );
  }
  return { capabilities, availabilityHistory: history };
}

export function describeError(e: unknown): string {
  if (e instanceof Error) {
    const code = getLocalLLMErrorCode(e) ?? (e as { code?: string }).code;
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
