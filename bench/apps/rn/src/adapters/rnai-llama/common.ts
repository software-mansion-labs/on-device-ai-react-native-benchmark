import { Platform } from 'react-native';
import { llama, type LlamaLanguageModel, type LlamaModelOptions } from '@react-native-ai/llama';
import { addNativeLogListener, BuildInfo, getBackendDevicesInfo, toggleNativeLog, type ContextParams, type LlamaContext } from 'llama.rn';
import type { BackendInfo, LoadOpts, ModelRef } from '@bench/harness-ts';
import { LLAMA_RN_VERSION, offloadedLayers } from '../llama-rn/common';

export const RNAI_LLAMA_TOOL = '@react-native-ai/llama';
export const RNAI_LLAMA_VERSION = '0.12.0';

/** Same explicit thread count as the B3 llama.rn adapters (decision 6 in `bench/docs/PLAN.md`). */
export const RNAI_LLAMA_THREADS = 4;

/**
 * Compute mode from the run-plan step `backend`, as in B3: `gpu` (default) = the provider's own default
 * `n_gpu_layers: 99`; `cpu` = `n_gpu_layers: 0` + `no_gpu_devices: true`. Both go through the provider's
 * `contextParams` option, which is spread into `initLlama()` as is.
 */
export type RnaiMode = 'gpu' | 'cpu';

export function resolveMode(opts: LoadOpts): RnaiMode {
  return String(opts.backend ?? '').toLowerCase() === 'cpu' ? 'cpu' : 'gpu';
}

/**
 * Qwen3 thinking. The provider maps only the AI SDK call options (temperature, maxOutputTokens, topP, topK,
 * penalties, stop, seed, responseFormat, tools) to llama.rn `completion()`; it has no way to pass
 * `enable_thinking` (no providerOptions passthrough), and llama.rn 0.13 defaults `enable_thinking` to true.
 * The adapters therefore use Qwen3's documented soft switch `/no_think` at the end of the user turn. The B3 adapters
 * pass `enable_thinking: false` instead, so the prompt differs by these tokens.
 */
export const NO_THINK = ' /no_think';

export interface LoadedRnai {
  model: LlamaLanguageModel;
  ctx: LlamaContext;
  mode: RnaiMode;
  backend: BackendInfo;
  initLog: string[];
  availableDevices: Array<{ backend: string; type: string; deviceName: string }>;
  options: Record<string, unknown>;
}

const BACKEND_LOG = /metal|opencl|adreno|gpu|offload|backend|device|repack|hexagon|htp|n_threads|system_info|mtmd|clip/i;

/**
 * `llama.languageModel(path, { contextParams, projectorPath?, projectorUseGpu? })` + `model.prepare()` (the
 * provider's `initLlama` + optional `initMultimodal`). The provider does not report the backend; llama.rn's native
 * log is captured around `prepare()` (same filter and offload-line rule as B3) and the LlamaContext is read through
 * the provider's `getContext()`.
 */
export async function loadRnai(model: ModelRef, opts: LoadOpts, extra: Omit<LlamaModelOptions, 'contextParams'> & { contextParams?: Partial<ContextParams> } = {}): Promise<LoadedRnai> {
  const mode = resolveMode(opts);
  const filePath = model.path('model');
  if (!filePath) throw new Error(`manifest entry ${model.id} needs a file with role model (.gguf)`);
  let availableDevices: LoadedRnai['availableDevices'] = [];
  try {
    availableDevices = (await getBackendDevicesInfo()).map((d) => ({ backend: d.backend, type: d.type, deviceName: d.deviceName }));
  } catch { /* reported as empty */ }
  const contextParams: Partial<ContextParams> = {
    n_threads: RNAI_LLAMA_THREADS,
    use_mlock: false,
    ...(mode === 'cpu' ? { n_gpu_layers: 0, no_gpu_devices: true } : {}),
    ...(extra.contextParams ?? {}),
    ...((opts.contextParams as Partial<ContextParams> | undefined) ?? {}),
  };
  const options: LlamaModelOptions = { ...extra, contextParams };
  const lm = llama.languageModel(filePath, options);
  const { ctx, lines } = await prepareWithLog(() => lm.prepare());
  const shown = { ...options, projectorPath: options.projectorPath ? '(mmproj file)' : undefined, effectiveContextParams: (lm as unknown as { options: LlamaModelOptions }).options?.contextParams };
  return { model: lm, ctx, mode, backend: rnaiBackend(mode, ctx, availableDevices, lines), initLog: lines, availableDevices, options: shown };
}

/** Backend devices llama.rn can see before init (empty when the call fails). */
export async function listDevices(): Promise<LoadedRnai['availableDevices']> {
  try {
    return (await getBackendDevicesInfo()).map((d) => ({ backend: d.backend, type: d.type, deviceName: d.deviceName }));
  } catch {
    return [];
  }
}

