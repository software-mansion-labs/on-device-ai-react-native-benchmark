import type { PlanInput, RunOpts, ThinkingPolicy, TtftBasis } from '@bench/harness-ts';

/**
 * Pre-measurement helpers shared by the adapters (C5 / C6 / B7 f). Policies live here so every package applies the
 * same rule; docs: bench/docs/tools/<package>.md ("Measurement settings").
 */

/** True in a `mode: measure` run plan (the runner passes the plan mode in RunOpts). */
export function isMeasure(opts: RunOpts | undefined): boolean {
  return opts?.mode === 'measure';
}

/* ---------------- thinking (B7 f) ---------------- */

/**
 * Qwen3 no-think policy: thinking OFF in every tool. Native switch when the package has one that works
 * (`thinking: 'off:api'`), otherwise Qwen3's documented soft switch `/no_think` at the end of the user turn
 * (`'off:prompt'`). Models that do not think (system models) record `'n/a'`.
 */
export const QWEN3_NO_THINK = ' /no_think';

export function isQwen3(modelId: string | null | undefined): boolean {
  return /qwen3/i.test(String(modelId ?? ''));
}

export interface ThinkStrip {
  /** Text with every `<think>...</think>` block (and an unterminated leading `<think>`) removed, trimmed. */
  text: string;
  /** Blocks removed / of which empty (Qwen3 writes `<think>\n\n</think>` with thinking off) / characters removed. */
  blocks: number;
  emptyBlocks: number;
  chars: number;
}

export function stripThinkBlocks(text: string): ThinkStrip {
  let blocks = 0;
  let emptyBlocks = 0;
  let out = String(text ?? '').replace(/<think>([\s\S]*?)<\/think>/g, (_m, inner: string) => {
    blocks++;
    if (!inner.trim()) emptyBlocks++;
    return '';
  });
  const open = /^\s*<think>[\s\S]*$/.exec(out);
  if (open) {
    blocks++;
    out = '';
  }
  out = out.trim();
  return { text: out, blocks, emptyBlocks, chars: String(text ?? '').trim().length - out.length };
}

/**
 * input.params fields of the thinking policy. `tokensReported`: the package's output token count includes the
 * stripped block (its template tokens are generated), so `thinkStrip.inTokensOut` says so.
 */
export function thinkingParams(policy: ThinkingPolicy, strip: ThinkStrip | null, tokensReported: boolean, detail?: string): Record<string, unknown> {
  return {
    thinking: policy,
    ...(detail ? { thinkingDetail: detail } : {}),
    ...(strip ? { thinkStrip: { blocks: strip.blocks, emptyBlocks: strip.emptyBlocks, chars: strip.chars, inTokensOut: tokensReported && strip.blocks > 0 } } : {}),
  };
}

/* ---------------- structured output (C5 c, e) ---------------- */

/** Measure-mode generation limit for structured output (bench/data/structured-output/README.md). */
export const MEASURE_STRUCTURED_MAX_NEW_TOKENS = 512;

/** payload.maxNewTokens wins; else 512 in measure mode, else the adapter's smoke default. */
export function structuredMaxNewTokens(fromInput: number | undefined, opts: RunOpts | undefined, smokeDefault: number): number {
  return fromInput ?? (isMeasure(opts) ? MEASURE_STRUCTURED_MAX_NEW_TOKENS : smokeDefault);
}

/**
 * llama.rn 0.13 puts the chat-template role header `<|im_start|>assistant` in front of grammar-constrained output
 * (B3 finding 3 / B9 c; a wrapper artefact, not model output). Removed here so `raw` is the model's answer; empty
 * `<think></think>` blocks are removed as well. `rawUnstripped` keeps the untouched string when anything changed.
 */
export function cleanStructuredRaw(raw: string): { raw: string; rawUnstripped?: string; removed: { chatPrefix: boolean; thinkBlocks: number } } {
  const s = String(raw ?? '');
  const noPrefix = s.replace(/^\s*(?:<\|im_start\|>\s*assistant\s*)+/, '');
  const strip = stripThinkBlocks(noPrefix);
  const changed = strip.text !== s.trim();
  return {
    raw: strip.blocks > 0 || noPrefix !== s ? strip.text : s,
    ...(changed ? { rawUnstripped: s } : {}),
    removed: { chatPrefix: noPrefix !== s, thinkBlocks: strip.blocks },
  };
}

