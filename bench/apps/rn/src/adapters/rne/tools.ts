import { createLLMChatSession, llm, type LLMChatSession } from 'react-native-executorch';
import { jsonrepair } from 'jsonrepair';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { RNE_VERSION, llmModelPaths, rneBackend, stripThink } from './common';
import { HAMMER_TOOL_STOP_REGEX, QWEN_TOOL_STOP_REGEX, parseHammerToolCalls, parseQwenToolCalls as parseQwenToolCallsExample } from './toolsExample';
import { planTools, planToolsParams, stripThinkBlocks, thinkingParams, toolsKey, ttftParams, type PlanTool } from '../shared';

type LLMGenerationConfig = NonNullable<Parameters<LLMChatSession['sendMessage']>[2]>;
type ToolDefinition = llm.ToolDefinition;
type ToolCall = llm.ToolCall;
type ToolParserResult = llm.ToolParserResult;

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
  /** Tool calls the session executed, in order (name + parsed arguments + what execute() returned). */
  toolCalls: ToolCallRecord[];
  /** Final assistant text (after the last tool turn). */
  text: string;
  finishReason: string;
  /** Number of generation steps (= result.stats.length): 1 + number of tool rounds. */
  toolTurns: number;
  /** Raw text of every generation step as seen by the parser (before tool-call extraction). */
  rawSteps: string[];
  /** Tool-call blocks that were found but could not be parsed as JSON. */
  parseErrors: string[];
}

const BASE_GEN: LLMGenerationConfig = { temperature: 0, topK: 1, enableThinking: false };
const MAX_TOOL_TURNS = 3;

/** Fixed fake weather so the smoke result is deterministic. */
const FAKE_WEATHER = { temperature: 18, unit: 'celsius', condition: 'cloudy' };

const TOOL_CALL_RE = /<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>|$)/g;

/**
 * RNE 0.11.0 ships only the `ToolParser` type, no parser. Qwen3's chat template (tokenizer_config.json)
 * tells the model to answer with `<tool_call>\n{"name": ..., "arguments": {...}}\n</tool_call>`, one block
 * per call; this parses that format (JSON.parse, then jsonrepair as a fallback). An unterminated last block
 * is accepted because generation may stop right after the JSON.
 */
export function parseQwenToolCalls(text: string, parseErrors?: string[]): ToolParserResult | undefined {
  const clean = stripThink(text);
  if (!clean.includes('<tool_call>')) return undefined;
  const toolCalls: ToolCall[] = [];
  for (const m of clean.matchAll(TOOL_CALL_RE)) {
    const body = m[1].trim();
    if (!body) continue;
    let obj: unknown;
    try {
      obj = JSON.parse(body);
    } catch {
      try { obj = JSON.parse(jsonrepair(body)); } catch { parseErrors?.push(body); continue; }
    }
    const o = obj as { name?: unknown; arguments?: unknown; parameters?: unknown };
    let args = o.arguments ?? o.parameters ?? {};
    if (typeof args === 'string') {
      try { args = JSON.parse(args); } catch { args = { _raw: args }; }
    }
    if (typeof o.name !== 'string' || typeof args !== 'object' || args === null) {
      parseErrors?.push(body);
      continue;
    }
    toolCalls.push({ id: `call_${toolCalls.length}`, type: 'function', function: { name: o.name, arguments: args as Record<string, unknown> } });
  }
  if (toolCalls.length === 0) return undefined;
  const textContent = clean.replace(TOOL_CALL_RE, '').trim();
  return { toolCalls, textContent };
}

/**
 * A5: react-native-executorch tool calling through `createLLMChatSession(..., { toolOpts })`.
 * The session renders the tools into the Qwen3 chat template, calls our parser on every generation step,
 * runs `execute()` itself and feeds the result back as a `tool` message. Fresh session per run, like llm.ts.
 */
export class RneToolsAdapter implements BenchAdapter<ToolsInput, ToolsOutput> {
  id = 'react-native-executorch/tools';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-rne-xnnpack-8da4w';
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

