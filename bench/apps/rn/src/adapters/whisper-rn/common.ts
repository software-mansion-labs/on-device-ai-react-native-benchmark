import { Platform } from 'react-native';
import { addNativeLogListener, initWhisper, isUseCoreML, libVersion, toggleNativeLog, type WhisperContext } from 'whisper.rn';
import type { BackendInfo, LoadOpts, ModelRef } from '@bench/harness-ts';
import { readWavFile } from '../../audio/wav';
import { smokeAssetPath } from '../../smokeAssets';

export const WHISPER_RN_TOOL = 'whisper.rn';
export const WHISPER_RN_VERSION = '0.7.4';

/**
 * Threads passed as `maxThreads` to every transcription. whisper.rn's own default is
 * `hardware_concurrency == 4 ? 2 : min(4, hardware_concurrency)`, i.e. 4 on the iPhone 17 (6 cores), the S23 (8)
 * and the arm64 emulator; passing it explicitly makes the result say what was used.
 */
export const WHISPER_THREADS = 4;

/**
 * Compute mode, from the run-plan step `backend`:
 * - `metal` (iOS default): `useGpu: true`, `useCoreMLIos: false`. whisper.rn turns the GPU off on the simulator
 *   and on devices without Apple7 + Metal3 and reports why (`reasonNoGPU`).
 * - `coreml` (iOS): `useGpu: false`, `useCoreMLIos: true`; whisper.cpp loads `<model>-encoder.mlmodelc` next to the
 *   .bin for the encoder (decoder stays on the CPU); the prebuilt binary falls back to CPU if it cannot load it.
 * - `cpu` (Android default, only option there in 0.7.4): `useGpu: false`, `useCoreMLIos: false`.
 */
export type WhisperMode = 'metal' | 'coreml' | 'cpu';

export function resolveMode(opts: LoadOpts): WhisperMode {
  const req = String(opts.backend ?? '').toLowerCase();
  if (req === 'coreml' || req === 'ane') return 'coreml';
  if (req === 'cpu') return 'cpu';
  if (req === 'metal' || req === 'gpu') return Platform.OS === 'ios' ? 'metal' : 'cpu';
  return Platform.OS === 'ios' ? 'metal' : 'cpu';
}

export interface LoadedWhisper {
  ctx: WhisperContext;
  mode: WhisperMode;
  backend: BackendInfo;
  /** whisper.cpp log lines seen during init that mention the backend (Metal / Core ML / CPU). */
  initLog: string[];
  contextOptions: Record<string, unknown>;
}

const BACKEND_LOG = /core ?ml|metal|gpu|backend|mlmodelc|use_gpu|flash/i;

/** initWhisper with the mode's flags; native whisper.cpp log is captured during init as evidence of the backend. */
export async function loadWhisper(model: ModelRef, opts: LoadOpts): Promise<LoadedWhisper> {
  const mode = resolveMode(opts);
  const filePath = model.path('model');
  if (!filePath) throw new Error(`manifest entry ${model.id} needs a file with role model (ggml .bin)`);
  if (mode === 'coreml') {
    if (Platform.OS !== 'ios') throw new Error('whisper.rn Core ML mode is iOS only');
    if (!model.manifest.files.some((f) => f.role === 'coreml-encoder')) {
      throw new Error(`Core ML mode needs a manifest entry with the -encoder.mlmodelc files (got ${model.id})`);
    }
  }
  const contextOptions = {
    filePath,
    useGpu: mode === 'metal',
    useCoreMLIos: mode === 'coreml',
    useFlashAttn: false,
  };
  const lines: string[] = [];
  const sub = addNativeLogListener((_level, text) => {
    const t = String(text).trim();
    if (!t || !BACKEND_LOG.test(t)) return;
    // Core ML / GPU decisions are always kept; the ggml Metal device dump (20+ kernel files, feature flags) is
    // reduced to the totals so it cannot push the Core ML lines out.
    if (/core ml|use gpu|backend_init|using .* backend/i.test(t)) lines.push(t);
    else if (/metal_library_init: loading '|compile_all: compiled '|metal_device_init: (?!GPU name)/.test(t)) return;
    else if (lines.length < 40) lines.push(t);
  });
  let ctx: WhisperContext;
  try {
    await toggleNativeLog(true);
    ctx = await initWhisper(contextOptions);
    // Log lines are forwarded through the CallInvoker queue; one macrotask lets the last ones arrive.
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    sub.remove();
    await toggleNativeLog(false).catch(() => {});
  }
  return { ctx, mode, backend: whisperBackend(mode, ctx, lines), initLog: lines, contextOptions };
}

