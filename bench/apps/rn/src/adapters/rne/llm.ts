import { createLLMChatSession, models, type LLMChatSession, type LLMModel } from 'react-native-executorch';

/** Not re-exported from the package root in 0.11.0; derived from the session type instead. */
type LLMGenerationConfig = NonNullable<Parameters<LLMChatSession['sendMessage']>[2]>;
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { RNE_FINISH_BASIS, RNE_VERSION, rneBackend, rneFinishReason } from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  text: string;
  finishReason: string;
}

/** Greedy, thinking off, as in the plan (section 3.1: "Greedy, natural stop, thinking off"). */
const BASE_GEN: LLMGenerationConfig = { temperature: 0, topK: 1, enableThinking: false };

/**
 * A4: react-native-executorch LLM through the public `createLLMChatSession` task API.
 * Each run() is a fresh single-turn chat (resetOnTurn) so repeats do not accumulate KV cache.
 */
export class RneLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = 'react-native-executorch/llm';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-rne-xnnpack-8da4w';
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private session: LLMChatSession | null = null;
  private model: ModelRef | null = null;
  private used = false;
  /** System prompt the current session was created with (undefined = none). */
  private system: string | undefined;

  /**
   * With a system prompt the session gets it as `initialMessages: [{ role: 'system' }]` (the only public way into
   * `createLLMChatSession`; `sendMessage` takes user content only) plus `resetOnTurn: true`, so that `sendMessage`
   * resets the runner and prefills system + user inside the timed turn (prefill tokens/time include the system
   * prompt, as with llama.rn messages). The `initialMessages` prefill at creation is untimed and then discarded.
   * Without a system prompt the session is created exactly as before.
   */
  private async createSession(model: ModelRef, system?: string): Promise<LLMChatSession> {
    const modelPath = model.path('model');
    const tokenizerPath = model.path('tokenizer');
    const tokenizerConfigPath = model.path('tokenizer-config');
    if (!modelPath || !tokenizerPath || !tokenizerConfigPath) {
      throw new Error(`manifest entry ${model.id} needs files with roles model, tokenizer, tokenizer-config`);
    }
    // Text-only use of the Gemma 4 omni export (D2 engine level): the Gemma runner refuses to start without the
    // image + audio modalities and the preprocessor config of the package constant, even for text prompts.
    // Modalities and preprocessor are the same object for every backend variant of the export (XNNPACK / Vulkan / MLX).
    const omni = model.manifest.family === 'vlm' ? (models.llm.GEMMA4_OMNI_E2B.XNNPACK_8DA4W as LLMModel) : null;
    const config: LLMModel = {
      modelPath,
      tokenizerPath,
      tokenizerConfigPath,
      ...(omni ? { modalities: omni.modalities, preprocessorConfig: omni.preprocessorConfig } : {}),
    };
    return createLLMChatSession(
      config,
      system ? { generationConfig: BASE_GEN, initialMessages: [{ role: 'system', content: system }], resetOnTurn: true } : { generationConfig: BASE_GEN },
    );
  }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.session = await this.createSession(model);
    this.model = model;
    this.system = undefined;
    this.used = false;
  }

  /**
   * A chat session keeps its history: with `resetOnTurn` RNE re-prefills the whole conversation each
   * turn (prefill tokens grew 19 -> 97 over 4 repeats on the simulator), without it the KV cache grows.
   * Neither is a fresh single-turn measurement, so the session is recreated before every run (untimed), and also when
   * the input's system prompt differs from the one the session was created with.
   */
  async beforeRun(input?: LlmInput): Promise<void> {
    if (!this.model) return;
    const system = input?.system || undefined;
    if (!this.used && system === this.system) return;
    this.session?.dispose();
    this.session = null;
    this.session = await this.createSession(this.model, system);
    this.system = system;
    this.used = false;
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.session || !this.model) throw new Error('rne/llm: run before load');
    if ((input.system || undefined) !== this.system) throw new Error('rne/llm: session system prompt differs from the input (beforeRun not called?)');
    this.used = true;
    const genConfig: LLMGenerationConfig = { ...BASE_GEN, maxNewTokens: input.maxNewTokens ?? 256 };
    const result = await this.session.sendMessage(
      input.prompt,
      (token) => opts.onPartial?.(token),
      genConfig,
    );
    const last = result.messages[result.messages.length - 1];
    const strip = stripThinkBlocks(typeof last?.content === 'string' ? last.content : JSON.stringify(last?.content ?? ''));
    const text = strip.text;
    const stats = result.stats[0];
    const finishReason = rneFinishReason(result.finishReason, stats?.numTokens, genConfig.maxNewTokens);
    return {
      output: { text, finishReason },
      meta: {
        backend: rneBackend(this.model),
        engineMs: stats ? stats.prefill.durationMs + stats.durationMs : null,
        prefillMs: stats?.prefill.durationMs ?? null,
        decodeMs: stats?.durationMs ?? null,
        tokens: stats ? { in: stats.prefill.numTokens, out: stats.numTokens, source: 'library' } : undefined,
        params: { ...genConfig, freshSessionPerRun: true, systemPrompt: !!this.system, ...(this.system ? { systemPromptMode: 'api', systemPromptApi: "createLLMChatSession initialMessages [{role:'system'}] + resetOnTurn" } : {}), finishReasonBasis: RNE_FINISH_BASIS, libraryFinishReason: result.finishReason, ...thinkingParams('off:api', strip, !!stats, 'RNE generationConfig enableThinking: false (chat template)'), ...ttftParams('stream') },
      },
    };
  }

  async unload(): Promise<void> {
    this.session?.dispose();
    this.session = null;
    this.model = null;
  }
}
