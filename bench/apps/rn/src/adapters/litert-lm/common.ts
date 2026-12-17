import { Platform } from 'react-native';
import {
  createLLM,
  getDeviceInfo,
  inspectModel,
  LITERT_LM_VERSION,
  recommendBackend,
  type Backend,
  type LiteRTLMInstance,
  type LLMConfig,
} from 'react-native-litert-lm';
import type { BackendInfo, BackendKind, LoadOpts, ModelRef } from '@bench/harness-ts';

export const LITERT_TOOL = 'react-native-litert-lm';
export const LITERT_VERSION = '0.8.2';

/**
 * LiteRT-LM runtime the package bundles (package.json `litertLm`): Android `com.google.ai.edge.litertlm:litertlm-android`
 * 0.18.1 from Maven, iOS Google's `CLiteRTLM.xcframework` v0.18.1 (dynamic framework, fetched by the package's
 * postinstall). Same engine version on both platforms.
 */
export const LITERT_RUNTIME = `${Platform.OS === 'ios' ? 'CLiteRTLM.xcframework' : 'litertlm-android'} ${LITERT_LM_VERSION}`;

/** Thread count passed to the CPU backend (`numThreads`, both platforms since LiteRT-LM 0.18), as the other LLM adapters. */
export const LITERT_THREADS = 4;

/** Greedy decoding (README: low temperature for structured output); topP 1 so nucleus sampling does not interfere. */
export const GREEDY = { temperature: 0, topK: 1, topP: 1 } as const;

/**
 * Run-plan `backend`: `cpu` | `gpu` | `npu` (passed to `LLMConfig.backend`) or `auto` / unset = omit it, so the package
 * picks the bundle's preferred backend the device can run (`recommendBackend`), else CPU.
 */
export type LitertBackendRequest = Backend | 'auto';

export function resolveBackend(opts: LoadOpts): LitertBackendRequest {
  const b = String(opts.backend ?? 'auto').toLowerCase();
  if (b === 'cpu' || b === 'gpu' || b === 'npu' || b === 'auto') return b;
  throw new Error(`${LITERT_TOOL}: backend must be cpu | gpu | npu | auto, got ${opts.backend}`);
}

/**
 * Thinking (Qwen3 / Gemma 4 bundles that declare `supports_thinking`): the package maps `thinking.enabled` to the
 * engine's ThinkingConfig (`enable_thinking` in the bundle's chat template). Default here: off (policy: no-think for
 * Qwen3); `loadOpts.thinking: true` turns it on for probes.
 */
export function thinkingEnabled(opts: LoadOpts): boolean {
  return opts.thinking === true;
}

export interface LoadedLlm {
  llm: LiteRTLMInstance;
  requested: LitertBackendRequest;
  config: LLMConfig;
  backend: BackendInfo;
  /** Result-friendly facts: bundle model info, device info, backend recommendation. */
  facts: Record<string, unknown>;
}

function safeDeviceInfo(): ReturnType<typeof getDeviceInfo> | null {
  try {
    return getDeviceInfo();
  } catch {
    return null;
  }
}

/**
 * What the package says about the bundle and the device before loading (`inspectModel` reads the LiteRT-LM 0.18 model
 * metadata from the header only; `recommendBackend` filters the bundle's declared backends by `getDeviceInfo()`).
 */
