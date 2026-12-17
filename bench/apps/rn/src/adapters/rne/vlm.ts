import { createLLMChatSession, models, type LLMChatSession, type LLMModel } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { readJpegFile, type ImageBuffer } from '../../image/jpeg';
import { smokeAssetPath } from '../../smokeAssets';
import { RNE_VERSION, llmModelPaths, rneBackend, rneFinishReason } from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

type LLMGenerationConfig = NonNullable<Parameters<LLMChatSession['sendMessage']>[2]>;

export interface VlmInput {
  /** Path of a JPEG image; omitted = the bundled smoke image. */
  image?: string;
  prompt: string;
  maxNewTokens?: number;
}

export interface VlmOutput {
  text: string;
  finishReason: string;
  /** Size of the decoded source image (before RNE's letterbox to 640x448). */
  imageW: number;
  imageH: number;
}

/** Greedy, thinking off: same generation settings as the text LLM adapter (plan section 3.1). */
const BASE_GEN: LLMGenerationConfig = { temperature: 0, topK: 1, enableThinking: false };
const DEFAULT_MAX_NEW_TOKENS = 64;

/**
 * Modalities and the image preprocessor (vision sentinel tokens `<|image>`/`<image|>`, target
 * shape [1,3,448,640], letterbox, linear) are not in the files: they come from RNE's registry entry
 * (`models.llm.GEMMA4_OMNI_E2B.XNNPACK_8DA4W`; the Vulkan and MLX variants share the same modalities and
 * preprocessor config object), only the paths are local.
 */
const GEMMA4_OMNI = models.llm.GEMMA4_OMNI_E2B.XNNPACK_8DA4W as LLMModel;

/**
 * A6: react-native-executorch vision-language model (Gemma 4 E2B multimodal) through the public
 * `createLLMChatSession` task API. The user message is `[{ kind: 'image', image: ImageBuffer }, prompt]`;
 * RNE resizes/normalizes the RGB buffer natively and splices the vision embeddings at the sentinel.
 * Each run() gets a fresh session (see RneLlmAdapter.beforeRun).
 */
export class RneVlmAdapter implements BenchAdapter<VlmInput, VlmOutput> {
  id = 'react-native-executorch/vlm';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'vlm' as const;
  variant = 'main' as const;
  defaultModelId = 'gemma-4-e2b-omni-rne-xnnpack-8da4w';
  smokeInput = {
    id: 'smoke-textvqa-09633b5033c39b07',
    input: { prompt: 'What sport is being played in this picture? Answer with one or two words.', maxNewTokens: 16 } as VlmInput,
    sanity: (out: unknown) => {
      const text = (out as VlmOutput)?.text ?? '';
      return { pass: /hockey|ice/i.test(text), note: text.slice(0, 80) };
    },
  };

  private session: LLMChatSession | null = null;
  private model: ModelRef | null = null;
  private used = false;
  /** JPEG decode results keyed by path; filled by decodeInput so the timed run() does not decode. */
  private images = new Map<string, ImageBuffer>();

  private createSession(model: ModelRef): Promise<LLMChatSession> {
    const config: LLMModel = {
      ...llmModelPaths(model),
      modalities: GEMMA4_OMNI.modalities,
      preprocessorConfig: GEMMA4_OMNI.preprocessorConfig,
    };
    return createLLMChatSession(config, { generationConfig: BASE_GEN });
  }

  private async image(path: string): Promise<{ buf: ImageBuffer; decodeMs: number | null }> {
    const hit = this.images.get(path);
    if (hit) return { buf: hit, decodeMs: null };
    const t0 = Date.now();
    const buf = await readJpegFile(path);
    this.images.set(path, buf);
    return { buf, decodeMs: Date.now() - t0 };
  }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.session = await this.createSession(model);
    this.model = model;
    this.used = false;
  }

  async beforeRun(): Promise<void> {
    if (!this.used || !this.model) return;
    this.session?.dispose();
    this.session = await this.createSession(this.model);
    this.used = false;
  }

  async decodeInput(input: PlanInput): Promise<VlmInput> {
    const payload = (input.payload ?? {}) as Partial<VlmInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    if (image) await this.image(image);
    return { image, prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: VlmInput, opts: RunOpts): Promise<RunOutput<VlmOutput>> {
    if (!this.session || !this.model) throw new Error('rne/vlm: run before load');
    this.used = true;
    const path = input.image ?? (await smokeAssetPath('image'));
    // Smoke inputs skip decodeInput, so the first smoke run decodes here; recorded as imageDecodeMs.
    const { buf, decodeMs } = await this.image(path);
    const genConfig: LLMGenerationConfig = { ...BASE_GEN, maxNewTokens: input.maxNewTokens ?? DEFAULT_MAX_NEW_TOKENS };
    const result = await this.session.sendMessage(
      [{ kind: 'image', image: buf }, input.prompt],
      (token) => opts.onPartial?.(token),
      genConfig,
    );
    const last = result.messages[result.messages.length - 1];
    const raw = typeof last?.content === 'string' ? last.content : JSON.stringify(last?.content ?? '');
    const stats = result.stats[0];
    const strip = stripThinkBlocks(raw);
    return {
      output: { text: strip.text, finishReason: rneFinishReason(result.finishReason, stats?.numTokens, genConfig.maxNewTokens), imageW: buf.width, imageH: buf.height },
      meta: {
        backend: rneBackend(this.model),
        engineMs: stats ? stats.prefill.durationMs + stats.durationMs : null,
        prefillMs: stats?.prefill.durationMs ?? null,
        decodeMs: stats?.durationMs ?? null,
        tokens: stats ? { in: stats.prefill.numTokens, out: stats.numTokens, source: 'library' } : undefined,
        params: {
          ...genConfig,
          freshSessionPerRun: true,
          imageDecode: 'jpeg-js (JS), RGB HWC',
          imageDecodeMsInRun: decodeMs,
          imageTargetShape: GEMMA4_OMNI.preprocessorConfig?.image?.targetShape,
          ...thinkingParams('off:api', strip, !!stats, 'RNE generationConfig enableThinking: false (chat template)'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.session?.dispose();
    this.session = null;
    this.model = null;
    this.images.clear();
  }
}
