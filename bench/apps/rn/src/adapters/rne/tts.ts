import ReactNativeBlobUtil from 'react-native-blob-util';
import { createKokoroTextToSpeech, type KokoroTextToSpeech } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { writeWavFile } from '../../audio/wav';
import { RNE_VERSION, rneBackend } from './common';
import { getBenchRoot } from '@bench/harness-ts/rn';

export interface TtsInput {
  text: string;
  voice?: string;
  speed?: number;
}

export interface TtsOutput {
  /** Absolute path of the PCM16 WAV written next to the results. */
  wavPath: string;
  sampleRate: number;
  audioDurationMs: number;
  chunks: number;
  /** Synthesis wall time divided by audio length. */
  rtf: number;
  words: number;
}

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

/** A8: react-native-executorch Kokoro through `createKokoroTextToSpeech`; chunks are concatenated into one WAV. */
export class RneTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = 'react-native-executorch/tts';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  defaultModelId = 'kokoro-en-us-rne-xnnpack-fp32';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE, voice: 'af_heart' },
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && o?.sampleRate === 24000, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, ${o?.chunks} chunk(s), ${o?.wavPath}` };
    },
  };

  private tts: KokoroTextToSpeech<string> | null = null;
  private model: ModelRef | null = null;
  private voices: Record<string, string> = {};
  // C7: under the resolved bench root (Android external files dir when the driver uses it), pulled with the results.
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const durationPredictor = model.path('duration-predictor');
    const synthesizer = model.path('synthesizer');
    const taggerSource = model.path('phonemizer-tagger');
    const lexiconSource = model.path('phonemizer-lexicon');
    const neuralModelSource = model.path('phonemizer-model');
    if (!durationPredictor || !synthesizer || !taggerSource || !lexiconSource || !neuralModelSource) {
      throw new Error(`manifest entry ${model.id} needs roles duration-predictor, synthesizer, phonemizer-tagger, phonemizer-lexicon, phonemizer-model`);
    }
    this.voices = {};
    model.manifest.files.forEach((f, i) => {
      if (f.role?.startsWith('voice-')) this.voices[f.role.slice('voice-'.length)] = model.localPaths[i];
    });
    if (Object.keys(this.voices).length === 0) throw new Error(`manifest entry ${model.id} has no voice-* files`);
    this.tts = await createKokoroTextToSpeech({
      name: 'kokoro',
      modelPaths: { durationPredictor, synthesizer },
      phonemizer: { lang: 'en-us', taggerSource, lexiconSource, neuralModelSource },
      voices: this.voices,
    });
    this.model = model;
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id, voice: payload.voice, speed: payload.speed };
  }

  async run(input: TtsInput, opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (!this.tts || !this.model) throw new Error('rne/tts: run before load');
    const voice = input.voice ?? Object.keys(this.voices)[0];
    const t0 = performance.now();
    let firstAudioMs: number | null = null;
    const parts: Float32Array[] = [];
    let sampleRate = 24000;
    let words = 0;
    let total = 0;
    for await (const chunk of this.tts.synthesize(input.text, { voice, speed: input.speed ?? 1 })) {
      if (firstAudioMs == null) firstAudioMs = performance.now() - t0;
      opts.onPartial?.(chunk.chunkIndex);
      parts.push(chunk.audio);
      sampleRate = chunk.sampleRate;
      words += chunk.words.length;
      total += chunk.audio.length;
    }
    const synthMs = performance.now() - t0;
    const all = new Float32Array(total);
    let off = 0;
    for (const p of parts) { all.set(p, off); off += p.length; }
    const audioDurationMs = (total / sampleRate) * 1000;
    const wavPath = `${this.outDir}/${this.id.replace('/', '_')}-${Date.now()}.wav`;
    await writeWavFile(wavPath, all, sampleRate);
    return {
      output: { wavPath, sampleRate, audioDurationMs, chunks: parts.length, rtf: synthMs / audioDurationMs, words },
      meta: {
        backend: rneBackend(this.model),
        firstAudioMs,
        params: { voice, speed: input.speed ?? 1, textChars: input.text.length },
      },
    };
  }

  async unload(): Promise<void> {
    this.tts?.dispose();
    this.tts = null;
    this.model = null;
  }
}
