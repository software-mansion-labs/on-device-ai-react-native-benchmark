import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import type { WhisperContext } from 'whisper.rn';
import { SMOKE_TRANSCRIPT_WORD } from '../../smokeAssets';
import { loadWhisper, NO_FALLBACK_DECODING, readPcm16, resolveWavPath, WHISPER_RN_TOOL, WHISPER_RN_VERSION, WHISPER_THREADS, type LoadedWhisper, type SttInput } from './common';

export interface SttOutput {
  text: string;
  audioDurationMs: number;
  /** Processing time divided by audio length. */
  rtf: number;
  segments: Array<{ text: string; t0: number; t1: number }>;
  /** Number of `onNewSegments` callbacks (whisper.cpp new-segment events) during the run. */
  newSegmentEvents: number;
}

const TRANSCRIBE_OPTIONS = { language: 'en', maxThreads: WHISPER_THREADS } as const;

/**
 * B2: whisper.rn whole-file transcription. The WAV is decoded to raw PCM16 before the timer (like the RNE adapter
 * decodes to float32) and passed to `transcribeData`, so the run time is whisper.cpp only. Backend per plan step
 * (`metal` default on iOS, `coreml`, `cpu`), see common.ts.
 */
export class WhisperRnSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = `${WHISPER_RN_TOOL}/stt`;
  /** Extra TranscribeOptions (decoding); empty = whisper.rn defaults (greedy with temperature fallback). */
  protected decoding: Record<string, number> = {};
  tool = WHISPER_RN_TOOL;
  toolVersion = WHISPER_RN_VERSION;
  family = 'stt' as const;
  variant = 'main' as const;
  defaultModelId = 'whisper-base.en-ggml-f16';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private loaded: LoadedWhisper | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadWhisper(model, opts);
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async run(input: SttInput, _opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (!this.loaded) throw new Error('whisper.rn/stt: run before load');
    const { ctx, mode, backend, initLog, contextOptions } = this.loaded;
    const { pcm, durationMs } = await readPcm16(await resolveWavPath(input));
    let newSegmentEvents = 0;
    const t0 = performance.now();
    const { promise } = ctx.transcribeData(pcm, { ...TRANSCRIBE_OPTIONS, ...this.decoding, onNewSegments: () => { newSegmentEvents++; } });
    const result = await promise;
    const ms = performance.now() - t0;
    if (result.isAborted) throw new Error('whisper.rn/stt: transcription aborted');
    return {
      output: { text: result.result.trim(), audioDurationMs: durationMs, rtf: ms / durationMs, segments: result.segments, newSegmentEvents },
      meta: {
        backend,
        engineMs: null,
        params: { ...TRANSCRIBE_OPTIONS, ...this.decoding, decoding: Object.keys(this.decoding).length ? 'greedy, temperature fallback off' : 'library default (greedy, temperature fallback 0.2)', mode, contextOptions: { ...contextOptions, filePath: undefined }, initLog, audioDurationMs: durationMs, api: 'WhisperContext.transcribeData(PCM16 ArrayBuffer)' },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseCtx(this.loaded?.ctx);
    this.loaded = null;
  }
}

/** Same as WhisperRnSttAdapter with the temperature fallback off (NO_FALLBACK_DECODING); a system of its own in the results. */
export class WhisperRnSttNoFallbackAdapter extends WhisperRnSttAdapter {
  id = `${WHISPER_RN_TOOL}/stt-nofallback`;
  protected decoding: Record<string, number> = { ...NO_FALLBACK_DECODING };
}

export async function releaseCtx(ctx: WhisperContext | undefined): Promise<void> {
  if (ctx) await ctx.release();
}
