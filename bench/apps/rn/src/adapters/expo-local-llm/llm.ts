import { createLLMSession, type TokenEvent } from 'expo-local-llm';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import {
  LOCAL_LLM_MODEL_ID,
  LOCAL_LLM_TOOL,
  LOCAL_LLM_VERSION,
  assertReady,
  generationOptions,
  localLlmBackend,
  rethrowWithCode,
} from './common';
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
 * B8: text generation with the OS model through `createLLMSession` + `streamResponse` (the low-level API under the
 * `useLocalLLM` hook; `token` events carry the delta, so TTFT is measurable). A fresh session per run (no history) and
 * `release()` after, as the package's own one-shot `generate()` does. temperature 0 (+ maxTokens); the package has no
 * greedy switch (topK maps to `.random(top:)`), so iOS uses Apple's default sampling mode at temperature 0.
 * No token counts, no engine timings.
 */
export class LocalLlmLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${LOCAL_LLM_TOOL}/llm`;
  tool = LOCAL_LLM_TOOL;
  toolVersion = LOCAL_LLM_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  defaultModelId = LOCAL_LLM_MODEL_ID;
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
    const options = generationOptions(input.maxNewTokens ?? 256);
    let text: string;
    const session = createLLMSession({ instructions: input.system, options });
    const sub = session.addListener('token', (e: TokenEvent) => {
      if (e.token) opts.onPartial?.(e.token);
    });
    try {
      text = await session.streamResponse(input.prompt);
    } catch (e) {
      rethrowWithCode(e, `${this.id} streamResponse`);
    } finally {
      sub.remove();
      session.release();
    }
    return {
      output: { text, finishReason: 'stop' },
      meta: {
        backend: localLlmBackend(),
        engineMs: null,
        params: {
          api: 'createLLMSession + session.streamResponse (token events), fresh session per run',
          ...thinkingParams('n/a', null, false, 'system model (Apple Foundation Models / Gemini Nano), no thinking mode'),
          ...ttftParams('stream'),
          options,
          sampling: 'temperature 0, platform default sampling mode (no greedy option in the package)',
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
