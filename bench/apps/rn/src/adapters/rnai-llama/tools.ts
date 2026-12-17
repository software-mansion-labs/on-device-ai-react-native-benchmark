import { jsonSchema, stepCountIs, streamText, tool, wrapLanguageModel, type LanguageModel } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import {
  AI_SDK_GREEDY, loadRnai, NO_THINK, paramsForResult, releaseRnai, RNAI_LLAMA_TOOL, RNAI_LLAMA_VERSION, timingsOf, type LlamaTimings, type LoadedRnai,
} from './common';
import { planTools, planToolsParams, stripThinkBlocks, thinkingParams, ttftParams, type PlanTool } from '../shared';

export interface ToolsInput {
  prompt: string;
  maxNewTokens?: number;
  /** D0: plan tools (`payload.tools`); one step, tools without execute. Omitted = the smoke get_weather tool + loop. */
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
  finishReason: string;
  /** Number of generation steps the AI SDK ran (1 + tool rounds). */
  toolTurns: number;
  /** Text of every step as the provider returned it. */
  stepTexts: string[];
  /** Whether the run used the `parameters` middleware (loadOpts.toolSchemaFix, finding in the docs). */
  toolSchemaFix: boolean;
}

const MAX_STEPS = 3;
const FAKE_WEATHER = { temperature: 18, unit: 'celsius', condition: 'cloudy' };

const WEATHER_SCHEMA = {
  type: 'object',
  properties: {
    city: { type: 'string', description: 'City name, e.g. "Warsaw"' },
    unit: { type: 'string', enum: ['celsius', 'fahrenheit'], description: 'Temperature unit' },
  },
  required: ['city', 'unit'],
} as const;

/**
 * The provider forwards each AI SDK tool as `{ type, function: { name, description, inputSchema } }`, but llama.cpp
 * reads `function.parameters` (`common_chat_tools_parse_oaicompat`: missing -> `{}`), so the model sees the tool
 * without its arguments. With `loadOpts.toolSchemaFix: true` the adapter wraps the model in an AI SDK middleware that
 * copies `inputSchema` to `parameters` (the provider spreads every tool field into `function`).
 */
function withToolSchemaFix(model: LanguageModel): LanguageModel {
  return wrapLanguageModel({
    model: model as Parameters<typeof wrapLanguageModel>[0]['model'],
    middleware: {
      specificationVersion: 'v3',
      transformParams: async ({ params }) => ({
        ...params,
        tools: params.tools?.map((t) => (t.type === 'function' ? ({ ...t, parameters: t.inputSchema } as typeof t) : t)),
      }),
    },
  });
}

/**
 * B9: tool calling through the AI SDK: `generateText({ tools: { get_weather: tool({ inputSchema, execute }) },
 * stopWhen: stepCountIs(3) })`. The SDK runs the loop (execute, append tool result, call again); the provider maps
 * tools to llama.rn `tools` + `tool_choice` and llama.rn's `result.tool_calls` (llama.cpp chat parser, Hermes 2 Pro
 * format for Qwen3) back to AI SDK tool calls, generating ids when llama.rn returns null (B3 blocker 3).
 * Streaming since the pre-measurement fixes (doStream; was doGenerate with `reasoning_format: auto`). Same tool, prompt and sanity as B3.
 */
export class RnaiLlamaToolsAdapter implements BenchAdapter<ToolsInput, ToolsOutput> {
  id = `${RNAI_LLAMA_TOOL}/tools`;
  tool = RNAI_LLAMA_TOOL;
  toolVersion = RNAI_LLAMA_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-gguf-q4_0';
  smokeInput = {
    id: 'smoke-weather-tool',
    input: { prompt: "What's the weather in Paris in celsius?", maxNewTokens: 256 },
    sanity: (out: unknown) => {
      const o = out as ToolsOutput;
      const call = o?.toolCalls?.find((c) => c.name === 'get_weather');
      const city = String(call?.arguments?.city ?? '');
      const mentions18 = /\b18\b/.test(o?.text ?? '');
      const note = `call=${call ? JSON.stringify(call.arguments) : 'none'}; answer mentions 18: ${mentions18}; text: ${(o?.text ?? '').slice(0, 60)}`;
      return { pass: !!call && /paris/i.test(city), note };
    },
  };

