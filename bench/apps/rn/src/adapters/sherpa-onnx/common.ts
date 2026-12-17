import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { getAvailableProviders, getCoreMlSupport, getNnapiSupport, getXnnpackSupport } from 'react-native-sherpa-onnx';
import type { BackendInfo, BackendKind, LoadOpts, ModelRef } from '@bench/harness-ts';

export const SHERPA_TOOL = 'react-native-sherpa-onnx';
export const SHERPA_VERSION = '0.4.4';
/** sherpa-onnx native version bundled by 0.4.4 (README "Bundled sherpa-onnx version"; third_party/sherpa-onnx-prebuilt/*_RELEASE_TAG). */
export const SHERPA_ONNX_NATIVE = '1.12.35';

/**
 * `numThreads` for every recognizer / synthesizer. The package default is 1 (Kotlin config default); 4 matches the
 * whisper.rn / llama.rn / onnxruntime adapters (decision 6 in `bench/docs/PLAN.md`) and is written into every result.
 */
export const SHERPA_THREADS = 4;

/**
 * Compute mode from the run-plan step `backend`, passed as sherpa-onnx `provider` (ONNX Runtime execution provider):
 * - `cpu` (default on both platforms): ORT CPU EP.
 * - `coreml` (iOS): sherpa-onnx appends the Core ML EP to the session options; nodes Core ML cannot take stay on CPU.
 * - `nnapi` (Android): sherpa-onnx appends the NNAPI EP only if the bundled ORT lists it as available, otherwise it
 *   logs and falls back to CPU.
 * - `xnnpack`: same rule, if the bundled ORT has it.
 * The package does not report which EP actually ran (no API), so `evidence` is `config` and `detail` lists the providers
 * that `getAvailableProviders()` reports for the bundled ORT.
 */
export type SherpaProvider = 'cpu' | 'coreml' | 'nnapi' | 'xnnpack';

export function resolveProvider(opts: LoadOpts): SherpaProvider {
  const req = String(opts.backend ?? '').toLowerCase();
  if (req === 'coreml' || req === 'nnapi' || req === 'xnnpack') return req;
  return 'cpu';
}

