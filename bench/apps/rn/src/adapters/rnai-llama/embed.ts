import { embedMany } from 'ai';
import { llama } from '@react-native-ai/llama';
import type { ContextParams, LlamaContext } from 'llama.rn';
import type { BackendInfo, BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { listDevices, prepareWithLog, resolveMode, rnaiBackend, RNAI_LLAMA_THREADS, RNAI_LLAMA_TOOL, RNAI_LLAMA_VERSION, type RnaiMode } from './common';
import { vectorsForResult, type VectorsOutput } from '../shared';

export interface EmbedInput {
  texts: string[];
  /** Item ids of the texts (payload.ids; a single-text input uses the input id), copied to output.ids. */
  ids?: string[];
}

export interface EmbedOutput extends VectorsOutput {
  dim: number;
  count: number;
  /** One `embedMany` call per input; the per-text time is the call time divided by the number of texts. */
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

interface EmbeddingModel {
  prepare(): Promise<LlamaContext>;
  unload(): Promise<void>;
}

/**
 * @react-native-ai/llama text embeddings (2026-12-14): the provider's embedding model (`llama.textEmbeddingModel(path,
 * { contextParams })`, an AI SDK embedding model over llama.rn `initLlama({ embedding: true })` +
 * `context.embedding(text)`) driven by the AI SDK's `embedMany`. Same model file, pooling, context size, thread count
 * and compute modes as the llama.rn adapter (llama-rn/embed.ts); the differences are the provider's own defaults, kept
 * as they are: `n_parallel: 8` and `embd_normalize: -1` (vectors not normalised; the retrieval scorer normalises).
 * `embedMany` splits a batch into chunks of `maxEmbeddingsPerCall` (= n_parallel) and would run the chunks in
 * parallel; `maxParallelCalls: 1` keeps them sequential, since one llama.rn context embeds one text at a time.
 */
export class RnaiLlamaEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${RNAI_LLAMA_TOOL}/embed`;
  tool = RNAI_LLAMA_TOOL;
  toolVersion = RNAI_LLAMA_VERSION;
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

  private model: EmbeddingModel | null = null;
  private backend: BackendInfo | null = null;
  private facts: Record<string, unknown> = {};

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const mode: RnaiMode = resolveMode(opts);
    const filePath = model.path('model');
    if (!filePath) throw new Error(`manifest entry ${model.id} needs a file with role model (.gguf)`);
    const availableDevices = await listDevices();
    const contextParams: Partial<ContextParams> = {
      n_threads: RNAI_LLAMA_THREADS,
      use_mlock: false,
      pooling_type: 'mean',
      n_ctx: 512,
      n_batch: 512,
      n_ubatch: 512,
      ...(mode === 'cpu' ? { n_gpu_layers: 0, no_gpu_devices: true } : {}),
      ...((opts.contextParams as Partial<ContextParams> | undefined) ?? {}),
    };
    // 0.12.0 names the factory textEmbeddingModel; 0.13.0 renames it to embeddingModel and keeps the old name as an alias.
    const provider = llama as unknown as Record<string, ((path: string, options: unknown) => EmbeddingModel) | undefined>;
    const factoryName = provider.textEmbeddingModel ? 'textEmbeddingModel' : 'embeddingModel';
    const factory = provider[factoryName];
    if (!factory) throw new Error(`${this.id}: the provider has no embedding model factory`);
    const em = factory(filePath, { contextParams });
    const { ctx, lines } = await prepareWithLog(() => em.prepare());
    this.model = em;
    this.backend = rnaiBackend(mode, ctx, availableDevices, lines);
    this.facts = {
      mode,
      providerOptions: { contextParams },
      effectiveContextParams: (em as unknown as { options?: { contextParams?: unknown } }).options?.contextParams,
      factory: `llama.${factoryName}`,
      initLog: lines,
      availableDevices,
    };
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.model || !this.backend) throw new Error(`${this.id}: run before load`);
    const t0 = performance.now();
    const { embeddings } = await embedMany({ model: this.model as never, values: input.texts, maxParallelCalls: 1 });
    const ms = performance.now() - t0;
    const vectors = embeddings as number[][];
    const vec = await vectorsForResult(vectors, input.ids, opts);
    return {
      output: {
        dim: vectors[0]?.length ?? 0,
        count: vectors.length,
        perTextMs: vectors.map(() => ms / Math.max(1, vectors.length)),
        cosine01: vectors.length >= 2 ? cosine(vectors[0], vectors[1]) : null,
        head: (vectors[0] ?? []).slice(0, 8),
        ...vec,
      },
      meta: {
        backend: this.backend,
        params: { batch: input.texts.length, apiBatching: true, api: 'ai.embedMany({ model: llama.textEmbeddingModel(path, { contextParams }), values, maxParallelCalls: 1 })', perTextMsBasis: 'embedMany call time / texts', ...this.facts },
      },
    };
  }

  async unload(): Promise<void> {
    await this.model?.unload();
    this.model = null;
    this.backend = null;
  }
}
