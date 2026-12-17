import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { configForResult, LITERT_TOOL, LITERT_VERSION, loadLlm, releaseLlm, statsMeta, type LoadedLlm } from './common';
import { stripThinkBlocks, structuredMaxNewTokens, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  raw: string;
  json: unknown;
  /**
   * constrained = the engine's LLGuidance-constrained output parsed as is; extracted = parsed after cutting the first
   * `{` .. last `}` (e.g. a template prefix); failed = no JSON.
   */
  parse: 'constrained' | 'extracted' | 'failed';
  valid: boolean;
  validationErrors: string[];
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
 * B10: constrained decoding through the package: `loadModel(path, { enableStructuredOutput: true })` initialises
 * LiteRT-LM's LLGuidance constraint provider, then `execute(parts, onToken, { responseSchema: JSON.stringify(schema) })`
 * per message (LiteRT-LM 0.15+, both platforms). Real constrained decoding, no prompt instruction, no repair loop. Same
 * prompt (task + schema in the prompt text, as B3 / B9) and sanity as the other structured adapters; jsonschema
 * re-validation. Streams, so the harness TTFT is the first JSON token.
 */
export class LitertStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${LITERT_TOOL}/structured`;
  tool = LITERT_TOOL;
  toolVersion = LITERT_VERSION;
  family = 'structured' as const;
  variant = 'main' as const;
  defaultModelId = 'qwen3-1.7b-litertlm-wi4b32-rt018';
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

  private loaded: LoadedLlm | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadLlm(model, opts, { enableStructuredOutput: true });
  }

  async beforeRun(): Promise<void> {
    this.loaded?.llm.resetConversation();
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.loaded) throw new Error(`${this.id}: run before load`);
    const { llm, config } = this.loaded;
    const prompt = `${input.prompt}\n\nAnswer with a JSON object that conforms to this JSON schema:\n${JSON.stringify(input.schema)}`;
    const options = { maxOutputTokens: structuredMaxNewTokens(input.maxNewTokens, opts, 128), responseSchema: JSON.stringify(input.schema), thinking: config.thinking };
    const raw = await llm.execute([{ type: 'text', text: prompt }], (token) => {
      if (token) opts.onPartial?.(token);
    }, options);
    let json: unknown = null;
    let parse: StructuredOutput['parse'] = 'failed';
    const strip = stripThinkBlocks(raw);
    const text = strip.text;
    try {
      json = JSON.parse(text);
      parse = text === raw.trim() ? 'constrained' : 'extracted';
    } catch {
      const a = text.indexOf('{');
      const b = text.lastIndexOf('}');
      if (a >= 0 && b > a) {
        try {
          json = JSON.parse(text.slice(a, b + 1));
          parse = 'extracted';
        } catch { /* failed */ }
      }
    }
    const validationErrors = parse === 'failed' ? ['no JSON in output'] : new Validator().validate(json, input.schema).errors.map((e) => e.stack);
    const st = statsMeta(llm);
    return {
      output: { raw, json, parse, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors },
      meta: {
        backend: this.loaded.backend,
        engineMs: st.engineMs,
        tokens: st.tokens,
        params: {
          method: 'LiteRT-LM constrained decoding (LLGuidance): enableStructuredOutput at load + ExecuteOptions.responseSchema; one generation, no repair',
          prompt: 'task + "Answer with a JSON object that conforms to this JSON schema: <schema>" (B9 wording, without its /no_think suffix: thinking is off through the API)',
          config: configForResult(config),
          executeOptions: { ...options, responseSchema: input.schema },
          libraryStats: st.stats,
          ...this.loaded.facts,
          maxNewTokens: options.maxOutputTokens,
          ...thinkingParams(config.thinking?.enabled ? 'on' : 'off:api', strip, st.tokens?.out != null, 'LiteRT-LM ExecuteOptions/LLMConfig thinking: { enabled } (bundle chat template enable_thinking)'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlm(this.loaded);
    this.loaded = null;
  }
}
