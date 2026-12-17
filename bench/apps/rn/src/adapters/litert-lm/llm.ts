import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { configForResult, LITERT_TOOL, LITERT_VERSION, litertFinish, loadLlm, releaseLlm, statsMeta, type LoadedLlm } from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  /** Answer text (`token` events), `<think>` blocks removed. */
  text: string;
  /** Everything the native stream delivered, unparsed. */
  raw: string;
  /** Text of `thinking` channel events (`<thinking>` markers; LiteRT-LM keeps the thought channel out of the text stream). */
  thinking: string;
  tokensPerSecond: number | null;
  libraryTtftMs: number | null;
  /** `length` (output hit maxOutputTokens) | `stop`; null = no token count. Derived, the package reports no reason. */
  finishReason: 'length' | 'stop' | null;
}

/**
 * B10: text generation with `execute`'s typed-event variant `executeWithEvents([{ type: 'text', text }], onEvent,
 * { maxOutputTokens, thinking })`, a fresh conversation per run (`resetConversation()` in beforeRun, untimed). The
 * harness stamps TTFT on the first `token` event; the package's own `getStats()` (prompt/completion tokens, native TTFT,
 * total time) goes to tokens / engineMs; `tokens.out` on Android = count of non-empty `token` events, `tokens.in` =
 * contextTokens - out on both (statsMeta). Thinking off through the package's `thinking: { enabled: false }`
 * (LiteRT-LM ThinkingConfig), no prompt suffix. A per-input `payload.system` goes to the fresh conversation through
 * `resetConversation(undefined, systemPrompt)` (the session-level systemPrompt override, no engine reload); without
 * one the conversation keeps the load-time default (`loadOpts.system` as LLMConfig.systemPrompt, else none).
 */
export class LitertLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${LITERT_TOOL}/llm`;
  tool = LITERT_TOOL;
  toolVersion = LITERT_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-litertlm-wi4b32-rt018';
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private loaded: LoadedLlm | null = null;
  /** Load-time (session default) system prompt. */
  private system: string | undefined;
  /** System prompt of the current conversation (set in beforeRun). */
  private convSystem: string | undefined;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.system = typeof opts.system === 'string' ? opts.system : undefined;
    this.loaded = await loadLlm(model, opts, this.system ? { systemPrompt: this.system } : {});
    this.convSystem = this.system;
  }

  async beforeRun(input?: LlmInput): Promise<void> {
    if (!this.loaded) return;
    const system = input?.system || undefined;
    if (system && system !== this.system) {
      this.loaded.llm.resetConversation(undefined, system);
      this.convSystem = system;
    } else {
      this.loaded.llm.resetConversation();
      this.convSystem = this.system;
    }
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.loaded) throw new Error(`${this.id}: run before load`);
    if (input.system && input.system !== this.convSystem) throw new Error(`${this.id}: conversation system prompt differs from the input (beforeRun not called?)`);
    const { llm, config } = this.loaded;
    let text = '';
    let thinking = '';
    let tokenEvents = 0;
    let emptyTokenEvents = 0;
    const options = { maxOutputTokens: input.maxNewTokens ?? 256, thinking: config.thinking };
    const raw = await llm.executeWithEvents(
      [{ type: 'text', text: input.prompt }],
      (event) => {
        if (event.type === 'token') {
          if (event.text) {
            tokenEvents += 1;
            text += event.text;
            opts.onPartial?.(event.text);
          } else {
            emptyTokenEvents += 1;
          }
        } else if (event.type === 'thinking') {
          thinking += event.text;
        }
      },
      options,
    );
    const st = statsMeta(llm, tokenEvents);
    const stats = st.stats as { tokensPerSecond?: number; timeToFirstToken?: number };
    const strip = stripThinkBlocks(text || raw);
    const finish = litertFinish(llm, raw, options.maxOutputTokens, st.tokens?.out ?? null);
    return {
      output: { text: strip.text, raw, thinking, tokensPerSecond: stats.tokensPerSecond ?? null, libraryTtftMs: stats.timeToFirstToken ?? null, finishReason: finish.finishReason },
      meta: {
        backend: this.loaded.backend,
        engineMs: st.engineMs,
        tokens: st.tokens,
        params: {
          api: 'createLLM().loadModel(path, config) + executeWithEvents([{type:"text"}], onEvent, options)',
          config: configForResult(config),
          executeOptions: options,
          systemPrompt: !!this.convSystem,
          ...(this.convSystem
            ? { systemPromptMode: 'api', systemPromptApi: this.convSystem === this.system ? 'LLMConfig.systemPrompt (loadModel)' : 'resetConversation(undefined, systemPrompt)' }
            : {}),
          finishReasonBasis: finish.basis,
          ...(finish.outTokens != null ? { finishOutTokens: finish.outTokens } : {}),
          libraryStats: { ...st.stats, emptyTokenEvents },
          ...this.loaded.facts,
          ...thinkingParams(config.thinking?.enabled ? 'on' : 'off:api', strip, st.tokens?.out != null, 'LiteRT-LM ExecuteOptions/LLMConfig thinking: { enabled } (bundle chat template enable_thinking)'),
          ...ttftParams('stream', 'first token event (libraryTtftMs in output)'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlm(this.loaded);
    this.loaded = null;
  }
}
