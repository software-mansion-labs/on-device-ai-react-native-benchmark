import { apple, AppleEmbeddings } from '@react-native-ai/apple';
import { embedMany } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { APPLE_TOOL, APPLE_VERSION, appleBackend } from './common';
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
type AppleEmbeddingModel = ReturnType<typeof apple.textEmbeddingModel>;

/**
 * B1: NLContextualEmbedding (mean-pooled token vectors, pooling done in the package's Swift code) via
 * `embedMany`. The provider declares maxEmbeddingsPerCall = Infinity, so all texts go in one native call
 * (sequential loop inside Swift); per-text timing is therefore not available.
 */
export class AppleEmbedAdapter implements BenchAdapter<EmbedInput, EmbedOutput> {
  id = `${APPLE_TOOL}/embed`;
  tool = APPLE_TOOL;
  toolVersion = APPLE_VERSION;
  family = 'embed' as const;
  variant = 'main' as const;
  platforms: Array<'ios' | 'android'> = ['ios'];
  defaultModelId = 'apple-nlcontextualembedding-system';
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

  private embedder: AppleEmbeddingModel | null = null;
  private model: ModelRef | null = null;
  private modelIdentifier: string | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const embedder = apple.textEmbeddingModel({ language: LANGUAGE });
    await embedder.prepare(); // requests the OS assets if missing
    const info = await AppleEmbeddings.getInfo(LANGUAGE);
    this.modelIdentifier = `${info.modelIdentifier} rev ${info.revision} dim ${info.dimension} maxSeq ${info.maximumSequenceLength} assets ${info.hasAvailableAssets}`;
    this.embedder = embedder;
    this.model = model;
  }

  decodeInput(input: PlanInput): EmbedInput {
    const payload = (input.payload ?? {}) as Partial<EmbedInput>;
    return { texts: payload.texts ?? (input.text ? [input.text] : [input.id]), ids: payload.ids ?? (payload.texts ? undefined : [input.id]) };
  }

  async run(input: EmbedInput, opts: RunOpts): Promise<RunOutput<EmbedOutput>> {
    if (!this.embedder || !this.model) throw new Error('apple/embed: run before load');
    const { embeddings } = await embedMany({ model: this.embedder, values: input.texts });
    // C5 a: full vectors in measure mode (vectors/<runId>.f32 + ids + dim); smoke keeps head only.
    const vec = await vectorsForResult(embeddings, input.ids, opts);
    return {
      output: {
        dim: embeddings[0]?.length ?? 0,
        count: embeddings.length,
        cosine01: embeddings.length >= 2 ? cosine(embeddings[0], embeddings[1]) : null,
        cosine02: embeddings.length >= 3 ? cosine(embeddings[0], embeddings[2]) : null,
        head: embeddings[0]?.slice(0, 8) ?? [],
        modelIdentifier: this.modelIdentifier,
        ...vec,
      },
      meta: {
        backend: appleBackend(`NaturalLanguage NLContextualEmbedding (${this.modelIdentifier ?? 'unknown'})`),
        params: { batch: input.texts.length, apiBatching: true, language: LANGUAGE, pooling: 'mean (package Swift code)' },
      },
    };
  }

  async unload(): Promise<void> {
    this.embedder = null;
    this.model = null;
  }
}
