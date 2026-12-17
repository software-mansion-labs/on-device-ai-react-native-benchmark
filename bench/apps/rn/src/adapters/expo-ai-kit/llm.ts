import { streamMessage, stripThinking } from 'expo-ai-kit';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { AIKIT_TOOL, AIKIT_VERSION, activateLlm, activeModelId, deactivateLlm, perPlatform, type ActiveLlm } from './common';
import { isQwen3, QWEN3_NO_THINK, stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  /** Answer with `<think>` blocks removed (package `stripThinking`); equals `raw` for non-thinking models. */
  text: string;
  raw: string;
  reasoningChars: number;
  finishReason: string;
}

/**
 * B7: text generation through `streamMessage` (the package's own streaming API; one native generation at a time, a fresh
 * conversation per call natively, so there is no history to reset). Engine = the active model (see `activateLlm`):
 * Apple Foundation Models / ML Kit Prompt API for `files: []` manifest entries, LiteRT-LM for a `.litertlm` entry.
 * The package returns no token counts and no engine timings.
 */
export class AikitLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${AIKIT_TOOL}/llm`;
  tool = AIKIT_TOOL;
  toolVersion = AIKIT_VERSION;
  family = 'llm' as const;
  variant = 'native' as const;
  defaultModelId = perPlatform('apple-foundation-models-system', 'qwen3-1.7b-litertlm-wi4b32');
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private active: ActiveLlm | null = null;
  /** B7 f: Qwen3 thinks silently through this package (no switch, TTFT = e2e), so `/no_think` is appended. */
  private noThink = false;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.active = await activateLlm(model, opts, 256);
    this.noThink = isQwen3(model.id) && opts.thinking !== true;
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.active) throw new Error(`${this.id}: run before load`);
    const handle = streamMessage(
      [{ role: 'user', content: this.noThink ? input.prompt + QWEN3_NO_THINK : input.prompt }],
      (event) => {
        if (event.token) opts.onPartial?.(event.token);
      },
      input.system ? { systemPrompt: input.system } : undefined,
    );
    const { text: raw } = await handle.promise;
    const { text: pkgText, reasoning } = stripThinking(raw);
    const strip = stripThinkBlocks(pkgText);
    const text = strip.text;
    return {
      output: { text, raw, reasoningChars: reasoning.length, finishReason: 'stop' },
      meta: {
        backend: this.active.backend,
        engineMs: null,
        params: {
          api: 'streamMessage (package default system prompt when none given)',
          packageModelId: this.active.packageModelId,
          activeModel: activeModelId(),
          generation: this.active.generation,
          maxNewTokensHonoured: this.active.packageModelId === 'apple-fm',
          ...thinkingParams(this.noThink ? 'off:prompt' : 'n/a', { ...strip, blocks: strip.blocks + (reasoning ? 1 : 0), chars: raw.trim().length - text.length }, false,
            this.noThink ? 'no thinking switch in expo-ai-kit 0.18.2: Qwen3 /no_think appended to the user turn' : 'system model / not Qwen3'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await deactivateLlm(this.active);
    this.active = null;
  }
}
