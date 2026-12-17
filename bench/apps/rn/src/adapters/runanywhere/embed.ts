import { RunAnywhere } from '@runanywhere/core';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { CATEGORY, FRAMEWORK, loadRegisteredModel, modelFiles, RA_TOOL, RA_VERSION, raBackend } from './common';
import { registryId } from './llm';
import { vectorsForResult, type VectorsOutput } from '../shared';

export interface EmbedInput {
  texts: string[];
  ids?: string[];
}

export interface EmbedOutput extends VectorsOutput {
  dim: number;
  count: number;
  /** One `embed` call per input; the per-text time is the call time divided by the number of texts. */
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
 * RunAnywhere text embeddings (2026-12-14): `RunAnywhere.embeddings.embed(texts)` on the loaded embedding model. The
 * model is the one the SDK docs register for embeddings and RAG: all-MiniLM-L6-v2 as ONNX (`model.onnx` + `vocab.txt`,
 * a multi-file registration with category embedding, framework ONNX), run by the SDK's ONNX embeddings backend with
 * its own tokenizer. Options are the SDK defaults (mean pooling, L2-normalised vectors). One call per plan input (a
 * batch of texts), which is the API's own batching.
 */
export class RunAnywhereEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${RA_TOOL}/embed`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'embed' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'all-minilm-l6-v2-onnx-xenova';
  smokeInput = {
    id: 'smoke-embed-pair',
    input: { texts: ['A cat is sleeping on the warm windowsill.', 'A kitten naps in the sunshine by the window.'] },
    sanity: (out: unknown) => {
      const o = out as EmbedOutput;
      return { pass: o?.dim === 384 && (o?.cosine01 ?? 0) > 0.5, note: `dim ${o?.dim}, cos ${o?.cosine01?.toFixed(3)}` };
    },
  };

  private modelId: string | null = null;
  private facts: Record<string, unknown> = {};

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const id = registryId(model);
    this.facts = await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.embedding, framework: FRAMEWORK.onnx, files: modelFiles(model) }, model);
    this.modelId = id;
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    const t0 = performance.now();
    const result = await RunAnywhere.embeddings.embed(input.texts);
    const ms = performance.now() - t0;
    if (result.length !== input.texts.length) throw new Error(`${this.id}: ${result.length} vectors for ${input.texts.length} texts`);
    const vectors = [...result].sort((a, b) => a.index - b.index).map((e) => e.vector);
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
        backend: raBackend('ONNX embeddings backend'),
        params: { batch: input.texts.length, apiBatching: true, api: 'RunAnywhere.embeddings.embed(texts)', embedOptions: 'SDK defaults (pooling mean, normalize true)', perTextMsBasis: 'embed call time / texts', ...this.facts },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.modelId) await RunAnywhere.models.unload(this.modelId);
    this.modelId = null;
  }
}
