import { ModelDownloader, getManifestModel } from './downloader';
import type { AdapterRegistry } from './registry';
import { baseResult, errorInfo, writeResult } from './result';
import { expandPlan, resolveSettings } from './runplan';
import type {
  BackendInfo, BackendKind, BenchAdapter, BenchResult, HarnessEnv, MemoryProbe, ModelManifest, ModelRef, PlanInput, PlanStep, RunOpts, RunPlan,
} from './types';

export interface RunnerEvents {
  onItemStart?: (info: { index: number; total: number; adapterId: string; inputId: string; warmup: boolean }) => void;
  onResult?: (result: BenchResult, path: string | null) => void;
  onLog?: (msg: string) => void;
  onDownloadProgress?: (modelId: string, file: string, written: number, total: number) => void;
}

export interface RunnerOptions {
  /** Write JSON files (default true). Tests set false. */
  write?: boolean;
  /** Keep raw output in the result (default true). */
  keepOutput?: boolean;
}

/**
 * Load-time policy (C6 f), measure mode:
 * - `timing.loadColdMs` = the FIRST `adapter.load()` of a given (adapterId, modelId, requested backend) in this app
 *   process. "Cold" means cold for the process (native library init, engine/graph setup, first mmap); the OS file
 *   cache state is not controlled (the harness cannot evict the page cache, so `settings.coldLoad` is a no-op).
 * - `timing.loadWarmMs` = the LATEST reload of the same triple in this process (after an unload, e.g. when an
 *   interleaved block returns to the step, or the same triple appears in a later step / plan), null until one happened.
 * - Every result carries both values known at the time it is written.
 * A library-reported load time (`RunMeta.loadMs`, B13) replaces the JS wall time of the load it belongs to.
 * Smoke mode keeps the old behaviour: the single load of the step is reported as `loadWarmMs`, `loadColdMs` stays unset.
 * The history lives at module level (= per JS process); `resetLoadHistory()` clears it (tests, JS reload).
 */
interface LoadHistory { coldMs: number | null; warmMs: number | null; loads: number }
const loadHistory = new Map<string, LoadHistory>();
export function resetLoadHistory(): void { loadHistory.clear(); }
const loadKey = (adapterId: string, modelId: string, backend?: string) => `${adapterId}\u0000${modelId}\u0000${backend ?? ''}`;

/** Standard base64 (Hermes has no Buffer; btoa needs a binary string, which is slow for MBs). */
export function bytesToBase64(bytes: Uint8Array): string {
  const T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const parts: string[] = [];
  let chunk = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    chunk += T[(n >> 18) & 63] + T[(n >> 12) & 63] + T[(n >> 6) & 63] + T[n & 63];
    if (chunk.length >= 65536) { parts.push(chunk); chunk = ''; }
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    chunk += T[(n >> 18) & 63] + T[(n >> 12) & 63] + '==';
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    chunk += T[(n >> 18) & 63] + T[(n >> 12) & 63] + T[(n >> 6) & 63] + '=';
  }
  parts.push(chunk);
  return parts.join('');
}

/**
 * D0: a plan input may carry dataset files as paths relative to the bench root (`uri: "data/librispeech/test-clean/
 * 1089-134686-0001.wav"`, `payload.image: "data/coco/val2017/000000000785.jpg"`), because the absolute root differs per
 * phone, platform and app (the driver's `seed-data` pushes them to `<benchRoot>/data/...`). Relative = no URI scheme,
 * no leading `/`, and at least one `/` (a bare name such as `image` stays an asset name). Returns a new input; the plan
 * object is not modified. Smoke inputs never reach this (they use the adapter's built-in input).
 */
export function resolveInputPaths(input: PlanInput, benchRoot: string): PlanInput {
  const root = benchRoot.replace(/\/+$/, '');
  const rel = (v: unknown): v is string =>
    typeof v === 'string' && v.length > 0 && !v.startsWith('/') && !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(v) && v.includes('/');
  const abs = (v: string) => `${root}/${v.replace(/^\.\//, '')}`;
  let out = input;
  if (rel(input.uri)) out = { ...out, uri: abs(input.uri) };
  const p = input.payload as Record<string, unknown> | null | undefined;
  if (p && typeof p === 'object' && !Array.isArray(p) && rel(p.image)) out = { ...out, payload: { ...p, image: abs(p.image) } };
  return out;
}

