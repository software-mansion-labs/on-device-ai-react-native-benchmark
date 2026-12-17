import ReactNativeBlobUtil from 'react-native-blob-util';
import { createLLMChatSession, llm, type LLMChatSession } from 'react-native-executorch';
import { jsonrepair } from 'jsonrepair';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { RNE_VERSION, llmModelPaths, rneBackend, rneFinishReason, stripThink } from './common';
import { jsonSchemaConstraints, prepareGrammarTokens, prepareSchemaGrammar } from './grammar/constraints';
import { GRAMMAR_LIMITS } from './grammar/jsonSchemaAutomaton';
import { cleanStructuredRaw, structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

type LLMGenerationConfig = NonNullable<Parameters<LLMChatSession['sendMessage']>[2]>;

export interface StructuredInput {
  /** The task, e.g. "Extract the person from: ...". */
  prompt: string;
  /** JSON Schema the answer must conform to. */
  schema: Schema;
  maxNewTokens?: number;
}

export type ParseStatus = 'direct' | 'extracted' | 'repaired' | 'failed';

export interface StructuredOutput {
  /** Raw model text; an empty / leading `<think>` block is removed (B7 f), the untouched text is in rawUnstripped. */
  raw: string;
  rawUnstripped?: string;
  /** Parsed JSON, or null when nothing parsed. */
  json: unknown;
  /**
   * direct = whole answer (think blocks and code fences stripped) was valid JSON;
   * extracted = valid after cutting first `{`/`[` .. last `}`/`]`; repaired = needed jsonrepair; failed = none worked.
   */
  parse: ParseStatus;
  valid: boolean;
  validationErrors: string[];
  finishReason: string;
}

const BASE_GEN: LLMGenerationConfig = { temperature: 0, topK: 1, enableThinking: false };

/**
 * Same wording as RNE's legacy `DEFAULT_STRUCTURED_OUTPUT_PROMPT` (legacy/src/constants/llmDefaults.ts),
 * plus one line asking for the bare object. The new 0.11.0 API has no structured-output helper.
 */
function structuredPrompt(task: string, schema: Schema): string {
  return `${task}

The output should be formatted as a JSON instance that conforms to the JSON schema below.

As an example, for the schema {"properties": {"foo": {"title": "Foo", "description": "a list of strings", "type": "array", "items": {"type": "string"}}}, "required": ["foo"]}
the object {"foo": ["bar", "baz"]} is a well-formatted instance of the schema. The object {"properties": {"foo": ["bar", "baz"]}} is not well-formatted.

Here is the output schema:
${JSON.stringify(schema)}

Answer with the JSON object only.`;
}

/** Extraction + repair, same steps as RNE legacy `fixAndValidateStructuredOutput`, but records which step worked. */
export function parseStructured(raw: string): { json: unknown; parse: ParseStatus } {
  const text = stripThink(raw).replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  try { return { json: JSON.parse(text), parse: 'direct' }; } catch { /* next */ }
  const start = text.search(/[{[]/);
  const close = text[start] === '[' ? ']' : '}';
  const slice = start >= 0 ? text.slice(start, text.lastIndexOf(close) + 1 || undefined) : text;
  if (start >= 0) {
    try { return { json: JSON.parse(slice), parse: 'extracted' }; } catch { /* next */ }
  }
  try { return { json: JSON.parse(jsonrepair(slice)), parse: 'repaired' }; } catch { /* next */ }
  return { json: null, parse: 'failed' };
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
 * A5: structured output on react-native-executorch. RNE 0.11.0 has no grammar / JSON-schema decoding
 * (only the per-token `SamplingConfig.constraints` hook), so the method is: schema in the prompt,
 * greedy decoding, then extraction + `jsonrepair` + `jsonschema` validation (both are RNE dependencies,
 * the same pair RNE's legacy helper uses). Fresh session per run, like llm.ts.
 */
export class RneStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = 'react-native-executorch/structured';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-rne-xnnpack-8da4w';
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

  protected session: LLMChatSession | null = null;
  protected model: ModelRef | null = null;
  private used = false;

  /** Per-run additions of a subclass: extra generation config (the `constraints` callback) and what to record. */
  protected async prepareRun(_input: StructuredInput): Promise<{ genConfig: Partial<LLMGenerationConfig>; method: string; params: Record<string, unknown> }> {
    return {
      genConfig: {},
      method: 'prompt (RNE legacy DEFAULT_STRUCTURED_OUTPUT_PROMPT wording + schema) -> strip think/fences -> JSON.parse -> extract {..} -> jsonrepair -> jsonschema validate; no constrained decoding',
      params: {},
    };
  }

  private createSession(model: ModelRef): Promise<LLMChatSession> {
    return createLLMChatSession(llmModelPaths(model), { generationConfig: BASE_GEN });
  }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    this.session = await this.createSession(model);
    this.model = model;
    this.used = false;
  }

  async beforeRun(): Promise<void> {
    if (!this.used || !this.model) return;
    this.session?.dispose();
    this.session = await this.createSession(this.model);
    this.used = false;
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return {
      prompt: input.text ?? payload.prompt ?? input.id,
      schema: payload.schema ?? PERSON_SCHEMA,
      maxNewTokens: payload.maxNewTokens,
    };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.session || !this.model) throw new Error('rne/structured: run before load');
    this.used = true;
    const extra = await this.prepareRun(input);
    const genConfig: LLMGenerationConfig = { ...BASE_GEN, maxNewTokens: structuredMaxNewTokens(input.maxNewTokens, opts, 256), ...extra.genConfig };
    const result = await this.session.sendMessage(
      structuredPrompt(input.prompt, input.schema),
      (token) => opts.onPartial?.(token),
      genConfig,
    );
    const last = result.messages[result.messages.length - 1];
    const cleaned = cleanStructuredRaw(typeof last?.content === 'string' ? last.content : JSON.stringify(last?.content ?? ''));
    const raw = cleaned.raw;
    const { json, parse } = parseStructured(raw);
    let validationErrors: string[] = [];
    if (parse !== 'failed') {
      validationErrors = new Validator().validate(json, input.schema).errors.map((e) => e.stack);
    }
    const stats = result.stats[0];
    return {
      output: { raw, ...(cleaned.rawUnstripped != null ? { rawUnstripped: cleaned.rawUnstripped } : {}), json, parse, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors, finishReason: rneFinishReason(result.finishReason, stats?.numTokens, genConfig.maxNewTokens) },
      meta: {
        backend: rneBackend(this.model),
        engineMs: stats ? stats.prefill.durationMs + stats.durationMs : null,
        prefillMs: stats?.prefill.durationMs ?? null,
        decodeMs: stats?.durationMs ?? null,
        tokens: stats ? { in: stats.prefill.numTokens, out: stats.numTokens, source: 'library' } : undefined,
        params: {
          ...genConfig,
          constraints: undefined,
          freshSessionPerRun: true,
          method: extra.method,
          ...extra.params,
          schema: input.schema,
          rawCleanup: cleaned.removed,
          ...thinkingParams('off:api', null, !!stats, 'RNE generationConfig enableThinking: false (chat template)'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.session?.dispose();
    this.session = null;
    this.model = null;
  }
}

/** Number of output logits when it is larger than the tokenizer's vocabulary (ids the grammar must always ban). */
export function logitsSizeOf(model: ModelRef): number | null {
  return model.id.startsWith('qwen3-') ? 151936 : null;
}

let grammarRun = 0;

/**
 * Structured output on react-native-executorch with constrained decoding (2026-11-30, RNE issue #1659): the same
 * prompt and pipeline as RneStructuredAdapter, plus an app-side JSON Schema grammar on `SamplingConfig.constraints`
 * (grammar/: automaton, token trie and mask builder from the RNE gallery's widget builder, schema compiler ours).
 * The library ships no such grammar; this is what an app has to write. A system of its own in the results.
 */
export class RneStructuredGrammarAdapter extends RneStructuredAdapter {
  id = 'react-native-executorch/structured-grammar';

  private tokenizerPath = '';
  private tokenFacts: Record<string, unknown> = {};

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    await super.load(model, opts);
    const { tokenizerPath, tokenizerConfigPath } = llmModelPaths(model);
    const config = JSON.parse(await ReactNativeBlobUtil.fs.readFile(tokenizerConfigPath, 'utf8')) as { eos_token?: string | { content?: string } };
    const eos = typeof config.eos_token === 'string' ? config.eos_token : config.eos_token?.content;
    if (!eos) throw new Error(`rne/structured-grammar: tokenizer_config.json of ${model.id} has no eos_token`);
    const t0 = performance.now();
    const facts = await prepareGrammarTokens(tokenizerPath, logitsSizeOf(model), [eos]);
    this.tokenizerPath = tokenizerPath;
    this.tokenFacts = { ...facts, eosToken: eos, tokenTablePrepareMs: Math.round(performance.now() - t0) };
  }

  protected async prepareRun(input: StructuredInput) {
    const schemaKey = JSON.stringify(input.schema);
    const t0 = performance.now();
    const grammar = await prepareSchemaGrammar(schemaKey);
    const grammarPrepareMs = Math.round(performance.now() - t0);
    return {
      genConfig: { constraints: jsonSchemaConstraints(this.tokenizerPath, schemaKey, `run-${++grammarRun}`) },
      method: 'prompt (same as react-native-executorch/structured) + constrained decoding: app-side JSON Schema grammar on SamplingConfig.constraints (byte automaton + token trie adapted from the RNE gallery widget builder); then the same strip / JSON.parse / jsonschema validate',
      params: { constrainedDecoding: true, grammar: { ...grammar, grammarPrepareMs, limits: GRAMMAR_LIMITS, ...this.tokenFacts } },
    };
  }
}

type CompiledConstraints = Awaited<ReturnType<typeof llm.compileJsonSchemaConstraints>>;

/**
 * Structured output on react-native-executorch 1.0.0 with the library's own JSON Schema constraints (2026-12-07,
 * `llm.compileJsonSchemaConstraints`, shipped after RNE issue #1659 / PR #1668): the same prompt and pipeline as
 * RneStructuredAdapter, the compiled schema's `forGeneration()` callback on `SamplingConfig.constraints`. Nothing
 * app-side beyond the call. A schema the library refuses runs unconstrained and says so in `params.grammar`.
 */
export class RneStructuredBuiltinAdapter extends RneStructuredAdapter {
  id = 'react-native-executorch/structured-builtin';

  private paths: { tokenizerPath: string; tokenizerConfigPath: string } | null = null;
  private compiled = new Map<string, CompiledConstraints | string>();

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    await super.load(model, opts);
    const { tokenizerPath, tokenizerConfigPath } = llmModelPaths(model);
    this.paths = { tokenizerPath, tokenizerConfigPath };
    this.compiled.clear();
  }

  protected async prepareRun(input: StructuredInput) {
    if (!this.paths) throw new Error('rne/structured-builtin: run before load');
    const schemaKey = JSON.stringify(input.schema);
    const t0 = performance.now();
    let entry = this.compiled.get(schemaKey);
    const cached = entry !== undefined;
    if (entry === undefined) {
      // One compiled schema at a time: each holds its own copy of the token table (the library loads it per compile), and
      // 100 distinct schemas kept alive got the app killed for memory on the iPhone with the MLX model (2026-12-08).
      this.compiled.clear();
      try {
        entry = await llm.compileJsonSchemaConstraints(JSON.parse(schemaKey), this.paths);
      } catch (error) {
        entry = String((error as Error)?.message ?? error);
      }
      this.compiled.set(schemaKey, entry);
    }
    const compileMs = Math.round(performance.now() - t0);
    const applied = typeof entry !== 'string';
    return {
      genConfig: applied ? { constraints: (entry as CompiledConstraints).forGeneration() } : {},
      method: 'prompt (same as react-native-executorch/structured) + constrained decoding: the library\'s llm.compileJsonSchemaConstraints(schema).forGeneration() on SamplingConfig.constraints (RNE 1.0.0); then the same strip / JSON.parse / jsonschema validate',
      params: { constrainedDecoding: applied, grammar: { builtin: true, applied, cached, compileMs, ...(applied ? {} : { error: entry as string }) } },
    };
  }
}
