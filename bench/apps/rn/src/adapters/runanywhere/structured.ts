import { RunAnywhere, type LlmOptions, type StructuredOutputMode, type StructuredResult } from '@runanywhere/core';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { CATEGORY, FRAMEWORK, GREEDY, loadRegisteredModel, modelFiles, noThink, RA_TOOL, RA_VERSION, raBackend, reasoning } from './common';
import { registryId } from './llm';
import { stripThinkBlocks, structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  /** The model's text as the SDK returns it (`StructuredResult.raw`). */
  raw: string;
  json: unknown;
  /** validated = the SDK parsed the text and its own validation passed; failed = it did not (value null or valid false). */
  parse: 'validated' | 'failed';
  valid: boolean;
  validationErrors: string[];
  finishReason: string | null;
  /** The SDK's own verdict (`StructuredResult.valid`). */
  libraryValid: boolean;
}

const PERSON_SCHEMA: Schema = {
  type: 'object',
  properties: { name: { type: 'string' }, age: { type: 'number' }, city: { type: 'string' } },
  required: ['name', 'age', 'city'],
};

/**
 * RunAnywhere structured output (2026-12-14): `RunAnywhere.llm.generateStructured(prompt, schema, options, mode)`.
 * Not constrained decoding: `mode: 'constrained'` throws `notImplemented` in 0.20.27 ("needs engine-level constrained
 * decoding, which is not wired in yet"). What the SDK offers is `validationOnly` (its default: an ordinary generation
 * with the schema put into the prompt by the SDK, then extraction and validation of the text) and `repair` (one more
 * generation with a repair instruction when the first answer is invalid). The mode comes from `loadOpts.structuredMode`
 * (default `validationOnly`). No streaming on this call, so no TTFT. Re-validated here with jsonschema.
 */
export class RunAnywhereStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${RA_TOOL}/structured`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'qwen3-1.7b-gguf-q4_0';
  smokeInput = {
    id: 'smoke-person-json',
    input: { prompt: 'Extract the person described in this sentence: "Anna is a 34-year-old engineer who lives in Kraków."', schema: PERSON_SCHEMA, maxNewTokens: 128 },
    sanity: (out: unknown) => {
      const o = out as StructuredOutput;
      const j = (o?.json ?? {}) as { name?: unknown; age?: unknown; city?: unknown };
      const pass = !!o && o.valid && /anna/i.test(String(j.name)) && Number(j.age) === 34 && /krak[oó]w/i.test(String(j.city));
      return { pass, note: `parse=${o?.parse} valid=${o?.valid} ${JSON.stringify(o?.json ?? null).slice(0, 80)}` };
    },
  };

  private modelId: string | null = null;
  private options: LlmOptions = {};
  private facts: Record<string, unknown> = {};
  private loadOpts: LoadOpts = {};
  private mode: StructuredOutputMode = 'validationOnly';

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loadOpts = opts;
    const m = (opts as { structuredMode?: unknown }).structuredMode;
    this.mode = m === 'repair' || m === 'constrained' ? m : 'validationOnly';
    const id = registryId(model);
    this.facts = await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.language, framework: FRAMEWORK.llamaCpp, files: modelFiles(model) }, model);
    this.modelId = id;
    this.options = { ...GREEDY, model: id, reasoning: reasoning(opts) };
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    const options: LlmOptions = { ...this.options, maxOutputTokens: structuredMaxNewTokens(input.maxNewTokens, opts, 256) };
    const prompt = noThink(input.prompt, this.loadOpts);
    const r: StructuredResult<unknown> = await RunAnywhere.llm.generateStructured(prompt, JSON.stringify(input.schema), options, this.mode); // JsonSchema is a JSON string in the SDK
    const strip = stripThinkBlocks(r.raw ?? r.text ?? '');
    const json = r.value ?? null;
    const failed = json == null;
    const validationErrors = failed ? ['SDK returned no value'] : new Validator().validate(json, input.schema).errors.map((er) => er.stack);
    if (!failed && r.valid === false) validationErrors.push('SDK validation: invalid');
    return {
      output: { raw: strip.text, json, parse: failed || r.valid === false ? 'failed' : 'validated', valid: !failed && validationErrors.length === 0, validationErrors, finishReason: r.finishReason ?? null, libraryValid: r.valid === true },
      meta: {
        backend: raBackend('llama.cpp backend', r),
        engineMs: null,
        ttftMs: null,
        tokens: { in: r.inputTokens || null, out: r.outputTokens || null, source: 'library' },
        params: {
          api: 'RunAnywhere.llm.generateStructured(prompt, schema, LlmOptions, mode)',
          method: 'schema added to the prompt by the SDK, free generation, SDK-side extraction + validation; not constrained decoding (mode "constrained" throws notImplemented in 0.20.27)',
          structuredMode: this.mode,
          prompt,
          options,
          schema: input.schema,
          maxNewTokens: options.maxOutputTokens,
          libraryTtftMs: r.timeToFirstTokenMs ?? null,
          ...this.facts,
          ...thinkingParams(this.loadOpts.thinking === true ? 'on' : 'off:prompt', strip, !!r.outputTokens, 'LlmOptions.reasoning.mode off does not stop Qwen3 (B12), so Qwen3 /no_think is appended as well'),
          ...ttftParams('none', 'generateStructured does not stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.modelId) await RunAnywhere.models.unload(this.modelId);
    this.modelId = null;
  }
}
