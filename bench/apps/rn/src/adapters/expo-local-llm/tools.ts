import { createLLMSession, type ToolCallEvent, type ToolDefinition } from 'expo-local-llm';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { LOCAL_LLM_MODEL_ID, LOCAL_LLM_TOOL, LOCAL_LLM_VERSION, assertReady, describeError, generationOptions, localLlmBackend, rethrowWithCode } from './common';
import {
  decodeWrapperToolsInput,
  planToolsParams,
  sentTools,
  SMOKE_WEATHER_PROMPT,
  SMOKE_WEATHER_TOOL,
  smokeWeatherResult,
  smokeWeatherSanity,
  thinkingParams,
  ToolCallRecorder,
  toolNameMode,
  ttftParams,
  type ToolNameMode,
  type WrapperToolsInput,
  type WrapperToolsOutput,
} from '../shared';

/**
 * `documented`: the package's public parameter type, a flat map of `string` (with `enum`) / `number` / `boolean`
 * (`ToolParameterType`); JSON Schema `integer` becomes `number`, and an array or object argument cannot be declared, so
 * it is declared as a plain `string` (listed in `params.undeclarableParams`).
 * `native`: the JSON Schema types are passed through. The iOS code (`GenerationSchemaBuilder`) also builds `integer`,
 * `array` (with `items`) and nested `object` fields, although the TypeScript types and the README do not offer them.
 */
export type ParamTypes = 'documented' | 'native';

type Json = Record<string, unknown>;

function nativeField(s: Json): Json {
  const d = typeof s.description === 'string' ? { description: s.description } : { description: '' };
  switch (s.type) {
    case 'string':
      return Array.isArray(s.enum) && s.enum.length ? { type: 'string', ...d, enum: s.enum.map(String) } : { type: 'string', ...d };
    case 'integer':
    case 'number':
    case 'boolean':
      return { type: s.type, ...d };
    case 'array':
      return { type: 'array', ...d, items: nativeField((s.items ?? { type: 'string' }) as Json) };
    case 'object': {
      const properties: Json = {};
      for (const [k, v] of Object.entries((s.properties ?? {}) as Record<string, Json>)) properties[k] = nativeField(v);
      return { type: 'object', ...d, properties };
    }
    default:
      throw new Error(`${LOCAL_LLM_TOOL}: unsupported JSON Schema type ${JSON.stringify(s.type)}`);
  }
}

export function toToolParameters(parameters: Json | undefined, mode: ParamTypes): { parameters: Json; undeclarable: string[] } {
  const out: Json = {};
  const undeclarable: string[] = [];
  for (const [k, v] of Object.entries(((parameters ?? {}).properties ?? {}) as Record<string, Json>)) {
    if (mode === 'native') {
      out[k] = nativeField(v);
      continue;
    }
    const description = typeof v.description === 'string' ? v.description : '';
    if (v.type === 'string') out[k] = Array.isArray(v.enum) && v.enum.length ? { type: 'string', description, enum: v.enum.map(String) } : { type: 'string', description };
    else if (v.type === 'integer' || v.type === 'number') out[k] = { type: 'number', description };
    else if (v.type === 'boolean') out[k] = { type: 'boolean', description };
    else {
      out[k] = { type: 'string', description };
      undeclarable.push(`${k}:${String(v.type)}`);
    }
  }
  return { parameters: out, undeclarable };
}

/**
 * Tool calling with expo-local-llm on iOS (2026-12-11): `createLLMSession({ tools })`, the low-level path the README
 * describes for callers outside the `useLocalLLM` hook: subscribe to `toolCall`, answer with `resolveToolCall`. Each tool
 * becomes a Foundation Models `Tool` whose arguments are decoded against a generation schema built from `parameters`
 * (guided generation); every declared parameter is required, the package has no optional parameters. The framework owns
 * the loop (stub result fed back, one more answer inside the timed run). Android refuses tools at session creation
 * (ERR_TOOL_NOT_SUPPORTED); `load` probes that first.
 */
export class LocalLlmToolsAdapter implements BenchAdapter<WrapperToolsInput, WrapperToolsOutput> {
  id = `${LOCAL_LLM_TOOL}/tools`;
  tool = LOCAL_LLM_TOOL;
  toolVersion = LOCAL_LLM_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  defaultModelId = LOCAL_LLM_MODEL_ID;
  smokeInput = { id: 'smoke-weather-tool', input: { prompt: SMOKE_WEATHER_PROMPT, maxNewTokens: 256 }, sanity: smokeWeatherSanity };

