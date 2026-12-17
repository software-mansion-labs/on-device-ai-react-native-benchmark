import { RunAnywhere, type GenerationEvent, type GenerationResult, type LlmOptions } from '@runanywhere/core';
import type { BenchAdapter, BackendInfo, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { CATEGORY, drain, FRAMEWORK, GREEDY, loadRegisteredModel, modelFiles, RA_TOOL, RA_VERSION, raBackend, noThink, reasoning } from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface LlmInput {
  prompt: string;
  system?: string;
  maxNewTokens?: number;
}

export interface LlmOutput {
  text: string;
  raw: string;
  thinking: string;
  finishReason: string | null;
  libraryTtftMs: number | null;
  tokensPerSecond: number | null;
}

/** Registry id of the GGUF inside the SDK (one registration per manifest entry). */
export function registryId(model: ModelRef): string {
  return `bench-${model.id}`;
}

/**
 * B12: `RunAnywhere.llm.generateStream(prompt, { model, maxOutputTokens, reasoning: { mode: 'off' }, ...greedy })`:
 * `token` events (kind text / thought) then one `completed` event with the GenerationResult (tokens, TTFT, tok/s).
 * The harness stamps TTFT on the first text token. A per-input `payload.system` goes in `LlmOptions.systemPrompt`
 * (per request); without one the options are exactly as before (no systemPrompt key).
 */
export class RunAnywhereLlmAdapter implements BenchAdapter<LlmInput, LlmOutput> {
  id = `${RA_TOOL}/llm`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'llm' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'qwen3-1.7b-gguf-q4_0';
  smokeInput = {
    id: 'smoke-capital',
    input: { prompt: 'What is the capital of France? Answer with the city name only.', maxNewTokens: 32 },
    sanity: (out: unknown) => {
      const text = (out as LlmOutput)?.text ?? '';
      return { pass: /paris/i.test(text), note: text.slice(0, 80) };
    },
  };

  private modelId: string | null = null;
  private options: LlmOptions = {};
  private facts: Record<string, unknown> = {};
  private loadOpts: LoadOpts = {};

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loadOpts = opts;
    const id = registryId(model);
    this.facts = await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.language, framework: FRAMEWORK.llamaCpp, files: modelFiles(model) }, model);
    this.modelId = id;
    this.options = { ...GREEDY, model: id, reasoning: reasoning(opts), ...((opts.config as LlmOptions | undefined) ?? {}) };
  }

  decodeInput(input: PlanInput): LlmInput {
    const payload = (input.payload ?? {}) as Partial<LlmInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, system: payload.system, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: LlmInput, opts: RunOpts): Promise<RunOutput<LlmOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    const options: LlmOptions = { ...this.options, maxOutputTokens: input.maxNewTokens ?? 256, ...(input.system ? { systemPrompt: input.system } : {}) };
    let text = '';
    let thinking = '';
    let result: GenerationResult | null = null;
    let failure: unknown = null;
    await drain<GenerationEvent>(RunAnywhere.llm.generateStream(noThink(input.prompt, this.loadOpts), options), (ev) => {
      if (ev.type === 'token') {
        if (ev.kind === 'thought') thinking += ev.text;
        else if (ev.text) {
          text += ev.text;
          opts.onPartial?.(ev.text);
        }
      } else if (ev.type === 'completed') result = ev.result;
      else if (ev.type === 'failed') failure = ev.error;
    });
    if (failure) throw failure;
    const r = result as GenerationResult | null;
    const backend: BackendInfo = raBackend('llama.cpp backend', r ?? undefined);
    const strip = stripThinkBlocks(r?.text || text);
    return {
      output: { text: strip.text, raw: text, thinking: r?.thinkingText ?? thinking, finishReason: r?.finishReason ?? null, libraryTtftMs: r?.timeToFirstTokenMs ?? null, tokensPerSecond: r?.tokensPerSecond ?? null },
      meta: {
        backend,
        engineMs: null,
        tokens: r ? { in: r.inputTokens || null, out: r.outputTokens || null, source: 'library' } : undefined,
        params: {
          api: 'RunAnywhere.llm.generateStream(prompt, LlmOptions)', prompt: noThink(input.prompt, this.loadOpts), options, ...this.facts,
          systemPrompt: !!options.systemPrompt, ...(options.systemPrompt ? { systemPromptMode: 'api', systemPromptApi: 'LlmOptions.systemPrompt' } : {}),
          ...thinkingParams(this.loadOpts.thinking === true ? 'on' : 'off:prompt', strip, !!r?.outputTokens, 'LlmOptions.reasoning.mode off does not stop Qwen3 (B12), so Qwen3 /no_think is appended as well'),
          ...ttftParams('stream', 'first answer token event (libraryTtftMs in output)'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.modelId) await RunAnywhere.models.unload(this.modelId);
    this.modelId = null;
  }
}
