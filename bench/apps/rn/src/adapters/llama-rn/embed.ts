import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { contextParamsForResult, LLAMA_RN_TOOL, LLAMA_RN_VERSION, loadLlama, releaseLlama, type LoadedLlama } from './common';
import { vectorsForResult, type VectorsOutput } from '../shared';

export interface EmbedInput {
  texts: string[];
  /** Item ids of the texts (payload.ids; a single-text input uses the input id), copied to output.ids. */
  ids?: string[];
}

export interface EmbedOutput extends VectorsOutput {
  dim: number;
  count: number;
  perTextMs: number[];
  cosine01: number | null;
  head: number[];
  vectors?: number[][];
}

function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/**
 * B3: llama.rn text embeddings: `initLlama({ embedding: true, pooling_type: 'mean' })` + `context.embedding(text)`.
 * all-MiniLM-L6-v2 is a mean-pooled BERT; the GGUF carries the pooling type too, `mean` is passed to say it
 * explicitly. One text per call (the API has no batch call), as the RNE adapter. Same pair and sanity as RNE.
 */
export class LlamaRnEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${LLAMA_RN_TOOL}/embed`;
  tool = LLAMA_RN_TOOL;
  toolVersion = LLAMA_RN_VERSION;
  family = 'embed' as const;
  variant = 'main' as const;
  defaultModelId = 'all-minilm-l6-v2-gguf-f16';
  smokeInput = {
    id: 'smoke-embed-pair',
    input: { texts: ['A cat is sleeping on the warm windowsill.', 'A kitten naps in the sunshine by the window.'] },
    sanity: (out: unknown) => {
      const o = out as EmbedOutput;
      return { pass: o?.dim === 384 && (o?.cosine01 ?? 0) > 0.5, note: `dim ${o?.dim}, cos ${o?.cosine01?.toFixed(3)}` };
    },
  };

  private loaded: LoadedLlama | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadLlama(model, opts, { embedding: true, pooling_type: 'mean', n_ctx: 512, n_batch: 512, n_ubatch: 512 });
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.loaded) throw new Error('llama.rn/embed: run before load');
    const vectors: number[][] = [];
    const perTextMs: number[] = [];
    for (const text of input.texts) {
      const t0 = performance.now();
      const { embedding } = await this.loaded.ctx.embedding(text);
      perTextMs.push(performance.now() - t0);
      vectors.push(embedding);
      opts.onPartial?.(embedding.length);
    }
    // C5 a: full vectors in measure mode (vectors/<runId>.f32 + ids + dim); smoke keeps head only.
    const vec = await vectorsForResult(vectors, input.ids, opts);
    return {
      output: {
        dim: vectors[0]?.length ?? 0,
        count: vectors.length,
        perTextMs,
        cosine01: vectors.length >= 2 ? cosine(vectors[0], vectors[1]) : null,
        head: (vectors[0] ?? []).slice(0, 8),
        ...vec,
      },
      meta: {
        backend: this.loaded.backend,
        params: { batch: input.texts.length, apiBatching: false, ...contextParamsForResult(this.loaded), api: 'LlamaContext.embedding(text)' },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlama(this.loaded);
    this.loaded = null;
  }
}