/* ---------------- TTFT basis (C6 c) ---------------- */

export function ttftParams(basis: TtftBasis, note?: string): Record<string, unknown> {
  return { ttftBasis: basis, ...(note ? { ttftNote: note } : {}) };
}

/* ---------------- embeddings (C5 a) ---------------- */

export interface VectorsOutput {
  /** Item ids of the vectors, in order (`payload.ids`, else the input id). */
  ids?: string[];
  dim?: number;
  /** Device path of the raw little-endian float32 file `<benchRoot>/results/<planId>/vectors/<runId>.f32`. */
  vectorsPath?: string;
  vectorsFormat?: 'f32le';
  /** Inline vectors when the runner cannot write binary files. */
  vectors?: number[][];
}

/**
 * Measure mode: full vectors for the retrieval scorer (bench/tools/scoring/README.md "embed"). Written as raw float32
 * (shape ids.length x dim) through RunOpts.writeArtifact; the driver pulls `results/<planId>/` recursively, so the file
 * lands in `<out>/vectors/`. Without a binary writer (or `runOpts.inlineVectors: true`) the vectors go inline.
 * Smoke mode returns {} (outputs keep `head` only).
 */
export async function vectorsForResult(vectors: number[][], ids: string[] | undefined, opts: RunOpts): Promise<VectorsOutput> {
  if (!isMeasure(opts) && opts.keepVectors !== true) return {};
  const dim = vectors[0]?.length ?? 0;
  const outIds = ids && ids.length === vectors.length ? ids : undefined;
  if (opts.writeArtifact && opts.inlineVectors !== true && dim > 0) {
    const flat = new Float32Array(vectors.length * dim);
    vectors.forEach((v, i) => flat.set(v, i * dim));
    const path = await opts.writeArtifact('vectors', `${opts.runId ?? 'vectors'}.f32`, new Uint8Array(flat.buffer));
    return { ...(outIds ? { ids: outIds } : {}), dim, vectorsPath: path, vectorsFormat: 'f32le' };
  }
  return { ...(outIds ? { ids: outIds } : {}), dim, vectors };
}

/* ---------------- detection (C5 d) ---------------- */

/** Measure-mode detection settings for a fair COCO mAP (scoring README): score >= 0.001, up to 100 boxes per image. */
export const MEASURE_DETECTION = { scoreThreshold: 0.001, maxDetections: 100 } as const;

export function detectionLimits(opts: RunOpts | undefined, smoke: { scoreThreshold: number; maxDetections: number }): { scoreThreshold: number; maxDetections: number; detectionPolicy: 'measure' | 'smoke' } {
  const t = (opts?.scoreThreshold as number | undefined);
  const m = (opts?.maxDetections as number | undefined);
  const base = isMeasure(opts) ? MEASURE_DETECTION : smoke;
  return { scoreThreshold: t ?? base.scoreThreshold, maxDetections: m ?? base.maxDetections, detectionPolicy: isMeasure(opts) ? 'measure' : 'smoke' };
}

/* ---------------- tool calling: plan-provided tools (D0, BFCL) ---------------- */

/** One tool from `input.payload.tools` (OpenAI-style function definition, as tools/plans/genplan.py writes it). */
export interface PlanTool {
  name: string;
  description?: string;
  /** JSON Schema object of the arguments (`type: "object"`). */
  parameters?: Record<string, unknown>;
}

/**
 * `payload.tools` -> PlanTool[] (undefined when absent or empty). Accepts the flat `{name, description, parameters}`
 * form and the OpenAI `{type: "function", function: {...}}` wrapper. Measure-mode contract (scoring README "tools"):
 * with plan tools the adapter runs ONE model turn, executes nothing and records that turn's calls (`result: null`).
 */
