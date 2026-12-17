import { createAppleProvider } from '@react-native-ai/apple';
import { generateText, jsonSchema, tool, type JSONSchema7, type ToolSet } from 'ai';
import type { Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { APPLE_TOOL, APPLE_VERSION, appleBackend, assertFoundationModelsAvailable } from './common';
import { withObjectTitles } from './structured';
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
 * Tool calling with Apple Foundation Models through the package's AI SDK provider (2026-12-11). Tools go in twice, as
 * the README shows: `createAppleProvider({ availableTools })` and `generateText({ tools })`. The native side wraps each
 * one in a Foundation Models `Tool` (`JSITool`); the framework decides on the call, decodes the arguments against the
 * tool's generation schema (guided generation) and calls back into JS, where the provider runs our `execute`. The
 * framework owns the loop: after the stub result it generates a final answer inside the same call, so the timed run is
 * more than one model turn (`timeToFirstCallMs` is the time to the call). Calls are recorded in `execute`.
 * Object schemas get a `title` (the package names generation-schema objects after it, structured.ts).
 */
export class AppleToolsAdapter implements BenchAdapter<WrapperToolsInput, WrapperToolsOutput> {
  id = `${APPLE_TOOL}/tools`;
  tool = APPLE_TOOL;
  toolVersion = APPLE_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  platforms: Array<'ios' | 'android'> = ['ios'];
  defaultModelId = 'apple-foundation-models-system';
  smokeInput = { id: 'smoke-weather-tool', input: { prompt: SMOKE_WEATHER_PROMPT, maxNewTokens: 256 }, sanity: smokeWeatherSanity };

  private model: ModelRef | null = null;
  private names: ToolNameMode = 'original';

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    assertFoundationModelsAvailable();
    this.names = toolNameMode(opts, 'original');
    this.model = model;
  }

  decodeInput(input: PlanInput): WrapperToolsInput {
    return decodeWrapperToolsInput(input);
  }

  async run(input: WrapperToolsInput, _opts: RunOpts): Promise<RunOutput<WrapperToolsOutput>> {
    if (!this.model) throw new Error(`${this.id}: run before load`);
    const smoke = !input.tools;
    const declared = sentTools(input.tools ?? [SMOKE_WEATHER_TOOL], this.names);
    const rec = new ToolCallRecorder(!smoke);
    const set: ToolSet = {};
    for (const t of declared) {
      const schema = withObjectTitles((t.parameters ?? { type: 'object', properties: {} }) as Schema, `${t.sent.replace(/[^A-Za-z0-9_]/g, '_')}_args`);
      set[t.sent] = tool({
        description: t.description ?? '',
        inputSchema: jsonSchema(schema as JSONSchema7),
        execute: async (args: unknown) => rec.record(t.name, args, smoke ? smokeWeatherResult(args as Record<string, unknown>) : undefined),
      }) as unknown as ToolSet[string];
    }
    const params = { temperature: 0, maxOutputTokens: input.maxNewTokens ?? 256 };
    const provider = createAppleProvider({ availableTools: set as never });
    let text = '';
    let loopError: string | null = null;
    let libraryToolCalls: unknown[] = [];
    try {
      const result = await generateText({ model: provider(), prompt: input.prompt, tools: set, ...params });
      text = result.text ?? '';
      try {
        const parts = (result.steps ?? []).flatMap((s) => (s.content ?? []) as Array<Record<string, unknown>>);
        libraryToolCalls = parts.filter((p) => p.type === 'tool-call' || p.type === 'tool-result').map((p) => ({ type: p.type, toolName: p.toolName, input: p.input, output: p.output }));
      } catch {
        libraryToolCalls = [];
      }
    } catch (e) {
      // The framework's loop failed after it had already handed us a call: the first turn is recorded, keep it.
      if (rec.calls.length === 0) throw e;
      loopError = rec.stopped ? null : e instanceof Error ? e.message : String(e);
    }
    return {
      output: { toolCalls: rec.calls, text, loopError, libraryToolCalls },
      meta: {
        backend: appleBackend('FoundationModels SystemLanguageModel.default, tools (guided generation of arguments)'),
        engineMs: null,
        ttftMs: null,
        params: {
          ...params,
          api: 'createAppleProvider({ availableTools }) + ai.generateText({ tools }); calls recorded in execute',
          sampling: 'greedy (native default when topK/topP unset)',
          toolNamesSentToModel: this.names,
          declaredTools: declared.map((t) => t.sent),
          schemaTitles: 'added by the adapter (withObjectTitles)',
          ...rec.params(),
          ...(input.tools ? { ...planToolsParams(input.tools), toolExecution: 'stub result; the framework owns the loop', singleTurnNote: 'framework-owned loop: the stub result is fed back and the model answers once more inside the timed run' } : {}),
          ...thinkingParams('n/a', null, false, 'Apple Foundation Models (no thinking mode)'),
          ...ttftParams('none', 'generateText, no stream; see timeToFirstCallMs'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}
