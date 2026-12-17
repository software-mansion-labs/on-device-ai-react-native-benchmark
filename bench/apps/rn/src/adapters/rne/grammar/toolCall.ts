// Grammar for tool calls on react-native-executorch's `SamplingConfig.constraints` (2026-12-01). It does what
// llama.cpp does for the same chat format (common/chat-auto-parser-generator.cpp: `grammar_lazy` with the tool-call
// marker as the trigger): text is free until the model emits `<tool_call>`; from there the output must be one
// `{"name": <a declared tool>, "arguments": <object of that tool's JSON Schema>}` and then `</tool_call>`.
// Everything heavy lives in a global of the default worklet runtime, as in constraints.ts.
import { nlp, wrapAsync, type llm } from 'react-native-executorch';
import { advanceWidgetGeneration, type WidgetAutomaton, type WidgetGenerationPosition } from './automaton';
import { compileJsonSchema, type GrammarLimits, type JsonSchema } from './jsonSchemaAutomaton';
import { widgetByteDecoder, widgetTokenBytes } from './tokenBytes';
import { createGrammarTokens, widgetTokenMask, type GrammarTokens } from './tokenTrie';

/** Wider number bounds than the structured-output grammar: tool arguments carry constants and coordinates. */
export const TOOL_GRAMMAR_LIMITS: GrammarLimits = { maxArrayItems: 32, maxIntegerDigits: 15, maxFractionDigits: 12 };

export const TOOL_CALL_OPEN = '<tool_call>';
export const TOOL_CALL_CLOSE = '</tool_call>';
/** Marker tokens of the chat format: never part of a call's JSON, so they are banned inside the grammar. */
const MARKER_TOKENS = [TOOL_CALL_OPEN, TOOL_CALL_CLOSE, '<tool_response>', '</tool_response>', '<think>', '</think>'];

export type ToolSignature = { name: string; parameters?: Record<string, unknown> };

/** The schema of one call: one alternative per declared tool, `name` fixed to the tool, `arguments` its parameters. */
export function toolCallSchema(tools: ToolSignature[]): JsonSchema {
  return {
    anyOf: tools.map((tool) => ({
      type: 'object',
      properties: {
        name: { enum: [tool.name] },
        arguments: (tool.parameters as JsonSchema | undefined) ?? { type: 'object', properties: {} },
      },
      required: ['name', 'arguments'],
    })),
  };
}

type Cursor = { position: WidgetGenerationPosition | null; consumed: number; lastToken: number };
type RunStats = { triggers: number; constrainedSteps: number; completed: number };
type Store = {
  tokens: Record<string, { tokens: GrammarTokens; open: number; close: Int32Array }>;
  grammar: { key: string; automaton: WidgetAutomaton; masks: Record<string, llm.SamplingConstraints>; maskCount: number } | null;
  cursor: { run: string; value: Cursor } | null;
  stats: { run: string; value: RunStats } | null;
};

const MAX_CACHED_MASKS = 512;

function toolStore(): Store {
  'worklet';
  const root = globalThis as unknown as { __benchToolGrammar?: Store };
  if (!root.__benchToolGrammar) root.__benchToolGrammar = { tokens: {}, grammar: null, cursor: null, stats: null };
  return root.__benchToolGrammar;
}

/**
 * Token table for the tool-call grammar, once per tokenizer path: as `prepareGrammarTokens`, with the format's marker
 * tokens removed from the table (they would otherwise pass as string text). `<tool_call>` and `</tool_call>` must be
 * single tokens of the tokenizer, which they are for Qwen (added tokens).
 */
export const prepareToolGrammarTokens = wrapAsync((tokenizerPath: string, logitsSize: number | null) => {
  'worklet';
  const store = toolStore();
  if (!store.tokens[tokenizerPath]) {
    const tokenizer = nlp.loadTokenizer(tokenizerPath);
    try {
      const pieces: string[] = [];
      const size = tokenizer.getVocabSize();
      const decoder = widgetByteDecoder();
      for (let id = 0; id < size; id++) pieces.push(widgetTokenBytes(tokenizer.idToToken(id), decoder));
      const markers: Record<string, number> = {};
      for (const marker of MARKER_TOKENS) {
        let id = -1;
        try {
          id = tokenizer.tokenToId(marker);
        } catch {
          /* not in this tokenizer */
        }
        if (Number.isInteger(id) && id >= 0 && id < size && tokenizer.idToToken(id) === marker) {
          markers[marker] = id;
          pieces[id] = '';
        }
      }
      const open = markers[TOOL_CALL_OPEN];
      const close = markers[TOOL_CALL_CLOSE];
      if (open === undefined || close === undefined) throw new Error('tool grammar: <tool_call> / </tool_call> are not single tokens of this tokenizer');
      store.tokens[tokenizerPath] = { tokens: createGrammarTokens(pieces, logitsSize ?? undefined), open, close: Int32Array.from([close]) };
    } finally {
      tokenizer.dispose();
    }
  }
  const entry = store.tokens[tokenizerPath];
  return {
    tokenizerVocab: entry.tokens.pieces.length,
    logitsSize: entry.tokens.vocabularySize ?? null,
    bannedAlways: entry.tokens.invalid.length,
    trieNodes: entry.tokens.trie.first.length,
    openId: entry.open,
    closeId: entry.close[0],
  };
});

