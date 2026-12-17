import { fileModelPath } from 'react-native-sherpa-onnx';
import { createStreamingSTT, type StreamingSttEngine, type StreamingSttInitOptions } from 'react-native-sherpa-onnx/stt';
import type { BackendInfo, BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { readWavFile } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { availableProviders, backendFromProbe, modelDir, probeEpAssignment, providerSupport, resolveProvider, SHERPA_THREADS, SHERPA_TOOL, SHERPA_VERSION, sherpaBackend, type SherpaProvider, type SttInput } from './common';

export type SttLiveInput = SttInput & { chunkMs?: number };

export interface SttLiveOutput {
  text: string;
  audioDurationMs: number;
  /** Wall time from the first chunk to the final result divided by audio length. */
  rtf: number;
  /** One entry per chunk whose partial text changed: ms since start, chunk index, text, processAudioChunk round trip. */
  partials: Array<{ atMs: number; chunkIndex: number; text: string; callMs: number }>;
  /** Time from the first chunk to the first non-empty partial. */
  firstPartialMs: number | null;
  /** Wall time from the end of the real-time feed (last chunk returned) to the final result. */
  tailLatencyMs: number;
  /** How late the last chunk was handed over vs real time (0 = the recognizer kept up). */
  feedLagMs: number;
  chunks: number;
  chunkMs: number;
  maxChunkCallMs: number;
}

/** Trailing silence fed before inputFinished(), as in the sherpa-onnx streaming examples (tail_paddings 0.66 s). */
const TAIL_PADDING_SEC = 0.66;
const SAMPLE_RATE = 16000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

/**
 * B6 live mode: sherpa-onnx online recognizer (`createStreamingSTT`, streaming Zipformer transducer; Whisper is
 * offline-only in sherpa-onnx). The WAV is decoded to float32 before the timer; chunks of chunkMs are passed to
 * `SttStream.processAudioChunk` (accept + decode while ready + result in one call) at real-time pace: chunk i is sent at
 * t0 + i * chunkMs, or immediately after the previous call if the recognizer is behind. Endpoint detection is off (one
 * utterance) and the package's per-chunk input normalisation is off (the WAV is already in [-1, 1], see the doc).
 */
export class SherpaSttLiveAdapter implements BenchAdapter<SttLiveInput, SttLiveOutput> {
  id = `${SHERPA_TOOL}/stt-live`;
  tool = SHERPA_TOOL;
  toolVersion = SHERPA_VERSION;
  family = 'stt-live' as const;
  variant = 'onnx' as const;
  defaultModelId = 'zipformer-streaming-en-2023-06-21-sherpa-int8';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022-live',
    input: { smoke: true, chunkMs: 100 } as SttLiveInput,
    sanity: (out: unknown) => {
      const o = out as SttLiveOutput;
      const text = o?.text ?? '';
      const partials = o?.partials?.length ?? 0;
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD) && partials > 0, note: `${partials} partials; ${text.slice(0, 100)}` };
    },
  };

  private engine: StreamingSttEngine | null = null;
  private provider: SherpaProvider = 'cpu';
  private backend: BackendInfo | null = null;
  private initOptions: Record<string, unknown> = {};
  private probe: (() => Promise<void>) | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.provider = resolveProvider(opts);
    const options: StreamingSttInitOptions = {
      modelPath: fileModelPath(modelDir(model, 'encoder')),
      modelType: 'transducer',
      enableEndpoint: false,
      decodingMethod: 'greedy_search',
      numThreads: SHERPA_THREADS,
      provider: this.provider,
      enableInputNormalization: false,
    };
    this.engine = await createStreamingSTT(options);
    this.initOptions = { ...options, modelPath: { type: 'file', path: `<models>/${model.id}` } };
    this.backend = sherpaBackend(this.provider, await availableProviders(), await providerSupport(this.provider));
    const base = this.backend;
    this.probe = opts.backendProbe === false ? null : async () => {
      try {
        const a = await probeEpAssignment(this.provider, this.family, async (providerString) => {
          const e = await createStreamingSTT({ ...options, provider: providerString });
          try {
            const wav = await readWavFile(await smokeAssetPath('wav'));
            const st = await e.createStream();
            await st.acceptWaveform(Array.from(wav.samples), SAMPLE_RATE);
            await st.acceptWaveform(new Array(Math.round(TAIL_PADDING_SEC * SAMPLE_RATE)).fill(0), SAMPLE_RATE);
            await st.inputFinished();
            while (await st.isReady()) await st.decode();
            await st.getResult();
            await st.release();
          } finally {
            await e.destroy();
          }
        });
        this.backend = backendFromProbe(base, a);
      } catch (e) {
        this.backend = backendFromProbe(base, null, String((e as Error)?.message ?? e));
      }
    };
  }

  decodeInput(input: PlanInput): SttLiveInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttLiveInput>) ?? {}) };
  }

  async run(input: SttLiveInput, opts: RunOpts): Promise<RunOutput<SttLiveOutput>> {
    if (!this.engine || !this.backend) throw new Error('react-native-sherpa-onnx/stt-live: run before load');
    const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
    const wav = await readWavFile(path);
    if (wav.sampleRate !== SAMPLE_RATE) throw new Error(`stt-live: expected 16 kHz WAV, got ${wav.sampleRate} Hz`);
    const chunkMs = input.chunkMs ?? 100;
    const per = Math.round((SAMPLE_RATE * chunkMs) / 1000);
    const chunks: number[][] = [];
    for (let off = 0; off < wav.samples.length; off += per) chunks.push(Array.from(wav.samples.subarray(off, off + per)));
    const stream = await this.engine.createStream();
    const partials: SttLiveOutput['partials'] = [];
    let firstPartialMs: number | null = null;
    let last = '';
    let maxChunkCallMs = 0;
    const t0 = performance.now();
    try {
      for (let i = 0; i < chunks.length; i++) {
        await sleep(t0 + i * chunkMs - performance.now());
        const c0 = performance.now();
        const { result } = await stream.processAudioChunk(chunks[i], SAMPLE_RATE);
        const atMs = performance.now() - t0;
        maxChunkCallMs = Math.max(maxChunkCallMs, atMs - (c0 - t0));
        const text = result.text.trim();
        if (text !== last) {
          last = text;
          if (text && firstPartialMs == null) firstPartialMs = atMs;
          partials.push({ atMs, chunkIndex: i, text, callMs: atMs - (c0 - t0) });
          opts.onPartial?.(text);
        }
      }
      // The real-time feed ends at t0 + duration; if the recognizer was behind, the feed ends when the last call returns.
      await sleep(t0 + wav.durationMs - performance.now());
      const feedEnd = performance.now() - t0;
      const feedLagMs = Math.max(0, feedEnd - wav.durationMs);
      await stream.acceptWaveform(new Array(Math.round(TAIL_PADDING_SEC * SAMPLE_RATE)).fill(0), SAMPLE_RATE);
      await stream.inputFinished();
      while (await stream.isReady()) await stream.decode();
      const final = (await stream.getResult()).text.trim();
      const totalMs = performance.now() - t0;
      return {
        output: {
          text: final,
          audioDurationMs: wav.durationMs,
          rtf: totalMs / wav.durationMs,
          partials,
          firstPartialMs,
          tailLatencyMs: totalMs - feedEnd,
          feedLagMs,
          chunks: chunks.length,
          chunkMs,
          maxChunkCallMs,
        },
        meta: {
          backend: this.backend,
          engineMs: null,
          ttftMs: firstPartialMs,
          params: {
            ...this.initOptions,
            chunkMs,
            pacing: 'real time (chunk i at t0 + i*chunkMs, awaited)',
            api: 'createStreamingSTT + SttStream.processAudioChunk per chunk; acceptWaveform(tail padding) + inputFinished + decode while isReady + getResult',
            tailPaddingSec: TAIL_PADDING_SEC,
            audioDurationMs: wav.durationMs,
          },
        },
      };
    } finally {
      await stream.release();
    }
  }

  /** Untimed: one profiled pass on a second engine for the EP evidence (common.ts probeEpAssignment), once per load. */
  async beforeRun(): Promise<void> {
    const p = this.probe;
    this.probe = null;
    if (p) await p();
  }

  async unload(): Promise<void> {
    await this.engine?.destroy();
    this.engine = null;
  }
}
