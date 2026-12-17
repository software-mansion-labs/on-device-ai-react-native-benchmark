import { streamText } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import {
  AI_SDK_GREEDY, loadRnai, NO_THINK, paramsForResult, releaseRnai, RNAI_LLAMA_TOOL, RNAI_LLAMA_VERSION, timingMeta, timingsOf, type LoadedRnai,
} from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  text: string;
  /** Reasoning text the provider streamed as `reasoning-delta` (Qwen3's empty `<think></think>` with /no_think). */
  reasoning: string;
  finishReason: string;
  rawFinishReason: string | null;
  prefillTokPerS: number | null;
  decodeTokPerS: number | null;
}

/**
 * B9: @react-native-ai/llama (Vercel AI SDK provider over llama.rn) text generation: `streamText({ model:
 * llama.languageModel(gguf), ... })`, TTFT on the first `text-delta`. The provider calls llama.rn
 * `completion({ messages, ... }, onToken)` and splits tokens into text / reasoning by the `<think>` tokens.
 * Same prompt and sanity as the B3 llama.rn adapter; `clearCache(false)` on the provider's LlamaContext before each run.
 */
export class RnaiLlamaLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${RNAI_LLAMA_TOOL}/llm`;
  tool = RNAI_LLAMA_TOOL;
  toolVersion = RNAI_LLAMA_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-gguf-q4_0';
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private loaded: LoadedRnai | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadRnai(model, opts);
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.loaded) throw new Error('@react-native-ai/llama/llm: run before load');
    const params = { ...AI_SDK_GREEDY, maxOutputTokens: input.maxNewTokens ?? 256 };
    const result = streamText({ model: this.loaded.model, system: input.system, prompt: input.prompt + NO_THINK, ...params });
    let text = '';
    let reasoning = '';
    let finishReason = 'unknown';
    let rawFinishReason: string | null = null;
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
        rawFinishReason = (part as { rawFinishReason?: string }).rawFinishReason ?? null;
      }
    }
    const t = timingsOf(providerMetadata);
    const strip = stripThinkBlocks(text);
    return {
      output: { text: strip.text, reasoning, finishReason, rawFinishReason, prefillTokPerS: t?.prompt_per_second ?? null, decodeTokPerS: t?.predicted_per_second ?? null },
      meta: {
        backend: this.loaded.backend,
        ...timingMeta(t),
        params: {
          ...params, ...paramsForResult(this.loaded), api: 'ai.streamText({ model: llama.languageModel(path) })',
          ...thinkingParams('off:prompt', strip, true), reasoningChars: reasoning.length,
          ...ttftParams('stream', 'first text-delta (the provider streams the empty <think></think> as reasoning events)'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseRnai(this.loaded);
    this.loaded = null;
  }
}
