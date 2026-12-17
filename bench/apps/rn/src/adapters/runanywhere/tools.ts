import { RunAnywhere, type GenerationResult, type LlmOptions, type ToolDefinition } from '@runanywhere/core';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { CATEGORY, FRAMEWORK, GREEDY, loadRegisteredModel, modelFiles, RA_TOOL, RA_VERSION, raBackend, noThink, reasoning } from './common';
import { registryId } from './llm';
import { planTools, planToolsParams, stripThinkBlocks, thinkingParams, toolsKey, ttftParams, type PlanTool } from '../shared';

export interface ToolsInput {
  prompt: string;
  maxNewTokens?: number;
  /** D0: plan tools (`payload.tools`); stub executors, maxToolCalls 1. Omitted = the smoke get_weather tool. */
  tools?: PlanTool[];
}

export interface ToolCallRecord {
  name: string;
  arguments: Record<string, unknown>;
  result: unknown;
}

export interface ToolsOutput {
  toolCalls: ToolCallRecord[];
  text: string;
  /** Calls as the SDK reports them in the GenerationResult (id, name, argumentsJson). */
  libraryToolCalls: unknown[];
  finishReason: string | null;
}

const FAKE_WEATHER = { temperature: 18, unit: 'celsius', condition: 'cloudy' };

const WEATHER_SCHEMA = {
  type: 'object',
  properties: {
    city: { type: 'string', description: 'City name, e.g. "Warsaw"' },
    unit: { type: 'string', enum: ['celsius', 'fahrenheit'], description: 'Temperature unit' },
  },
  required: ['city', 'unit'],
};

/** `parameters` is ONE JSON Schema object as a string (proto ToolDefinition); the docs show a parameter array instead. */
const WEATHER_TOOL: ToolDefinition = { name: 'get_weather', description: 'Get the current weather in a given city.', parameters: JSON.stringify(WEATHER_SCHEMA) };

/**
 * B12: SDK-owned tool loop. `llm.tools.register(tool, executor)` once at load, then `llm.generate(prompt, options)`
 * (non-streaming: with tools the SDK runs `toolRunLoopProtoWithHandle` natively and calls the JS executor per call).
 * Same tool, prompt and sanity as B3 / B9 / B10.
 */
export class RunAnywhereToolsAdapter implements BenchAdapter<ToolsInput, ToolsOutput> {
  id = `${RA_TOOL}/tools`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'qwen3-1.7b-gguf-q4_0';
  smokeInput = {
    id: 'smoke-weather-tool',
    input: { prompt: "What's the weather in Paris in celsius?", maxNewTokens: 256 },
    sanity: (out: unknown) => {
      const o = out as ToolsOutput;
      const call = o?.toolCalls?.find((c) => c.name === 'get_weather');
      const city = String(call?.arguments?.city ?? '');
      const mentions18 = /\b18\b/.test(o?.text ?? '');
      return { pass: !!call && /paris/i.test(city), note: `call=${call ? JSON.stringify(call.arguments) : 'none'}; answer mentions 18: ${mentions18}; text: ${(o?.text ?? '').slice(0, 60)}` };
    },
  };

