import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { InferenceSession, listSupportedBackends, Tensor } from 'onnxruntime-react-native';
import type { BackendInfo, BackendKind, LoadOpts } from '@bench/harness-ts';

export const ORT_TOOL = 'onnxruntime-react-native';
export const ORT_VERSION = '1.24.3';

/**
 * Threads for ORT's CPU EP (`intraOpNumThreads`), the same 4 as the llama.rn / whisper.rn adapters (decision 6
 * in `bench/docs/PLAN.md`). With Core ML / NNAPI this only matters for the nodes those EPs leave on the CPU.
 */
export const ORT_THREADS = 4;

/**
 * Compute mode from the run-plan step `backend`:
 * - `coreml` (iOS default): `[{ name: 'coreml', coreMlFlags }, 'cpu']`. Flags default to COREML_FLAG_CREATE_MLPROGRAM
 *   (0x010, ML Program format, compute units = all, so Core ML picks ANE / GPU / CPU itself); `loadOpts.coreMlFlags`
 *   overrides. Note: the 1.24.3 typings document `useCPUOnly` / `enableOnSubgraph` / `onlyEnableDeviceWithANE` as
 *   "react-native only", but the native code (cpp/SessionUtils.cpp) reads only `coreMlFlags`.
 * - `nnapi` (Android default): `[{ name: 'nnapi', ...loadOpts.nnapi }, 'cpu']` (flags `useFP16`, `useNCHW`,
 *   `cpuDisabled`, `cpuOnly`; none set by default).
 * - `xnnpack`: `[{ name: 'xnnpack' }, 'cpu']` (bonus; the package registers it on both platforms).
 * - `qnn` (Android, only in a build with the package's `onnxruntimeUseQnn` switch, which replaces NNAPI):
 *   `[{ name: 'qnn', backendType: 'htp', enableFp16Precision: true, ...loadOpts.qnn }, 'cpu']`. The package reads
 *   `backendType`, `backendPath` and `enableFp16Precision` (cpp/SessionUtils.cpp); fp16 on because the HTP runs
 *   float graphs in fp16 only.
 * - `cpu`: `['cpu']`.
 */
export type OrtMode = 'coreml' | 'nnapi' | 'xnnpack' | 'qnn' | 'cpu';

export const COREML_FLAG_CREATE_MLPROGRAM = 0x010;

export function resolveMode(opts: LoadOpts): OrtMode {
  const req = String(opts.backend ?? '').toLowerCase();
  if (req === 'cpu' || req === 'xnnpack' || req === 'coreml' || req === 'nnapi' || req === 'qnn') return req;
  return Platform.OS === 'ios' ? 'coreml' : 'nnapi';
}

export function executionProviders(mode: OrtMode, opts: LoadOpts): InferenceSession.ExecutionProviderConfig[] {
  switch (mode) {
    case 'coreml': {
      const coreMlFlags = typeof opts.coreMlFlags === 'number' ? opts.coreMlFlags : COREML_FLAG_CREATE_MLPROGRAM;
      return [{ name: 'coreml', coreMlFlags }, 'cpu'];
    }
    case 'nnapi':
      return [{ name: 'nnapi', ...((opts.nnapi as object | undefined) ?? {}) }, 'cpu'];
    case 'xnnpack':
      return [{ name: 'xnnpack' }, 'cpu'];
    case 'qnn':
      return [{ name: 'qnn', backendType: 'htp', enableFp16Precision: true, ...((opts.qnn as object | undefined) ?? {}) } as unknown as InferenceSession.ExecutionProviderConfig, 'cpu'];
    default:
      return ['cpu'];
  }
}

export function sessionOptions(mode: OrtMode, opts: LoadOpts, freeDims?: Record<string, number>): InferenceSession.SessionOptions {
  return {
    executionProviders: executionProviders(mode, opts),
    graphOptimizationLevel: 'all',
    intraOpNumThreads: typeof opts.intraOpNumThreads === 'number' ? opts.intraOpNumThreads : ORT_THREADS,
    ...(freeDims ? { freeDimensionOverrides: freeDims } : {}),
  };
}

/** EP names as the ORT profiler writes them in `args.provider`. */
const PROVIDER_KIND: Record<string, BackendKind> = {
  CoreMLExecutionProvider: 'coreml',
  NnapiExecutionProvider: 'nnapi',
  QNNExecutionProvider: 'qnn',
  XnnpackExecutionProvider: 'xnnpack',
  CPUExecutionProvider: 'cpu',
};

export interface EpAssignment {
  /** Kernels per EP in one profiled run (a Core ML / NNAPI partition is one fused kernel). */
  nodes: Record<string, number>;
  /** Kernel time per EP in that run, microseconds (profiler `dur`). */
  kernelUs: Record<string, number>;
  /** CPU op types (what fell back), sorted by count. */
  cpuOps: Record<string, number>;
  profileFile: string;
  probeRunMs: number;
}

interface ProfileEvent { cat?: string; name?: string; dur?: number; args?: { provider?: string; op_name?: string } }

