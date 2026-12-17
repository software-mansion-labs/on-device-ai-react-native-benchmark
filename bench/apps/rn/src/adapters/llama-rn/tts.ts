import ReactNativeBlobUtil from 'react-native-blob-util';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { getBenchRoot } from '@bench/harness-ts/rn';
import { writeWavFile } from '../../audio/wav';
import { contextParamsForResult, LLAMA_RN_TOOL, LLAMA_RN_VERSION, loadLlama, releaseLlama, type LoadedLlama } from './common';

export interface TtsInput {
  text: string;
  /** Sampling seed (default 42): the example app samples with temperature 0.7, so a fixed seed keeps runs repeatable. */
  seed?: number;
}

export interface TtsOutput {
  /** Absolute path of the PCM16 WAV written next to the results. */
  wavPath: string;
  sampleRate: number;
  audioDurationMs: number;
  /** Synthesis wall time (prompt formatting + completion + codec decode) divided by audio length. */
  rtf: number;
  audioTokens: number;
  /** True when the completion stopped at n_predict or the context limit instead of the model's end token. */
  truncated: boolean;
}

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';
/** Sampling of the llama.rn example app for OuteTTS 0.x (example/src/screens/TTSScreen.tsx, v0.13.0-rc.9). */
const OUTETTS_SAMPLING = { temperature: 0.7, top_p: 0.9, top_k: 4 } as const;
const N_PREDICT = 4096;
/** llama.rn 0.13.0-rc.9 documents a different call shape and sampling than rc.12 (see load / run). */
const RC9_FLOW = /-rc\.9$/.test(LLAMA_RN_VERSION);
const STOP = ['<|im_end|>', '<|SPEECH_GENERATION_END|>'];

/**
 * llama.rn text-to-speech (2026-12-14), the flow of the README and the example app's TTS screen: `initLlama(backbone)`
 * with `n_ctx: 4096`, `initVocoder({ path: codec, n_batch: 4096 })`, then per text `clearCache(false)`,
 * `getFormattedAudioCompletion({ prompt })` (family default voice), `completion()` with the returned prompt / grammar
 * and the example's OuteTTS sampling, and `decodeAudioTokens(result.audio_tokens)`. The README marks the feature
 * experimental. One batch call per text: no first-audio time. The WAV is written after the synthesis timer.
 */
