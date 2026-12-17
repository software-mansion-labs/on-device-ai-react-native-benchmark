import { cosineSimilarity, createEmbedder, EmbeddingTask, type EmbedderConfig, type EmbedderInstance } from 'react-native-litert-lm';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { bundleFacts, LITERT_TOOL, LITERT_VERSION, litertBackend, resolveBackend } from './common';
import type { BackendInfo } from '@bench/harness-ts';
import { vectorsForResult, type VectorsOutput } from '../shared';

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
  vectors?: number[][];
}

/** Longest input the encoder is prepared for (picks the smallest compiled signature >= this; EmbeddingGemma 2: 128-8192). */
const MAX_INPUT_LENGTH = 256;

/**
 * B10: `createEmbedder()` (LiteRT-LM EmbeddingEngine, 0.17+) + `loadModel(localPath, { backend, maxInputLength })`, then
 * one `embedBatch(texts)` call per run (vectors are Float32Array views of native memory). Text is wrapped in the
 * package's `EmbeddingTask.sentenceSimilarity` prompt (EmbeddingGemma 2 is trained with task prompts; README "Prompts
 * matter"), `normalize: true`, full 768 dimensions (no Matryoshka truncation). Same three sentences and sanity as the other
 * embed adapters.
 */
export class LitertEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${LITERT_TOOL}/embed`;
  tool = LITERT_TOOL;
  toolVersion = LITERT_VERSION;
  family = 'embed' as const;
  variant = 'main' as const;
  defaultModelId = 'embeddinggemma-2-text-270m-litertlm';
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

  private embedder: EmbedderInstance | null = null;
  private backend: BackendInfo | null = null;
  private config: EmbedderConfig = {};
  private facts: Record<string, unknown> = {};

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const path = model.path('model') ?? model.primaryPath;
    const requested = resolveBackend(opts);
    const facts = await bundleFacts(path);
    this.config = { maxInputLength: MAX_INPUT_LENGTH, ...(requested !== 'auto' ? { backend: requested } : {}) };
    const e = createEmbedder();
    try {
      await e.loadModel(path, this.config);
    } catch (err) {
      await e.unload().catch(() => {});
      try { e.close(); } catch { /* closed */ }
      throw err;
    }
    this.embedder = e;
    const effective = requested !== 'auto' ? requested : facts.rec && facts.rec.compatible && facts.rec.backend !== 'cpu' ? facts.rec.backend : undefined;
    this.backend = litertBackend(requested, effective, facts, null);
    const info = e.getModelInfo();
    this.facts = { modelInfo: info ? { type: info.type, backends: info.backends, embedding: info.embedding, minRuntimeVersion: info.minRuntimeVersion } : null, device: facts.device, recommendBackend: facts.rec };
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.embedder || !this.backend) throw new Error(`${this.id}: run before load`);
    const vecs = await this.embedder.embedBatch(input.texts.map((t) => EmbeddingTask.sentenceSimilarity(t)), { normalize: true });
    const arr = vecs.map((v) => Array.from(v));
    // C5 a: full vectors in measure mode (vectors/<runId>.f32 + ids + dim); smoke keeps head only.
    const vec = await vectorsForResult(arr, input.ids, opts);
    return {
      output: {
        dim: arr[0]?.length ?? 0,
        count: arr.length,
        cosine01: vecs.length >= 2 ? cosineSimilarity(vecs[0], vecs[1]) : null,
        cosine02: vecs.length >= 3 ? cosineSimilarity(vecs[0], vecs[2]) : null,
        head: arr[0]?.slice(0, 8) ?? [],
        ...vec,
      },
      meta: {
        backend: this.backend,
        params: {
          api: 'createEmbedder().loadModel(path, config) + embedBatch(texts, { normalize: true })',
          batch: input.texts.length,
          apiBatching: true,
          taskPrompt: 'EmbeddingTask.sentenceSimilarity',
          config: this.config,
          ...this.facts,
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (!this.embedder) return;
    try {
      await this.embedder.unload();
    } finally {
      this.embedder.close();
      this.embedder = null;
    }
  }
}
