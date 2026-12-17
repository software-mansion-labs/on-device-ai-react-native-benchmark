import { apple } from '@react-native-ai/apple';
import { streamText } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { APPLE_TOOL, APPLE_VERSION, appleBackend, assertFoundationModelsAvailable } from './common';
import { thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  text: string;
  finishReason: string;
}

/**
 * B1: Apple Foundation Models (on-device ~3B SystemLanguageModel) through the package's Vercel AI SDK
 * provider and `streamText`. temperature 0 and no topK/topP: the native code then uses
 * `GenerationOptions.SamplingMode.greedy`. The provider reports usage 0/0, so no token counts.
 * A new LanguageModelSession is created natively for every call, so there is no history to reset.
 */
export class AppleLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${APPLE_TOOL}/llm`;
  tool = APPLE_TOOL;
  toolVersion = APPLE_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  platforms: Array<'ios' | 'android'> = ['ios'];
  defaultModelId = 'apple-foundation-models-system';
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    assertFoundationModelsAvailable();
    this.model = model;
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.model) throw new Error('apple/llm: run before load');
    const params = { temperature: 0, maxOutputTokens: input.maxNewTokens ?? 256 };
    const result = streamText({ model: apple(), prompt: input.prompt, system: input.system, ...params });
    let text = '';
    let finishReason = 'unknown';
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        text += part.text;
        opts.onPartial?.(part.text);
      } else if (part.type === 'error') {
        throw part.error instanceof Error ? part.error : new Error(String(part.error));
      } else if (part.type === 'finish') {
        finishReason = String(part.finishReason);
      }
    }
    return {
      output: { text, finishReason },
      meta: {
        backend: appleBackend('FoundationModels SystemLanguageModel.default'),
        engineMs: null,
        params: { ...params, sampling: 'greedy (native default when topK/topP unset)', api: 'ai.streamText', ...thinkingParams('n/a', null, false, 'Apple Foundation Models (no thinking mode)'), ...ttftParams('stream') },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}
