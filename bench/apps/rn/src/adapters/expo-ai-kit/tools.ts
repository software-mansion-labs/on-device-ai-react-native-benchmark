import { generateText, ModelError, stripThinking } from 'expo-ai-kit';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { AIKIT_TOOL, AIKIT_VERSION, activateLlm, deactivateLlm, perPlatform, type ActiveLlm } from './common';
import {
  decodeWrapperToolsInput,
  isQwen3,
  MEASURE_STRUCTURED_MAX_NEW_TOKENS,
  planToolsParams,
  QWEN3_NO_THINK,
  SMOKE_WEATHER_PROMPT,
  SMOKE_WEATHER_TOOL,
  smokeWeatherSanity,
  thinkingParams,
  ttftParams,
  type RecordedToolCall,
  type WrapperToolsInput,
  type WrapperToolsOutput,
} from '../shared';

/** Repair turns the package may add inside a step (its default is 2); kept explicit for the result. */
const MAX_REPAIR_ATTEMPTS = 2;

/**
 * Tool calling with expo-ai-kit (2026-12-11): `generateText(messages, { tools })`. Not a native tool channel on any
 * engine, also not on Apple Foundation Models: the package appends a tool instruction with the JSON Schemas to the
 * system prompt, asks the model to answer with `{"tool": ..., "arguments": {...}}`, finds that object in the reply
 * (`parseToolCall`, tolerant of prose and fences), validates the arguments with its own validator and re-prompts on an
 * unknown tool or invalid arguments up to `maxRepairAttempts` times. Tools are passed WITHOUT `execute`, which the
 * package documents as the way to get the proposed call back: it stops after the first call, so this is exactly one
 * model turn (plus repairs) and nothing is executed. Works with the built-in model and with LiteRT-LM models.
 */
export class AikitToolsAdapter implements BenchAdapter<WrapperToolsInput, WrapperToolsOutput> {
  id = `${AIKIT_TOOL}/tools`;
  tool = AIKIT_TOOL;
  toolVersion = AIKIT_VERSION;
  family = 'tools' as const;
  variant = 'native' as const;
  defaultModelId = perPlatform('apple-foundation-models-system', 'qwen3-1.7b-litertlm-wi4b32');
  smokeInput = { id: 'smoke-weather-tool', input: { prompt: SMOKE_WEATHER_PROMPT, maxNewTokens: 256 }, sanity: smokeWeatherSanity };

  private active: ActiveLlm | null = null;
  private noThink = false;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.active = await activateLlm(model, opts, MEASURE_STRUCTURED_MAX_NEW_TOKENS);
    this.noThink = isQwen3(model.id) && opts.thinking !== true;
  }

  decodeInput(input: PlanInput): WrapperToolsInput {
    return decodeWrapperToolsInput(input);
  }

  async run(input: WrapperToolsInput, _opts: RunOpts): Promise<RunOutput<WrapperToolsOutput>> {
    if (!this.active) throw new Error(`${this.id}: run before load`);
    const declared = input.tools ?? [SMOKE_WEATHER_TOOL];
    const tools: Record<string, { description: string; parameters: never }> = {};
    for (const t of declared) tools[t.name] = { description: t.description ?? '', parameters: (t.parameters ?? { type: 'object', properties: {} }) as never };
    const t0 = globalThis.performance.now();
    let text = '';
    let finishReason = 'unknown';
    let failed: string | null = null;
    let steps = 0;
    const toolCalls: RecordedToolCall[] = [];
    try {
      const r = await generateText([{ role: 'user', content: this.noThink ? input.prompt + QWEN3_NO_THINK : input.prompt }], { tools, maxSteps: 1, maxRepairAttempts: MAX_REPAIR_ATTEMPTS });
      const at = Math.round(globalThis.performance.now() - t0);
      text = r.text ?? '';
      finishReason = String(r.finishReason);
      steps = r.steps?.length ?? 0;
      for (const c of r.toolCalls ?? []) toolCalls.push({ name: c.toolName, arguments: (c.args ?? {}) as Record<string, unknown>, result: null, step: 0, atMs: at });
      if (!text && r.steps?.length) text = r.steps[r.steps.length - 1].text ?? '';
    } catch (e) {
      // INFERENCE_FAILED = unknown tool or schema-invalid arguments after the repair attempts: no usable call.
      if (!(e instanceof ModelError) || e.code !== 'INFERENCE_FAILED') throw e;
      failed = e.message;
    }
    return {
      output: { toolCalls, text: stripThinking(text).text ?? text, loopError: failed, libraryToolCalls: [] },
      meta: {
        backend: this.active.backend,
        engineMs: null,
        ttftMs: null,
        params: {
          api: 'expo-ai-kit generateText(messages, { tools without execute, maxSteps: 1 }): tool instruction in the system prompt + parseToolCall + package validator + repair re-prompts',
          maxRepairAttempts: MAX_REPAIR_ATTEMPTS,
          finishReason,
          steps,
          packageModelId: this.active.packageModelId,
          generation: this.active.generation,
          toolNamesSentToModel: 'original',
          declaredTools: declared.map((t) => t.name),
          maxNewTokens: MEASURE_STRUCTURED_MAX_NEW_TOKENS,
          maxNewTokensHonoured: this.active.packageModelId === 'apple-fm',
          ...(input.tools ? { ...planToolsParams(input.tools), toolExecution: 'none (tools declared without execute; the package returns the proposed call)' } : {}),
          ...thinkingParams(this.noThink ? 'off:prompt' : 'n/a', null, false, this.noThink ? 'Qwen3 /no_think appended to the user turn' : 'system model / not Qwen3'),
          ...ttftParams('none', 'generateText has no streaming callback'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await deactivateLlm(this.active);
    this.active = null;
  }
}
