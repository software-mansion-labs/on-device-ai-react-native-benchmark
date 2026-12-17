import { jsonSchema, NoObjectGeneratedError, Output, streamText, type JSONSchema7 } from 'ai';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import {
  AI_SDK_GREEDY, loadRnai, NO_THINK, paramsForResult, releaseRnai, RNAI_LLAMA_TOOL, RNAI_LLAMA_VERSION, timingMeta,
  timingsOf, type LoadedRnai,
} from './common';
import { cleanStructuredRaw, structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  /** Raw streamed text (the grammar-constrained JSON) without the `<|im_start|>assistant` prefix (C5 c). */
  raw: string;
  /** The untouched streamed text when the cleanup changed it. */
  rawUnstripped?: string;
  json: unknown;
  /**
   * native = the AI SDK parsed the streamed text itself; extracted = the AI SDK threw NoObjectGeneratedError and the
   * JSON was cut out of the raw text (first `{` .. last `}`, as B3's `parse: extracted`); failed = neither worked.
   */
  parse: 'native' | 'extracted' | 'failed';
  /** The AI SDK's own error when it could not parse (`result.output` rejected). */
  sdkError: string | null;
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
 * B9: structured output through the AI SDK: `streamText({ output: Output.object({ schema: jsonSchema(...) }) })`.
 * The SDK sends `responseFormat: { type: 'json', schema }`; the provider maps it to llama.rn
 * `response_format: { type: 'json_object', schema }`, which llama.rn turns into a GBNF grammar (llama.cpp
 * json-schema-to-grammar), so decoding is constrained like B3. Same prompt (task + schema), sanity and jsonschema
 * re-validation as B3 / B1. Streams, so TTFT is the first JSON text delta.
 */
export class RnaiLlamaStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${RNAI_LLAMA_TOOL}/structured`;
  tool = RNAI_LLAMA_TOOL;
  toolVersion = RNAI_LLAMA_VERSION;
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
      const pass = !!o && o.valid && /anna/i.test(String(j.name)) && Number(j.age) === 34 && /krak[oó]w/i.test(String(j.city));
      return { pass, note: `parse=${o?.parse} valid=${o?.valid} ${JSON.stringify(o?.json ?? null).slice(0, 80)}` };
    },
  };

  private loaded: LoadedRnai | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadRnai(model, opts);
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.loaded) throw new Error('@react-native-ai/llama/structured: run before load');
    const prompt = `${input.prompt}\n\nAnswer with a JSON object that conforms to this JSON schema:\n${JSON.stringify(input.schema)}${NO_THINK}`;
    const params = { ...AI_SDK_GREEDY, maxOutputTokens: structuredMaxNewTokens(input.maxNewTokens, opts, 256) };
    let streamError: unknown = null;
    const result = streamText({
      model: this.loaded.model,
      prompt,
      output: Output.object({ schema: jsonSchema(input.schema as JSONSchema7) }),
      onError: ({ error }) => { streamError = error; },
      ...params,
    });
    let raw = '';
    let finishReason = 'unknown';
    let providerMetadata: unknown = null;
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        raw += part.text;
        opts.onPartial?.(part.text);
      } else if (part.type === 'error') {
        streamError = part.error;
      } else if (part.type === 'finish-step') {
        providerMetadata = part.providerMetadata;
      } else if (part.type === 'finish') {
        finishReason = String(part.finishReason);
      }
    }
    if (streamError) throw streamError instanceof Error ? streamError : new Error(String(streamError));
    // C5 c: the streamed text starts with llama.rn's `<|im_start|>assistant` header; raw = the model's answer only.
    const rawStreamed = raw;
    const cleaned = cleanStructuredRaw(rawStreamed);
    raw = cleaned.raw;
    let json: unknown = null;
    let parse: StructuredOutput['parse'] = 'native';
    let sdkError: string | null = null;
    try {
      json = await result.output;
    } catch (e) {
      if (!NoObjectGeneratedError.isInstance(e)) throw e;
      // B9: llama.rn 0.13 emits the grammar-constrained answer after a `<|im_start|>assistant` role header (B3
      // finding 3), and the provider streams it as text, so the AI SDK's JSON.parse fails on a valid object.
      sdkError = `NoObjectGeneratedError: ${e.message}`;
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      try {
        if (start < 0 || end < start) throw new Error('no object');
        json = JSON.parse(raw.slice(start, end + 1));
        parse = 'extracted';
      } catch {
        parse = 'failed';
      }
    }
    const validationErrors = parse === 'failed' ? [sdkError ?? 'parse failed'] : new Validator().validate(json, input.schema).errors.map((e) => e.stack);
    const t = timingsOf(providerMetadata);
    return {
      output: { raw, ...(cleaned.rawUnstripped != null ? { rawUnstripped: cleaned.rawUnstripped } : {}), json, parse, sdkError, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors, finishReason },
      meta: {
        backend: this.loaded.backend,
        ...timingMeta(t),
        params: {
          ...params,
          ...paramsForResult(this.loaded),
          method: 'ai.streamText + Output.object(jsonSchema) -> responseFormat json -> provider: llama.rn response_format {type: json_object, schema} -> GBNF grammar; on NoObjectGeneratedError the JSON object is cut out of the raw text (parse: extracted); jsonschema re-validate',
          schema: input.schema,
          maxNewTokens: params.maxOutputTokens,
          rawCleanup: cleaned.removed,
          ...thinkingParams('off:prompt', null, true),
          ...ttftParams('stream-buffered', 'AI SDK Output.object withholds text deltas until the partial JSON parses (B9 c): ttft is close to e2e'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseRnai(this.loaded);
    this.loaded = null;
  }
}
