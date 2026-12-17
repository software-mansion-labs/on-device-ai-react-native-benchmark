import ReactNativeBlobUtil from 'react-native-blob-util';
import { mediapipe, type MpDelegate } from 'bench-mediapipe-bridge';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { MP_TOOL, MP_VERSION, TIMING_SOURCES, modelPath, mpBackend, nativeInfo, requestedDelegate } from './common';
import { getBenchRoot } from '@bench/harness-ts/rn';

export interface TtsInput {
  text: string;
  voice?: string;
}

export interface TtsOutput {
  /** Absolute path of the PCM16 WAV written natively after the timed call. */
  wavPath: string;
  sampleRate: number;
  audioDurationMs: number;
  /** Native synthesize time divided by audio length. */
  rtf: number;
  peak: number;
  rms: number;
  words: number;
}

/** Same sentence as bench/data/smoke/tts-sentence.txt and every other TTS adapter. */
const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';
const DEFAULT_VOICE = 'af_heart';

/**
 * B13: MediaPipe TextToSpeech (Kokoro-82M `.litertlm` bundle), unary synthesize() of the whole sentence (one 24 kHz
 * float32 clip; the native side writes it as PCM16 WAV after the timer). Two manifest entries: the GPU bundle the
 * MediaPipe guide recommends (vocoder on the GPU delegate) and the CPU bundle (vocoder with explicit dequantize for XNNPACK).
 */
export class MpTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = `${MP_TOOL}/tts`;
  tool = MP_TOOL;
  toolVersion = MP_VERSION;
  family = 'tts' as const;
  variant = 'native' as const;
  defaultModelId = 'kokoro-82m-mediapipe-litertlm-cpu';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE, voice: DEFAULT_VOICE } as TtsInput,
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      // Shared TTS sanity (RNE / sherpa / RunAnywhere): > 1 s of audio at the model's rate; plus non-silence (rms).
      const pass = (o?.audioDurationMs ?? 0) > 1000 && o?.sampleRate === 24000 && (o?.rms ?? 0) > 0.005;
      return { pass, note: `${o?.audioDurationMs?.toFixed(0)} ms audio @ ${o?.sampleRate} Hz, rms ${o?.rms?.toFixed(4)}, peak ${o?.peak?.toFixed(3)}, ${o?.wavPath}` };
    },
  };

  private handle: number | null = null;
  private delegate: MpDelegate = 'cpu';
  private loadMs: number | null = null;
  private load_: Record<string, unknown> = {};
  // C7: under the resolved bench root (Android external files dir when the driver uses it), pulled with the results.
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.delegate = requestedDelegate(opts);
    const t0 = performance.now();
    const r = await mediapipe().createTts(modelPath(model), this.delegate, DEFAULT_VOICE);
    this.handle = r.handle;
    this.loadMs = r.loadMs;
    this.load_ = { jsLoadMs: performance.now() - t0, voiceCount: r.voices.length, voicesSample: r.voices.slice(0, 5) };
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id, voice: payload.voice };
  }

  async run(input: TtsInput, _opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (this.handle == null) throw new Error(`${this.id}: run before load`);
    const voice = input.voice ?? DEFAULT_VOICE;
    const wavPath = `${this.outDir}/${this.id.replace(/\//g, '_')}-${this.delegate}-${Date.now()}.wav`;
    const r = await mediapipe().synthesize(this.handle, input.text, voice, wavPath);
    return {
      output: { wavPath: r.wavPath, sampleRate: r.sampleRate, audioDurationMs: r.audioDurationMs, rtf: r.inferenceMs / Math.max(1, r.audioDurationMs), peak: r.peak, rms: r.rms, words: r.words },
      meta: {
        backend: mpBackend(this.delegate, this.delegate === 'gpu'
          ? 'TextToSpeech (Kokoro: acoustic model on CPU, vocoder on the GPU delegate; silent CPU fallback per the model card)'
          : 'TextToSpeech (Kokoro, LiteRT CPU / XNNPACK)'),
        engineMs: r.inferenceMs,
        loadMs: this.loadMs,
        clock: 'monotonic-native',
        params: {
          voice,
          speakingRate: 1,
          textChars: input.text.length,
          mode: 'unary synthesize()',
          nativeWavWriteMs: r.writeMs,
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
