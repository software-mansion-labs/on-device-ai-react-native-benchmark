import * as AiSdk from 'ai';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { llama } from '@react-native-ai/llama';
import type { ContextParams, LlamaContext } from 'llama.rn';
import type { BackendInfo, BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { getBenchRoot } from '@bench/harness-ts/rn';
import { parseWav } from '../../audio/wav';
import { listDevices, prepareWithLog, resolveMode, rnaiBackend, RNAI_LLAMA_THREADS, RNAI_LLAMA_TOOL, RNAI_LLAMA_VERSION, type RnaiMode } from './common';

export interface TtsInput {
  text: string;
}

export interface TtsOutput {
  /** Absolute path of the WAV the provider returned, written next to the results. */
  wavPath: string;
  sampleRate: number;
  audioDurationMs: number;
  /** `generateSpeech` wall time divided by audio length. */
  rtf: number;
  audioBytes: number;
}

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

interface SpeechModel {
  prepare(): Promise<LlamaContext>;
  unload(): Promise<void>;
}

type GenerateSpeech = (args: { model: unknown; text: string }) => Promise<{ audio: { uint8Array: Uint8Array; mediaType?: string; format?: string } }>;

function toBase64(bytes: Uint8Array): string {
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += table[(n >> 18) & 63] + table[(n >> 12) & 63] + (i + 1 < bytes.length ? table[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? table[n & 63] : '=');
  }
  return out;
}

/**
 * @react-native-ai/llama text-to-speech (2026-12-14), as the provider's speech docs show it:
 * `llama.speechModel(backbone, { vocoderPath })`, `model.prepare()`, then the AI SDK's `generateSpeech({ model, text })`
 * (`experimental_generateSpeech` in AI SDK 6). Everything else is the provider's: `n_ctx: 2048`, `temperature: 0.8`,
 * no top_k, no `n_predict`, no stop words, no voice or seed option. The adapter passes only the thread count and the
 * compute mode through `contextParams`, like the other adapters of this package. The bytes the provider returns are
 * written as they are when they are a RIFF/WAVE file; anything else is an error of the run.
 */
export class RnaiLlamaTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = `${RNAI_LLAMA_TOOL}/tts`;
  tool = RNAI_LLAMA_TOOL;
  toolVersion = RNAI_LLAMA_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  defaultModelId = 'outetts-0.3-500m-gguf-q4_k_m';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE } as TtsInput,
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000 && (o?.sampleRate ?? 0) > 0, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, ${o?.sampleRate} Hz, ${o?.wavPath}` };
    },
  };

  private model: SpeechModel | null = null;
  private backend: BackendInfo | null = null;
  private facts: Record<string, unknown> = {};
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const mode: RnaiMode = resolveMode(opts);
    const filePath = model.path('model');
    const vocoderPath = model.path('vocoder');
    if (!filePath || !vocoderPath) throw new Error(`manifest entry ${model.id} needs files with roles model and vocoder (.gguf)`);
    const availableDevices = await listDevices();
    const contextParams: Partial<ContextParams> = {
      n_threads: RNAI_LLAMA_THREADS,
      use_mlock: false,
      ...(mode === 'cpu' ? { n_gpu_layers: 0, no_gpu_devices: true } : {}),
      ...((opts.contextParams as Partial<ContextParams> | undefined) ?? {}),
    };
    const sm = (llama as unknown as { speechModel: (path: string, options: unknown) => SpeechModel }).speechModel(filePath, { vocoderPath, contextParams });
    const { ctx, lines } = await prepareWithLog(() => sm.prepare());
    this.model = sm;
    this.backend = rnaiBackend(mode, ctx, availableDevices, lines);
    this.facts = {
      mode,
      providerOptions: { vocoderPath: '(codec file)', contextParams },
      effectiveContextParams: (sm as unknown as { options?: { contextParams?: unknown } }).options?.contextParams,
      initLog: lines,
      availableDevices,
    };
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id };
  }

  async run(input: TtsInput, _opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (!this.model || !this.backend) throw new Error(`${this.id}: run before load`);
    const sdk = AiSdk as unknown as { generateSpeech?: GenerateSpeech; experimental_generateSpeech?: GenerateSpeech };
    const fnName = sdk.generateSpeech ? 'generateSpeech' : 'experimental_generateSpeech';
    const generateSpeech = sdk.generateSpeech ?? sdk.experimental_generateSpeech;
    if (!generateSpeech) throw new Error(`${this.id}: the installed AI SDK exports no generateSpeech`);
    const t0 = performance.now();
    const { audio } = await generateSpeech({ model: this.model, text: input.text });
    const synthMs = performance.now() - t0;
    const bytes = audio.uint8Array;
    const isWav = bytes.length > 44 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF';
    if (!isWav) {
      throw new Error(
        `${this.id}: the provider returned ${bytes.length} bytes that are not a RIFF/WAVE file (first bytes ${Array.from(bytes.slice(0, 8)).join(' ')}; mediaType ${audio.mediaType ?? 'none'})`,
      );
    }
    const wav = parseWav(bytes);
    const wavPath = `${this.outDir}/${this.id.replace(/\//g, '_')}-${Date.now()}.wav`;
    await ReactNativeBlobUtil.fs.writeFile(wavPath, toBase64(bytes), 'base64');
    return {
      output: { wavPath, sampleRate: wav.sampleRate, audioDurationMs: wav.durationMs, rtf: synthMs / wav.durationMs, audioBytes: bytes.length },
      meta: {
        backend: this.backend,
        engineMs: null,
        params: {
          api: `ai.${fnName}({ model: llama.speechModel(path, { vocoderPath, contextParams }), text })`,
          sampling: 'provider defaults (temperature 0.8; no top_k, seed, n_predict or stop option exposed)',
          voice: 'provider default (the voice option is ignored)',
          textChars: input.text.length,
          synthMs: Math.round(synthMs),
          mediaType: audio.mediaType ?? null,
          ...this.facts,
        },
      },
    };
  }

  async unload(): Promise<void> {
    await this.model?.unload();
    this.model = null;
    this.backend = null;
  }
}
