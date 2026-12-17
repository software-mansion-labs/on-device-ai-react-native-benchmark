import {
  createLLMSession,
  validateSchema,
  validateStructuredOutput,
  type PartialEvent,
  type Schema as LocalSchema,
  type SchemaField,
  type TokenEvent,
} from 'expo-local-llm';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import {
  LOCAL_LLM_MODEL_ID,
  LOCAL_LLM_TOOL,
  LOCAL_LLM_VERSION,
  assertReady,
  generationOptions,
  localLlmBackend,
  rethrowWithCode,
} from './common';
import { structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  raw: string;
  json: unknown;
  /** native = constrained decoding (Foundation Models generation schema) and the JSON parsed; failed = it did not. */
  parse: 'native' | 'failed';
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
 * The package takes its own schema format (`Record<field, {type, description?, enum?, items?, properties?}>`, every field
 * required, no extra properties), not JSON Schema. Converts the JSON Schema subset the bench uses (object root with
 * properties; string / number / integer / boolean / array / object; string enums).
 */
export function toLocalSchema(schema: Schema): LocalSchema {
  if (schema.type !== 'object' || !schema.properties) throw new Error(`${LOCAL_LLM_TOOL}: root schema must be an object with properties`);
  const field = (s: Schema): SchemaField => {
    const description = s.description;
    switch (s.type) {
      case 'string':
        return Array.isArray(s.enum) ? { type: 'string', description, enum: s.enum.map(String) } : { type: 'string', description };
      case 'number':
      case 'integer':
      case 'boolean':
        return { type: s.type, description };
      case 'array':
        return { type: 'array', description, items: field((s.items ?? { type: 'string' }) as Schema) };
      case 'object':
        return { type: 'object', description, properties: toLocalSchema(s) };
      default:
        throw new Error(`${LOCAL_LLM_TOOL}: unsupported JSON Schema type ${JSON.stringify(s.type)}`);
    }
  };
  const out: LocalSchema = {};
  for (const [k, v] of Object.entries(schema.properties)) out[k] = field(v);
  const check = validateSchema(out);
  if (!check.ok) throw new Error(`${LOCAL_LLM_TOOL}: converted schema invalid: ${JSON.stringify(check.errors)}`);
  return out;
}

/**
 * B8: structured output with `createLLMSession({ responseFormat: 'json', schema })` + `streamResponse`. On iOS the schema
 * becomes a Foundation Models `DynamicGenerationSchema` (constrained decoding, guided generation) and the package streams
 * partial JSON (`partial` events), so unlike B1 TTFT is measurable. The final text is parsed and checked with the package's
 * `validateStructuredOutput`, then re-validated with jsonschema. Android rejects `responseFormat: 'json'` in the native
 * session constructor (ERR_RESPONSE_FORMAT_NOT_SUPPORTED); `load` probes that before the availability check so the result
 * carries the structural limitation, not only "Gemini Nano unavailable".
 */
export class LocalLlmStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${LOCAL_LLM_TOOL}/structured`;
  tool = LOCAL_LLM_TOOL;
  toolVersion = LOCAL_LLM_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  defaultModelId = LOCAL_LLM_MODEL_ID;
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
    // Probe: does the platform accept a JSON-mode session at all (Android: no, rejected natively at construction)?
    try {
      createLLMSession({ responseFormat: 'json', schema: toLocalSchema(PERSON_SCHEMA) }).release();
    } catch (e) {
      rethrowWithCode(e, `${this.id} createLLMSession({ responseFormat: 'json' })`);
    }
    this.ready = await assertReady('structured');
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.ready) throw new Error(`${this.id}: run before load`);
    const options = generationOptions(structuredMaxNewTokens(input.maxNewTokens, opts, 256));
    const schema = toLocalSchema(input.schema);
    const session = createLLMSession({ responseFormat: 'json', schema, options });
    let partials = 0;
    const subs = [
      session.addListener('partial', (e: PartialEvent) => {
        partials++;
        opts.onPartial?.(e.json);
      }),
      session.addListener('token', (e: TokenEvent) => {
        if (e.token) opts.onPartial?.(e.token);
      }),
    ];
    let raw: string;
    try {
      raw = await session.streamResponse(input.prompt);
    } catch (e) {
      rethrowWithCode(e, `${this.id} streamResponse`);
    } finally {
      subs.forEach((s) => s.remove());
      session.release();
    }
    let json: unknown = null;
    let parse: StructuredOutput['parse'] = 'native';
    const validationErrors: string[] = [];
    try {
      json = JSON.parse(raw);
      const pkg = validateStructuredOutput(json, schema);
      if (!pkg.ok) validationErrors.push(...pkg.errors.map((er) => `package: ${er.path}: ${er.message}`));
      validationErrors.push(...new Validator().validate(json, input.schema).errors.map((er) => er.stack));
    } catch (e) {
      parse = 'failed';
      validationErrors.push(`JSON.parse: ${(e as Error).message}`);
    }
    return {
      output: { raw, json, parse, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors, finishReason: 'stop' },
      meta: {
        backend: localLlmBackend(', guided generation (DynamicGenerationSchema)'),
        engineMs: null,
        params: {
          method:
            "createLLMSession({ responseFormat: 'json', schema }) + streamResponse -> native generation schema (constrained); JSON.parse + validateStructuredOutput + jsonschema re-validate",
          options,
          includeSchemaInPrompt: true,
          partialEvents: partials,
          packageSchema: schema,
          schema: input.schema,
          capabilities: this.ready.capabilities,
          maxNewTokens: options.maxTokens,
          ...thinkingParams('n/a', null, false, 'system model (Apple Foundation Models / Gemini Nano), no thinking mode'),
          ...ttftParams('stream', 'first partial JSON / token event'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.ready = null;
  }
}