  private ready: Awaited<ReturnType<typeof assertReady>> | null = null;
  private names: ToolNameMode = 'original';
  private paramTypes: ParamTypes = 'documented';

  private definitions(tools: ReturnType<typeof sentTools>): { defs: ToolDefinition[]; undeclarable: string[] } {
    const undeclarable: string[] = [];
    const defs = tools.map((t) => {
      const p = toToolParameters(t.parameters, this.paramTypes);
      undeclarable.push(...p.undeclarable.map((u) => `${t.name}.${u}`));
      // The handler is required by the type but unused on this path (createLLMSession strips it; the hook is what runs it).
      return { name: t.sent, description: t.description || t.name, parameters: p.parameters, handler: async () => '' } as unknown as ToolDefinition;
    });
    return { defs, undeclarable };
  }

  async load(_model: ModelRef, opts: LoadOpts): Promise<void> {
    this.names = toolNameMode(opts, 'original');
    this.paramTypes = (opts as { paramTypes?: unknown }).paramTypes === 'native' ? 'native' : 'documented';
    try {
      createLLMSession({ tools: this.definitions(sentTools([SMOKE_WEATHER_TOOL], 'original')).defs }).release();
    } catch (e) {
      rethrowWithCode(e, `${this.id} createLLMSession({ tools })`);
    }
    this.ready = await assertReady('tools');
  }

  decodeInput(input: PlanInput): WrapperToolsInput {
    return decodeWrapperToolsInput(input);
  }

  async run(input: WrapperToolsInput, _opts: RunOpts): Promise<RunOutput<WrapperToolsOutput>> {
    if (!this.ready) throw new Error(`${this.id}: run before load`);
    const smoke = !input.tools;
    const declared = sentTools(input.tools ?? [SMOKE_WEATHER_TOOL], this.names);
    const bySent = new Map(declared.map((t) => [t.sent, t.name]));
    const { defs, undeclarable } = this.definitions(declared);
    const rec = new ToolCallRecorder(!smoke);
    const options = generationOptions(input.maxNewTokens ?? 256);
    const handlerErrors: string[] = [];
    let session;
    try {
      session = createLLMSession({ tools: defs, options, toolTimeout: 30 });
    } catch (e) {
      rethrowWithCode(e, `${this.id} createLLMSession({ tools })`);
    }
    const sub = session.addListener('toolCall', (e: ToolCallEvent) => {
      const name = bySent.get(e.toolName) ?? e.toolName;
      rec
        .record(name, e.arguments, smoke ? smokeWeatherResult(e.arguments as Record<string, unknown>) : undefined)
        .then((r) => session.resolveToolCall(e.callId, r))
        .catch((err) => {
          // Later-turn call refused by the recorder (or a resolve failure): reject it, which ends respond().
          if (!rec.stopped) handlerErrors.push(describeError(err));
          try {
            session.rejectToolCall(e.callId, 'stopped after the first model turn');
          } catch (rejectErr) {
            handlerErrors.push(describeError(rejectErr));
          }
        });
    });
    let text = '';
    let loopError: string | null = null;
    try {
      text = await session.respond(input.prompt);
    } catch (e) {
      if (rec.calls.length === 0) rethrowWithCode(e, `${this.id} respond`);
      loopError = rec.stopped ? null : describeError(e);
    } finally {
      sub.remove();
      session.release();
    }
    return {
      output: { toolCalls: rec.calls, text, loopError, libraryToolCalls: [] },
      meta: {
        backend: localLlmBackend(', tools (guided generation of arguments)'),
        engineMs: null,
        ttftMs: null,
        params: {
          api: 'createLLMSession({ tools }) + toolCall event + resolveToolCall + respond; calls recorded in the event listener',
          options,
          toolNamesSentToModel: this.names,
          declaredTools: declared.map((t) => t.sent),
          paramTypes: this.paramTypes,
          undeclarableParams: undeclarable,
          allParametersRequired: true,
          packageTools: defs.map((d) => ({ name: d.name, parameters: d.parameters })),
          handlerErrors,
          capabilities: this.ready.capabilities,
          ...rec.params(),
          ...(input.tools ? { ...planToolsParams(input.tools), toolExecution: 'stub result; the framework owns the loop', singleTurnNote: 'framework-owned loop: the stub result is fed back and the model answers once more inside the timed run' } : {}),
          ...thinkingParams('n/a', null, false, 'system model (Apple Foundation Models), no thinking mode'),
          ...ttftParams('none', 'respond, no stream; see timeToFirstCallMs'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.ready = null;
  }
}