function benchRootOf(env: HarnessEnv): string {
  if (env.benchRoot) return env.benchRoot;
  const m = env.modelsDir.replace(/\/+$/, '');
  return m.slice(0, Math.max(0, m.lastIndexOf('/')));
}

/* ---------------- memory (B13 / D1 pilot) ---------------- */

/**
 * Memory policy (measure mode with `settings.measureMemory` and a probe), per load of a step ("load session"):
 * - `memory.baselineMb` = sample right before `adapter.load()` of the step (after the previous step's model was disposed
 *   and settled), not once per plan. Every result of one load session shares it.
 * - `memory.loadedMb` = sample right after `load()` resolved.
 * - `memory.peakMb` = max over the samples of the load (periodic samples during `load()` + the post-load sample) and of
 *   this result's `run()` (periodic samples during it + the post-run sample), so `peakMb >= loadedMb`. Periodic samples
 *   every `settings.memorySampleMs` (default 250 ms for iOS phys_footprint, 0 = boundary samples only for Android PSS,
 *   whose `Debug.getMemoryInfo` walks smaps on the JS thread and would delay token callbacks). `memory.peakSamples` = how
 *   many samples the max was taken over.
 * - `memory.disposedMb` = sample after `adapter.unload()` resolved, `global.gc()` (when the JS engine exposes it) and
 *   `settings.disposeSettleMs` (default 500 ms). If it is still more than 512 MB above the baseline, the runner polls
 *   every 250 ms for up to 3 s (`memory.disposeWaitMs` = extra wait) to let asynchronous native teardown finish. Written
 *   into every result of the load session (files rewritten).
 * - Memory guard: when the previous load session's `disposedMb - baselineMb` exceeds 1024 MB, every result of the next
 *   load session gets `input.params.memoryNote` (the run is not aborted).
 */
export const DEFAULT_DISPOSE_SETTLE_MS = 500;
const DISPOSE_RESIDUAL_WAIT_MB = 512;
const DISPOSE_WAIT_MAX_MS = 3000;
const DISPOSE_POLL_MS = 250;
export const MEMORY_NOTE_RESIDUAL_MB = 1024;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Calls the JS engine's `gc()` when exposed (Hermes / V8 with the flag); true when it ran. */
function tryGc(): boolean {
  const g = (globalThis as { gc?: unknown }).gc;
  if (typeof g !== 'function') return false;
  try { (g as () => void)(); return true; } catch { return false; }
}

/** Max-tracking memory sampler: explicit samples plus optional periodic ones while a load / run is in flight. */
class MemoryTracker {
  max: number | null = null;
  count = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly probe: MemoryProbe) {}
  async sample(): Promise<number | null> {
    const v = await this.probe.sample().catch(() => null);
    if (v != null && Number.isFinite(v)) {
      this.count++;
      if (this.max == null || v > this.max) this.max = v;
      return v;
    }
    return null;
  }
  start(intervalMs: number): this {
    if (intervalMs > 0) this.timer = setInterval(() => { void this.sample(); }, intervalMs);
    return this;
  }
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

const BACKEND_KINDS: readonly BackendKind[] = [
  'cpu', 'xnnpack', 'gpu', 'metal', 'vulkan', 'opencl', 'coreml', 'ane', 'mlx', 'npu', 'nnapi', 'qnn', 'system', 'unknown',
];
const asBackendKind = (s: string | undefined): BackendKind | null => {
  const k = String(s ?? '').toLowerCase() as BackendKind;
  return BACKEND_KINDS.includes(k) ? k : null;
};

