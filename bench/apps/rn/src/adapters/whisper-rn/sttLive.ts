import ReactNativeBlobUtil from 'react-native-blob-util';
import { RealtimeTranscriber } from 'whisper.rn/realtime-transcription/index';
import type { RealtimeTranscribeEvent } from 'whisper.rn/realtime-transcription/index';
import { SimulateFileAudioStreamAdapter } from 'whisper.rn/realtime-transcription/adapters/SimulateFileAudioStreamAdapter';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { readWavFile } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD } from '../../smokeAssets';
import { loadWhisper, NO_FALLBACK_DECODING, resolveWavPath, WHISPER_RN_TOOL, WHISPER_RN_VERSION, WHISPER_THREADS, type LoadedWhisper, type SttInput } from './common';
import { releaseCtx } from './stt';

/** `realtimeProcessingPauseMs` / `audioSliceSec` override RealtimeTranscriber options (also accepted as step runOpts). */
export type SttLiveInput = SttInput & { chunkMs?: number; realtimeProcessingPauseMs?: number; audioSliceSec?: number };

export interface SttLiveOutput {
  text: string;
  audioDurationMs: number;
  /** Wall time from stream start to the final result divided by audio length. */
  rtf: number;
  /** Every `onTranscribe` event of type `transcribe`: ms since start, slice, text, the library's processTime / recordingTime. */
  partials: Array<{ atMs: number; sliceIndex: number; text: string; processTimeMs: number; recordingTimeMs: number; isCapturing: boolean }>;
  /** Final (stabilized) text per slice, from `onSliceTranscriptionStabilized`. */
  finals: string[];
  /** Time from stream start to the first non-empty partial. */
  firstPartialMs: number | null;
  /** Wall time from the end of the simulated microphone feed to the final result. */
  tailLatencyMs: number;
  chunkMs: number;
  /** Number of audioSliceSec slices the stream was cut into; `text` joins the last transcription of each. */
  slices: number;
  errors: string[];
}

/** RealtimeTranscriber options used (whisper.rn defaults except the explicit ones; no VAD context, see the doc). */
const REALTIME_OPTIONS = {
  audioSliceSec: 30,
  audioMinSec: 1,
  realtimeProcessingPauseMs: 200,
  initRealtimeAfterMs: 200,
  promptPreviousSlices: true,
  transcribeOptions: { language: 'en', maxThreads: WHISPER_THREADS },
} as const;

/** Final-transcription deadline = real-time feed of the whole file + this tail allowance (a fixed 120 s
 * failed every 3-5 min long-form recording, which the real-time stream alone takes longer than). */
const FINAL_TAIL_TIMEOUT_MS = 120_000;

/** WavFileReaderFs on top of react-native-blob-util (whisper.rn only needs readFile base64 / exists / unlink). */
const blobFs = {
  readFile: (p: string, enc: string) => ReactNativeBlobUtil.fs.readFile(p, enc as 'base64') as Promise<string>,
  exists: (p: string) => ReactNativeBlobUtil.fs.exists(p),
  unlink: (p: string) => ReactNativeBlobUtil.fs.unlink(p),
};

/**
 * B2 live mode: whisper.rn's own `RealtimeTranscriber` fed by its `SimulateFileAudioStreamAdapter` (the package's
 * file-as-microphone stream: PCM16 chunks of chunkMs every chunkMs, playbackSpeed 1). No VAD context, so the
 * transcriber re-transcribes the growing slice every realtimeProcessingPauseMs (partials) and the end-of-file event
 * forces the final transcription of the slice.
 */
