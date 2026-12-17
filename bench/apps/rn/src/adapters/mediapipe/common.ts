import { Platform } from 'react-native';
import { mediapipe, type MpDelegate } from 'bench-mediapipe-bridge';
import type { BackendInfo, BackendKind, LoadOpts, ModelRef } from '@bench/harness-ts';

export const MP_TOOL = 'mediapipe';
/** MediaPipe Tasks version linked by bench-mediapipe-bridge (Maven tasks-vision / tasks-audio, SPM MediaPipeTasks). */
export const MP_VERSION = '1.2.2';

/** Plan step `backend` -> MediaPipe delegate. Default CPU (MediaPipe's default for every task we use). */
export function requestedDelegate(opts: LoadOpts): MpDelegate {
  const b = String(opts.backend ?? 'cpu').toLowerCase();
  if (b === 'cpu' || b === 'gpu' || b === 'npu') return b;
  throw new Error(`mediapipe: unsupported backend "${opts.backend}" (cpu | gpu | npu)`);
}

/**
 * MediaPipe reports nothing about where a graph ran. The delegate is set in BaseOptions; the task constructor fails
 * when the delegate cannot be created (vision GPU without GL/OpenCL), so a created task means the delegate was
 * accepted, not that every op runs on it (`evidence: config`). Kokoro's GPU bundle runs the acoustic model on CPU and
 * only the vocoder on GPU, and per its model card falls back to CPU silently.
 */
export function mpBackend(delegate: MpDelegate, detail: string): BackendInfo {
  const kind: BackendKind = delegate === 'gpu' ? 'gpu' : delegate === 'npu' ? 'npu' : 'cpu';
  return { kind, requested: delegate, threads: null, evidence: 'config', detail: `MediaPipe ${MP_VERSION} ${Platform.OS} delegate ${delegate.toUpperCase()}; ${detail}` };
}

export function modelPath(model: ModelRef): string {
  const p = model.path('model') ?? model.primaryPath;
  if (!p) throw new Error(`manifest entry ${model.id} has no model file`);
  return p;
}

export function nativeInfo(): Record<string, unknown> {
  const m = mediapipe();
  return { nativeMediapipeVersion: m.mediapipeVersion, nativeAbi: m.abi };
}

/** Timing provenance written into input.params of every result. */
export const TIMING_SOURCES = {
  e2eMs: 'JS performance.now around adapter.run() (bridge round trip + native file I/O + MediaPipe call + marshalling)',
  loadWarmMs: 'native monotonic clock around the MediaPipe task constructor (+ prewarm for STT)',
  engineMs: 'native monotonic clock around the one MediaPipe call (detect / segment / transcribe / synthesize)',
};
