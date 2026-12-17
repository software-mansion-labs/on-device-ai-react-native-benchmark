import { apple } from '@react-native-ai/apple';
import { generateText, jsonSchema, NoObjectGeneratedError, Output, type JSONSchema7 } from 'ai';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { APPLE_TOOL, APPLE_VERSION, appleBackend, assertFoundationModelsAvailable } from './common';
import { structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  /** Raw model text. */
  raw: string;
  json: unknown;
  /** native = the AI SDK parsed + validated the constrained output; failed = it did not. */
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
 * The package's Swift parser names every `DynamicGenerationSchema` object after the JSON Schema `title` (`"" ` when
 * absent). The C2 schemas carry no `title` (expo-ai rejects the keyword), so a schema with a nested object (receipt
 * `items[]`) gives two objects named "" and Foundation Models fails with "Failed to deserialize a Generable type from
 * model output" (iPhone 17). Add a unique `title` to every object on the way to the package; the schema in
 * the result (`params.schema`) and the jsonschema re-validation keep the original.
 */
export function withObjectTitles(schema: Schema, name = 'Result'): Schema {
  if (!schema || typeof schema !== 'object') return schema;
  const out: Schema = { ...schema };
  if (schema.type === 'object') {
    if (typeof out.title !== 'string' || !out.title) out.title = name;
    if (schema.properties) {
      const props: Record<string, Schema> = {};
      for (const [k, v] of Object.entries(schema.properties)) props[k] = withObjectTitles(v as Schema, `${name}_${k}`);
      out.properties = props;
    }
  } else if (schema.type === 'array' && schema.items && !Array.isArray(schema.items)) {
    out.items = withObjectTitles(schema.items as Schema, `${name}_item`);
  }
  return out;
}

/**
 * B1: structured output with Apple Foundation Models. `generateText` + `Output.object(jsonSchema)` sends the
 * JSON Schema as `responseFormat`, which the native side turns into a Foundation Models generation schema
 * (guided generation, constrained decoding). The package cannot stream structured output
 * ("Streaming JSON responses is not yet supported."), so no TTFT here. Result re-validated with jsonschema.
 */
export class AppleStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${APPLE_TOOL}/structured`;
  tool = APPLE_TOOL;
  toolVersion = APPLE_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  platforms: Array<'ios' | 'android'> = ['ios'];
  defaultModelId = 'apple-foundation-models-system';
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

  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    assertFoundationModelsAvailable();
    this.model = model;
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.model) throw new Error('apple/structured: run before load');
    const params = { temperature: 0, maxOutputTokens: structuredMaxNewTokens(input.maxNewTokens, opts, 256) };
    let raw = '';
    let json: unknown = null;
    let parse: StructuredOutput['parse'] = 'native';
    let finishReason = 'unknown';
    try {
      const result = await generateText({
        model: apple(),
        prompt: input.prompt,
        output: Output.object({ schema: jsonSchema(withObjectTitles(input.schema) as JSONSchema7) }),
        ...params,
      });
      raw = result.text;
      json = result.output;
      finishReason = String(result.finishReason);
    } catch (e) {
      // The AI SDK throws NoObjectGeneratedError when the text does not parse / validate; keep the raw text.
      if (!NoObjectGeneratedError.isInstance(e)) throw e;
      raw = e.text ?? '';
      parse = 'failed';
      finishReason = String(e.finishReason);
    }
    const validationErrors = parse === 'failed' ? ['NoObjectGeneratedError'] : new Validator().validate(json, input.schema).errors.map((er) => er.stack);
    return {
      output: { raw, json, parse, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors, finishReason },
      meta: {
        backend: appleBackend('FoundationModels SystemLanguageModel.default, guided generation'),
        engineMs: null,
        ttftMs: null,
        params: {
          ...params, method: 'ai.generateText + Output.object(jsonSchema) -> native generation schema (constrained); jsonschema re-validate', schema: input.schema, schemaTitles: 'added by the adapter (withObjectTitles): the package names generation-schema objects after `title`',
          maxNewTokens: params.maxOutputTokens,
          ...thinkingParams('n/a', null, false, 'Apple Foundation Models (no thinking mode)'),
          ...ttftParams('none', 'the package cannot stream structured output ("Streaming JSON responses is not yet supported")'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}
