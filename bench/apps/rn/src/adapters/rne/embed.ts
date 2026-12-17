import { createTextEmbedder, type TextEmbedder } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { RNE_VERSION, rneBackend } from './common';
import { vectorsForResult, type VectorsOutput } from '../shared';

export interface EmbedInput {
  texts: string[];
  /** Item ids of the texts (payload.ids; a single-text input uses the input id), copied to output.ids. */
  ids?: string[];
}

export interface EmbedOutput extends VectorsOutput {
  dim: number;
  count: number;
  /** Per-text wall time in ms, in input order. */
  perTextMs: number[];
  /** Cosine similarity of the first two texts, when there are at least two. */
  cosine01: number | null;
  /** First 8 values of the first vector, for eyeballing; full vectors are too large for the JSON. */
  head: number[];
  /** Full vectors are written only when `keepVectors` is requested (retrieval tasks export them). */
  vectors?: number[][];
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/**
 * A9: react-native-executorch text embeddings via `createTextEmbedder`. The API embeds one text per
 * call, so "batch 32" is 32 sequential calls; that is what the package offers and is recorded as such.
 */
export class RneEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = 'react-native-executorch/embed';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'embed' as const;
  variant = 'main' as const;
  defaultModelId = 'all-minilm-l6-v2-rne-xnnpack-int8';
  smokeInput = {
    id: 'smoke-embed-pair',
    input: { texts: ['A cat is sleeping on the warm windowsill.', 'A kitten naps in the sunshine by the window.'] },
    sanity: (out: unknown) => {
      const o = out as EmbedOutput;
      return { pass: o?.dim === 384 && (o?.cosine01 ?? 0) > 0.5, note: `dim ${o?.dim}, cos ${o?.cosine01?.toFixed(3)}` };
    },
  };

  private embedder: TextEmbedder | null = null;
  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const modelPath = model.path('model');
    const tokenizerPath = model.path('tokenizer');
    if (!modelPath || !tokenizerPath) throw new Error(`manifest entry ${model.id} needs files with roles model, tokenizer`);
    this.embedder = await createTextEmbedder({ modelPath, tokenizerPath });
    this.model = model;
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.embedder || !this.model) throw new Error('rne/embed: run before load');
    const vectors: Float32Array[] = [];
    const perTextMs: number[] = [];
    for (const text of input.texts) {
      const t0 = performance.now();
      const v = await this.embedder.embed(text);
      perTextMs.push(performance.now() - t0);
      vectors.push(v);
      opts.onPartial?.(v.length);
    }
    // C5 a: full vectors in measure mode (vectors/<runId>.f32 + ids + dim); smoke keeps head only.
    const vec = await vectorsForResult(vectors.map((v) => Array.from(v)), input.ids, opts);
    return {
      output: {
        dim: vectors[0]?.length ?? 0,
        count: vectors.length,
        perTextMs,
        cosine01: vectors.length >= 2 ? cosine(vectors[0], vectors[1]) : null,
        head: Array.from(vectors[0]?.subarray(0, 8) ?? []),
        ...vec,
      },
      meta: {
        backend: rneBackend(this.model),
        params: { batch: input.texts.length, apiBatching: false },
      },
    };
  }

  async unload(): Promise<void> {
    this.embedder?.dispose();
    this.embedder = null;
    this.model = null;
  }
}
