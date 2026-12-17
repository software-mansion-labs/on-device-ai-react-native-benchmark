import ReactNativeBlobUtil from 'react-native-blob-util';
import { createSupertonicTextToSpeech, profiler, type SupertonicTextToSpeech } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { getBenchRoot } from '@bench/harness-ts/rn';
import { writeWavFile } from '../../audio/wav';
import { RNE_VERSION, rneBackend } from './common';
import { audioStats, type AudioStats } from './outputStats';
import type { TtsInput, TtsOutput } from './tts';

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

/** `maxChunkLength` (characters per chunk, library default and cap 240) comes from the plan input's `payload`. */
export type SupertonicInput = TtsInput & { maxChunkLength?: number };
export type SupertonicOutput = TtsOutput & { audio: AudioStats };

/**
 * Supertonic 3 TTS through `createSupertonicTextToSpeech` (RNE 0.11.1): duration predictor, text encoder, vector
 * estimator (8 flow-matching steps) and vocoder, each a separate program. Added 2026-12-03 for the Vulkan time-limit
 * checks; not a measured system. Same output contract as the Kokoro and Reverb adapters plus audio statistics.
 */
export class RneSupertonicTtsAdapter implements BenchAdapter<SupertonicInput, SupertonicOutput> {
  id = 'react-native-executorch/tts-supertonic';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  defaultModelId = 'supertonic-3-rne-vulkan-fp16';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE } as SupertonicInput,
    sanity: (out: unknown) => {
      const o = out as SupertonicOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && (o?.audio?.rms ?? 1) < 0.25, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, rms ${o?.audio?.rms}, ${o?.chunks} chunk(s)` };
    },
  };

  private tts: SupertonicTextToSpeech<string> | null = null;
  private model: ModelRef | null = null;
  private voices: Record<string, string> = {};
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const need = (role: string) => {
      const p = model.path(role);
      if (!p) throw new Error(`manifest entry ${model.id} needs a file with role ${role}`);
      return p;
    };
    this.voices = {};
    model.manifest.files.forEach((f, i) => {
      if (f.role?.startsWith('voice-')) this.voices[f.role.slice('voice-'.length)] = model.localPaths[i];
    });
    if (Object.keys(this.voices).length === 0) throw new Error(`manifest entry ${model.id} has no voice-* files`);
    this.tts = await createSupertonicTextToSpeech({
      name: 'supertonic',
      modelPaths: {
        durationPredictor: need('duration-predictor'), vectorEstimator: need('vector-estimator'),
        textEncoder: need('text-encoder'), vocoder: need('vocoder'),
      },
      unicodeIndexerPath: need('unicode-indexer'),
      voiceStyles: this.voices,
    });
    this.model = model;
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): SupertonicInput {
    const payload = (input.payload ?? {}) as Partial<SupertonicInput>;
    return { text: input.text ?? payload.text ?? input.id, voice: payload.voice, speed: payload.speed, maxChunkLength: payload.maxChunkLength };
  }

  async run(input: SupertonicInput, opts: RunOpts): Promise<RunOutput<SupertonicOutput>> {
    if (!this.tts || !this.model) throw new Error('rne/tts-supertonic: run before load');
    const voice = input.voice ?? Object.keys(this.voices)[0];
    profiler.reset();
    const t0 = performance.now();
    let firstAudioMs: number | null = null;
    const parts: Float32Array[] = [];
    let sampleRate = 44100;
    let total = 0;
    const options = { voiceStyle: voice, lang: 'en' as const, ...(input.speed ? { speed: input.speed } : {}), ...(input.maxChunkLength ? { maxChunkLength: input.maxChunkLength } : {}) };
    for await (const chunk of this.tts.synthesize(input.text, options)) {
      if (firstAudioMs == null) firstAudioMs = performance.now() - t0;
      opts.onPartial?.(chunk.chunkIndex);
      parts.push(chunk.audio);
      sampleRate = chunk.sampleRate;
      total += chunk.audio.length;
    }
    const synthMs = performance.now() - t0;
    const methods: Record<string, { ms: number; calls: number }> = {};
    try {
      for (const [prog, ms] of Object.entries(profiler.get())) {
        for (const [name, m] of Object.entries(ms)) methods[`${prog.split('/').pop()}:${name}`] = { ms: Math.round(m.totalMs), calls: m.count };
      }
    } catch { /* profiler not available */ }
    const all = new Float32Array(total);
    let off = 0;
    for (const p of parts) { all.set(p, off); off += p.length; }
    const audioDurationMs = (total / sampleRate) * 1000;
    const wavPath = `${this.outDir}/${this.id.replace('/', '_')}-${Date.now()}.wav`;
    await writeWavFile(wavPath, all, sampleRate);
    return {
      output: {
        wavPath, sampleRate, audioDurationMs, chunks: parts.length, rtf: synthMs / audioDurationMs,
        words: input.text.trim().split(/\s+/).filter(Boolean).length, audio: audioStats(all),
      },
      meta: {
        backend: rneBackend(this.model),
        firstAudioMs,
        params: {
          voice, language: 'en', speed: input.speed ?? 'library default (1.05)', textChars: input.text.length,
          maxChunkLength: input.maxChunkLength ?? 'library default (240 chars)', totalSteps: 'library default (8)',
          methods, api: 'createSupertonicTextToSpeech().synthesize',
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.tts?.dispose();
    this.tts = null;
    this.model = null;
  }
}
