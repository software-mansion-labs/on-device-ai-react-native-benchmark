import { parseToolCalls, stripToolCalls, toolResultPart, type ToolDefinition } from 'react-native-litert-lm';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { configForResult, LITERT_TOOL, LITERT_VERSION, loadLlm, releaseLlm, statsMeta, type LoadedLlm } from './common';
import { planTools, planToolsParams, stripThinkBlocks, thinkingParams, toolsKey, ttftParams, type PlanTool } from '../shared';

export interface ToolsInput {
  prompt: string;
  maxNewTokens?: number;
  /** D0: plan tools (`payload.tools`); one execute, no tool execution. Omitted = the smoke get_weather tool + loop. */
  tools?: PlanTool[];
}

export interface ToolCallRecord {
  name: string;
  arguments: Record<string, unknown>;
  result: unknown;
}

export interface ToolsOutput {
  toolCalls: ToolCallRecord[];
  /** Final answer with tool-call markers removed (`stripToolCalls`). */
  text: string;
  /** Number of `execute()` calls (1 + tool-result rounds). */
  toolTurns: number;
  /** Raw reply of every step (tool calls appear as `<tool_call>{json}</tool_call>` markers). */
  stepTexts: string[];
  /** `getHistory()` after the loop: structured model turns with `toolCalls` and `'tool'` turns. */
  history: unknown[];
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
};

const TOOLS: ToolDefinition[] = [
  { name: 'get_weather', description: 'Get the current weather in a given city.', parametersJson: JSON.stringify(WEATHER_SCHEMA) },
];

function runTool(name: string, args: Record<string, unknown>): unknown {
  if (name !== 'get_weather') return { error: `unknown tool ${name}` };
  const fahrenheit = args.unit === 'fahrenheit';
  return { ...FAKE_WEATHER, unit: fahrenheit ? 'fahrenheit' : 'celsius', temperature: fahrenheit ? 64 : 18, city: args.city };
}

/**
 * B10: native tool calling. Tools are declared at load (`LLMConfig.tools`, ToolDefinition with `parametersJson`); the
 * LiteRT-LM runtime renders them through the bundle's chat template and parses the model's calls (the Qwen3 bundle
 * declares `supports_function_calling` since its LiteRT-LM 0.18 metadata). The package returns calls as
 * `<tool_call>{"name","arguments"}</tool_call>` markers in the reply; the adapter runs the loop the README shows:
 * `parseToolCalls(reply)` -> fake `get_weather` -> `execute([toolResultPart(name, result)])`, up to 3 executes. Same
 * tool, prompt and sanity as B3 / B9; no prompt-level protocol.
 */
export class LitertToolsAdapter implements BenchAdapter<ToolsInput, ToolsOutput> {
  id = `${LITERT_TOOL}/tools`;
  tool = LITERT_TOOL;
  toolVersion = LITERT_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-litertlm-wi4b32-rt018';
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