/**
 * Compiles the call automaton of a tool list (`grammarKey` = JSON text of `toolCallSchema(tools)`). One grammar is
 * kept at a time: a benchmark run walks through many tool lists and each has its own mask cache.
 */
export const prepareToolCallGrammar = wrapAsync((grammarKey: string) => {
  'worklet';
  const store = toolStore();
  let compiled = false;
  if (!store.grammar || store.grammar.key !== grammarKey) {
    store.grammar = null;
    const automaton = compileJsonSchema(JSON.parse(grammarKey), { limits: TOOL_GRAMMAR_LIMITS, optionalProperties: true, exponent: true });
    store.grammar = { key: grammarKey, automaton, masks: {}, maskCount: 0 };
    compiled = true;
  }
  const automaton = store.grammar.automaton;
  return { compiled, dfaStates: automaton.freeText.length, byteClasses: automaton.stride };
});

/**
 * The `constraints` callback for one `sendMessage` (`runKey` must be new for every call). Outside a call it returns
 * no constraint. After a `<tool_call>` token it returns the mask of the tokens that keep the text a prefix of a call
 * of the grammar; once the call object is complete only `</tool_call>` is allowed.
 */
export function toolCallConstraints(tokenizerPath: string, grammarKey: string, runKey: string): llm.SamplingConstraintsCallback {
  return ({ generatedTokens }) => {
    'worklet';
    const store = toolStore();
    const entry = store.tokens[tokenizerPath];
    const grammar = store.grammar;
    if (!entry || !grammar || grammar.key !== grammarKey) throw new Error('tool grammar: tokens / grammar were not prepared on this worklet runtime');
    const automaton = grammar.automaton;
    if (!store.stats || store.stats.run !== runKey) store.stats = { run: runKey, value: { triggers: 0, constrainedSteps: 0, completed: 0 } };
    const stats = store.stats.value;
    const previous = store.cursor && store.cursor.run === runKey ? store.cursor.value : null;
    const reusable =
      previous != null &&
      generatedTokens.length >= previous.consumed &&
      (previous.consumed === 0 || generatedTokens[previous.consumed - 1] === previous.lastToken);
    // `position` is null outside a call (free text) and the scanner's position inside one.
    let position: WidgetGenerationPosition | null = reusable ? previous!.position : null;
    for (let index = reusable ? previous!.consumed : 0; index < generatedTokens.length; index++) {
      const id = generatedTokens[index];
      if (position == null) {
        if (id === entry.open) {
          position = { state: automaton.start, escaped: false, quoted: false, spaced: false, last: 0, unicodeRemaining: 0 };
          stats.triggers++;
        }
        continue;
      }
      if (id === entry.close[0]) {
        position = null;
        stats.completed++;
        continue;
      }
      const piece = entry.tokens.pieces[id];
      if (!piece) throw new Error(`tool grammar: token ${id} is outside the grammar`);
      position = advanceWidgetGeneration(automaton, position, piece);
      if (position.state < 0) throw new Error('tool grammar: generated text left the grammar');
    }
    store.cursor = {
      run: runKey,
      value: { position, consumed: generatedTokens.length, lastToken: generatedTokens.length ? generatedTokens[generatedTokens.length - 1] : -1 },
    };
    if (position == null) return undefined;
    stats.constrainedSteps++;
    if (automaton.accepting[position.state] && !automaton.freeText[position.state]) return { allowedTokens: entry.close };
    const key = `${position.state}:${position.escaped}:${position.unicodeRemaining ?? 0}:${position.quoted}:${position.spaced}:${position.last}`;
    const cached = grammar.masks[key];
    if (cached) return cached;
    const mask = widgetTokenMask(automaton, entry.tokens, position.state, position);
    if (grammar.maskCount < MAX_CACHED_MASKS) {
      grammar.masks[key] = mask;
      grammar.maskCount++;
    }
    return mask;
  };
}

/** What the callback did during the run `runKey`: calls opened, sampling steps taken under the grammar, calls closed. */
export const readToolGrammarRun = wrapAsync((runKey: string) => {
  'worklet';
  const stats = toolStore().stats;
  return stats && stats.run === runKey ? { ...stats.value } : { triggers: 0, constrainedSteps: 0, completed: 0 };
});