/**
 * Backend block of a result whose load / run failed (no RunMeta), so the report groups it with its step: the backend
 * of the last successful result of the same (adapter, model, requested backend) in this process if there is one, else
 * the requested backend (or the manifest's `backend`) when it is a known kind, else `unknown`. `requested` = step
 * backend.
 */
function errorBackend(step: PlanStep, model: ModelRef | null, known: BackendInfo | undefined, phase: string): BackendInfo {
  const requested = step.backend ? { requested: step.backend } : {};
  if (known) {
    return { ...known, ...requested, detail: `${phase} failed, no backend report; copied from the last successful result of this step in this process: ${known.detail ?? ''}` };
  }
  const fromStep = asBackendKind(step.backend);
  const fromManifest = asBackendKind(model?.manifest.backend);
  const kind = fromStep ?? fromManifest ?? 'unknown';
  const source = fromStep ? 'the step backend' : fromManifest ? 'the manifest backend' : 'nothing (unknown)';
  return { kind, ...requested, evidence: kind === 'unknown' ? 'unknown' : 'config', detail: `${phase} failed, no backend report; kind from ${source}` };
}

interface LoadSession {
  stepIndex: number;
  adapter: BenchAdapter;
  model: ModelRef;
  loadMs: number | null;
  key: string;
  cold: boolean;
  baselineMb: number | null;
  loadedMb: number | null;
  loadPeakMb: number | null;
  loadSamples: number;
  memoryNote: string | null;
  /** Results produced while this model was loaded (they get `disposedMb` after the unload). */
  results: BenchResult[];
}

/**
 * Executes a run plan. For each work item: ensure model files, load (timed), run (timed, TTFT
 * stamped on first partial), sanity-check for smoke inputs, write JSON. The model stays loaded
 * across consecutive items of the same step; it is unloaded (awaited, then memory settled and sampled) when the step
 * changes, after an error, and at the end, before the next model is loaded.
 */
