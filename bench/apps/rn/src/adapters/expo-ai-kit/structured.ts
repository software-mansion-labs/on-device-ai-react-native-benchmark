import { generateObject, ModelError, stripThinking } from 'expo-ai-kit';
import { Validator, type Schema } from 'jsonschema';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { AIKIT_TOOL, AIKIT_VERSION, activateLlm, deactivateLlm, perPlatform, type ActiveLlm } from './common';
import { isQwen3, MEASURE_STRUCTURED_MAX_NEW_TOKENS, QWEN3_NO_THINK, thinkingParams, ttftParams } from '../shared';

export interface StructuredInput {
  prompt: string;
  schema: Schema;
  maxNewTokens?: number;
}

export interface StructuredOutput {
  /** Raw model text of the accepted attempt (thinking included, as the package returns it). */
  raw: string;
  json: unknown;
  /** prompted = the package's prompt + extract + validate + repair loop accepted the output; failed = it gave up. */
  parse: 'prompted' | 'failed';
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

/** Repair turns the package may add after the first attempt (its default is 2); kept explicit for the result. */
const MAX_REPAIR_ATTEMPTS = 2;

/**
 * B7: `generateObject(messages, schema)`. NOT constrained decoding on any engine: the package appends a schema
 * instruction to the system prompt, runs `sendMessage`, extracts JSON (tolerates prose / fences, strips `<think>`),
 * validates it with its own mini validator and re-prompts with the errors up to `maxRepairAttempts` times. So one run can
 * be several generations; the package does not say how many. Re-validated here with jsonschema.
 */
export class AikitStructuredAdapter implements BenchAdapter<StructuredInput, StructuredOutput> {
  id = `${AIKIT_TOOL}/structured`;
  tool = AIKIT_TOOL;
  toolVersion = AIKIT_VERSION;
  family = 'structured' as const;
  variant = 'native' as const;
  defaultModelId = perPlatform('apple-foundation-models-system', 'qwen3-1.7b-litertlm-wi4b32');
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

  private active: ActiveLlm | null = null;
  private noThink = false;

  /**
   * Generation limit 512 (C5 e; the package sets it per active model, so smoke runs use it too; honoured by Apple FM
   * only, see llm.ts). Qwen3: `/no_think` appended (B7 f, no switch in the package).
   */
  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.active = await activateLlm(model, opts, MEASURE_STRUCTURED_MAX_NEW_TOKENS);
    this.noThink = isQwen3(model.id) && opts.thinking !== true;
  }

  decodeInput(input: PlanInput): StructuredInput {
    const payload = (input.payload ?? {}) as Partial<StructuredInput>;
    return { prompt: input.text ?? payload.prompt ?? input.id, schema: payload.schema ?? PERSON_SCHEMA, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: StructuredInput, _opts: RunOpts): Promise<RunOutput<StructuredOutput>> {
    if (!this.active) throw new Error(`${this.id}: run before load`);
    let raw = '';
    let json: unknown = null;
    let parse: StructuredOutput['parse'] = 'prompted';
    try {
      const r = await generateObject([{ role: 'user', content: this.noThink ? input.prompt + QWEN3_NO_THINK : input.prompt }], input.schema as never, { maxRepairAttempts: MAX_REPAIR_ATTEMPTS });
      raw = r.text;
      json = r.object;
    } catch (e) {
      // INFERENCE_FAILED = no schema-valid JSON after the repair attempts; anything else is a real error.
      if (!(e instanceof ModelError) || e.code !== 'INFERENCE_FAILED') throw e;
      raw = e.message;
      parse = 'failed';
    }
    const validationErrors = parse === 'failed' ? ['generateObject INFERENCE_FAILED'] : new Validator().validate(json, input.schema).errors.map((er) => er.stack);
    return {
      output: { raw, json, parse, valid: parse !== 'failed' && validationErrors.length === 0, validationErrors, finishReason: 'stop' },
      meta: {
        backend: this.active.backend,
        engineMs: null,
        params: {
          method: 'expo-ai-kit generateObject: schema instruction in system prompt + JSON extract + package validator + repair re-prompts (not constrained decoding); jsonschema re-validate',
          maxRepairAttempts: MAX_REPAIR_ATTEMPTS,
          reasoningChars: stripThinking(raw).reasoning.length,
          packageModelId: this.active.packageModelId,
          generation: this.active.generation,
          schema: input.schema,
          maxNewTokens: MEASURE_STRUCTURED_MAX_NEW_TOKENS,
          maxNewTokensHonoured: this.active.packageModelId === 'apple-fm',
          ...thinkingParams(this.noThink ? 'off:prompt' : 'n/a', null, false, this.noThink ? 'Qwen3 /no_think appended to the user turn' : 'system model / not Qwen3'),
          ...ttftParams('none', 'generateObject has no streaming callback (prompt + extract + repair loop)'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await deactivateLlm(this.active);
    this.active = null;
  }
}