  private modelId: string | null = null;
  private options: LlmOptions = {};
  private facts: Record<string, unknown> = {};
  private loadOpts: LoadOpts = {};
  private calls: ToolCallRecord[] = [];

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loadOpts = opts;
    const id = registryId(model);
    this.facts = await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.language, framework: FRAMEWORK.llamaCpp, files: modelFiles(model) }, model);
    this.modelId = id;
    this.options = { ...GREEDY, model: id, reasoning: reasoning(opts), toolChoice: 'auto', maxToolCalls: 2 };
    await this.registerTools(undefined);
  }

  /** Registered tool set (undefined = smoke get_weather). */
  private registered: PlanTool[] | undefined = undefined;

  private async registerTools(plan: PlanTool[] | undefined): Promise<void> {
    await RunAnywhere.llm.tools.clear();
    this.registered = plan;
    if (!plan) {
      await RunAnywhere.llm.tools.register(WEATHER_TOOL, async (args) => {
        const fahrenheit = args.unit === 'fahrenheit';
        const result = { ...FAKE_WEATHER, unit: fahrenheit ? 'fahrenheit' : 'celsius', temperature: fahrenheit ? 64 : 18, city: args.city };
        this.calls.push({ name: 'get_weather', arguments: args, result });
        return result;
      });
      return;
    }
    // Plan tools (BFCL): stub executors. The SDK owns the loop (llm.generate exposes no autoExecute switch), so it
    // still feeds the stub result back and generates once more; calls are recorded from the executor.
    for (const t of plan) {
      await RunAnywhere.llm.tools.register({ name: t.name, description: t.description ?? '', parameters: JSON.stringify(t.parameters ?? {}) }, async (args) => {
        this.calls.push({ name: t.name, arguments: args, result: null });
        return { status: 'not executed (single-turn measurement)' };
      });
    }
  }

  /** Untimed: registers the input's plan tools when they differ from the registered set. */
  async beforeRun(input?: ToolsInput): Promise<void> {
    this.calls = [];
    if (this.modelId && toolsKey(input?.tools) !== toolsKey(this.registered)) await this.registerTools(input?.tools);
  }

  decodeInput(input: PlanInput): ToolsInput {
    const payload = (input.payload ?? {}) as Partial<ToolsInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens, tools: planTools(input.payload) };
  }

  async run(input: ToolsInput, _opts: RunOpts): Promise<RunOutput<ToolsOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    if (toolsKey(input.tools) !== toolsKey(this.registered)) throw new Error(`${this.id}: registered tools differ from the input tools (beforeRun not called?)`);
    const options: LlmOptions = { ...this.options, maxOutputTokens: input.maxNewTokens ?? 256, ...(input.tools ? { maxToolCalls: 1 } : {}) };
    const r: GenerationResult = await RunAnywhere.llm.generate(noThink(input.prompt, this.loadOpts), options);
    const strip = stripThinkBlocks(r.text);
    // C6 c: with tools the SDK runs its loop natively (non-streaming); its GenerationResult carries the engine's TTFT
    // (usage.ttftMs, 0 when unknown), used as a library-reported ttftMs.
    const libTtft = Number.isFinite(r.timeToFirstTokenMs) && r.timeToFirstTokenMs > 0 ? r.timeToFirstTokenMs : null;
    return {
      output: { toolCalls: this.calls, text: strip.text, libraryToolCalls: r.toolCalls, finishReason: r.finishReason },
      meta: {
        backend: raBackend('llama.cpp backend', r),
        engineMs: null,
        ttftMs: libTtft,
        tokens: { in: r.inputTokens || null, out: r.outputTokens || null, source: 'library' },
        params: {
          api: 'llm.tools.register(tool, executor) + llm.generate(prompt, { toolChoice, maxToolCalls })', prompt: noThink(input.prompt, this.loadOpts), tools: [WEATHER_TOOL], options, ...this.facts,
          ...(input.tools ? { ...planToolsParams(input.tools), singleTurnNote: 'SDK-owned loop: maxToolCalls 1, stub executor result fed back and one more generation (inside the timed run)' } : {}),
          ...thinkingParams(this.loadOpts.thinking === true ? 'on' : 'off:prompt', strip, !!r.outputTokens, 'LlmOptions.reasoning.mode off does not stop Qwen3 (B12), so Qwen3 /no_think is appended as well'),
          ...(libTtft != null ? ttftParams('library', 'GenerationResult.timeToFirstTokenMs (usage.ttftMs of the native tool loop)') : ttftParams('none', 'non-streaming tool loop and no library TTFT')),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await RunAnywhere.llm.tools.clear().catch(() => {});
    if (this.modelId) await RunAnywhere.models.unload(this.modelId);
    this.modelId = null;
  }
}
