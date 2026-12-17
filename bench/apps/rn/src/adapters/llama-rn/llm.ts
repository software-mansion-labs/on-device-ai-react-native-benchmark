import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import {
  BASE_COMPLETION, contextParamsForResult, finishReason, LLAMA_RN_TOOL, LLAMA_RN_VERSION, loadLlama, releaseLlama, timingMeta, type LoadedLlama,
} from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  text: string;
  finishReason: string;
  /** Library-reported speeds (llama.cpp timings). */
  prefillTokPerS: number | null;
  decodeTokPerS: number | null;
}

/**
 * B3: llama.rn text generation through `context.completion({ messages })` (Jinja chat template from the GGUF),
 * streaming tokens through the partial callback (the harness stamps TTFT on the first one). Greedy, thinking off,
 * same prompt and sanity as the RNE adapter. `clearCache()` before every run (untimed) so repeats start from an
 * empty KV cache like RNE's fresh session per run.
 */
export class LlamaRnLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${LLAMA_RN_TOOL}/llm`;
  tool = LLAMA_RN_TOOL;
  toolVersion = LLAMA_RN_VERSION;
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

  private loaded: LoadedLlama | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadLlama(model, opts);
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.loaded) throw new Error('llama.rn/llm: run before load');
    const messages = [...(input.system ? [{ role: 'system', content: input.system }] : []), { role: 'user', content: input.prompt }];
    const params = { ...BASE_COMPLETION, n_predict: input.maxNewTokens ?? 256 };
    const r = await this.loaded.ctx.completion({ ...params, messages }, (d) => opts.onPartial?.(d.token));
    const strip = stripThinkBlocks(r.content || r.text);
    return {
      output: {
        text: strip.text,
        finishReason: finishReason(r),
        prefillTokPerS: r.timings?.prompt_per_second ?? null,
        decodeTokPerS: r.timings?.predicted_per_second ?? null,
      },
      meta: {
        backend: this.loaded.backend,
        ...timingMeta(r),
        params: { ...params, ...contextParamsForResult(this.loaded), chatFormat: r.chat_format, api: 'LlamaContext.completion({messages}, onToken)', ...thinkingParams('off:api', strip, true, 'llama.rn completion({ enable_thinking: false }) -> chat template kwarg'), ...ttftParams('stream') },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlama(this.loaded);
    this.loaded = null;
  }
}