export function planTools(payload: unknown): PlanTool[] | undefined {
  const raw = (payload as { tools?: unknown } | null | undefined)?.tools;
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw.map((t, i) => {
    const f = (t && typeof t === 'object' && 'function' in t ? (t as { function: unknown }).function : t) as Partial<PlanTool> | null;
    if (!f || typeof f.name !== 'string' || !f.name) throw new Error(`payload.tools[${i}] has no name`);
    return { name: f.name, description: f.description ?? '', parameters: (f.parameters as Record<string, unknown> | undefined) ?? { type: 'object', properties: {} } };
  });
}

/** Stable identity of a tool list (tools that must be declared at load / session creation are rebuilt on change). */
export function toolsKey(tools: PlanTool[] | undefined): string {
  return tools ? JSON.stringify(tools) : 'smoke';
}

/** input.params fields recorded when plan tools are used. */
export function planToolsParams(tools: PlanTool[]): Record<string, unknown> {
  return { tools: tools.map((t) => t.name), toolSource: 'payload.tools', singleTurn: true, toolExecution: 'none (first model turn only, BFCL)' };
}

/* ---------------- tool calling: libraries that own the tool loop (system wrappers, 2026-12-11) ---------------- */

/** What a stub tool returns in measure mode (same text as the RNE / RunAnywhere stubs). */
export const TOOL_STUB_RESULT = 'not executed (single-turn measurement)';
/**
 * A stub waits this long before it returns. The wrappers over Apple Foundation Models run the tool loop inside the
 * framework and do not tell the app which model turn a call belongs to; calls that start before the first stub has
 * returned are the first turn (`step: 0`), later ones are a following turn (`step: 1`, dropped by the BFCL scorer).
 * The wait keeps parallel calls of one turn together. It is inside the timed run; `timeToFirstCallMs` is not affected.
 */
export const TOOL_STUB_DELAY_MS = 150;

export interface RecordedToolCall {
  name: string;
  arguments: Record<string, unknown>;
  result: unknown;
  /** 0 = first model turn. */
  step: number;
  /** ms from the start of the run to the moment the library handed the call to the app. */
  atMs: number;
}

const nowMs = (): number => globalThis.performance.now();

/** Records the calls a library hands to the app's tool handlers and answers them with a stub (or a fixed result). */
/** Thrown by the recorder to end a library-owned tool loop once the model asks for a tool again in a later turn. */
export class ToolLoopStop extends Error {
  constructor() {
    super('bench: tool loop stopped after the first model turn');
    this.name = 'ToolLoopStop';
  }
}

export class ToolCallRecorder {
  calls: RecordedToolCall[] = [];
  /** True once a later-turn call was refused (measure mode). */
  stopped = false;
  private t0 = nowMs();
  private firstReturnAt: number | null = null;

  /**
   * `stopAfterFirstTurn` (measure mode): a call of a later turn is recorded (`step: 1`) and refused, which ends the
   * library's loop. Without it Apple Foundation Models keeps repeating the call after the stub result until the
   * context window is full (pilot 2026-12-11: 60 calls and 45 s for one BFCL case).
   */
  constructor(private stopAfterFirstTurn = false) {}

  /** `result` undefined = measure-mode stub; otherwise the smoke tool's result, sent back as JSON. */
  async record(name: string, args: unknown, result?: unknown): Promise<string> {
    const at = nowMs();
    const a = (args && typeof args === 'object' ? args : { value: args }) as Record<string, unknown>;
    this.calls.push({ name, arguments: a, result: result === undefined ? null : result, step: this.firstReturnAt == null ? 0 : 1, atMs: Math.round(at - this.t0) });
    if (this.stopAfterFirstTurn && this.firstReturnAt != null) {
      this.stopped = true;
      throw new ToolLoopStop();
    }
    await new Promise<void>((resolve) => setTimeout(resolve, TOOL_STUB_DELAY_MS));
    if (this.firstReturnAt == null) this.firstReturnAt = nowMs();
    return result === undefined ? TOOL_STUB_RESULT : JSON.stringify(result);
  }