export async function bundleFacts(path: string): Promise<{ info: Awaited<ReturnType<typeof inspectModel>> | null; rec: ReturnType<typeof recommendBackend> | null; device: ReturnType<typeof getDeviceInfo> | null; error: string | null }> {
  const device = safeDeviceInfo();
  try {
    const info = await inspectModel(path);
    return { info, rec: recommendBackend(info, device ? { device } : {}), device, error: null };
  } catch (e) {
    return { info: null, rec: null, device, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Backend record (decision 6 in `bench/docs/PLAN.md`). The package exposes no "backend in use" API: if the engine cannot be created on
 * the requested backend, `loadModel()` silently retries on CPU (Android `HybridLiteRTLM.kt` / iOS `HybridLiteRTLM.swift`
 * fallback chain) and only logs it (logcat `Loaded with the fallback: ...`, iOS NSLog `[LiteRTLM] Loaded with the
 * fallback ...`). So this is the effective request (`evidence: config`); the docs record the device-log check per run.
 */
export function litertBackend(requested: LitertBackendRequest, effective: Backend | undefined, facts: Awaited<ReturnType<typeof bundleFacts>>, threads: number | null): BackendInfo {
  const eff = effective ?? 'cpu';
  const kind: BackendKind =
    eff === 'cpu' ? 'cpu' : eff === 'gpu' ? (Platform.OS === 'ios' ? 'metal' : 'opencl') : Platform.OS === 'ios' ? 'metal' : 'npu';
  const declared = facts.info ? JSON.stringify(facts.info.backends) : `unreadable (${facts.error})`;
  const rec = facts.rec ? `${facts.rec.backend} [${facts.rec.candidates.join(', ')}]: ${facts.rec.reason}` : 'n/a';
  const iosNpu = Platform.OS === 'ios' && eff === 'npu' ? '; iOS maps npu to the GPU (Metal) backend in the package' : '';
  return {
    kind,
    requested,
    threads: eff === 'cpu' ? threads : null,
    evidence: 'config',
    detail:
      `${LITERT_TOOL} ${LITERT_VERSION} on LiteRT-LM ${LITERT_RUNTIME}; requested ${requested}, passed ${effective ?? '(none: package/native default cpu)'}${iosNpu}; ` +
      `device gpuAvailable=${facts.device?.gpuAvailable ?? 'n/a'} soc=${facts.device?.socModel ?? 'n/a'}; bundle backends ${declared}; recommendBackend -> ${rec}; ` +
      'engine-creation failure falls back to CPU silently (device log only), so this is the request: see the device-log check in docs/tools/react-native-litert-lm.md',
  };
}

/**
 * `createLLM()` + `loadModel(localPath, config)` (the package's JS wrapper runs its pre-flight: `inspectModel`,
 * backend pick when none given, context clamp, memory estimate). The harness file is loaded in place: the package
 * accepts any local path (no copy into its own model cache).
 */
export async function loadLlm(model: ModelRef, opts: LoadOpts, extra: Partial<LLMConfig> = {}): Promise<LoadedLlm> {
  const path = model.path('model') ?? model.primaryPath;
  if (!path) throw new Error(`manifest entry ${model.id} needs a .litertlm file`);
  const requested = resolveBackend(opts);
  const facts = await bundleFacts(path);
  // With backend omitted, preflightLoad() writes the recommendation back only when it is not CPU; replicate that to report it.
  const effective: Backend | undefined =
    requested !== 'auto' ? requested : facts.info && facts.rec && facts.rec.compatible && facts.rec.backend !== 'cpu' ? facts.rec.backend : undefined;
  const thinking = thinkingEnabled(opts);
  const config: LLMConfig = {
    ...GREEDY,
    maxContextTokens: 4096,
    maxOutputTokens: 256,
    numThreads: LITERT_THREADS,
    thinking: { enabled: thinking },
    ...(requested !== 'auto' ? { backend: requested } : {}),
    ...extra,
    ...((opts.config as Partial<LLMConfig> | undefined) ?? {}),
  };
  const llm = createLLM();
  try {
    await llm.loadModel(path, config);
  } catch (e) {
    // D1 pilot: a failed load must not leave a half-built engine to the JS GC (unload frees engine + conversation).
    await releaseLlm({ llm }).catch(() => {});
    throw e;
  }
  const info = llm.getModelInfo();
  return {
    llm,
    requested,
    config,
    backend: litertBackend(requested, effective, facts, config.numThreads ?? null),
    facts: {
      modelInfo: info
        ? { type: info.type, modalities: info.modalities, maxContextTokens: info.maxContextTokens, minRuntimeVersion: info.minRuntimeVersion, backends: info.backends, llm: info.llm }
        : `no bundle metadata (${facts.error ?? 'getModelInfo() = null'})`,
      device: facts.device,
      recommendBackend: facts.rec,
      runtime: LITERT_RUNTIME,
    },
  };
}

export function configForResult(config: LLMConfig): Record<string, unknown> {
  const { tools, ...rest } = config;
  return { ...rest, ...(tools ? { tools: tools.map((t) => t.name) } : {}) };
}

/**
 * Library stats of the last message (`getStats()`). Only part of it is a real count: `promptTokens` is
 * `characters / 4` on both platforms (native code comment: "heuristic token counts (~4 chars/token)"), Android's
 * `completionTokens` is also characters / 4, iOS's comes from the engine's benchmark info (`decode_token_count`, with a
 * chars / 4 fallback when 0). So `tokens` holds only iOS `out`; the package numbers stay in `libraryStats`, plus
 * `getContextTokenCount()` (real tokens in the KV cache after the message: template + prompt + output).
 * `engineMs` = the native `totalTime` (wall time around the generation inside the module).
 *
 * D2 engine level needs tokens/s: `out` on Android = the number of non-empty `token` stream events the
 * adapter counted (`tokenEvents`; Android `countTokens` always returns -1 and `completionTokens` is chars / 4); on iOS
 * the engine count stays and `tokenEvents` is recorded next to it so the two can be compared. `in` = contextTokens -
 * out when both are known (the context count is template + prompt + output of the completed message).
 */
export function statsMeta(llm: LiteRTLMInstance, tokenEvents: number | null = null) {
  let contextTokens: number | null = null;
  try {
    const c = llm.getContextTokenCount();
    contextTokens = c >= 0 ? c : null;
  } catch { /* unknown */ }
  try {
    const s = llm.getStats();
    const engineOut = Platform.OS === 'ios' && Number.isInteger(s.completionTokens) && s.completionTokens > 0 ? s.completionTokens : null;
    const out = engineOut ?? (tokenEvents != null && tokenEvents > 0 ? tokenEvents : null);
    const inTokens = contextTokens != null && out != null && contextTokens > out ? contextTokens - out : null;
    return {
      engineMs: Number.isFinite(s.totalTime) && s.totalTime > 0 ? s.totalTime : null,
      tokens: { in: inTokens, out, source: 'library' as const },
      stats: {
        ...s, contextTokens, tokenEvents, outBasis: engineOut != null ? 'engine completionTokens (iOS)' : out != null ? 'token stream events (Android)' : 'none',
        note: 'promptTokens = chars/4 (both OS); completionTokens = chars/4 on Android, engine decode count on iOS; tokens.in = contextTokens - out',
      },
    };
  } catch (e) {
    return { engineMs: null, tokens: undefined, stats: { error: e instanceof Error ? e.message : String(e), contextTokens } };
  }
}

/**
 * Release (D1 pilot audit): `unload()` resolves after the native side deleted the conversation AND the engine
 * (iOS `closeInternal` on the instance queue: `litert_lm_conversation_delete` + `litert_lm_engine_delete`; Android
 * `cleanupInternal`: conversation retired/closed + `Engine.close()`), so awaiting it is a full release. `close()` then
 * marks the instance closed (its own teardown finds nothing left) and Nitro `dispose()` drops the JS-side native state
 * so the hybrid object does not wait for the JS GC.
 */
export async function releaseLlm(l: Pick<LoadedLlm, 'llm'> | null): Promise<void> {
  if (!l) return;
  try {
    await l.llm.unload();
  } finally {
    try { l.llm.close(); } finally { disposeHybrid(l.llm); }
  }
}

/** Nitro HybridObject.dispose() (react-native-nitro-modules 0.37): frees the native state now instead of at GC. */
export function disposeHybrid(o: unknown): void {
  try { (o as { dispose?: () => void } | null)?.dispose?.(); } catch { /* already disposed */ }
}

/**
 * finishReason for LiteRT-LM, which reports none (no stop reason in `GenerationStats` / stream events): `length` when
 * the output token count reached `maxOutputTokens`, `stop` otherwise. Token count: iOS engine decode count
 * (`completionTokens`, from the engine's benchmark info), else the engine tokenizer on the raw output (`countTokens`;
 * re-tokenisation can differ by a token or two, so 2 tokens of slack). null only when neither count is available.
 */
export function litertFinish(llm: LiteRTLMInstance, raw: string, cap: number, engineOut: number | null): { finishReason: 'length' | 'stop' | null; basis: string; outTokens: number | null } {
  if (engineOut != null) return { finishReason: engineOut >= cap ? 'length' : 'stop', basis: 'length if engine decode count (iOS completionTokens) >= maxOutputTokens, else stop', outTokens: engineOut };
  let n = -1;
  try { n = llm.countTokens(raw); } catch { /* unavailable */ }
  if (n >= 0) return { finishReason: n >= cap - 2 ? 'length' : 'stop', basis: 'length if countTokens(raw) >= maxOutputTokens - 2, else stop', outTokens: n };
  return { finishReason: null, basis: 'unknown: no token count (package reports no stop reason)', outTokens: null };
}

/** Strip `<think>...</think>` (Qwen3 writes an empty block when thinking is off and the template keeps it). */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<think>[\s\S]*$/, '').trim();
}