export async function executePlan(
  plan: RunPlan,
  registry: AdapterRegistry,
  manifest: ModelManifest,
  env: HarnessEnv,
  events: RunnerEvents = {},
  options: RunnerOptions = {},
): Promise<BenchResult[]> {
  const log = (m: string) => { env.log?.(m); events.onLog?.(m); };
  const settings = resolveSettings(plan);
  const items = expandPlan(plan);
  const downloader = new ModelDownloader(env.fs, env.modelsDir, log);
  const results: BenchResult[] = [];
  const write = options.write ?? true;
  const keepOutput = options.keepOutput ?? true;
  const probe = settings.measureMemory ? env.memory : undefined;
  const sampleMs = settings.memorySampleMs ?? (probe?.metric === 'phys_footprint' ? 250 : 0);
  const settleMs = settings.disposeSettleMs ?? DEFAULT_DISPOSE_SETTLE_MS;
  const sampleOnce = async () => (probe ? probe.sample().catch(() => null) : null);
  if (probe) log(`[memory] probe ${probe.metric}, periodic sample ${sampleMs || 'off'} ms, dispose settle ${settleMs} ms, start ${await sampleOnce()} MB`);

  let loaded: LoadSession | null = null;
  /** Residual of the last disposed load session (disposed - baseline), for the memory guard. */
  let lastResidual = null as { mb: number; what: string } | null;
  const lastBackend = new Map<string, BackendInfo>();

  /** Disposes the loaded model (awaited), samples disposedMb and writes it into the session's results. */
  const unloadCurrent = async () => {
    if (!loaded) return;
    const s = loaded;
    loaded = null;
    try { await s.adapter.unload(); } catch (e) { log(`[unload] ${s.adapter.id}: ${String(e)}`); }
    if (!probe) return;
    const gc = tryGc();
    if (settleMs > 0) await sleep(settleMs);
    let disposed = await sampleOnce();
    let waited = 0;
    while (disposed != null && s.baselineMb != null && disposed - s.baselineMb > DISPOSE_RESIDUAL_WAIT_MB && waited < DISPOSE_WAIT_MAX_MS) {
      await sleep(DISPOSE_POLL_MS);
      waited += DISPOSE_POLL_MS;
      disposed = await sampleOnce();
    }
    log(`[memory] disposed ${s.adapter.id} ${s.model.id}: ${disposed} MB (baseline ${s.baselineMb}, gc ${gc ? 'ran' : 'n/a'}, settle ${settleMs} ms + ${waited} ms)`);
    if (disposed != null && s.baselineMb != null) {
      lastResidual = { mb: disposed - s.baselineMb, what: `${s.adapter.id} ${s.model.id}${s.key.endsWith('\u0000') ? '' : ` (${s.key.split('\u0000')[2]})`}` };
    }
    for (const r of s.results) {
      r.memory = { ...(r.memory ?? { metric: probe.metric }), disposedMb: disposed, disposeWaitMs: waited };
      if (write) await writeResult(env, r);
    }
  };

  // C7: a step whose adapter is not in this binary (variant / BENCH_EXCLUDE) is skipped with a log line instead of
  // aborting the whole plan; the host driver reports it as missing.
  const skippedAdapters = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const step = item.step;
    const input = step.inputs[item.inputIndex];
    if (!registry.has(step.adapterId)) {
      if (!skippedAdapters.has(step.adapterId)) log(`[skip] adapter ${step.adapterId} not registered in this binary`);
      skippedAdapters.add(step.adapterId);
      continue;
    }
    const adapter = registry.get(step.adapterId);
    events.onItemStart?.({ index: i, total: items.length, adapterId: adapter.id, inputId: input.id, warmup: item.warmup });

    const repeat = plan.mode === 'measure' ? { index: item.repeatIndex, warmup: item.warmup, block: item.block } : undefined;
    const key = loadKey(adapter.id, step.modelId, step.backend);
    let model: ModelRef | null = null;
    let result: BenchResult | null = null;
    /** Memory of a failed load (no session exists for it). */
    let failedLoad = null as { baselineMb: number | null; memoryNote: string | null } | null;

    try {
      // ---- download ----
      const manifestModel = getManifestModel(manifest, step.modelId);
      // An adapter whose library fetches and stores the model itself (RunAnywhere takes no local files) opts out of
      // the harness download: the harness copy would only double the storage (2026-12-14: Gemma 4 E2B, 4.3 GB twice,
      // did not fit the Galaxy S23). Such an adapter gets the manifest entry with no local paths.
      model = adapter.managesOwnModelFiles
        ? { id: step.modelId, manifest: manifestModel, localPaths: [], primaryPath: '', path: () => undefined }
        : await downloader.ensure(step.modelId, manifestModel, (p) =>
            events.onDownloadProgress?.(p.modelId, p.file, p.written, p.total),
          );
      result = baseResult(env, plan.planId, plan.mode, adapter, model, input.id, repeat, step.backend);
      if (input.dataset) result.input.dataset = input.dataset;

      // ---- load (reuse across the same step) ----
      if (!loaded || loaded.stepIndex !== item.stepIndex) {
        await unloadCurrent(); // awaited: the previous model is released (and memory settled) before this load
        const loadOpts = { ...(step.loadOpts ?? {}), ...(step.backend ? { backend: step.backend } : {}) };
        const prev = lastResidual;
        const memoryNote = prev && prev.mb > MEMORY_NOTE_RESIDUAL_MB
          ? `previous model ${prev.what} left ${prev.mb.toFixed(0)} MB above its baseline after dispose; this load starts on a raised footprint`
          : null;
        if (memoryNote) log(`[memory] warning: ${memoryNote}`);
        const baselineMb = await sampleOnce();
        const tracker = probe ? new MemoryTracker(probe) : null;
        if (tracker && baselineMb != null) { tracker.max = baselineMb; tracker.count = 1; }
        let loadMs: number | null = null;
        tracker?.start(sampleMs);
        try {
          const t0 = env.now();
          await adapter.load(model, loadOpts);
          loadMs = env.now() - t0;
        } catch (e) {
          tracker?.stop();
          result.error = errorInfo(e, 'load');
          result.sanity = 'fail';
          failedLoad = { baselineMb, memoryNote };
          // A failed load may leave partial native state: let the adapter release whatever it holds.
          try { await adapter.unload(); } catch (u) { log(`[unload] after failed load ${adapter.id}: ${String(u)}`); }
          throw e;
        }
        tracker?.stop();
        const loadedMb = tracker ? await tracker.sample() : null;
        const h = loadHistory.get(key) ?? { coldMs: null, warmMs: null, loads: 0 };
        const cold = h.loads === 0;
        if (cold) h.coldMs = loadMs; else h.warmMs = loadMs;
        h.loads++;
        loadHistory.set(key, h);
        loaded = {
          stepIndex: item.stepIndex, adapter, model, loadMs, key, cold, baselineMb, loadedMb,
          loadPeakMb: tracker?.max ?? null, loadSamples: tracker?.count ?? 0, memoryNote, results: [],
        };
        log(`[load] ${adapter.id} ${step.modelId} ${loadMs.toFixed(0)} ms (${cold ? 'cold' : 'warm'}, load #${h.loads} in process)${probe ? `, memory ${baselineMb} -> ${loadedMb} MB` : ''}`);
      }
      const session = loaded!;
      session.results.push(result);
      const fillLoadTiming = (nativeLoadMs?: number | null) => {
        if (!result) return;
        if (plan.mode === 'measure') {
          const h = loadHistory.get(session.key)!;
          if (nativeLoadMs != null) { if (session.cold) h.coldMs = nativeLoadMs; else h.warmMs = nativeLoadMs; }
          result.timing.loadColdMs = h.coldMs;
          result.timing.loadWarmMs = h.warmMs;
        } else {
          result.timing.loadWarmMs = nativeLoadMs ?? session.loadMs;
        }
      };
      fillLoadTiming();
      if (probe) {
        result.memory = { baselineMb: session.baselineMb, loadedMb: session.loadedMb, peakMb: session.loadPeakMb, metric: probe.metric, peakSamples: session.loadSamples };
      }
      if (session.memoryNote) result.input.params = { ...(result.input.params ?? {}), memoryNote: session.memoryNote };

      // ---- run ----
      const isSmokeInput = input.payload != null && typeof input.payload === 'object' && (input.payload as any).smoke === true;
      const decoded = isSmokeInput ? adapter.smokeInput.input : await adapter.decodeInput(resolveInputPaths(input, benchRootOf(env)));
      let ttft: number | null = null;
      const planId = plan.planId;
      const runOpts: RunOpts = {
        ...(step.runOpts ?? {}),
        mode: plan.mode,
        runId: result.runId,
        ...(env.fs.writeBytes ? {
          writeArtifact: async (subdir: string, fileName: string, data: Uint8Array) => {
            const dir = env.fs.join(env.resultsDir, planId, subdir);
            await env.fs.mkdirp(dir);
            const path = env.fs.join(dir, fileName);
            await env.fs.writeBytes!(path, data);
            return path;
          },
        } : {}),
        onPartial: (_chunk: unknown) => { if (ttft == null) ttft = env.now() - t0; },
      };
      if (adapter.beforeRun) await adapter.beforeRun(decoded);
      const runTracker = probe ? new MemoryTracker(probe).start(sampleMs) : null;
      const t0 = env.now();
      let out: Awaited<ReturnType<BenchAdapter['run']>>;
      try {
        out = await adapter.run(decoded, runOpts);
      } finally {
        runTracker?.stop();
      }
      const e2eMs = env.now() - t0;
      if (runTracker) {
        await runTracker.sample(); // post-run sample
        const peaks = [session.loadPeakMb, runTracker.max].filter((v): v is number => v != null);
        result.memory = {
          ...result.memory,
          peakMb: peaks.length ? Math.max(...peaks) : null,
          peakSamples: session.loadSamples + runTracker.count,
        };
      }
      result.timing.e2eMs = e2eMs;
      // An adapter that sets params.ttftBasis 'none' has no first-token signal: ttftMs stays null even if it called
      // onPartial for non-token progress.
      const ttftNone = (out.meta.params as { ttftBasis?: unknown } | undefined)?.ttftBasis === 'none';
      result.timing.ttftMs = ttftNone ? null : (out.meta.ttftMs ?? ttft);
      result.timing.engineMs = out.meta.engineMs ?? null;
      result.timing.prefillMs = out.meta.prefillMs ?? null;
      result.timing.decodeMs = out.meta.decodeMs ?? null;
      result.timing.firstAudioMs = out.meta.firstAudioMs ?? null;
      fillLoadTiming(out.meta.loadMs);
      if (out.meta.clock) result.timing.clock = out.meta.clock;
      result.backend = { ...out.meta.backend };
      if (step.backend && !result.backend.requested) result.backend.requested = step.backend;
      lastBackend.set(session.key, result.backend);
      if (out.meta.tokens) result.tokens = out.meta.tokens;
      if (out.meta.params) result.input.params = { ...out.meta.params, ...(session.memoryNote ? { memoryNote: session.memoryNote } : {}) };
      if (keepOutput) result.output = out.output;
      log(`[run] ${adapter.id} ${input.id} ${e2eMs.toFixed(0)} ms backend=${out.meta.backend.kind}`);

      // ---- sanity (smoke inputs only) ----
      if (isSmokeInput) {
        try {
          const s = adapter.smokeInput.sanity(out.output);
          const pass = typeof s === 'boolean' ? s : s.pass;
          result.sanity = pass ? 'pass' : 'fail';
          if (typeof s !== 'boolean' && s.note) result.sanityNote = s.note;
        } catch (e) {
          result.sanity = 'fail';
          result.error = errorInfo(e, 'sanity');
        }
      }
    } catch (e) {
      if (!result && model) result = baseResult(env, plan.planId, plan.mode, adapter, model, input.id, repeat, step.backend);
      if (!result) {
        // download failed: we have no ModelRef, synthesise a minimal one from the manifest if possible
        const mm = manifest.models[step.modelId];
        const fake: ModelRef = {
          id: step.modelId,
          manifest: mm ?? { name: step.modelId, tool: adapter.tool, family: adapter.family, files: [] },
          localPaths: [], primaryPath: '', path: () => undefined,
        };
        result = baseResult(env, plan.planId, plan.mode, adapter, fake, input.id, repeat, step.backend);
        result.error = errorInfo(e, 'download');
      } else if (!result.error) {
        result.error = errorInfo(e, 'run');
      }
      if (input.dataset && !result.input.dataset) result.input.dataset = input.dataset;
      // D1 pilot: failed results carried backend.kind 'unknown' and no requested backend, so the report saw them as
      // separate systems. Fill both from the step (or the last successful result of the step).
      if (result.backend.kind === 'unknown' || !result.backend.requested) {
        result.backend = errorBackend(step, model, lastBackend.get(key), result.error?.phase ?? 'run');
      }
      result.sanity = 'fail';
      log(`[error] ${adapter.id} ${input.id}: ${result.error?.message}`);
      if (failedLoad) {
        // Not part of a session: record what the failed load saw, then settle and sample after its cleanup.
        if (probe) {
          if (settleMs > 0) await sleep(settleMs);
          result.memory = { baselineMb: failedLoad.baselineMb, loadedMb: null, peakMb: null, disposedMb: await sampleOnce(), metric: probe.metric };
        }
        if (failedLoad.memoryNote) result.input.params = { ...(result.input.params ?? {}), memoryNote: failedLoad.memoryNote };
      }
      await unloadCurrent();
      if (settings.stopOnError) {
        results.push(result);
        if (write) await writeResult(env, result);
        events.onResult?.(result, null);
        break;
      }
    }

    results.push(result);
    let path: string | null = null;
    if (write) path = await writeResult(env, result);
    events.onResult?.(result, path);

    if (settings.cooldownMs > 0) await new Promise((r) => setTimeout(r, settings.cooldownMs));
  }

  // ---- unload + disposed memory of the last load session ----
  await unloadCurrent();
  return results;
}