  params(): Record<string, unknown> {
    return {
      stubDelayMs: TOOL_STUB_DELAY_MS,
      timeToFirstCallMs: this.calls.length ? this.calls[0].atMs : null,
      callsFirstTurn: this.calls.filter((c) => c.step === 0).length,
      callsLaterTurns: this.calls.filter((c) => c.step > 0).length,
      firstTurnRule: 'calls handed to the app before the first stub returned (stub waits stubDelayMs)',
      loopStop: this.stopAfterFirstTurn ? 'a call of a later turn is refused, which ends the library loop' : 'none',
      loopStopped: this.stopped,
    };
  }
}

export type ToolNameMode = 'original' | 'underscore';
export interface SentTool extends PlanTool {
  /** Name declared to the library. */
  sent: string;
}

/**
 * Names declared to the library. `underscore`: every character outside [A-Za-z0-9_] becomes `_` (BFCL `math.factorial`
 * -> `math_factorial`), for libraries that accept identifiers only. Results always carry the original name.
 */
export function sentTools(tools: PlanTool[], mode: ToolNameMode): SentTool[] {
  const seen = new Set<string>();
  return tools.map((t) => {
    let sent = t.name;
    if (mode === 'underscore') {
      sent = t.name.replace(/[^A-Za-z0-9_]/g, '_');
      if (!/^[A-Za-z_]/.test(sent)) sent = `_${sent}`;
      sent = sent.slice(0, 64);
    }
    if (seen.has(sent)) throw new Error(`tool name ${JSON.stringify(t.name)} collides after encoding (${sent})`);
    seen.add(sent);
    return { ...t, sent };
  });
}

/** `loadOpts.toolNames` (plan-controlled), else the adapter's default. */
export function toolNameMode(opts: unknown, fallback: ToolNameMode): ToolNameMode {
  const v = (opts as { toolNames?: unknown } | null | undefined)?.toolNames;
  return v === 'original' || v === 'underscore' ? v : fallback;
}

/** The smoke tool every tools adapter uses (same as B3 / B9 / B10 / B12). */
export const SMOKE_WEATHER_TOOL: PlanTool = {
  name: 'get_weather',
  description: 'Get the current weather in a given city.',
  parameters: {
    type: 'object',
    properties: {
      city: { type: 'string', description: 'City name, e.g. "Warsaw"' },
      unit: { type: 'string', enum: ['celsius', 'fahrenheit'], description: 'Temperature unit' },
    },
    required: ['city', 'unit'],
  },
};
export const SMOKE_WEATHER_PROMPT = "What's the weather in Paris in celsius?";
export function smokeWeatherResult(args: Record<string, unknown>): Record<string, unknown> {
  const fahrenheit = args?.unit === 'fahrenheit';
  return { temperature: fahrenheit ? 64 : 18, unit: fahrenheit ? 'fahrenheit' : 'celsius', condition: 'cloudy', city: args?.city };
}
export function smokeWeatherSanity(out: unknown): { pass: boolean; note: string } {
  const o = out as { toolCalls?: RecordedToolCall[]; text?: string } | null;
  const call = o?.toolCalls?.find((c) => c.name === 'get_weather');
  return { pass: !!call && /paris/i.test(String(call.arguments?.city ?? '')), note: `call=${call ? JSON.stringify(call.arguments) : 'none'}; text: ${(o?.text ?? '').slice(0, 60)}` };
}

/** Output of the system-wrapper tools adapters (scorer contract: `toolCalls[{name, arguments, step}]`). */
export interface WrapperToolsOutput {
  toolCalls: RecordedToolCall[];
  text: string;
  /** Error that ended the library's loop after at least one call was recorded (the calls stay valid). */
  loopError: string | null;
  /** What the library itself reported about calls, if anything. */
  libraryToolCalls: unknown[];
}

export interface WrapperToolsInput {
  prompt: string;
  maxNewTokens?: number;
  /** Plan tools (`payload.tools`, BFCL): stubs, nothing executed. Omitted = the smoke get_weather tool. */
  tools?: PlanTool[];
}

export function decodeWrapperToolsInput(input: PlanInput): WrapperToolsInput {
  const payload = (input.payload ?? {}) as Partial<WrapperToolsInput>;
  return { prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens, tools: planTools(input.payload) };
}
