import ReactNativeBlobUtil from 'react-native-blob-util';
import { apple } from '@react-native-ai/apple';
import { experimental_generateSpeech as generateSpeech } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { parseWav, writeWavFile } from '../../audio/wav';
import { APPLE_LOCALE, APPLE_TOOL, APPLE_VERSION, appleBackend } from './common';
import { getBenchRoot } from '@bench/harness-ts/rn';

export interface TtsInput {
  text: string;
  /** AVSpeechSynthesisVoice identifier; default = the system voice for APPLE_LOCALE. */
  voice?: string;
}

export interface TtsOutput {
  wavPath: string;
  sampleRate: number;
  /** Sample format the package returned (it wraps AVAudioPCMBuffer data in a WAV header). */
  sourceFormat: string;
  audioDurationMs: number;
  rtf: number;
}

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

type AppleSpeechModel = ReturnType<typeof apple.speechModel>;

/**
 * B1: AVSpeechSynthesizer.write(...) via `experimental_generateSpeech`. The package returns one WAV (no
 * streaming), so there is no first-audio time; the WAV is re-encoded to PCM16 next to the results.
 */
export class AppleTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = `${APPLE_TOOL}/tts`;
  tool = APPLE_TOOL;
  toolVersion = APPLE_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  platforms: Array<'ios' | 'android'> = ['ios'];
  defaultModelId = 'apple-avspeechsynthesizer-system';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE },
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && (o?.sampleRate ?? 0) >= 8000, note: `${o?.audioDurationMs?.toFixed(0)} ms audio @ ${o?.sampleRate} Hz ${o?.sourceFormat}, ${o?.wavPath}` };
    },
  };

  private tts: AppleSpeechModel | null = null;
  private model: ModelRef | null = null;
  // C7: under the resolved bench root (Android external files dir when the driver uses it), pulled with the results.
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.tts = apple.speechModel({ language: APPLE_LOCALE });
    this.model = model;
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id, voice: payload.voice };
  }

  async run(input: TtsInput, _opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (!this.tts || !this.model) throw new Error('apple/tts: run before load');
    const t0 = performance.now();
    const result = await generateSpeech({ model: this.tts, text: input.text, voice: input.voice });
    const synthMs = performance.now() - t0;
    const bytes = result.audio.uint8Array;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sourceFormat = `${dv.getUint16(20, true) === 3 ? 'float' : 'int'}${dv.getUint16(34, true)} x${dv.getUint16(22, true)}`;
    const wav = parseWav(bytes);
    const wavPath = `${this.outDir}/${this.id.replace(/[@/]/g, '_')}-${Date.now()}.wav`;
    await writeWavFile(wavPath, wav.samples, wav.sampleRate);
    return {
      output: { wavPath, sampleRate: wav.sampleRate, sourceFormat, audioDurationMs: wav.durationMs, rtf: synthMs / wav.durationMs },
      meta: {
        backend: appleBackend('AVFoundation AVSpeechSynthesizer.write'),
        firstAudioMs: null,
        params: { language: APPLE_LOCALE, voice: input.voice ?? `system default for ${APPLE_LOCALE}`, textChars: input.text.length },
      },
    };
  }

  async unload(): Promise<void> {
    this.tts = null;
    this.model = null;
  }
}