/** All files of a sherpa model sit in one directory (`<Documents>/bench/models/<id>/`); the package takes the directory. */
export function modelDir(model: ModelRef, role: string): string {
  const p = model.path(role) ?? model.primaryPath;
  if (!p) throw new Error(`manifest entry ${model.id} has no file with role ${role}`);
  return p.replace(/^file:\/\//, '').replace(/\/[^/]+$/, '');
}

export async function availableProviders(): Promise<string[]> {
  try {
    return await getAvailableProviders();
  } catch (e) {
    return [`error: ${String((e as Error)?.message ?? e)}`];
  }
}

/**
 * The package's own accelerator probe for the requested provider (`get*Support()`: providerCompiled / hasAccelerator /
 * canInit with an embedded test model). Untimed, after load; written into backend.detail as evidence of what the
 * package believes, not of what ran.
 */
export async function providerSupport(provider: SherpaProvider): Promise<string> {
  const fn = provider === 'coreml' ? getCoreMlSupport : provider === 'nnapi' ? getNnapiSupport : provider === 'xnnpack' ? getXnnpackSupport : null;
  if (!fn) return '';
  try {
    const s = await fn();
    return `get${provider === 'coreml' ? 'CoreMl' : provider === 'nnapi' ? 'Nnapi' : 'Xnnpack'}Support() = providerCompiled ${s.providerCompiled}, hasAccelerator ${s.hasAccelerator}, canInit ${s.canInit}`;
  } catch (e) {
    return `support probe failed: ${String((e as Error)?.message ?? e)}`;
  }
}

export function sherpaBackend(provider: SherpaProvider, available: string[], extra = ''): BackendInfo {
  // Android: the list comes from ORT's Java OrtEnvironment.getAvailableProviders() of the bundled runtime, so a missing
  // NNAPI / XNNPACK entry means sherpa-onnx falls back to CPU (it checks the same list before appending the EP).
  // iOS: the list is a compile-time __has_include of the Core ML header in the package's own wrapper (SherpaOnnx.mm),
  // while sherpa-onnx appends the Core ML EP on Apple without checking it, so the list says nothing about Core ML.
  const listed = available.some((p) => p.toLowerCase().startsWith(provider));
  let kind: BackendKind = provider;
  let note = '';
  if (provider !== 'cpu') {
    if (Platform.OS === 'android' && !listed) {
      kind = 'cpu';
      note = `; ${provider} EP NOT in the available providers, sherpa-onnx falls back to CPU`;
    } else {
      note = `; ${provider} EP appended to the ORT session by sherpa-onnx; the package API does not report which EP ran each node (nodes the EP cannot take run on CPU)`;
    }
  }
  return {
    kind,
    requested: provider,
    threads: SHERPA_THREADS,
    evidence: 'config',
    detail: `react-native-sherpa-onnx ${SHERPA_VERSION} (sherpa-onnx ${SHERPA_ONNX_NATIVE}, ${Platform.OS}); provider "${provider}", numThreads ${SHERPA_THREADS}; getAvailableProviders() = [${available.join(', ')}]${note}${extra ? `; ${extra}` : ''}`,
  };
}

const PROVIDER_KIND: Record<string, BackendKind> = {
  CoreMLExecutionProvider: 'coreml',
  NnapiExecutionProvider: 'nnapi',
  XnnpackExecutionProvider: 'xnnpack',
  CPUExecutionProvider: 'cpu',
};

export interface EpAssignment {
  /** Kernels per EP over all ORT sessions of the model (a Core ML / NNAPI partition is one fused kernel). */
  nodes: Record<string, number>;
  /** Kernel time per EP, microseconds (profiler `dur`). */
  kernelUs: Record<string, number>;
  /** CPU op types, by count. */
  cpuOps: Record<string, number>;
  /** One ORT profile file per session (whisper: encoder + decoder; transducer: encoder + decoder + joiner; kokoro: 1). */
  files: number;
  probeMs: number;
  /** True if a profile file was corrupt (shared by sessions) and events were salvaged record by record. */
  salvaged?: boolean;
}

const PROFILE_DIR = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/bench/sherpa-profiles`;

interface ProfileEvent { cat?: string; name?: string; dur?: number; args?: { provider?: string; op_name?: string } }

/**
 * Evidence for decision 6. sherpa-onnx 1.12.35 accepts `provider` as `name:<config file>` (csrc/session.cc
 * SplitProviderAndConfig); a config line `ProfilingFilePrefix=<path>` turns on the ORT profiler for every session it
 * creates. The probe builds a second engine with that provider string, runs the input once, destroys it (ORT writes the
 * Chrome-trace JSON when a session is destroyed), and counts the EP of every executed kernel. Untimed (first beforeRun
 * after load), so the timed engine is unprofiled. Same parsing as the onnxruntime-react-native probe (B4).
 */
export async function probeEpAssignment(
  provider: SherpaProvider,
  tag: string,
  exercise: (providerString: string) => Promise<void>,
): Promise<EpAssignment> {
  const fs = ReactNativeBlobUtil.fs;
  if (!(await fs.exists(PROFILE_DIR))) await fs.mkdir(PROFILE_DIR);
  const prefix = `sherpa_${tag}_${Date.now()}`;
  const cfg = `${PROFILE_DIR}/${prefix}.cfg`;
  await fs.writeFile(cfg, `ProfilingFilePrefix=${PROFILE_DIR}/${prefix}\n`, 'utf8');
  const t0 = Date.now();
  try {
    await exercise(`${provider}:${cfg}`);
  } finally {
    await fs.unlink(cfg).catch(() => {});
  }
  const probeMs = Date.now() - t0;
  let files: string[] = [];
  for (let i = 0; i < 20 && files.length === 0; i++) {
    files = (await fs.ls(PROFILE_DIR)).filter((f) => f.startsWith(prefix) && f.endsWith('.json'));
    if (files.length === 0) await new Promise((r) => setTimeout(r, 100));
  }
  if (files.length === 0) throw new Error(`no ORT profile ${prefix}*.json in ${PROFILE_DIR}`);
  const a: EpAssignment = { nodes: {}, kernelUs: {}, cpuOps: {}, files: files.length, probeMs };
  for (const f of files) {
    const text = (await fs.readFile(`${PROFILE_DIR}/${f}`, 'utf8')) as string;
    await fs.unlink(`${PROFILE_DIR}/${f}`).catch(() => {});
    let events: ProfileEvent[];
    try {
      events = JSON.parse(text) as ProfileEvent[];
    } catch {
      // ORT names the file <prefix>_<date>_<time>.json with one-second resolution, so sessions created in the same second
      // (whisper encoder + decoder, the three transducer parts) write the same file over each other. Salvage the kernel
      // events that survived, one `{"cat"` record at a time; the counts are then a lower bound (flagged below).
      a.salvaged = true;
      events = [];
      for (const rec of text.split('{"cat"').slice(1)) {
        if (!/^\s*:\s*"Node"/.test(rec)) continue;
        const name = /"name"\s*:\s*"([^"]*_kernel_time)"/.exec(rec)?.[1];
        const provider = /"provider"\s*:\s*"([A-Za-z]+ExecutionProvider)"/.exec(rec)?.[1];
        if (!name || !provider) continue;
        const dur = Number(/"dur"\s*:\s*(\d+)/.exec(rec)?.[1] ?? 0);
        const op = /"op_name"\s*:\s*"([^"]+)"/.exec(rec)?.[1];
        events.push({ cat: 'Node', name, dur, args: { provider, op_name: op } });
      }
    }
    for (const e of events) {
      if (e.cat !== 'Node' || !e.name?.endsWith('_kernel_time') || !e.args?.provider) continue;
      const p = e.args.provider;
      a.nodes[p] = (a.nodes[p] ?? 0) + 1;
      a.kernelUs[p] = (a.kernelUs[p] ?? 0) + (e.dur ?? 0);
      if (p === 'CPUExecutionProvider' && e.args.op_name) a.cpuOps[e.args.op_name] = (a.cpuOps[e.args.op_name] ?? 0) + 1;
    }
  }
  return a;
}

/** Backend from the profiled probe: EP with the largest kernel-time share is `kind`, `evidence: library-reported`. */
export function backendFromProbe(base: BackendInfo, a: EpAssignment | null, probeError?: string): BackendInfo {
  if (!a) return { ...base, detail: `${base.detail}; no EP evidence: ${probeError ?? 'probe disabled'}` };
  const total = Object.values(a.kernelUs).reduce((s, v) => s + v, 0) || 1;
  const top = Object.entries(a.kernelUs).sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'CPUExecutionProvider';
  const split = Object.keys(a.nodes).map((p) => `${p} ${a.nodes[p]} kernels ${Math.round((100 * (a.kernelUs[p] ?? 0)) / total)}% time`).join(', ');
  const cpuOps = Object.entries(a.cpuOps).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([o, n]) => `${o}x${n}`).join(' ');
  return {
    ...base,
    kind: PROVIDER_KIND[top] ?? 'unknown',
    evidence: 'library-reported',
    detail: `${base.detail}; ORT profiler via provider config ProfilingFilePrefix (probe ${a.probeMs} ms, ${a.files} profile file(s)${a.salvaged ? ', overlapping writes, kernel events salvaged, counts are a lower bound' : ''}): ${split}${cpuOps ? `; CPU ops: ${cpuOps}` : ''}`,
  };
}

export interface SttInput {
  /** Path of a 16 kHz WAV file. */
  audioPath?: string;
  /** Use the bundled smoke clip. */
  smoke?: boolean;
}