  private loaded: LoadedLlm | null = null;
  private model: ModelRef | null = null;
  private loadOpts: LoadOpts = {};
  /** Plan tools the engine was loaded with (undefined = smoke tool). */
  private loadedTools: PlanTool[] | undefined = undefined;
  /** Untimed reload for a new plan tool set (ms), reported in the next result's params. */
  private toolsReloadMs: number | null = null;
  private toolsReloads = 0;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.model = model;
    this.loadOpts = opts;
    this.loadedTools = undefined;
    this.loaded = await loadLlm(model, opts, { tools: TOOLS });
  }

  /**
   * LiteRT-LM takes tools only in LLMConfig at loadModel(). A different `payload.tools` set (every BFCL item) therefore
   * reloads the engine here, outside the timed run; the reload time is reported as params.toolsReloadMs.
   */
  async beforeRun(input?: ToolsInput): Promise<void> {
    this.toolsReloadMs = null;
    if (this.model && toolsKey(input?.tools) !== toolsKey(this.loadedTools)) {
      const t0 = Date.now();
      await releaseLlm(this.loaded);
      this.loaded = null;
      const defs: ToolDefinition[] = input?.tools
        ? input.tools.map((t) => ({ name: t.name, description: t.description ?? '', parametersJson: JSON.stringify(t.parameters ?? {}) }))
        : TOOLS;
      this.loaded = await loadLlm(this.model, this.loadOpts, { tools: defs });
      this.loadedTools = input?.tools;
      this.toolsReloadMs = Date.now() - t0;
      this.toolsReloads++;
    }
    this.loaded?.llm.resetConversation();
  }

  decodeInput(input: PlanInput): ToolsInput {
    const payload = (input.payload ?? {}) as Partial<ToolsInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens, tools: planTools(input.payload) };
  }

  async run(input: ToolsInput, opts: RunOpts): Promise<RunOutput<ToolsOutput>> {
    if (!this.loaded) throw new Error(`${this.id}: run before load`);
    if (toolsKey(input.tools) !== toolsKey(this.loadedTools)) throw new Error(`${this.id}: loaded tools differ from the input tools (beforeRun not called?)`);
    const { llm, config } = this.loaded;
    const options = { maxOutputTokens: input.maxNewTokens ?? 256, thinking: config.thinking };
    const maxSteps = input.tools ? 1 : MAX_STEPS;
    const calls: ToolCallRecord[] = [];
    const stepTexts: string[] = [];
    const perStep: unknown[] = [];
    let engineMs = 0;
    let tout = 0;
    let reply = await llm.execute([{ type: 'text', text: input.prompt }], (t) => { if (t) opts.onPartial?.(t); }, options);
    for (let step = 1; ; step++) {
      stepTexts.push(reply);
      const st = statsMeta(llm);
      engineMs += st.engineMs ?? 0;
      tout += st.tokens?.out ?? 0;
      const parsed = parseToolCalls(reply);
      perStep.push({ toolCalls: parsed, stats: st.stats });
      if (input.tools) {
        // Plan tools (BFCL): record the first execute's calls, run nothing.
        for (const c of parsed) calls.push({ name: c.name, arguments: c.arguments, result: null });
        break;
      }
      if (parsed.length === 0 || step >= maxSteps) break;
      const results = parsed.map((c) => {
        const result = runTool(c.name, c.arguments);
        calls.push({ name: c.name, arguments: c.arguments, result });
        return toolResultPart(c.name, result);
      });
      reply = await llm.execute(results, undefined, options);
    }
    const strip = stripThinkBlocks(stripToolCalls(reply));
    const st = { tokens: { out: tout || null } };
    let history: unknown[] = [];
    try {
      history = llm.getHistory();
    } catch { /* not available */ }
    return {
      output: { toolCalls: calls, text: strip.text, toolTurns: stepTexts.length, stepTexts, history },
      meta: {
        backend: this.loaded.backend,
        engineMs: engineMs || null,
        tokens: { in: null, out: tout || null, source: 'library' },
        params: {
          loop: input.tools ? 'single execute -> parseToolCalls (plan tools, no execution)' : 'execute -> parseToolCalls -> toolResultPart -> execute (README "Tool calling"), max 3 executes',
          tools: input.tools ? input.tools.map((t) => t.name) : TOOLS,
          ...(input.tools ? { ...planToolsParams(input.tools), toolsReloadMs: this.toolsReloadMs, toolsReloadsInProcess: this.toolsReloads } : {}),
          config: configForResult(config),
          executeOptions: options,
          perStep,
          ...this.loaded.facts,
          ...thinkingParams(config.thinking?.enabled ? 'on' : 'off:api', strip, st.tokens?.out != null, 'LiteRT-LM ExecuteOptions/LLMConfig thinking: { enabled } (bundle chat template enable_thinking)'),
          ...ttftParams('stream', 'first token of the first execute'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlm(this.loaded);
    this.loaded = null;
    this.model = null;
    this.loadedTools = undefined;
  }
}