  private session: LLMChatSession | null = null;
  protected model: ModelRef | null = null;
  private used = false;
  /** Per-run state the tool callbacks and the parser write into. */
  private calls: ToolCallRecord[] = [];
  private rawSteps: string[] = [];
  private parseErrors: string[] = [];
  /** Plan tools the current session was created with (undefined = smoke tool). */
  private sessionTools: PlanTool[] | undefined = undefined;
  /** Parser handed to `toolOpts.parseToolCalls`, the session's stop pattern and the note written to the result. */
  protected parser: (text: string, parseErrors: string[]) => ToolParserResult | undefined = parseQwenToolCalls;
  protected stopRegex: RegExp | undefined = undefined;
  protected parserNote = 'adapter: Qwen <tool_call>{json}</tool_call> (RNE 0.11.0 has no built-in parser)';

  /**
   * Per-run additions of a subclass: extra generation config (the `constraints` callback) and what to record
   * (`finish` is called after the turn, for values that exist only then).
   */
  protected async prepareRun(_input: ToolsInput): Promise<{ genConfig?: Partial<LLMGenerationConfig>; params?: Record<string, unknown>; finish?: () => Promise<Record<string, unknown>> }> {
    return {};
  }

  protected tools(plan?: PlanTool[]): ToolDefinition[] {
    if (plan) {
      // BFCL: one turn (maxToolTurns 1). Calls are recorded by the parser callback; execute() only returns a stub
      // because the session calls it before it ends the turn.
      return plan.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description ?? '', parameters: t.parameters as never },
        execute: () => 'not executed (single-turn measurement)',
      })) as ToolDefinition[];
    }
    return [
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
        execute: (args) => {
          const result = { ...FAKE_WEATHER, unit: args.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius', city: args.city };
          if (result.unit === 'fahrenheit') result.temperature = 64;
          this.calls.push({ name: 'get_weather', arguments: args, result });
          return JSON.stringify(result);
        },
      },
    ];
  }

  private async createSession(model: ModelRef, plan?: PlanTool[]): Promise<LLMChatSession> {
    this.sessionTools = plan;
    return createLLMChatSession(llmModelPaths(model), {
      generationConfig: BASE_GEN,
      ...(this.stopRegex ? { stopRegex: this.stopRegex } : {}),
      toolOpts: {
        tools: this.tools(plan),
        maxToolTurns: plan ? 1 : MAX_TOOL_TURNS,
        parseToolCalls: (text) => {
          this.rawSteps.push(text);
          const parsed = this.parser(text, this.parseErrors);
          if (plan && this.rawSteps.length === 1) {
            for (const tc of parsed?.toolCalls ?? []) this.calls.push({ name: tc.function.name, arguments: tc.function.arguments as Record<string, unknown>, result: null });
          }
          return parsed;
        },
      },
    });
  }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.session = await this.createSession(model);
    this.model = model;
    this.used = false;
  }

  async beforeRun(input?: ToolsInput): Promise<void> {
    if (!this.model) return;
    const changed = toolsKey(input?.tools) !== toolsKey(this.sessionTools);
    if (!this.used && !changed) return;
    this.session?.dispose();
    this.session = await this.createSession(this.model, input?.tools);
    this.used = false;
  }

  decodeInput(input: PlanInput): ToolsInput {
    const payload = (input.payload ?? {}) as Partial<ToolsInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens, tools: planTools(input.payload) };
  }

  async run(input: ToolsInput, opts: RunOpts): Promise<RunOutput<ToolsOutput>> {
    if (!this.session || !this.model) throw new Error('rne/tools: run before load');
    if (toolsKey(input.tools) !== toolsKey(this.sessionTools)) throw new Error('rne/tools: session tools differ from the input tools (beforeRun not called?)');
    this.used = true;
    this.calls = [];
    this.rawSteps = [];
    this.parseErrors = [];
    const extra = await this.prepareRun(input);
    const genConfig: LLMGenerationConfig = { ...BASE_GEN, maxNewTokens: input.maxNewTokens ?? 256, ...extra.genConfig };
    const result = await this.session.sendMessage(input.prompt, (token) => opts.onPartial?.(token), genConfig);
    const extraParams = { ...extra.params, ...(extra.finish ? await extra.finish() : {}) };
    const last = result.messages[result.messages.length - 1];
    const lastText = last?.role === 'assistant' && typeof last.content === 'string' ? last.content : '';
    const sum = (f: (s: (typeof result.stats)[number]) => number) => result.stats.reduce((a, s) => a + f(s), 0);
    const n = result.stats.length;
    const strip = stripThinkBlocks(lastText);
    return {
      output: {
        toolCalls: this.calls,
        text: strip.text,
        finishReason: result.finishReason,
        toolTurns: n,
        rawSteps: this.rawSteps,
        parseErrors: this.parseErrors,
      },
      meta: {
        backend: rneBackend(this.model),
        engineMs: n ? sum((s) => s.prefill.durationMs + s.durationMs) : null,
        prefillMs: n ? sum((s) => s.prefill.durationMs) : null,
        decodeMs: n ? sum((s) => s.durationMs) : null,
        tokens: n ? { in: sum((s) => s.prefill.numTokens), out: sum((s) => s.numTokens), source: 'library' } : undefined,
        params: {
          ...genConfig,
          constraints: undefined,
          freshSessionPerRun: true,
          ...extraParams,
          maxToolTurns: input.tools ? 1 : MAX_TOOL_TURNS,
          tools: ['get_weather'],
          ...(input.tools ? { ...planToolsParams(input.tools), singleTurnNote: 'maxToolTurns 1: RNE still runs execute() (stub) and prefills the assistant + tool messages at the end of the turn, inside the timed run' } : {}),
          parser: this.parserNote,
          stopRegex: this.stopRegex ? String(this.stopRegex) : null,
          statsSummedOverSteps: n,
          ...thinkingParams('off:api', strip, n > 0, 'RNE generationConfig enableThinking: false (chat template)'),
          ...ttftParams('stream', 'first token of the first turn'),
          perStep: result.stats.map((s) => ({ prefillMs: s.prefill.durationMs, prefillTokens: s.prefill.numTokens, decodeMs: s.durationMs, outTokens: s.numTokens })),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.session?.dispose();
    this.session = null;
    this.model = null;
  }
}

/** First balanced `{...}` object of `s` starting at `start` (string-aware), or null when it never closes. */
function firstObject(s: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * A parser as tolerant as the ones the other runtimes have built in (llama.cpp's Hermes parser, used by llama.rn and
 * `@react-native-ai/llama`, takes a call with or without the `<tool_call>` tags): every `{"name": ..., "arguments":
 * {...}}` object in the text counts as a call, tagged or bare, and text after the object's closing brace is ignored.
 * JSON.parse first, jsonrepair as a fallback.
 */
export function parseQwenToolCallsLenient(text: string, parseErrors?: string[]): ToolParserResult | undefined {
  const clean = stripThink(text);
  const toolCalls: ToolCall[] = [];
  const open = /\{\s*"name"\s*:/g;
  let m: RegExpExecArray | null;
  let rest = clean;
  while ((m = open.exec(clean)) !== null) {
    const body = firstObject(clean, m.index);
    if (!body) break;
    open.lastIndex = m.index + body.length;
    let obj: unknown;
    try {
      obj = JSON.parse(body);
    } catch {
      try { obj = JSON.parse(jsonrepair(body)); } catch { parseErrors?.push(body); continue; }
    }
    const o = obj as { name?: unknown; arguments?: unknown; parameters?: unknown };
    let args = o.arguments ?? o.parameters ?? {};
    if (typeof args === 'string') {
      try { args = JSON.parse(args); } catch { args = { _raw: args }; }
    }
    if (typeof o.name !== 'string' || typeof args !== 'object' || args === null) {
      parseErrors?.push(body);
      continue;
    }
    toolCalls.push({ id: `call_${toolCalls.length}`, type: 'function', function: { name: o.name, arguments: args as Record<string, unknown> } });
    rest = rest.replace(body, '');
  }
  if (toolCalls.length === 0) return undefined;
  return { toolCalls, textContent: rest.replace(/<\/?tool_call>/g, '').trim() };
}

/**
 * The same adapter with the tool-call parser and the stop pattern of the library's own example app
 * (apps/nlp, tag v0.11.0; see toolsExample.ts) in place of the adapter's parser. Everything else is unchanged:
 * same tools in the chat template, greedy decoding, no system prompt, one turn. Differences against the default
 * adapter: the example parser needs the closing `</tool_call>` tag and does no JSON repair, and generation stops at
 * the first `</tool_call>` or `<|im_end|>`.
 */
export class RneToolsExampleAdapter extends RneToolsAdapter {
  id = 'react-native-executorch/tools-example';
  protected parser = (text: string): ToolParserResult | undefined => parseQwenToolCallsExample(text);
  protected stopRegex: RegExp | undefined = QWEN_TOOL_STOP_REGEX;
  protected parserNote = 'RNE example app (apps/nlp/constants/llm.ts, v0.11.0): parseQwenToolCalls + QWEN_TOOL_STOP_REGEX';
}

/**
 * The same adapter set up as close to the other runtimes as the library allows: the tolerant parser above and the
 * example app's stop pattern (the other runtimes also end the turn after the call). Prompt, tools, decoding and the
 * single turn are those of the default adapter and of the llama.rn adapter.
 */
export class RneToolsLenientAdapter extends RneToolsAdapter {
  id = 'react-native-executorch/tools-lenient';
  protected parser = parseQwenToolCallsLenient;
  protected stopRegex: RegExp | undefined = QWEN_TOOL_STOP_REGEX;
  protected parserNote = 'adapter: tolerant Qwen parser (call object with or without <tool_call> tags, trailing text ignored) + QWEN_TOOL_STOP_REGEX of the RNE example app';
}

/**
 * Hammer 2.1 1.5B, the function-calling model of the RNE catalogue (MadeAgents, a fine-tune of Qwen2.5-Coder 1.5B,
 * CC BY-NC 4.0), with the parser and the stop pattern the library's example app uses for it. The model's own chat
 * template carries the tool instructions and asks for a JSON list of calls; prompt, tools, greedy decoding and the
 * single turn are those of the other tool adapters. No grammar: the grammar adapter is written for Qwen's format.
 */
export class RneToolsHammerAdapter extends RneToolsAdapter {
  id = 'react-native-executorch/tools-hammer';
  defaultModelId = 'hammer2.1-1.5b-rne-xnnpack-8da4w';
  protected parser = (text: string): ToolParserResult | undefined => parseHammerToolCalls(text);
  protected stopRegex: RegExp | undefined = HAMMER_TOOL_STOP_REGEX;
  protected parserNote = 'RNE example app (apps/nlp/constants/llm.ts, v0.11.0): parseHammerToolCalls + HAMMER_TOOL_STOP_REGEX';
}

/**
 * Hammer answers with a JSON list of calls, bare or in a code block. With RNE's tool definitions in the prompt
 * (`{ type: 'function', function: {...} }`) it wraps most calls the same way, which the example app's parser does not
 * unwrap. This parser takes both shapes; JSON.parse first, jsonrepair as a fallback.
 */
export function parseHammerToolCallsLenient(text: string, parseErrors?: string[]): ToolParserResult | undefined {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/) ?? text.match(/\[\s*\{[\s\S]*\}\s*\]/) ?? text.match(/\[\s*\]/);
  const body = m ? (m[1] ?? m[0]) : text.trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    try { parsed = JSON.parse(jsonrepair(body)); } catch { parseErrors?.push(body); return undefined; }
  }
  if (!Array.isArray(parsed)) return undefined;
  const toolCalls: ToolCall[] = [];
  for (const raw of parsed) {
    let item = raw as { name?: unknown; arguments?: unknown; parameters?: unknown; function?: unknown };
    if (item && typeof item === 'object' && item.function && typeof item.function === 'object') item = item.function as typeof item;
    if (!item || typeof item !== 'object' || typeof item.name !== 'string') continue;
    let args = item.arguments ?? item.parameters ?? {};
    if (typeof args === 'string') {
      try { args = JSON.parse(args); } catch { args = {}; }
    }
    toolCalls.push({ id: `call_${toolCalls.length}`, type: 'function', function: { name: item.name, arguments: (typeof args === 'object' && args !== null ? args : {}) as Record<string, unknown> } });
  }
  const textContent = text.replace(m ? m[0] : body, '').trim();
  return { toolCalls, textContent: textContent || undefined };
}

/** Hammer 2.1 with the tolerant parser above (the like-for-like row) and the example app's stop pattern. */
export class RneToolsHammerLenientAdapter extends RneToolsHammerAdapter {
  id = 'react-native-executorch/tools-hammer-lenient';
  protected parser = parseHammerToolCallsLenient;
  protected parserNote = 'adapter: tolerant Hammer parser (list of calls, each bare or wrapped in { type, function }) + HAMMER_TOOL_STOP_REGEX of the RNE example app';
}

