import ReactNativeBlobUtil from 'react-native-blob-util';
import { fileModelPath } from 'react-native-sherpa-onnx';
import { createTTS, type TtsEngine, type TTSInitializeOptions } from 'react-native-sherpa-onnx/tts';
import type { BackendInfo, BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { writeWavFile } from '../../audio/wav';
import { availableProviders, backendFromProbe, modelDir, probeEpAssignment, providerSupport, resolveProvider, SHERPA_THREADS, SHERPA_TOOL, SHERPA_VERSION, sherpaBackend, type SherpaProvider } from './common';
import { getBenchRoot } from '@bench/harness-ts/rn';

export interface TtsInput {
  text: string;
  /** Speaker id in voices.bin (Kokoro en v0.19: 0 = af). */
  sid?: number;
  speed?: number;
}

export interface TtsOutput {
  /** Absolute path of the PCM16 WAV written next to the results. */
  wavPath: string;
  sampleRate: number;
  audioDurationMs: number;
  /** Synthesis wall time divided by audio length. */
  rtf: number;
  numSpeakers: number;
}

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

/**
 * B6: sherpa-onnx offline TTS (`createTTS`, Kokoro en v0.19) with one batch `generateSpeech` call; the samples come back
 * as a JS number array and are written as a PCM16 WAV after the timer (like the RNE tts adapter).
 */
export class SherpaTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = `${SHERPA_TOOL}/tts`;
  tool = SHERPA_TOOL;
  toolVersion = SHERPA_VERSION;
  family = 'tts' as const;
  variant = 'onnx' as const;
  defaultModelId = 'kokoro-en-v0_19-sherpa';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE, sid: 0 } as TtsInput,
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && o?.sampleRate === 24000, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, ${o?.sampleRate} Hz, ${o?.wavPath}` };
    },
  };

  private tts: TtsEngine | null = null;
  private provider: SherpaProvider = 'cpu';
  private backend: BackendInfo | null = null;
  private initOptions: Record<string, unknown> = {};
  private probe: (() => Promise<void>) | null = null;
  private numSpeakers = 0;
  // C7: under the resolved bench root (Android external files dir when the driver uses it), pulled with the results.
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.provider = resolveProvider(opts);
    const options: TTSInitializeOptions = {
      modelPath: fileModelPath(modelDir(model, 'model')),
      modelType: 'kokoro',
      numThreads: SHERPA_THREADS,
      provider: this.provider,
    };
    this.tts = await createTTS(options);
    this.numSpeakers = await this.tts.getNumSpeakers();
    this.initOptions = { ...options, modelPath: { type: 'file', path: `<models>/${model.id}` } };
    this.backend = sherpaBackend(this.provider, await availableProviders(), await providerSupport(this.provider));
    const base = this.backend;
    this.probe = opts.backendProbe === false ? null : async () => {
      try {
        const a = await probeEpAssignment(this.provider, this.family, async (providerString) => {
          const e = await createTTS({ ...options, provider: providerString });
          try {
            await e.generateSpeech(SMOKE_SENTENCE, { sid: 0, speed: 1 });
          } finally {
            await e.destroy();
          }
        });
        this.backend = backendFromProbe(base, a);
      } catch (e) {
        this.backend = backendFromProbe(base, null, String((e as Error)?.message ?? e));
      }
    };
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id, sid: payload.sid, speed: payload.speed };
  }

  async run(input: TtsInput, _opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (!this.tts || !this.backend) throw new Error('react-native-sherpa-onnx/tts: run before load');
    const sid = input.sid ?? 0;
    const speed = input.speed ?? 1;
    const t0 = performance.now();
    const audio = await this.tts.generateSpeech(input.text, { sid, speed });
    const synthMs = performance.now() - t0;
    const audioDurationMs = (audio.samples.length / audio.sampleRate) * 1000;
    const wavPath = `${this.outDir}/${this.id.replace(/\//g, '_')}-${Date.now()}.wav`;
    await writeWavFile(wavPath, Float32Array.from(audio.samples), audio.sampleRate);
    return {
      output: { wavPath, sampleRate: audio.sampleRate, audioDurationMs, rtf: synthMs / audioDurationMs, numSpeakers: this.numSpeakers },
      meta: {
        backend: this.backend,
        engineMs: null,
        params: { ...this.initOptions, sid, voice: sid === 0 ? 'af' : `sid ${sid}`, speed, textChars: input.text.length, api: 'createTTS + TtsEngine.generateSpeech (batch)' },
      },
    };
  }

  /** Untimed: one profiled pass on a second engine for the EP evidence (common.ts probeEpAssignment), once per load. */
  async beforeRun(): Promise<void> {
    const p = this.probe;
    this.probe = null;
    if (p) await p();
  }

  async unload(): Promise<void> {
    await this.tts?.destroy();
    this.tts = null;
  }
}
