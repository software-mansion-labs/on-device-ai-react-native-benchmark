import { createWhisperSpeechToText, type WhisperSpeechToText } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { readWavFile } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { RNE_VERSION, rneBackend } from './common';

export interface SttInput {
  /** Path of a WAV file (any rate; resampled to 16 kHz if needed is NOT done here: provide 16 kHz). */
  audioPath?: string;
  /** Use the bundled smoke clip. */
  smoke?: boolean;
}

export interface SttOutput {
  text: string;
  audioDurationMs: number;
  /** Processing time divided by audio length. */
  rtf: number;
}

const VAD_DEFAULTS = { speechThreshold: 0.6, minSpeechDurationMs: 250, minSilenceDurationMs: 100, speechPadMs: 30, mergeGapMs: 0 };

function whisperConfig(model: ModelRef) {
  const modelPath = model.path('model');
  const tokenizerPath = model.path('tokenizer');
  const vadPath = model.path('vad');
  if (!modelPath || !tokenizerPath || !vadPath) {
    throw new Error(`manifest entry ${model.id} needs files with roles model, tokenizer, vad`);
  }
  return {
    modelPath,
    tokenizerPath,
    supportedLanguages: ['en'] as const,
    vadModel: { modelPath: vadPath, defaultOptions: VAD_DEFAULTS },
  };
}

async function resolveAudio(input: SttInput) {
  const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
  const wav = await readWavFile(path);
  if (wav.sampleRate !== 16000) throw new Error(`stt: expected 16 kHz WAV, got ${wav.sampleRate} Hz (${path})`);
  return wav;
}

/** A7: react-native-executorch Whisper, whole-file transcription through `createWhisperSpeechToText`. */
export class RneSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = 'react-native-executorch/stt';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'stt' as const;
  variant = 'main' as const;
  defaultModelId = 'whisper-base.en-rne-xnnpack-fp32';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private stt: WhisperSpeechToText<'en'> | null = null;
  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.stt = await createWhisperSpeechToText(whisperConfig(model));
    this.model = model;
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async run(input: SttInput, opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (!this.stt || !this.model) throw new Error('rne/stt: run before load');
    const wav = await resolveAudio(input);
    const t0 = performance.now();
    const text = await this.stt.transcribe(wav.samples, { language: 'en' }, (token) => opts.onPartial?.(token));
    const ms = performance.now() - t0;
    return {
      output: { text, audioDurationMs: wav.durationMs, rtf: ms / wav.durationMs },
      meta: {
        backend: rneBackend(this.model),
        engineMs: null,
        params: { language: 'en', vad: VAD_DEFAULTS, audioDurationMs: wav.durationMs },
      },
    };
  }

  async unload(): Promise<void> {
    this.stt?.dispose();
    this.stt = null;
    this.model = null;
  }
}

export interface SttLiveOutput extends SttOutput {
  /** Partial results as they arrived: ms since the stream started, committed and non-committed text. */
  partials: Array<{ atMs: number; committed: string; nonCommitted: string }>;
  /** Time from stream start to the first non-empty partial. */
  firstPartialMs: number | null;
  /** Wall time from the end of the simulated microphone feed to the final result. */
  tailLatencyMs: number;
  chunkMs: number;
}

/**
 * A7 live mode: the same WAV is fed as a simulated microphone, in real time (chunkMs slices every
 * chunkMs of wall clock), through `stream()` / `streamInsert()` / `streamStop()`.
 */
export class RneSttLiveAdapter implements BenchAdapter<SttInput & { chunkMs?: number }, SttLiveOutput> {
  id = 'react-native-executorch/stt-live';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'stt-live' as const;
  variant = 'main' as const;
  defaultModelId = 'whisper-base.en-rne-xnnpack-fp32';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022-live',
    input: { smoke: true, chunkMs: 100 } as SttInput & { chunkMs?: number },
    sanity: (out: unknown) => {
      const o = out as SttLiveOutput;
      const text = o?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD) && (o?.partials?.length ?? 0) > 0, note: `${o?.partials?.length ?? 0} partials; ${text.slice(0, 100)}` };
    },
  };

  private stt: WhisperSpeechToText<'en'> | null = null;
  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.stt = await createWhisperSpeechToText(whisperConfig(model));
    this.model = model;
  }

  decodeInput(input: PlanInput) {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput & { chunkMs?: number }>) ?? {}) };
  }

  async run(input: SttInput & { chunkMs?: number }, opts: RunOpts): Promise<RunOutput<SttLiveOutput>> {
    if (!this.stt || !this.model) throw new Error('rne/stt-live: run before load');
    const stt = this.stt;
    const wav = await resolveAudio(input);
    const chunkMs = input.chunkMs ?? 100;
    const chunk = Math.round((16000 * chunkMs) / 1000);
    const partials: SttLiveOutput['partials'] = [];
    let firstPartialMs: number | null = null;
    let committed = '';
    let nonCommitted = '';
    const t0 = performance.now();

    // Consumer: collects every partial the generator yields.
    const consumer = (async () => {
      for await (const p of stt.stream({ language: 'en' })) {
        const atMs = performance.now() - t0;
        committed = p.committed;
        nonCommitted = p.nonCommitted;
        if ((p.committed + p.nonCommitted).trim().length > 0 && firstPartialMs == null) firstPartialMs = atMs;
        partials.push({ atMs, committed: p.committed, nonCommitted: p.nonCommitted });
        opts.onPartial?.(p);
      }
    })();

    // Producer: simulated microphone at real-time pace.
    await new Promise<void>((resolve) => {
      let offset = 0;
      const timer = setInterval(() => {
        if (offset >= wav.samples.length) {
          clearInterval(timer);
          resolve();
          return;
        }
        stt.streamInsert(wav.samples.subarray(offset, Math.min(offset + chunk, wav.samples.length)));
        offset += chunk;
      }, chunkMs);
    });
    const feedEndMs = performance.now() - t0;
    stt.streamStop();
    await consumer;
    const totalMs = performance.now() - t0;
    const text = `${committed} ${nonCommitted}`.trim();
    return {
      output: {
        text,
        audioDurationMs: wav.durationMs,
        rtf: totalMs / wav.durationMs,
        partials,
        firstPartialMs,
        tailLatencyMs: totalMs - feedEndMs,
        chunkMs,
      },
      meta: {
        backend: rneBackend(this.model),
        ttftMs: firstPartialMs,
        params: { language: 'en', chunkMs, vad: VAD_DEFAULTS, audioDurationMs: wav.durationMs },
      },
    };
  }

  async unload(): Promise<void> {
    this.stt?.dispose();
    this.stt = null;
    this.model = null;
  }
}