  private loaded: LoadedRnai | null = null;
  private schemaFix = false;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.schemaFix = opts.toolSchemaFix === true;
    this.loaded = await loadRnai(model, opts);
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): ToolsInput {
    const payload = (input.payload ?? {}) as Partial<ToolsInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens, tools: planTools(input.payload) };
  }

  async run(input: ToolsInput, opts: RunOpts): Promise<RunOutput<ToolsOutput>> {
    if (!this.loaded) throw new Error('@react-native-ai/llama/tools: run before load');
    const calls: ToolCallRecord[] = [];
    const getWeather = tool({
      description: 'Get the current weather in a given city.',
      inputSchema: jsonSchema<{ city: string; unit?: string }>(WEATHER_SCHEMA as never),
      execute: async (args) => {
        const result = { ...FAKE_WEATHER, unit: args.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius', city: args.city };
        if (result.unit === 'fahrenheit') result.temperature = 64;
        calls.push({ name: 'get_weather', arguments: args as Record<string, unknown>, result });
        return result;
      },
    });
    // Plan tools (BFCL): AI SDK tools without execute, so the SDK stops after the first step and nothing runs.
    const toolSet = input.tools
      ? Object.fromEntries(input.tools.map((t) => [t.name, tool({ description: t.description, inputSchema: jsonSchema(t.parameters as never) })]))
      : { get_weather: getWeather };
    const maxSteps = input.tools ? 1 : MAX_STEPS;
    const params = { ...AI_SDK_GREEDY, maxOutputTokens: input.maxNewTokens ?? 256 };
    const model = this.schemaFix ? withToolSchemaFix(this.loaded.model) : this.loaded.model;
    // C6 c: streamText (provider doStream) instead of generateText so the first model output can be timed. The
    // provider streams Qwen3's empty <think></think> as reasoning events and swallows the tokens inside <tool_call>
    // (it emits the parsed call at </tool_call>), so the harness TTFT is the first stream event of any kind.
    let streamError: unknown = null;
    const stream = streamText({
      model,
      prompt: input.prompt + NO_THINK,
      tools: toolSet,
      stopWhen: stepCountIs(maxSteps),
      onError: ({ error }) => { streamError = error; },
      ...params,
    });
    let firstEvent: string | null = null;
    for await (const part of stream.fullStream) {
      if (part.type === 'error') streamError = part.error;
      else if (!firstEvent && (part.type === 'text-delta' || part.type === 'reasoning-start' || part.type === 'reasoning-delta' || part.type === 'tool-call' || part.type === 'tool-input-start')) {
        firstEvent = part.type;
        opts.onPartial?.(part.type);
      }
    }
    if (streamError) throw streamError instanceof Error ? streamError : new Error(String(streamError));
    const r = { steps: await stream.steps, text: await stream.text, finishReason: await stream.finishReason };
    const timings = r.steps.map((s) => timingsOf(s.providerMetadata));
    const sum = (f: (t: LlamaTimings) => number | undefined) => timings.reduce((a, t) => a + ((t && f(t)) || 0), 0);
    // Tool calls the model made whose execution failed (e.g. invalid input) still count as calls for the record.
    if (input.tools) for (const tc of r.steps[0]?.toolCalls ?? []) calls.push({ name: tc.toolName, arguments: (tc.input ?? {}) as Record<string, unknown>, result: null });
    else for (const s of r.steps) for (const tc of s.toolCalls) if (!calls.some((c) => JSON.stringify(c.arguments) === JSON.stringify(tc.input))) calls.push({ name: tc.toolName, arguments: (tc.input ?? {}) as Record<string, unknown>, result: null });
    const strip = stripThinkBlocks(r.text);
    return {
      output: {
        toolCalls: calls,
        text: strip.text,
        finishReason: String(r.finishReason),
        toolTurns: r.steps.length,
        stepTexts: r.steps.map((s) => s.text),
        toolSchemaFix: this.schemaFix,
      },
      meta: {
        backend: this.loaded.backend,
        engineMs: sum((t) => (t.prompt_ms ?? 0) + (t.predicted_ms ?? 0)),
        prefillMs: sum((t) => t.prompt_ms),
        decodeMs: sum((t) => t.predicted_ms),
        tokens: { in: sum((t) => t.prompt_n), out: sum((t) => t.predicted_n), source: 'library' },
        params: {
          ...params,
          tools: ['get_weather'],
          ...(input.tools ? planToolsParams(input.tools) : {}),
          ...paramsForResult(this.loaded),
          maxSteps,
          toolSchemaFix: this.schemaFix,
          loop: input.tools
            ? 'AI SDK streamText, one step (stopWhen: stepCountIs(1)), plan tools without execute'
            : 'AI SDK streamText multi-step (stopWhen: stepCountIs(3)); provider doStream maps tools/tool_calls',
          ...thinkingParams('off:prompt', strip, true),
          ...ttftParams('stream', `first provider stream event (${firstEvent ?? 'none'}); tool-call tokens are not streamed by the provider`),
          perStep: r.steps.map((s, i) => ({ finishReason: s.finishReason, toolCalls: s.toolCalls.map((c) => ({ name: c.toolName, input: c.input, id: c.toolCallId })), prefillMs: timings[i]?.prompt_ms, prefillTokens: timings[i]?.prompt_n, outTokens: timings[i]?.predicted_n })),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseRnai(this.loaded);
    this.loaded = null;
  }
}