function whisperBackend(mode: WhisperMode, ctx: WhisperContext, log: string[]): BackendInfo {
  const coremlLoaded = log.some((l) => /core ml model loaded/i.test(l));
  const coremlFailed = log.find((l) => /failed to load core ml/i.test(l));
  const base = `whisper.cpp ${libVersion} (whisper.rn ${WHISPER_RN_VERSION}); maxThreads ${WHISPER_THREADS}`;
  if (mode === 'metal') {
    if (ctx.gpu) {
      return { kind: 'metal', threads: WHISPER_THREADS, evidence: 'library-reported', detail: `${base}; context.gpu = true (ggml Metal backend)` };
    }
    return { kind: 'cpu', threads: WHISPER_THREADS, evidence: 'library-reported', detail: `${base}; Metal requested, context.gpu = false: ${ctx.reasonNoGPU || 'no reason'}` };
  }
  if (mode === 'coreml') {
    if (coremlLoaded) {
      return { kind: 'coreml', threads: WHISPER_THREADS, evidence: 'library-reported', detail: `${base}; encoder on Core ML (native log "Core ML model loaded"), decoder on CPU; isUseCoreML = ${isUseCoreML}` };
    }
    return {
      kind: 'cpu',
      threads: WHISPER_THREADS,
      evidence: 'library-reported',
      detail: `${base}; Core ML requested but not loaded (${coremlFailed ?? 'no Core ML line in native log'}); isUseCoreML = ${isUseCoreML}`,
    };
  }
  const why = Platform.OS === 'android' ? 'Android: whisper.rn 0.7.4 has no GPU path (jni.cpp: use_gpu = false)' : 'useGpu and useCoreMLIos off';
  return { kind: 'cpu', threads: WHISPER_THREADS, evidence: 'config', detail: `${base}; ${why}` };
}

/**
 * Decoding options of the `-nofallback` adapters (STT decoding alignment, 2026-11-30): greedy at temperature 0 with
 * whisper.cpp's temperature fallback switched off (`temperatureInc: 0`; the library default is 0.2, which re-decodes a
 * segment at a higher temperature when it fails the entropy / logprob thresholds), no beam search. This is the common
 * denominator with the runtimes that expose no decoding option (RNE: fixed greedy argmax).
 */
export const NO_FALLBACK_DECODING = { temperature: 0, temperatureInc: 0 } as const;

export interface SttInput {
  /** Path of a 16 kHz WAV file. */
  audioPath?: string;
  /** Use the bundled smoke clip. */
  smoke?: boolean;
}

export async function resolveWavPath(input: SttInput): Promise<string> {
  return input.smoke || !input.audioPath ? smokeAssetPath('wav') : input.audioPath;
}

/** Reads a 16 kHz WAV and returns raw mono PCM16 (what `transcribeData` expects natively, see the doc finding). */
export async function readPcm16(path: string): Promise<{ pcm: ArrayBuffer; durationMs: number }> {
  const wav = await readWavFile(path);
  if (wav.sampleRate !== 16000) throw new Error(`whisper.rn stt: expected 16 kHz WAV, got ${wav.sampleRate} Hz (${path})`);
  const out = new Int16Array(wav.samples.length);
  for (let i = 0; i < out.length; i++) {
    const s = Math.max(-1, Math.min(1, wav.samples[i]));
    out[i] = s < 0 ? s * 32768 : s * 32767;
  }
  return { pcm: out.buffer as ArrayBuffer, durationMs: wav.durationMs };
}
