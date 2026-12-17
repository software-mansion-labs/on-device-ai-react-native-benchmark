import { Platform } from 'react-native';
import {
  addNativeLogListener,
  BuildInfo,
  getBackendDevicesInfo,
  initLlama,
  toggleNativeLog,
  type ContextParams,
  type LlamaContext,
  type NativeCompletionResult,
} from 'llama.rn';
import type { BackendInfo, LoadOpts, ModelRef } from '@bench/harness-ts';

export const LLAMA_RN_TOOL = 'llama.rn';
export const LLAMA_RN_VERSION = '0.13.0-rc.9';

/**
 * Threads passed explicitly as `n_threads` (decision 6 in `bench/docs/PLAN.md`), the same 4 as whisper.rn. llama.rn's own default
 * is `default_apple_n_threads()` on iOS and `set_best_cores` (big cores) on Android; on Android 4 also goes through
 * `set_best_cores`, which pins the 4 fastest cores.
 */
export const LLAMA_THREADS = 4;

/**
 * Compute mode, from the run-plan step `backend`:
 * - `gpu` (default; alias `metal`, `opencl`): `n_gpu_layers: 99`, devices left to llama.rn's default selection.
 *   iOS: Metal; llama.rn turns Metal off on the simulator and on GPUs below Apple7 and says why (`reasonNoGPU`).
 *   Android: llama.rn picks the default GPU device if its OpenCL backend finds one (Adreno 700+), else CPU.
 * - `cpu`: `n_gpu_layers: 0` + `no_gpu_devices: true` (llama.rn reports "GPU devices disabled by user").
 */
export type LlamaMode = 'gpu' | 'cpu';

export function resolveMode(opts: LoadOpts): LlamaMode {
  const req = String(opts.backend ?? '').toLowerCase();
  return req === 'cpu' ? 'cpu' : 'gpu';
}

export interface LoadedLlama {
  ctx: LlamaContext;
  mode: LlamaMode;
  backend: BackendInfo;
  /** llama.cpp log lines seen during init that mention the backend (Metal / OpenCL / CPU / offload). */
  initLog: string[];
  /** Backend devices llama.rn can see (getBackendDevicesInfo), before init. */
  availableDevices: Array<{ backend: string; type: string; deviceName: string }>;
  contextOptions: Record<string, unknown>;
}

const BACKEND_LOG = /metal|opencl|adreno|gpu|offload|backend|device|cpu_repack|repack|hexagon|htp|n_threads|system_info|simd|mtmd|clip/i;

/**
 * initLlama with the mode's flags plus `extra` (n_ctx, embedding, ...). The native llama.cpp log is captured during
 * init as a second evidence source next to `context.gpu` / `devices` / `reasonNoGPU`.
 */
export async function loadLlama(model: ModelRef, opts: LoadOpts, extra: Partial<ContextParams> = {}): Promise<LoadedLlama> {
  const mode = resolveMode(opts);
  const filePath = model.path('model');
  if (!filePath) throw new Error(`manifest entry ${model.id} needs a file with role model (.gguf)`);
  let availableDevices: LoadedLlama['availableDevices'] = [];
  try {
    availableDevices = (await getBackendDevicesInfo()).map((d) => ({ backend: d.backend, type: d.type, deviceName: d.deviceName }));
  } catch { /* reported as empty */ }
  const contextOptions: ContextParams = {
    model: filePath,
    n_ctx: 2048,
    n_threads: LLAMA_THREADS,
    use_mlock: false,
    ...(mode === 'cpu' ? { n_gpu_layers: 0, no_gpu_devices: true } : { n_gpu_layers: 99 }),
    ...extra,
    // Run-plan escape hatch: step.loadOpts.contextParams is passed to initLlama as is (e.g. no_extra_bufts, n_ctx).
    ...((opts.contextParams as Partial<ContextParams> | undefined) ?? {}),
  };
  const lines: string[] = [];
  const sub = addNativeLogListener((_level, text) => {
    const t = String(text).trim();
    if (!t || !BACKEND_LOG.test(t)) return;
    // Keep the decisions (offload, device selection, system info); drop the per-layer and per-kernel dumps.
    if (/assigned to device|loaded meta data|- kv |- type |repack tensor|create_tensor/.test(t)) return;
    if (/offload|using device|system_info|reasonNoGPU|no gpu|not supported|failed|opencl|adreno/i.test(t)) {
      if (lines.length < 80) lines.push(t);
    } else if (/loading '|compiled '|kernel|pipeline/i.test(t)) return;
    else if (lines.length < 40) lines.push(t);
  });
  let ctx: LlamaContext;
  try {
    await toggleNativeLog(true);
    ctx = await initLlama(contextOptions);
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    sub.remove();
    await toggleNativeLog(false).catch(() => {});
  }
  const { model: _drop, ...shown } = contextOptions;
  return { ctx, mode, backend: llamaBackend(mode, ctx, availableDevices, lines), initLog: lines, availableDevices, contextOptions: shown };
}

