import { mediapipe, type EmbedRole, type EmbedTask, type MpDelegate } from 'bench-mediapipe-bridge';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { vectorsForResult, type VectorsOutput } from '../shared';
import { MP_TOOL, MP_VERSION, TIMING_SOURCES, modelPath, mpBackend, nativeInfo, requestedDelegate } from './common';

export interface EmbedInput {
  texts: string[];
  /** Item ids of the texts (payload.ids; a single-text input uses the input id), copied to output.ids. */
  ids?: string[];
}

export interface EmbedOutput extends VectorsOutput {
  dim: number;
  count: number;
  /** Cosine of texts 0 and 1 (paraphrases in the smoke input). */
  cosine01: number | null;
  /** Cosine of texts 0 and 2 (unrelated in the smoke input). */
  cosine02: number | null;
  head: number[];
  /** L2 norm of the first vector as the task returned it (l2Normalize is left off, MediaPipe's default). */
  norm0: number | null;
  vectors?: number[][];
}

function dot(a: number[], b: number[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
}

function cosine(a: number[], b: number[]): number {
  return dot(a, b) / (Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b)) || 1);
}

const TASKS: EmbedTask[] = ['none', 'semantic-similarity', 'retrieval-query', 'retrieval-document'];

/**
 * MediaPipe TextEmbedder (tasks-text / MediaPipeTasksText 1.2.2) through bench-mediapipe-bridge, with the EmbeddingGemma
 * 300M `.task` bundle from the MediaPipe model storage: the same file (sha256 913b7a1e…) that expo-ai-kit 0.18.2 pins for
 * its Android embeddings, so this row pairs with `expo-ai-kit/embed` on Android. Same call pattern as expo-ai-kit's
 * backend: default options (CPU, no extra L2 normalisation), one `embed(text, TextFormatContext)` per text in order (the
 * task has no batch call), SEMANTIC_SIMILARITY + QUERY role ("task: sentence similarity | query: <text>") for every
 * text, as the other embed adapters use their sentence-similarity prompt for claims and documents alike. A plan step may
 * override it with `embedTask` / `embedRole`. engineMs = sum of the native embed calls of the batch.
 */
export class MpEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${MP_TOOL}/embed`;
  tool = MP_TOOL;
  toolVersion = MP_VERSION;
  family = 'embed' as const;
  variant = 'native' as const;
  defaultModelId = 'embeddinggemma-300m-mediapipe-int4int8';
  smokeInput = {
    id: 'smoke-embed-pair',
    input: {
      texts: [
        'A cat is sleeping on the warm windowsill.',
        'A kitten naps in the sunshine by the window.',
        'The stock market fell sharply after the interest rate announcement.',
      ],
    },
    sanity: (out: unknown) => {
      const o = out as EmbedOutput;
      const pass = (o?.dim ?? 0) > 0 && o?.cosine01 != null && o?.cosine02 != null && o.cosine01 > o.cosine02;
      return { pass, note: `dim ${o?.dim}, cos(para) ${o?.cosine01?.toFixed(3)} > cos(unrelated) ${o?.cosine02?.toFixed(3)}` };
    },
  };

  private handle: number | null = null;
  private delegate: MpDelegate = 'cpu';
  private task: EmbedTask = 'semantic-similarity';
  private role: EmbedRole = 'query';
  private loadMs: number | null = null;
  private jsLoadMs: number | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.delegate = requestedDelegate(opts);
    const task = (opts.embedTask as EmbedTask | undefined) ?? 'semantic-similarity';
    if (!TASKS.includes(task)) throw new Error(`${this.id}: unknown embedTask "${task}" (${TASKS.join(' | ')})`);
    const role = (opts.embedRole as EmbedRole | undefined) ?? (task === 'retrieval-document' ? 'document' : 'query');
    if (role !== 'query' && role !== 'document') throw new Error(`${this.id}: unknown embedRole "${role}" (query | document)`);
    this.task = task;
    this.role = role;
    const t0 = performance.now();
    const r = await mediapipe().createTextEmbedder(modelPath(model), this.delegate, false);
    this.handle = r.handle;
    this.loadMs = r.loadMs;
    this.jsLoadMs = performance.now() - t0;
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (this.handle == null) throw new Error(`${this.id}: run before load`);
    const r = await mediapipe().embedTexts(this.handle, input.texts, this.task, this.role);
    const e = r.vectors;
    if (e.length !== input.texts.length) throw new Error(`${this.id}: ${e.length} vectors for ${input.texts.length} texts`);
    // C5 a: full vectors in measure mode (vectors/<runId>.f32 + ids + dim); smoke keeps head only.
    const vec = await vectorsForResult(e, input.ids, opts);
    return {
      output: {
        dim: r.dim,
        count: e.length,
        cosine01: e.length >= 2 ? cosine(e[0], e[1]) : null,
        cosine02: e.length >= 3 ? cosine(e[0], e[2]) : null,
        head: e[0]?.slice(0, 8) ?? [],
        norm0: e[0] ? Math.sqrt(dot(e[0], e[0])) : null,
        ...vec,
      },
      meta: {
        backend: mpBackend(this.delegate, 'TextEmbedder, EmbeddingGemma 300M int4/int8 .task (LiteRT)'),
        engineMs: r.inferenceMs,
        loadMs: this.loadMs,
        clock: 'monotonic-native',
        params: {
          api: 'TextEmbedder.createFromOptions(baseOptions) + embed(text, TextFormatContext) per text',
          batch: input.texts.length,
          apiBatching: false,
          task: this.task,
          role: this.role,
          l2Normalize: false,
          nativePerTextMs: r.perTextMs,
          nativePostMs: r.postMs,
          jsLoadMs: this.jsLoadMs,
          timingSources: { ...TIMING_SOURCES, engineMs: 'native monotonic clock, sum over the TextEmbedder.embed calls of the batch (one per text)' },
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
