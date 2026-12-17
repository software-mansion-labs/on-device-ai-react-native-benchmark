import ReactNativeBlobUtil from 'react-native-blob-util';
import { createReverbTextToSpeech, profiler, type ReverbTextToSpeech } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { getBenchRoot } from '@bench/harness-ts/rn';
import { writeWavFile } from '../../audio/wav';
import { RNE_VERSION, rneBackend } from './common';
import type { TtsInput, TtsOutput } from './tts';
import { audioStats, type AudioStats } from './outputStats';

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

/** Preset voice used when the plan names none (the manifest entries carry the five `en_*` presets). */
export const REVERB_DEFAULT_VOICE = 'en_female_narrator';
/**
 * Reverb draws Gumbel noise for its masked-diffusion sampler and seeds it randomly by default; a fixed seed makes a
 * run repeatable. Steps and remask ratio stay on the library defaults (6 main passes + 2 polish, 0.25).
 */
export const REVERB_SEED = 20261130;

/**
 * Reverb TTS (react-native-executorch 0.11.1, `createReverbTextToSpeech`): zero-shot voice model, here with a preset
 * voice. Same output contract as the Kokoro adapter (tts.ts): chunks concatenated into one PCM16 WAV next to the
 * results. The backbone variant comes from the manifest entry; the codec encoder is not loaded (no `encodeVoice`).
 */
/** `maxChunkDuration` (seconds of speech per chunk, library default 20) comes from the plan input's `payload`. */
export type ReverbTtsInput = TtsInput & { maxChunkDuration?: number };

/** `audio` (2026-12-03): statistics of the samples; a decoder cut by the GPU time limit returns loud noise without an error. */
export type ReverbTtsOutput = TtsOutput & { audio: AudioStats };

export class RneReverbTtsAdapter implements BenchAdapter<ReverbTtsInput, ReverbTtsOutput> {
  id = 'react-native-executorch/tts-reverb';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  defaultModelId = 'reverb-rne-xnnpack-8da8w';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE, voice: REVERB_DEFAULT_VOICE },
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && o?.sampleRate === 24000, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, ${o?.chunks} chunk(s), ${o?.wavPath}` };
    },
  };

  private tts: ReverbTextToSpeech<string> | null = null;
  private model: ModelRef | null = null;
  private voices: Record<string, string> = {};
  private loadFacts: Record<string, unknown> = {};
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const backbone = model.path('backbone');
    const codecDecoder = model.path('codec-decoder');
    const tokenizerPath = model.path('tokenizer');
    if (!backbone || !codecDecoder || !tokenizerPath) throw new Error(`manifest entry ${model.id} needs roles backbone, codec-decoder, tokenizer`);
    this.voices = {};
    model.manifest.files.forEach((f, i) => {
      if (f.role?.startsWith('voice-')) this.voices[f.role.slice('voice-'.length)] = model.localPaths[i];
    });
    if (Object.keys(this.voices).length === 0) throw new Error(`manifest entry ${model.id} has no voice-* files`);
    this.tts = await createReverbTextToSpeech({ name: 'reverb', modelPaths: { backbone, codecDecoder }, tokenizerPath, voices: this.voices });
    this.model = model;
    this.loadFacts = { backbone: backbone.split('/').pop(), codecDecoder: codecDecoder.split('/').pop(), voicesLoaded: Object.keys(this.voices) };
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): ReverbTtsInput {
    const payload = (input.payload ?? {}) as Partial<ReverbTtsInput>;
    return { text: input.text ?? payload.text ?? input.id, voice: payload.voice, speed: payload.speed, maxChunkDuration: payload.maxChunkDuration };
  }

  async run(input: ReverbTtsInput, opts: RunOpts): Promise<RunOutput<ReverbTtsOutput>> {
    if (!this.tts || !this.model) throw new Error('rne/tts-reverb: run before load');
    const voice = input.voice ?? (this.voices[REVERB_DEFAULT_VOICE] ? REVERB_DEFAULT_VOICE : Object.keys(this.voices)[0]);
    const seed = typeof (opts as Record<string, unknown>).seed === 'number' ? ((opts as Record<string, unknown>).seed as number) : REVERB_SEED;
    profiler.reset();
    const t0 = performance.now();
    let firstAudioMs: number | null = null;
    const parts: Float32Array[] = [];
    let sampleRate = 24000;
    let total = 0;
    for await (const chunk of this.tts.synthesize(input.text, { voice, language: 'en', speed: input.speed ?? 1, sampling: { seed }, ...(input.maxChunkDuration ? { maxChunkDuration: input.maxChunkDuration } : {}) })) {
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
      output: { wavPath, sampleRate, audioDurationMs, chunks: parts.length, rtf: synthMs / audioDurationMs, words: input.text.trim().split(/\s+/).filter(Boolean).length, audio: audioStats(all) },
      meta: {
        backend: rneBackend(this.model),
        firstAudioMs,
        params: {
          voice, language: 'en', speed: input.speed ?? 1, textChars: input.text.length,
          maxChunkDuration: input.maxChunkDuration ?? 'library default (20 s)',
          methods,
          sampling: { seed, steps: 'library default (6 main + 2 polish)', remaskRatio: 'library default (0.25)' },
          postprocess: 'library default (enabled)', api: 'createReverbTextToSpeech().synthesize', ...this.loadFacts,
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
