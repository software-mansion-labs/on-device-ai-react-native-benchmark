import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { parseStructured, type ParseStatus } from '../rne/structured';
import {
  BASE_COMPLETION, contextParamsForResult, finishReason, LLAMA_RN_TOOL, LLAMA_RN_VERSION, loadLlama, releaseLlama,
  timingMeta, type LoadedLlama,
} from './common';
import { cleanStructuredRaw, structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  /** `result.content` if non-empty, else `result.text`, without the `<|im_start|>assistant` prefix / empty think block. */
  raw: string;
  /** The untouched string when the cleanup changed it (C5 c). */
  rawUnstripped?: string;
  /** Both fields as returned, to show what the chat parser did with the grammar output. */
  resultText: string;
  resultContent: string;
  json: unknown;
  parse: ParseStatus;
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
 * B3: structured output with llama.rn's native constrained decoding: `response_format: { type: 'json_schema',
 * json_schema: { strict: true, schema } }`. llama.rn converts the schema to a GBNF grammar (llama.cpp
 * json-schema-to-grammar) and samples under it, so the output is valid JSON by construction. The prompt is the
 * bare task plus the schema (no format instructions, which the grammar makes unnecessary). The same parse /
 * jsonschema validation as the RNE adapter runs afterwards so the result fields are comparable.
 */
export class LlamaRnStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${LLAMA_RN_TOOL}/structured`;
  tool = LLAMA_RN_TOOL;
  toolVersion = LLAMA_RN_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-gguf-q4_0';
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
      const pass =
        !!o && o.parse !== 'failed' && o.valid &&
        /anna/i.test(String(j.name)) && Number(j.age) === 34 && /krak[oó]w/i.test(String(j.city));
      return { pass, note: `parse=${o?.parse} valid=${o?.valid} ${JSON.stringify(o?.json ?? null).slice(0, 80)}` };
    },
  };

  private loaded: LoadedLlama | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadLlama(model, opts);
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.loaded) throw new Error('llama.rn/structured: run before load');
    const prompt = `${input.prompt}\n\nAnswer with a JSON object that conforms to this JSON schema:\n${JSON.stringify(input.schema)}`;
    const response_format = { type: 'json_schema' as const, json_schema: { strict: true, schema: input.schema as object } };
    const params = { ...BASE_COMPLETION, n_predict: structuredMaxNewTokens(input.maxNewTokens, opts, 256) };
    const r = await this.loaded.ctx.completion(
      { ...params, response_format, messages: [{ role: 'user', content: prompt }] },
      (d) => opts.onPartial?.(d.token),
    );
    // C5 c: llama.rn puts `<|im_start|>assistant` before the grammar output; raw = the model's answer only.
    const cleaned = cleanStructuredRaw(r.content || r.text);
    const raw = cleaned.raw;
    const { json, parse } = parseStructured(raw);
    const validationErrors = parse !== 'failed' ? new Validator().validate(json, input.schema).errors.map((e) => e.stack) : [];
    return {
      output: { raw, ...(cleaned.rawUnstripped != null ? { rawUnstripped: cleaned.rawUnstripped } : {}), resultText: r.text, resultContent: r.content, json, parse, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors, finishReason: finishReason(r) },
      meta: {
        backend: this.loaded.backend,
        ...timingMeta(r),
        params: {
          ...params,
          ...contextParamsForResult(this.loaded),
          method: 'native: response_format json_schema (strict) -> llama.rn JSON-schema-to-GBNF grammar sampling; then JSON.parse + jsonschema validate (same as RNE adapter)',
          schema: input.schema,
          maxNewTokens: params.n_predict,
          rawCleanup: cleaned.removed,
          ...thinkingParams('off:api', null, true, 'llama.rn completion({ enable_thinking: false }) -> chat template kwarg'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlama(this.loaded);
    this.loaded = null;
  }
}