/** Runs a provider model's `prepare()` with llama.rn's native log captured (same filter and offload-line rule as B3). */
export async function prepareWithLog(prepare: () => Promise<LlamaContext>): Promise<{ ctx: LlamaContext; lines: string[] }> {
  const lines: string[] = [];
  const sub = addNativeLogListener((_level, text) => {
    const t = String(text).trim();
    if (!t || !BACKEND_LOG.test(t)) return;
    if (/assigned to device|loaded meta data|- kv |- type |repack tensor|create_tensor/.test(t)) return;
    if (/offload|using device|system_info|reasonNoGPU|no gpu|not supported|failed|opencl|adreno/i.test(t)) {
      if (lines.length < 80) lines.push(t);
    } else if (/loading '|compiled '|kernel|pipeline/i.test(t)) return;
    else if (lines.length < 40) lines.push(t);
  });
  let ctx: LlamaContext;
  try {
    await toggleNativeLog(true);
    ctx = await prepare();
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    sub.remove();
    await toggleNativeLog(false).catch(() => {});
  }
  return { ctx, lines };
}

export function rnaiBackend(mode: RnaiMode, ctx: LlamaContext, available: LoadedRnai['availableDevices'], log: string[]): BackendInfo {
  const devices = (ctx.devices ?? []) as string[];
  const lib = Platform.OS === 'android' && ctx.androidLib ? `; androidLib ${ctx.androidLib}` : '';
  const avail = available.map((d) => `${d.deviceName}(${d.backend}/${d.type})`).join(', ');
  const base = `${RNAI_LLAMA_TOOL} ${RNAI_LLAMA_VERSION} on llama.rn ${LLAMA_RN_VERSION} (build ${BuildInfo.number} ${BuildInfo.commit}); n_threads ${RNAI_LLAMA_THREADS}; requested ${mode}; used devices [${devices.join(', ')}]; available [${avail}]${lib}`;
  const off = offloadedLayers(log);
  const offTxt = off ? `; native log: offloaded ${off.n}/${off.of} layers to GPU` : '; no offload line in native log';
  if (ctx.gpu && off && off.n === 0) {
    return { kind: 'cpu', threads: RNAI_LLAMA_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = true but 0 layers offloaded${offTxt}` };
  }
  if (ctx.gpu) {
    const joined = devices.join(' ').toLowerCase() + ' ' + available.filter((d) => devices.includes(d.deviceName)).map((d) => d.backend.toLowerCase()).join(' ');
    const kind = /mtl|metal/.test(joined) ? 'metal' : /opencl|gpuopencl|adreno/.test(joined) ? 'opencl' : /htp|hexagon/.test(joined) ? 'npu' : 'gpu';
    return { kind, threads: RNAI_LLAMA_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = true${offTxt}` };
  }
  return { kind: 'cpu', threads: RNAI_LLAMA_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = false: ${ctx.reasonNoGPU || 'no reason'}${offTxt}` };
}

/** llama.cpp timings from the provider's `providerMetadata.llama.timings`. */
export interface LlamaTimings { prompt_n?: number; prompt_ms?: number; predicted_n?: number; predicted_ms?: number; prompt_per_second?: number; predicted_per_second?: number; cache_n?: number }

export function timingsOf(providerMetadata: unknown): LlamaTimings | null {
  const t = (providerMetadata as { llama?: { timings?: LlamaTimings } } | undefined)?.llama?.timings;
  return t ?? null;
}

export function timingMeta(t: LlamaTimings | null) {
  return {
    engineMs: t && t.prompt_ms != null && t.predicted_ms != null ? t.prompt_ms + t.predicted_ms : null,
    prefillMs: t?.prompt_ms ?? null,
    decodeMs: t?.predicted_ms ?? null,
    tokens: { in: t?.prompt_n ?? null, out: t?.predicted_n ?? null, source: 'library' as const },
  };
}

/** Same greedy settings as B3, expressed as AI SDK call options (mapped by the provider to temperature / top_k). */
export const AI_SDK_GREEDY = { temperature: 0, topK: 1 } as const;

export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<think>[\s\S]*$/, '').trim();
}

export function paramsForResult(l: LoadedRnai): Record<string, unknown> {
  return {
    mode: l.mode, providerOptions: l.options, initLog: l.initLog, availableDevices: l.availableDevices,
    thinking: 'off:prompt',
    thinkingDetail: 'Qwen3 soft switch "/no_think" appended to the user turn (no enable_thinking passthrough in the provider)',
  };
}

export async function releaseRnai(l: LoadedRnai | null): Promise<void> {
  if (l) await l.model.unload();
}
