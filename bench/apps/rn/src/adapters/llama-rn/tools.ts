import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import type { NativeCompletionResult } from 'llama.rn';
import {
  BASE_COMPLETION, contextParamsForResult, finishReason, LLAMA_RN_TOOL, LLAMA_RN_VERSION, loadLlama, releaseLlama, type LoadedLlama,
} from './common';
import { planTools, planToolsParams, stripThinkBlocks, thinkingParams, ttftParams, type PlanTool } from '../shared';

export interface ToolsInput {
  prompt: string;
  maxNewTokens?: number;
  /** D0: plan tools (`payload.tools`); one turn, no execution. Omitted = the smoke get_weather tool + loop. */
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
  /** Number of generation steps: 1 + number of tool rounds (same meaning as the RNE adapter). */
  toolTurns: number;
  /** Raw text of every generation step (before llama.rn's tool-call parsing). */
  rawSteps: string[];
  /** Tool calls whose `arguments` string was not valid JSON. */
  parseErrors: string[];
  /** llama.cpp chat format id chosen for the template (e.g. Hermes 2 Pro for Qwen3). */
  chatFormat: number | null;
}

const MAX_TOOL_TURNS = 3;
/** Same fixed fake weather as the RNE adapter so the smoke result is deterministic. */
const FAKE_WEATHER = { temperature: 18, unit: 'celsius', condition: 'cloudy' };

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get the current weather in a given city.',
      parameters: {
        type: 'object',
        properties: {
          city: { type: 'string', description: 'City name, e.g. "Warsaw"' },
          unit: { type: 'string', enum: ['celsius', 'fahrenheit'], description: 'Temperature unit' },
        },
        required: ['city', 'unit'],
      },
    },
  },
];

function executeTool(name: string, args: Record<string, unknown>): unknown {
  if (name !== 'get_weather') return { error: `unknown tool ${name}` };
  const result = { ...FAKE_WEATHER, unit: args.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius', city: args.city };
  if (result.unit === 'fahrenheit') result.temperature = 64;
  return result;
}

/**
 * B3: llama.rn native tool calling: `completion({ messages, tools, tool_choice: 'auto', jinja: true })`. llama.rn
 * renders the tools with the GGUF's Jinja template (minja) and parses the model output with llama.cpp's chat
 * parser into `result.tool_calls` (no adapter-side parser, unlike RNE). The tool loop is the adapter's: execute,
 * append the assistant `tool_calls` message and a `tool` message, call `completion` again (up to 3 turns). Same
 * tool, prompt and sanity as RneToolsAdapter.
 */
export class LlamaRnToolsAdapter implements BenchAdapter<ToolsInput, ToolsOutput> {
  id = `${LLAMA_RN_TOOL}/tools`;
  tool = LLAMA_RN_TOOL;
  toolVersion = LLAMA_RN_VERSION;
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
      const cityOk = /paris/i.test(city);
      const mentions18 = /\b18\b/.test(o?.text ?? '');
      const note = `call=${call ? JSON.stringify(call.arguments) : 'none'}; answer mentions 18: ${mentions18}; text: ${(o?.text ?? '').slice(0, 60)}`;
      return { pass: !!call && cityOk, note };
    },
  };

  private loaded: LoadedLlama | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadLlama(model, opts);
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): ToolsInput {
    const payload = (input.payload ?? {}) as Partial<ToolsInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens, tools: planTools(input.payload) };
  }

  async run(input: ToolsInput, opts: RunOpts): Promise<RunOutput<ToolsOutput>> {
    if (!this.loaded) throw new Error('llama.rn/tools: run before load');
    const tools = input.tools
      ? input.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
      : TOOLS;
    const maxTurns = input.tools ? 1 : MAX_TOOL_TURNS;
    const params = { ...BASE_COMPLETION, n_predict: input.maxNewTokens ?? 256, tools, tool_choice: 'auto' };
    const messages: Array<Record<string, unknown>> = [{ role: 'user', content: input.prompt }];
    const calls: ToolCallRecord[] = [];
    const rawSteps: string[] = [];
    const parseErrors: string[] = [];
    const steps: NativeCompletionResult[] = [];
    let last: NativeCompletionResult | null = null;
    for (let turn = 0; turn < maxTurns; turn++) {
      const r = await this.loaded.ctx.completion({ ...params, messages: messages as never }, (d) => opts.onPartial?.(d.token));
      steps.push(r);
      rawSteps.push(r.text);
      last = r;
      // llama.rn returns `id: null` for Qwen3 (Hermes format has no ids); the chat-message parser then rejects
      // the next turn ("type must be string, but is null"), so ids are filled in here.
      const toolCalls = (r.tool_calls ?? []).map((tc, i) => ({ ...tc, id: tc.id || `call_${turn}_${i}` }));
      if (toolCalls.length === 0) break;
      if (input.tools) {
        // Plan tools (BFCL): record the first turn's calls, execute nothing.
        for (const tc of toolCalls) {
          let args: Record<string, unknown> = {};
          try { args = JSON.parse(tc.function.arguments || '{}'); } catch { parseErrors.push(tc.function.arguments); }
          calls.push({ name: tc.function.name, arguments: args, result: null });
        }
        break;
      }
      messages.push({ role: 'assistant', content: r.content ?? '', tool_calls: toolCalls });
      toolCalls.forEach((tc, i) => {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(tc.function.arguments || '{}'); } catch { parseErrors.push(tc.function.arguments); }
        const result = executeTool(tc.function.name, args);
        calls.push({ name: tc.function.name, arguments: args, result });
        messages.push({ role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: JSON.stringify(result) });
      });
    }
    const sum = (f: (r: NativeCompletionResult) => number) => steps.reduce((a, r) => a + (f(r) || 0), 0);
    const strip = stripThinkBlocks(last?.content || '');
    return {
      output: {
        toolCalls: calls,
        text: strip.text,
        finishReason: last ? finishReason(last) : 'none',
        toolTurns: steps.length,
        rawSteps,
        parseErrors,
        chatFormat: last?.chat_format ?? null,
      },
      meta: {
        backend: this.loaded.backend,
        engineMs: sum((r) => r.timings.prompt_ms + r.timings.predicted_ms),
        prefillMs: sum((r) => r.timings.prompt_ms),
        decodeMs: sum((r) => r.timings.predicted_ms),
        tokens: { in: sum((r) => r.timings.prompt_n), out: sum((r) => r.timings.predicted_n), source: 'library' },
        params: {
          ...params,
          tools: ['get_weather'],
          ...(input.tools ? planToolsParams(input.tools) : {}),
          ...contextParamsForResult(this.loaded),
          maxToolTurns: maxTurns,
          parser: 'llama.rn native (llama.cpp common_chat parser, result.tool_calls)',
          statsSummedOverSteps: steps.length,
          ...thinkingParams('off:api', strip, true, 'llama.rn completion({ enable_thinking: false }) -> chat template kwarg'),
          ...ttftParams('stream', 'first token of the first completion turn'),
          perStep: steps.map((r) => ({ prefillMs: r.timings.prompt_ms, prefillTokens: r.timings.prompt_n, cachedTokens: r.timings.cache_n, decodeMs: r.timings.predicted_ms, outTokens: r.timings.predicted_n })),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlama(this.loaded);
    this.loaded = null;
  }
}
