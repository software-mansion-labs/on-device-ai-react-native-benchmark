import * as Device from 'expo-device';
import { streamText } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { smokeAssetPath } from '../../smokeAssets';
import {
  AI_SDK_GREEDY, loadRnai, paramsForResult, releaseRnai, resolveMode, RNAI_LLAMA_TOOL, RNAI_LLAMA_VERSION, stripThink,
  timingMeta, timingsOf, type LoadedRnai,
} from './common';
import { ttftParams } from '../shared';

/**
 * Gemma 4 thinks when llama.rn's `enable_thinking` is true (the default in 0.13; the provider cannot pass false) and
 * writes its thoughts in a `<|channel>thought ... <channel|>` block that the provider streams as plain text (it only
 * recognises `<think>`). The answer is what follows the block; an unterminated block means no answer.
 */
export function stripGemmaThought(text: string): string {
  const open = text.indexOf('<|channel>');
  if (open < 0) return text.trim();
  const close = text.indexOf('<channel|>', open);
  return close < 0 ? text.slice(0, open).trim() : (text.slice(0, open) + text.slice(close + '<channel|>'.length)).trim();
}

export interface VlmInput {
  image?: string;
  prompt: string;
  maxNewTokens?: number;
}

export interface VlmOutput {
  /** Answer after Gemma 4's thought channel (`<|channel>thought ... <channel|>`) is removed. */
  text: string;
  /** Raw streamed text, thought channel included. */
  raw: string;
  reasoning: string;
  finishReason: string;
  support: { vision: boolean; audio: boolean };
}

/**
 * B9: vision through the AI SDK: `llama.languageModel(gguf, { projectorPath: mmproj, projectorUseGpu })`; `prepare()`
 * runs llama.rn `initLlama({ ctx_shift: false, n_ctx: 4096 })` + `initMultimodal({ path, use_gpu })`. The image goes as
 * an AI SDK `image` part with a `file://` URL (the provider's `supportedUrls` accept `file://` and `data:image/` when a
 * projector is set) and becomes a llama.rn `image_url` part. `projectorUseGpu` defaults to true in the provider; on the
 * iOS simulator that crashes the process (B3 blocker 2) and the provider prepares text model and mmproj in one call, so
 * the adapter cannot decide from the offload log as B3 did: it passes `false` when not on a real device or in cpu mode.
 * Same image, prompt and sanity as B3.
 */
export class RnaiLlamaVlmAdapter implements BenchAdapter<VlmInput, VlmOutput> {
  id = `${RNAI_LLAMA_TOOL}/vlm`;
  tool = RNAI_LLAMA_TOOL;
  toolVersion = RNAI_LLAMA_VERSION;
  family = 'vlm' as const;
  variant = 'main' as const;
  defaultModelId = 'gemma-4-e2b-it-qat-gguf-q4_0';
  smokeInput = {
    id: 'smoke-textvqa-09633b5033c39b07',
    // B9: 512 new tokens instead of B3's 16, because Gemma 4 thinks first (see stripGemmaThought).
    input: { prompt: 'What sport is being played in this picture? Answer with one or two words.', maxNewTokens: 512 } as VlmInput,
    sanity: (out: unknown) => {
      const text = (out as VlmOutput)?.text ?? '';
      return { pass: /hockey|ice/i.test(text), note: text.slice(0, 80) };
    },
  };

  private loaded: LoadedRnai | null = null;
  private support: VlmOutput['support'] = { vision: false, audio: false };
  private mmprojGpu = false;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const mmproj = model.path('mmproj');
    if (!mmproj) throw new Error(`manifest entry ${model.id} needs a file with role mmproj`);
    this.mmprojGpu = resolveMode(opts) === 'gpu' && Device.isDevice;
    this.loaded = await loadRnai(model, opts, { projectorPath: mmproj, projectorUseGpu: this.mmprojGpu });
    this.support = await this.loaded.ctx.getMultimodalSupport();
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): VlmInput {
    const payload = (input.payload ?? {}) as Partial<VlmInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    return { image, prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: VlmInput, opts: RunOpts): Promise<RunOutput<VlmOutput>> {
    if (!this.loaded) throw new Error('@react-native-ai/llama/vlm: run before load');
    const path = input.image ?? (await smokeAssetPath('image'));
    const params = { ...AI_SDK_GREEDY, maxOutputTokens: input.maxNewTokens ?? 64 };
    const result = streamText({
      model: this.loaded.model,
      messages: [{ role: 'user', content: [{ type: 'image', image: `file://${path}`, mediaType: 'image/jpeg' }, { type: 'text', text: input.prompt }] }],
      ...params,
    });
    let text = '';
    let reasoning = '';
    let finishReason = 'unknown';
    let providerMetadata: unknown = null;
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        text += part.text;
        opts.onPartial?.(part.text);
      } else if (part.type === 'reasoning-delta') {
        reasoning += part.text;
      } else if (part.type === 'error') {
        throw part.error instanceof Error ? part.error : new Error(String(part.error));
      } else if (part.type === 'finish-step') {
        providerMetadata = part.providerMetadata;
      } else if (part.type === 'finish') {
        finishReason = String(part.finishReason);
      }
    }
    const t = timingsOf(providerMetadata);
    return {
      output: { text: stripGemmaThought(stripThink(text)), raw: text, reasoning, finishReason, support: this.support },
      meta: {
        backend: this.loaded.backend,
        ...timingMeta(t),
        params: {
          ...params,
          ...paramsForResult(this.loaded),
          thinking: 'n/a',
          thinkingDetail: 'Gemma 4 (not Qwen3): provider default (llama.rn enable_thinking defaults to true; no passthrough, no soft switch for Gemma); the thought block is stripped from text',
          ...ttftParams('stream'),
          mmproj: { projectorUseGpu: this.mmprojGpu, initInLoad: true },
          image: 'AI SDK image part, file:// URL, mediaType image/jpeg -> provider image_url part -> llama.rn mtmd decode inside run',
          api: 'llama.languageModel(path, {projectorPath, projectorUseGpu}) + ai.streamText({messages:[image,text]})',
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseRnai(this.loaded);
    this.loaded = null;
  }
}
