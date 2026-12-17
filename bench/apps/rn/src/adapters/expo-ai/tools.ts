import { createSessionAsync, type GenerationResult, type ModelSchema } from 'expo-ai';
import type { Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { EXPO_AI_MODEL_ID, EXPO_AI_TOOL, EXPO_AI_VERSION, assertReady, describeError, expoAiBackend, rethrowWithCode, usageTokens } from './common';
import { toModelSchema } from './structured';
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
  ttftParams,
  type WrapperToolsInput,
  type WrapperToolsOutput,
} from '../shared';

/** Tool arguments as an expo-ai closed object schema; `required` keeps only declared properties (the package rejects others). */
function toToolSchema(parameters: Record<string, unknown> | undefined): ModelSchema {
  const p = (parameters ?? {}) as Schema;
  const properties = (p.properties ?? {}) as Record<string, Schema>;
  const required = Array.isArray(p.required) ? p.required.filter((k) => Object.prototype.hasOwnProperty.call(properties, k)) : undefined;
  return toModelSchema({ type: 'object', properties, ...(required ? { required } : {}) } as Schema);
}

/**
 * Tool calling with expo-ai (2026-12-11): `createSessionAsync({ tools })` + `session.generateStream(prompt)`. On Apple
 * (`runtimeToolDeclarations: supported`) the tools become Foundation Models tools and the framework owns the loop; the
 * package validates the arguments and calls our `execute`. Two package rules shape the input: tool names must match
 * `^[A-Za-z_][A-Za-z0-9_]{0,63}$` (BFCL names with a dot are sent with `_`; results carry the original name) and the
 * argument schema must be the package's closed subset (`toModelSchema`: `default` / `optional` keywords dropped,
 * `additionalProperties: false` added). No sampling control (docs finding 2), so runs are not deterministic.
 */
export class ExpoAiToolsAdapter implements BenchAdapter<WrapperToolsInput, WrapperToolsOutput> {
  id = `${EXPO_AI_TOOL}/tools`;
  tool = EXPO_AI_TOOL;
  toolVersion = EXPO_AI_VERSION;
  family = 'tools' as const;
  variant = 'main' as const;
  defaultModelId = EXPO_AI_MODEL_ID;
  smokeInput = { id: 'smoke-weather-tool', input: { prompt: SMOKE_WEATHER_PROMPT, maxNewTokens: 256 }, sanity: smokeWeatherSanity };

  private ready: Awaited<ReturnType<typeof assertReady>> | null = null;

  async load(_model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.ready = await assertReady('tools');
  }

  decodeInput(input: PlanInput): WrapperToolsInput {
    return decodeWrapperToolsInput(input);
  }

  async run(input: WrapperToolsInput, _opts: RunOpts): Promise<RunOutput<WrapperToolsOutput>> {
    if (!this.ready) throw new Error(`${this.id}: run before load`);
    const smoke = !input.tools;
    const declared = sentTools(input.tools ?? [SMOKE_WEATHER_TOOL], 'underscore');
    const rec = new ToolCallRecorder(!smoke);
    const tools = declared.map((t) => ({
      name: t.sent,
      description: t.description || t.name,
      inputSchema: toToolSchema(t.parameters),
      execute: (args: unknown) => rec.record(t.name, args, smoke ? smokeWeatherResult(args as Record<string, unknown>) : undefined),
    }));
    const request = { maximumOutputTokens: input.maxNewTokens ?? 256, maximumToolCalls: 4 };
    let result: GenerationResult<string> | null = null;
    let text = '';
    let loopError: string | null = null;
    const events: Array<{ type: string; toolName: string }> = [];
    let session;
    try {
      session = await createSessionAsync({ tools: tools as never });
    } catch (e) {
      rethrowWithCode(e, `${this.id} createSessionAsync({ tools })`);
    }
    try {
      for await (const event of session.generateStream(input.prompt, request)) {
        if (event.type === 'text' && event.text) {
          text = event.text;
        } else if (event.type === 'tool-start' || event.type === 'tool-end') {
          events.push({ type: event.type, toolName: event.toolName });
        } else if (event.type === 'result') {
          result = event.result as GenerationResult<string>;
        }
      }
    } catch (e) {
      // The loop failed after a call had been handed to us (for example the tool-call limit): the first turn stays.
      if (rec.calls.length === 0) rethrowWithCode(e, `${this.id} generateStream`);
      loopError = rec.stopped ? null : describeError(e);
    } finally {
      session.dispose();
    }
    if (result && typeof result.value === 'string') text = result.value;
    return {
      output: { toolCalls: rec.calls, text, loopError, libraryToolCalls: events },
      meta: {
        backend: expoAiBackend(this.ready.capabilities, ', native tools (guided generation of arguments)'),
        engineMs: null,
        ttftMs: null,
        tokens: result ? usageTokens(result.usage) : undefined,
        params: {
          api: 'createSessionAsync({ tools }) + session.generateStream(prompt, { maximumToolCalls }); calls recorded in execute',
          request,
          sampling: 'package default (no sampling control in expo-ai 0.1.2)',
          toolNamesSentToModel: 'underscore',
          declaredTools: declared.map((t) => t.sent),
          packageSchemas: tools.map((t) => t.inputSchema),
          capabilities: this.ready.capabilities,
          availability: this.ready.availabilityHistory,
          ...rec.params(),
          ...(input.tools ? { ...planToolsParams(input.tools), toolExecution: 'stub result; the framework owns the loop', singleTurnNote: 'framework-owned loop: the stub result is fed back and the model answers once more inside the timed run' } : {}),
          ...thinkingParams('n/a', null, false, 'system model (Apple Foundation Models / Gemini Nano), no thinking mode'),
          ...ttftParams('none', 'text snapshots arrive only after the tool call; see timeToFirstCallMs'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.ready = null;
  }
}