export class WhisperRnSttLiveAdapter implements BenchAdapter<SttLiveInput, SttLiveOutput> {
  id = `${WHISPER_RN_TOOL}/stt-live`;
  tool = WHISPER_RN_TOOL;
  toolVersion = WHISPER_RN_VERSION;
  family = 'stt-live' as const;
  variant = 'main' as const;
  defaultModelId = 'whisper-base.en-ggml-f16';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022-live',
    input: { smoke: true, chunkMs: 100 } as SttLiveInput,
    sanity: (out: unknown) => {
      const o = out as SttLiveOutput;
      const text = o?.text ?? '';
      const partials = o?.partials?.length ?? 0;
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD) && partials > 0, note: `${partials} partials; ${text.slice(0, 100)}` };
    },
  };

  /** Extra TranscribeOptions (decoding); empty = whisper.rn defaults (greedy with temperature fallback). */
  protected decoding: Record<string, number> = {};

  private loaded: LoadedWhisper | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadWhisper(model, opts);
  }

  decodeInput(input: PlanInput): SttLiveInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttLiveInput>) ?? {}) };
  }

  async run(input: SttLiveInput, opts: RunOpts): Promise<RunOutput<SttLiveOutput>> {
    if (!this.loaded) throw new Error('whisper.rn/stt-live: run before load');
    const { ctx, mode, backend, initLog, contextOptions } = this.loaded;
    const path = await resolveWavPath(input);
    const wav = await readWavFile(path); // duration only; the stream adapter reads the file itself (in start(), timed)
    const chunkMs = input.chunkMs ?? 100;
    const o = opts as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
    const realtimeOptions = {
      ...REALTIME_OPTIONS,
      transcribeOptions: { ...REALTIME_OPTIONS.transcribeOptions, ...this.decoding },
      realtimeProcessingPauseMs: input.realtimeProcessingPauseMs ?? num(o.realtimeProcessingPauseMs) ?? REALTIME_OPTIONS.realtimeProcessingPauseMs,
      audioSliceSec: input.audioSliceSec ?? num(o.audioSliceSec) ?? REALTIME_OPTIONS.audioSliceSec,
    };
    /** Latest transcription per slice: without VAD a slice is re-transcribed as it grows and rotates at audioSliceSec; only
     * the forced last slice ever reaches onSliceTranscriptionStabilized, so the full text is the last result of every slice. */
    const sliceText = new Map<number, string>();
    const partials: SttLiveOutput['partials'] = [];
    const finals: string[] = [];
    const errors: string[] = [];
    let firstPartialMs: number | null = null;
    let feedEndMs: number | null = null;
    let resolveFinal: () => void = () => {};
    const finalDone = new Promise<void>((r) => { resolveFinal = r; });

    const audioStream = new SimulateFileAudioStreamAdapter({ fs: blobFs, filePath: path, playbackSpeed: 1, chunkDurationMs: chunkMs, loop: false });
    let t0 = 0;
    const transcriber = new RealtimeTranscriber(
      { whisperContext: ctx, audioStream },
      realtimeOptions,
      {
        onTranscribe: (e: RealtimeTranscribeEvent) => {
          const atMs = performance.now() - t0;
          // nextSlice() (fired by the stream's end-of-file) emits a 'start' event with sliceIndex -1: feed is over.
          if (e.type === 'start' && e.sliceIndex === -1 && feedEndMs == null) feedEndMs = atMs;
          if (e.type !== 'transcribe') return;
          const text = (e.data?.result ?? '').trim();
          if (text && firstPartialMs == null) firstPartialMs = atMs;
          partials.push({ atMs, sliceIndex: e.sliceIndex, text, processTimeMs: e.processTime, recordingTimeMs: e.recordingTime, isCapturing: e.isCapturing });
          if (e.sliceIndex >= 0) sliceText.set(e.sliceIndex, text);
          opts.onPartial?.(text);
        },
        onSliceTranscriptionStabilized: (text: string) => {
          finals.push(text);
          // One slice holds up to audioSliceSec; once the feed has ended, the last stabilized slice is the final one.
          if (feedEndMs != null) resolveFinal();
        },
        onError: (err: string) => { errors.push(err); },
      },
    );

    t0 = performance.now();
    await transcriber.start();
    let timedOut = false;
    const finalTimeoutMs = Math.ceil(wav.durationMs) + FINAL_TAIL_TIMEOUT_MS;
    await Promise.race([finalDone, new Promise<void>((r) => setTimeout(() => { timedOut = true; r(); }, finalTimeoutMs))]);
    const totalMs = performance.now() - t0;
    await transcriber.stop();
    await transcriber.release();
    if (timedOut) throw new Error(`whisper.rn/stt-live: no final transcription ${finalTimeoutMs} ms after start (audio ${Math.round(wav.durationMs)} ms + ${FINAL_TAIL_TIMEOUT_MS} ms tail) (${partials.length} partials; errors: ${errors.join(' | ') || 'none'})`);
    const text = [...sliceText.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t).join(' ').replace(/\s+/g, ' ').trim();
    return {
      output: {
        text,
        audioDurationMs: wav.durationMs,
        rtf: totalMs / wav.durationMs,
        partials,
        finals,
        firstPartialMs,
        tailLatencyMs: totalMs - (feedEndMs ?? totalMs),
        chunkMs,
        slices: sliceText.size,
        errors,
      },
      meta: {
        backend,
        engineMs: null,
        ttftMs: firstPartialMs,
        params: {
          ...realtimeOptions,
          chunkMs,
          textSource: 'last transcription per slice, slices joined in order (finals = forced last slice only)',
          vad: 'none (RealtimeTranscriber without vadContext)',
          audioStream: 'SimulateFileAudioStreamAdapter (playbackSpeed 1)',
          mode,
          contextOptions: { ...contextOptions, filePath: undefined },
          initLog,
          audioDurationMs: wav.durationMs,
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseCtx(this.loaded?.ctx);
    this.loaded = null;
  }
}

/** Same as WhisperRnSttLiveAdapter with the temperature fallback off (NO_FALLBACK_DECODING); a system of its own in the results. */
export class WhisperRnSttLiveNoFallbackAdapter extends WhisperRnSttLiveAdapter {
  id = `${WHISPER_RN_TOOL}/stt-live-nofallback`;
  protected decoding: Record<string, number> = { ...NO_FALLBACK_DECODING };
}