/** `load_tensors: offloaded 0/29 layers to GPU` (llama.cpp); null if the line was not seen. */
export function offloadedLayers(log: string[]): { n: number; of: number } | null {
  for (const l of log) {
    const m = /offloaded (\d+)\/(\d+) layers to GPU/.exec(l);
    if (m) return { n: Number(m[1]), of: Number(m[2]) };
  }
  return null;
}

function llamaBackend(mode: LlamaMode, ctx: LlamaContext, available: LoadedLlama['availableDevices'], log: string[]): BackendInfo {
  const devices = (ctx.devices ?? []) as string[];
  const lib = Platform.OS === 'android' && ctx.androidLib ? `; androidLib ${ctx.androidLib}` : '';
  const avail = available.map((d) => `${d.deviceName}(${d.backend}/${d.type})`).join(', ');
  const base = `llama.rn ${LLAMA_RN_VERSION} (build ${BuildInfo.number} ${BuildInfo.commit}); n_threads ${LLAMA_THREADS}; requested ${mode}; used devices [${devices.join(', ')}]; available [${avail}]${lib}`;
  const off = offloadedLayers(log);
  const offTxt = off ? `; native log: offloaded ${off.n}/${off.of} layers to GPU` : '; no offload line in native log';
  // context.gpu only says a GPU device was attached to the model. On the iOS simulator the Metal device reports
  // 0 MiB free and llama.cpp places every layer on the CPU while gpu stays true, so the offload count decides.
  if (ctx.gpu && off && off.n === 0) {
    return { kind: 'cpu', threads: LLAMA_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = true but 0 layers offloaded${offTxt}` };
  }
  if (ctx.gpu) {
    const joined = devices.join(' ').toLowerCase() + ' ' + available.filter((d) => devices.includes(d.deviceName)).map((d) => d.backend.toLowerCase()).join(' ');
    const kind = /mtl|metal/.test(joined) ? 'metal' : /opencl|gpuopencl|adreno/.test(joined) ? 'opencl' : /htp|hexagon/.test(joined) ? 'npu' : 'gpu';
    return { kind, threads: LLAMA_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = true${offTxt}` };
  }
  return { kind: 'cpu', threads: LLAMA_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = false: ${ctx.reasonNoGPU || 'no reason'}${offTxt}` };
}

/** Greedy decoding, thinking off: the same generation settings as the RNE adapters (plan section 3.1). */
export const BASE_COMPLETION = { temperature: 0, top_k: 1, enable_thinking: false, jinja: true } as const;

/** Library timings: prompt (prefill) + predicted (decode), plus token counts. */
export function timingMeta(r: NativeCompletionResult) {
  const t = r.timings;
  return {
    engineMs: t ? t.prompt_ms + t.predicted_ms : null,
    prefillMs: t?.prompt_ms ?? null,
    decodeMs: t?.predicted_ms ?? null,
    tokens: { in: t?.prompt_n ?? r.tokens_evaluated ?? null, out: Math.max(t?.predicted_n ?? 0, r.tokens_predicted ?? 0), source: 'library' as const },
  };
}

export function finishReason(r: NativeCompletionResult): string {
  if (r.stopped_eos) return 'eos';
  if (r.stopped_word) return `stop:${r.stopping_word}`;
  if (r.stopped_limit) return 'length';
  if (r.interrupted) return 'interrupted';
  if (r.context_full) return 'context_full';
  return 'unknown';
}

/** Removes `<think>...</think>` blocks (also an unterminated leading one) from model output. */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<think>[\s\S]*$/, '').trim();
}

export function contextParamsForResult(l: LoadedLlama): Record<string, unknown> {
  return { mode: l.mode, contextOptions: l.contextOptions, initLog: l.initLog, availableDevices: l.availableDevices };
}

export async function releaseLlama(l: LoadedLlama | null): Promise<void> {
  if (l) await l.ctx.release();
}