export class LlamaRnTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = `${LLAMA_RN_TOOL}/tts`;
  tool = LLAMA_RN_TOOL;
  toolVersion = LLAMA_RN_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  defaultModelId = 'outetts-0.3-500m-gguf-q4_k_m';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE } as TtsInput,
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && (o?.sampleRate ?? 0) > 0, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, ${o?.sampleRate} Hz, ${o?.audioTokens} audio tokens, ${o?.wavPath}` };
    },
  };

  private loaded: LoadedLlama | null = null;
  private facts: Record<string, unknown> = {};
  private sampleRate = 0;
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const vocoderPath = model.path('vocoder');
    if (!vocoderPath) throw new Error(`manifest entry ${model.id} needs a file with role vocoder (codec .gguf)`);
    this.loaded = await loadLlama(model, opts, { n_ctx: 4096 }); // example app: n_ctx 4096 for TTS
    const ctx = this.loaded.ctx;
    const t0 = performance.now();
    // rc.9 README / example: initVocoder({ path, n_batch: 4096 }); from rc.12 the README passes the path only.
    const ok = await ctx.initVocoder(RC9_FLOW ? { path: vocoderPath, n_batch: 4096 } : { path: vocoderPath });
    const vocoderLoadMs = performance.now() - t0;
    if (ok === false) throw new Error(`${this.id}: initVocoder returned false`);
    const caps = await ctx.getTTSCapabilities();
    if (caps.requiresPhonemes) throw new Error(`${this.id}: model family ${caps.family} needs a phonemizer, which this adapter does not supply`);
    this.sampleRate = await ctx.getAudioSampleRate();
    this.facts = { capabilities: caps, flow: RC9_FLOW ? 'rc.9 (prompt / grammar / embedding + example sampling)' : 'rc.12 (completionParams of the request, GGUF sampling)', vocoder: { n_batch: RC9_FLOW ? 4096 : 'library default', use_gpu: 'library default (follows n_gpu_layers)', loadMs: Math.round(vocoderLoadMs) } };
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id, seed: payload.seed };
  }

  async run(input: TtsInput, _opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (!this.loaded) throw new Error(`${this.id}: run before load`);
    const ctx = this.loaded.ctx;
    const seed = input.seed ?? 42;
    await ctx.clearCache(false);
    const t0 = performance.now();
    const formatted = await ctx.getFormattedAudioCompletion({ prompt: input.text });
    const tFormat = performance.now();
    // rc.12 returns the request's `completionParams` (prompt, grammar, token mask, minimum length) and applies the
    // backbone GGUF's recommended sampling to what the caller leaves out (README sample: completionParams + seed + n_predict).
    const completionParams = (formatted as unknown as { completionParams?: Record<string, unknown> }).completionParams;
    const request = !RC9_FLOW && completionParams
      ? { ...completionParams, seed, n_predict: N_PREDICT }
      : { prompt: formatted.prompt, grammar: formatted.grammar, embedding: formatted.embedding, n_predict: N_PREDICT, ...OUTETTS_SAMPLING, seed, stop: STOP };
    const result = await ctx.completion(request as never);
    const tCompletion = performance.now();
    const tokens = (result.audio_tokens ?? []) as number[];
    if (tokens.length === 0) throw new Error(`${this.id}: the completion returned no audio tokens (text: ${JSON.stringify(String(result.text ?? '').slice(0, 120))})`);
    const pcm = await ctx.decodeAudioTokens(tokens);
    const synthMs = performance.now() - t0;
    const samples = Float32Array.from(pcm);
    const audioDurationMs = (samples.length / this.sampleRate) * 1000;
    const wavPath = `${this.outDir}/${this.id.replace(/\//g, '_')}-${Date.now()}.wav`;
    await writeWavFile(wavPath, samples, this.sampleRate);
    const r = result as unknown as Record<string, unknown>;
    const timings = (r.timings ?? null) as { prompt_n?: number; prompt_ms?: number; predicted_n?: number; predicted_ms?: number } | null;
    const truncated = r.stopped_limit === true || r.truncated === true || r.context_full === true;
    return {
      output: { wavPath, sampleRate: this.sampleRate, audioDurationMs, rtf: synthMs / audioDurationMs, audioTokens: tokens.length, truncated },
      meta: {
        backend: this.loaded.backend,
        engineMs: timings && timings.prompt_ms != null && timings.predicted_ms != null ? timings.prompt_ms + timings.predicted_ms : null,
        tokens: { in: timings?.prompt_n ?? null, out: timings?.predicted_n ?? null, source: 'library' as const },
        params: {
          api: 'initLlama + initVocoder + getFormattedAudioCompletion + completion + decodeAudioTokens (batch)',
          sampling: RC9_FLOW ? { ...OUTETTS_SAMPLING, seed, n_predict: N_PREDICT, stop: STOP } : { seed, n_predict: N_PREDICT, rest: 'completionParams + the GGUF general.sampling.* defaults' },
          samplingSource: RC9_FLOW ? 'llama.rn example app TTSScreen (OuteTTS 0.x: temperature 0.7, top_p 0.9, top_k 4); seed fixed by the adapter' : 'llama.rn README sample (rc.12): completionParams + seed + n_predict',
          completionParamKeys: completionParams ? Object.keys(completionParams) : null,
          voice: 'family default (no speaker passed)',
          textChars: input.text.length,
          formatMs: Math.round(tFormat - t0),
          completionMs: Math.round(tCompletion - tFormat),
          decodeMs: Math.round(performance.now() - tCompletion),
          synthMs: Math.round(synthMs),
          stopped: { eos: r.stopped_eos ?? null, limit: r.stopped_limit ?? null, word: r.stopped_word ?? null, stoppingWord: r.stopping_word ?? null, truncated: r.truncated ?? null },
          ...this.facts,
          ...contextParamsForResult(this.loaded),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await this.loaded?.ctx.releaseVocoder().catch(() => {});
    await releaseLlama(this.loaded);
    this.loaded = null;
  }
}
