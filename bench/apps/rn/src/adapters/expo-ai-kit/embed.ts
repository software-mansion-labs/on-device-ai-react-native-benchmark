import { Platform } from 'react-native';
import { embed, getEmbeddingModelStatus, prepareEmbeddingModel, type EmbeddingModelIdentity } from 'expo-ai-kit';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { AIKIT_TOOL, AIKIT_VERSION, perPlatform, systemBackend } from './common';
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
  modelIdentifier: string | null;
  vectors?: number[][];
}

function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

const LANGUAGE = 'en';
const TASK = 'semantic-similarity' as const;

/**
 * B7: `embed(texts, { task, language })`, one native call for the whole batch. iOS: NLContextualEmbedding (OS assets,
 * requested by `prepareEmbeddingModel`). Android: EmbeddingGemma 300M (MediaPipe TextEmbedder, CPU per the package's
 * pin comment); the 184 MB `.task` is downloaded ONLY by `prepareEmbeddingModel()` into the package's own directory from
 * a URL pinned in the package (no local-path API), so the manifest entry has `files: []` and load() may download.
 */
export class AikitEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${AIKIT_TOOL}/embed`;
  tool = AIKIT_TOOL;
  toolVersion = AIKIT_VERSION;
  family = 'embed' as const;
  variant = 'native' as const;
  defaultModelId = perPlatform('apple-nlcontextualembedding-system', 'embeddinggemma-300m-mediapipe-aikit');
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

  private model: ModelRef | null = null;
  private prepared = '';

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const before = await getEmbeddingModelStatus({ language: LANGUAGE });
    if (before.status !== 'downloaded') await prepareEmbeddingModel({ language: LANGUAGE });
    const after = await getEmbeddingModelStatus({ language: LANGUAGE });
    if (after.status !== 'downloaded') throw new Error(`embedding model status ${after.status} after prepareEmbeddingModel()`);
    this.prepared = `${before.status} -> ${after.status}, ${after.sizeBytes} B, ${after.model.id} rev ${after.model.revision}`;
    this.model = model;
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.model) throw new Error(`${this.id}: run before load`);
    const r = await embed(input.texts, { task: TASK, language: LANGUAGE });
    const e = r.embeddings;
    const id: EmbeddingModelIdentity = r.model;
    // C5 a: full vectors in measure mode (vectors/<runId>.f32 + ids + dim); smoke keeps head only.
    const vec = await vectorsForResult(e, input.ids, opts);
    return {
      output: {
        dim: r.dimensions,
        count: e.length,
        cosine01: e.length >= 2 ? cosine(e[0], e[1]) : null,
        cosine02: e.length >= 3 ? cosine(e[0], e[2]) : null,
        head: e[0]?.slice(0, 8) ?? [],
        modelIdentifier: `${id.id} rev ${id.revision}`,
        ...vec,
      },
      meta: {
        backend:
          Platform.OS === 'ios'
            ? systemBackend(`NaturalLanguage NLContextualEmbedding (${id.id})`)
            : { kind: 'cpu', threads: null, evidence: 'config', detail: `MediaPipe TextEmbedder (tasks-text 1.0.0), EmbeddingGemma 300M int4/int8 .task, ${id.id} rev ${id.revision}; CPU per the package pin, delegate not exposed` },
        params: { batch: input.texts.length, apiBatching: true, task: TASK, language: LANGUAGE, prepare: this.prepared },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}
