import { createSessionAsync, type GenerationResult, type ModelSchema } from 'expo-ai';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { EXPO_AI_MODEL_ID, EXPO_AI_TOOL, EXPO_AI_VERSION, assertReady, expoAiBackend, rethrowWithCode, usageTokens } from './common';
import { structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  /** Last raw text snapshot of the stream (partial JSON text on iOS). */
  raw: string;
  json: unknown;
  /** native = provider-constrained output (Apple generation schema); validated = library validation + bounded repairs (Android). */
  parse: 'native' | 'validated' | 'failed';
  valid: boolean;
  validationErrors: string[];
  finishReason: string;
}

const PERSON_SCHEMA: Schema = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    age: { type: 'number' },
    city: { type: 'string' },
  },
  required: ['name', 'age', 'city'],
};

/**
 * expo-ai takes a JSON Schema subset: objects must be closed (`additionalProperties: false`, required in the type), unknown
 * keywords reject (ERR_SCHEMA_UNSUPPORTED), no null / unions / refs / patterns. Converts the subset the bench uses.
 */
export function toModelSchema(s: Schema): ModelSchema {
  const description = s.description;
  const d = description ? { description } : {};
  switch (s.type) {
    case 'string':
      return Array.isArray(s.enum) && s.enum.length
        ? { type: 'string', ...d, enum: s.enum.map(String) as [string, ...string[]] }
        : { type: 'string', ...d };
    case 'number':
    case 'integer':
      return { type: s.type, ...d, ...(s.minimum !== undefined ? { minimum: s.minimum } : {}), ...(s.maximum !== undefined ? { maximum: s.maximum } : {}) };
    case 'boolean':
      return { type: 'boolean', ...d };
    case 'array':
      return {
        type: 'array',
        ...d,
        items: toModelSchema((s.items ?? { type: 'string' }) as Schema),
        ...(s.minItems !== undefined ? { minItems: s.minItems } : {}),
        ...(s.maxItems !== undefined ? { maxItems: s.maxItems } : {}),
      };
    case 'object': {
      const properties: Record<string, ModelSchema> = {};
      for (const [k, v] of Object.entries(s.properties ?? {})) properties[k] = toModelSchema(v);
      const required = Array.isArray(s.required) ? [...s.required] : undefined;
      return { type: 'object', ...d, properties, ...(required ? { required } : {}), additionalProperties: false };
    }
    default:
      throw new Error(`${EXPO_AI_TOOL}: unsupported JSON Schema type ${JSON.stringify(s.type)}`);
  }
}

/**
 * B11: structured output with `session.generateStream(prompt, { schema })`. With `capabilities.constrainedOutput ===
 * 'supported'` (Apple) the schema becomes a Foundation Models `DynamicGenerationSchema` and the result has `format:
 * 'constrained'`; otherwise (Android ML Kit) the package validates the reply and repairs it with bounded extra model calls
 * (`format: 'validated'`). Raw text snapshots stream on iOS (TTFT measurable); the validated value arrives in the final
 * `result` event and is re-validated with jsonschema.
 */
export class ExpoAiStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${EXPO_AI_TOOL}/structured`;
  tool = EXPO_AI_TOOL;
  toolVersion = EXPO_AI_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  defaultModelId = EXPO_AI_MODEL_ID;
  smokeInput = {
    id: 'smoke-person-json',
    input: {
      prompt: 'Extract the person described in this sentence: "Anna is a 34-year-old engineer who lives in Kraków."',
      schema: PERSON_SCHEMA,
      maxNewTokens: 128,
    },
    sanity: (out: unknown) => {
      const o = out as StructuredOutput;
      const j = (o?.json ?? {}) as { name?: unknown; age?: unknown; city?: unknown };
      const pass = !!o && o.valid && /anna/i.test(String(j.name)) && Number(j.age) === 34 && /krak[oó]w/i.test(String(j.city));
      return { pass, note: `parse=${o?.parse} valid=${o?.valid} ${JSON.stringify(o?.json ?? null).slice(0, 80)}` };
    },
  };

  private ready: Awaited<ReturnType<typeof assertReady>> | null = null;

  async load(_model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.ready = await assertReady('structured');
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.ready) throw new Error(`${this.id}: run before load`);
    const schema = toModelSchema(input.schema);
    const request = { schema, maximumOutputTokens: structuredMaxNewTokens(input.maxNewTokens, opts, 256) };
    let result: GenerationResult<unknown> | null = null;
    let snapshots = 0;
    let raw = '';
    let session;
    try {
      session = await createSessionAsync();
    } catch (e) {
      rethrowWithCode(e, `${this.id} createSessionAsync`);
    }
    try {
      for await (const event of session.generateStream(input.prompt, request)) {
        if (event.type === 'text' && event.text) {
          snapshots++;
          if (event.text.length > raw.length) opts.onPartial?.(event.text.slice(raw.length));
          raw = event.text;
        } else if (event.type === 'result') {
          result = event.result;
        }
      }
    } catch (e) {
      rethrowWithCode(e, `${this.id} generateStream`);
    } finally {
      session.dispose();
    }
    if (!result) throw new Error(`${this.id}: stream ended without a result event`);
    const json = result.value;
    const validationErrors = new Validator().validate(json, input.schema).errors.map((er) => er.stack);
    const parse: StructuredOutput['parse'] = result.format === 'constrained' ? 'native' : 'validated';
    return {
      output: { raw, json, parse, valid: validationErrors.length === 0, validationErrors, finishReason: 'stop' },
      meta: {
        backend: expoAiBackend(this.ready.capabilities, result.format === 'constrained' ? ', guided generation (DynamicGenerationSchema)' : ', library validation + repairs'),
        engineMs: null,
        tokens: usageTokens(result.usage),
        params: {
          method: 'createSessionAsync + session.generateStream(prompt, { schema }); value from the result event, re-validated with jsonschema',
          request: { maximumOutputTokens: request.maximumOutputTokens },
          format: result.format,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
          textSnapshots: snapshots,
          packageSchema: schema,
          schema: input.schema,
          capabilities: this.ready.capabilities,
          availability: this.ready.availabilityHistory,
          maxNewTokens: request.maximumOutputTokens,
          ...thinkingParams('n/a', null, false, 'system model (Apple Foundation Models / Gemini Nano), no thinking mode'),
          ...ttftParams('stream', 'first growth of the cumulative text snapshot'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.ready = null;
  }
}
