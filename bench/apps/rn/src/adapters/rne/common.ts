import { getRegisteredBackends } from 'react-native-executorch';
import type { BackendInfo, BackendKind, ModelRef } from '@bench/harness-ts';

export const RNE_VERSION = '1.0.0';

/**
 * RNE picks the backend at export time: the `.pte` file is delegated to XNNPACK, Core ML, MLX or
 * Vulkan when it was exported. So the backend "used" is the manifest's `backend` field, and the
 * evidence is the file we loaded, cross-checked against the backends linked into this binary.
 */
export function rneBackend(model: ModelRef): BackendInfo {
  const tag = (model.manifest.backend ?? 'xnnpack').toLowerCase();
  const kind: BackendKind =
    tag === 'xnnpack' ? 'xnnpack' : tag === 'coreml' ? 'coreml' : tag === 'mlx' ? 'mlx' : tag === 'vulkan' ? 'vulkan' : tag === 'qnn' ? 'qnn' : 'unknown';
  let registered: readonly string[] = [];
  try { registered = getRegisteredBackends(); } catch { /* older binaries */ }
  const linked = registered.map((r) => r.toLowerCase());
  const present = linked.some((r) => r.startsWith(tag));
  return {
    kind,
    threads: null,
    evidence: 'config',
    detail: `pte exported for ${tag}; linked backends: [${registered.join(', ')}]${present ? '' : ' (requested backend NOT linked)'}`,
  };
}

/**
 * RNE registry variant key of a manifest entry: `<BACKEND>_<QUANT>` (`XNNPACK_INT8`, `COREML_FP16`, `VULKAN_FP16`,
 * `MLX_INT4`). Groups whose keys carry no precision (PP-OCRv6: `XNNPACK` / `COREML` / `VULKAN`) fall back to the
 * backend alone.
 */
export function rneRegistryVariant<T>(group: Record<string, unknown>, groupName: string, model: ModelRef): { entry: T; name: string } {
  const backend = (model.manifest.backend ?? 'xnnpack').toUpperCase();
  const quant = (model.manifest.quant ?? '').toUpperCase();
  const key = [`${backend}_${quant}`, backend].find((k) => k !== 'DEFAULT' && group[k] != null);
  if (!key) throw new Error(`${groupName} has no variant for manifest entry ${model.id} (backend ${backend}, quant ${quant})`);
  return { entry: group[key] as T, name: `${groupName}.${key}` };
}

/** The three files every RNE LLM chat session needs (manifest roles model / tokenizer / tokenizer-config). */
export function llmModelPaths(model: ModelRef): { modelPath: string; tokenizerPath: string; tokenizerConfigPath: string } {
  const modelPath = model.path('model');
  const tokenizerPath = model.path('tokenizer');
  const tokenizerConfigPath = model.path('tokenizer-config');
  if (!modelPath || !tokenizerPath || !tokenizerConfigPath) {
    throw new Error(`manifest entry ${model.id} needs files with roles model, tokenizer, tokenizer-config`);
  }
  return { modelPath, tokenizerPath, tokenizerConfigPath };
}

/** Removes `<think>...</think>` blocks (also an unterminated leading one) from model output. */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<think>[\s\S]*$/, '').trim();
}

/**
 * RNE chat turns report only `stop | cancelled | maxToolTurns`: a turn cut at `maxNewTokens` also says `stop` (D1 pilot:
 * 256/256 tokens -> `stop`). `length` when the library's generated-token count (`stats.numTokens`) reached the cap.
 */
export function rneFinishReason(libraryReason: string, numTokens: number | null | undefined, cap: number | undefined): string {
  return libraryReason === 'stop' && cap != null && numTokens != null && numTokens >= cap ? 'length' : libraryReason;
}

export const RNE_FINISH_BASIS = 'library finishReason; stop -> length when stats.numTokens >= maxNewTokens';
