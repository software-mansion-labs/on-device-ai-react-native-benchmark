import { mediapipe, type MpDelegate } from 'bench-mediapipe-bridge';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { MP_TOOL, MP_VERSION, TIMING_SOURCES, modelPath, mpBackend, nativeInfo, requestedDelegate } from './common';

export interface SttInput {
  /** Path of a 16 kHz mono WAV; omitted / smoke = bench/data/smoke/librispeech-1188-133604-0022-16k.wav. */
  audioPath?: string;
  smoke?: boolean;
}

export interface SttOutput {
  text: string;
  audioDurationMs: number;
  /** Native transcribe time divided by audio length. */
  rtf: number;
  segments: Array<{ text: string; isFinal: boolean; fromMs: number; toMs: number }>;
}

/**
 * B13: MediaPipe AudioTranscriber (tasks-audio / MediaPipeTasksAudio 1.2.2, LiteRT-LM Omni ASR runtime) with a
 * self-contained `.litertlm` bundle (Whisper tiny by default, Moonshine tiny as a second manifest entry). The WAV is
 * parsed natively (outside the inference timer) and sent as one clip with endOfStream = true, as the MediaPipe guide does
 * for complete clips. Load = task constructor + prewarm() (both native-timed, reported separately in params).
 */
export class MpSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = `${MP_TOOL}/stt`;
  tool = MP_TOOL;
  toolVersion = MP_VERSION;
  family = 'stt' as const;
  variant = 'native' as const;
  defaultModelId = 'whisper-tiny-mediapipe-litertlm-i8';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private handle: number | null = null;
  private delegate: MpDelegate = 'cpu';
  private load_: Record<string, unknown> = {};
  private loadMs: number | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.delegate = requestedDelegate(opts);
    const t0 = performance.now();
    const r = await mediapipe().createTranscriber(modelPath(model), this.delegate, true);
    this.handle = r.handle;
    this.loadMs = r.loadMs;
    this.load_ = { jsLoadMs: performance.now() - t0, nativeCreateMs: r.createMs, nativePrewarmMs: r.prewarmMs };
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async beforeRun(): Promise<void> {
    await smokeAssetPath('wav');
  }

  async run(input: SttInput, _opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (this.handle == null) throw new Error(`${this.id}: run before load`);
    const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
    const r = await mediapipe().transcribe(this.handle, path);
    return {
      output: { text: r.text.trim(), audioDurationMs: r.audioDurationMs, rtf: r.inferenceMs / r.audioDurationMs, segments: r.segments },
      meta: {
        backend: mpBackend(this.delegate, 'AudioTranscriber (LiteRT-LM Omni ASR), model type detected from the file name'),
        engineMs: r.inferenceMs,
        loadMs: this.loadMs,
        clock: 'monotonic-native',
        params: {
          sampleRateHz: 16000,
          endOfStream: true,
          interimResults: false,
          audioDurationMs: r.audioDurationMs,
          wavDecode: 'native PCM16 parse, outside engineMs',
          nativeDecodeMs: r.decodeMs,
          ...this.load_,
          timingSources: TIMING_SOURCES,
          ...nativeInfo(),
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.handle != null) await mediapipe().release(this.handle);
    this.handle = null;
  }
}