/** Reads an ORT profile JSON (Chrome trace) and counts kernel events per execution provider. */
export function parseProfile(json: string, profileFile: string, probeRunMs: number): EpAssignment {
  const events = JSON.parse(json) as ProfileEvent[];
  const nodes: Record<string, number> = {};
  const kernelUs: Record<string, number> = {};
  const cpuOps: Record<string, number> = {};
  for (const e of events) {
    if (e.cat !== 'Node' || !e.name?.endsWith('_kernel_time') || !e.args?.provider) continue;
    const p = e.args.provider;
    nodes[p] = (nodes[p] ?? 0) + 1;
    kernelUs[p] = (kernelUs[p] ?? 0) + (e.dur ?? 0);
    if (p === 'CPUExecutionProvider' && e.args.op_name) cpuOps[e.args.op_name] = (cpuOps[e.args.op_name] ?? 0) + 1;
  }
  return { nodes, kernelUs, cpuOps, profileFile, probeRunMs };
}

const PROFILE_DIR = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/bench/ort-profiles`;

/**
 * Evidence for decision 6 ("backend is a result"): a second session with the same model and options plus
 * `enableProfiling`, one run on the real input tensor, `endProfiling()`, and the profile JSON parsed for the EP of
 * every executed kernel. Runs outside the timer (first beforeRun after load), so the timed session is unprofiled.
 * The JS `endProfiling()` drops the file name the native side returns, so the file is found by its prefix.
 */
export async function probeEpAssignment(
  modelPath: string,
  options: InferenceSession.SessionOptions,
  feeds: Record<string, Tensor>,
  tag: string,
): Promise<EpAssignment> {
  const fs = ReactNativeBlobUtil.fs;
  if (!(await fs.exists(PROFILE_DIR))) await fs.mkdir(PROFILE_DIR);
  const prefix = `ort_${tag}_${Date.now()}`;
  const session = await InferenceSession.create(modelPath, { ...options, enableProfiling: true, profileFilePrefix: `${PROFILE_DIR}/${prefix}` });
  try {
    const t0 = Date.now();
    await session.run(feeds);
    const probeRunMs = Date.now() - t0;
    session.endProfiling();
    const file = (await fs.ls(PROFILE_DIR)).filter((f) => f.startsWith(prefix)).sort().pop();
    if (!file) throw new Error(`ORT profile file ${prefix}* not found in ${PROFILE_DIR}`);
    const text = (await fs.readFile(`${PROFILE_DIR}/${file}`, 'utf8')) as string;
    await fs.unlink(`${PROFILE_DIR}/${file}`).catch(() => {});
    return parseProfile(text, file, probeRunMs);
  } finally {
    await session.release();
  }
}

/** Version string of the linked native ONNX Runtime (`OrtGetApiBase()->GetVersionString()`), read-only. */
export function nativeOrtVersion(): string {
  try {
    return String((globalThis as unknown as { OrtApi?: { version?: string } }).OrtApi?.version ?? 'unknown');
  } catch {
    return 'unknown';
  }
}

export function availableEps(): string[] {
  try {
    return listSupportedBackends().map((b) => b.name);
  } catch {
    return [];
  }
}

/**
 * Backend from the profiled run: the EP with the largest share of kernel time is `kind`; the split (kernels and time
 * per EP, CPU fallback op types) goes into `detail`. No profile = only the request is known (`evidence: config`).
 */
export function ortBackend(mode: OrtMode, eps: InferenceSession.ExecutionProviderConfig[], a: EpAssignment | null, probeError?: string): BackendInfo {
  const req = eps.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join(', ');
  const base = `onnxruntime-react-native ${ORT_VERSION} (native ORT ${nativeOrtVersion()}); requested [${req}]; registered EPs [${availableEps().join(', ')}]; intraOpNumThreads ${ORT_THREADS}`;
  if (!a) {
    return { kind: mode === 'xnnpack' ? 'xnnpack' : mode, requested: mode, threads: ORT_THREADS, evidence: 'config', detail: `${base}; no EP assignment evidence: ${probeError ?? 'probe disabled'}` };
  }
  const total = Object.values(a.kernelUs).reduce((s, v) => s + v, 0) || 1;
  const ranked = Object.entries(a.kernelUs).sort((x, y) => y[1] - x[1]);
  const top = ranked[0]?.[0] ?? 'CPUExecutionProvider';
  const split = Object.keys(a.nodes)
    .map((p) => `${p} ${a.nodes[p]} kernels ${Math.round((100 * (a.kernelUs[p] ?? 0)) / total)}% time`)
    .join(', ');
  const cpuOps = Object.entries(a.cpuOps).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([o, n]) => `${o}x${n}`).join(' ');
  return {
    kind: PROVIDER_KIND[top] ?? 'unknown',
    requested: mode,
    threads: ORT_THREADS,
    evidence: 'library-reported',
    detail: `${base}; ORT profiler (probe run ${a.probeRunMs} ms): ${split}${cpuOps ? `; CPU ops: ${cpuOps}` : ''}`,
  };
}
