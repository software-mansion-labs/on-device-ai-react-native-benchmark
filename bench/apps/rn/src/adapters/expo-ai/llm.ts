import { createSessionAsync, type GenerationResult } from 'expo-ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { EXPO_AI_MODEL_ID, EXPO_AI_TOOL, EXPO_AI_VERSION, assertReady, expoAiBackend, rethrowWithCode, usageTokens } from './common';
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
 * B11: text generation with the OS model through `createSessionAsync({ instructions })` + `session.generateStream(prompt,
 * { maximumOutputTokens })`. Text events are cumulative snapshots (TTFT = first non-empty snapshot); the stream ends with one
 * `result` event (value, provider, model, format, usage). A fresh session per run, disposed after (the one-shot
 * `generateAsync` does the same). The package exposes no sampling option at all (no temperature / topK / greedy): iOS passes
 * only `GenerationOptions(maximumResponseTokens:)`, i.e. Apple's default sampling.
 */
export class ExpoAiLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${EXPO_AI_TOOL}/llm`;
  tool = EXPO_AI_TOOL;
  toolVersion = EXPO_AI_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  defaultModelId = EXPO_AI_MODEL_ID;
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private ready: Awaited<ReturnType<typeof assertReady>> | null = null;

  async load(_model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.ready = await assertReady('llm');
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.ready) throw new Error(`${this.id}: run before load`);
    const request = { maximumOutputTokens: input.maxNewTokens ?? 256 };
    let result: GenerationResult<string> | null = null;
    let snapshots = 0;
    let prev = '';
    let session;
    try {
      session = await createSessionAsync({ instructions: input.system });
    } catch (e) {
      rethrowWithCode(e, `${this.id} createSessionAsync`);
    }
    try {
      for await (const event of session.generateStream(input.prompt, request)) {
        if (event.type === 'text' && event.text) {
          snapshots++;
          if (event.text.length > prev.length) opts.onPartial?.(event.text.slice(prev.length));
          prev = event.text;
        } else if (event.type === 'result') {
          result = event.result as GenerationResult<string>;
        }
      }
    } catch (e) {
      rethrowWithCode(e, `${this.id} generateStream`);
    } finally {
      session.dispose();
    }
    if (!result) throw new Error(`${this.id}: stream ended without a result event`);
    return {
      output: { text: result.value, finishReason: 'stop' },
      meta: {
        backend: expoAiBackend(this.ready.capabilities),
        engineMs: null,
        tokens: usageTokens(result.usage),
        params: {
          api: 'createSessionAsync + session.generateStream (cumulative text snapshots), fresh session per run',
          ...thinkingParams('n/a', null, false, 'system model (Apple Foundation Models / Gemini Nano), no thinking mode'),
          ...ttftParams('stream'),
          request,
          sampling: 'none exposed by the package (Apple default sampling, ML Kit default)',
          format: result.format,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
          textSnapshots: snapshots,
          capabilities: this.ready.capabilities,
          availability: this.ready.availabilityHistory,
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.ready = null;
  }
}
