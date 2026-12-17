// Runtime side of the JSON Schema grammar: everything heavy (token pieces, trie, automata, masks, the cursor of the
// running generation) lives in a global of react-native-executorch's default worklet runtime, the runtime the sampler
// calls `constraints` on. The callback handed to `sendMessage` then captures three strings only, so no vocabulary
// table is serialised per turn (the gallery captures the tables in the closure).
import { nlp, wrapAsync, type llm } from 'react-native-executorch';
import { advanceWidgetGeneration, type WidgetAutomaton, type WidgetGenerationPosition } from './automaton';
import { compileJsonSchema } from './jsonSchemaAutomaton';
import { widgetByteDecoder, widgetTokenBytes } from './tokenBytes';
import { createGrammarTokens, widgetTokenMask, type GrammarTokens } from './tokenTrie';

type Cursor = { position: WidgetGenerationPosition; consumed: number; lastToken: number };
type Store = {
  tokens: Record<string, GrammarTokens>;
  eos: Record<string, Int32Array>;
  automata: Record<string, WidgetAutomaton>;
  masks: Record<string, { entries: Record<string, llm.SamplingConstraints>; count: number }>;
  cursor: { run: string; value: Cursor } | null;
};

const MAX_CACHED_MASKS = 512;

function grammarStore(): Store {
  'worklet';
  const root = globalThis as unknown as { __benchJsonGrammar?: Store };
  if (!root.__benchJsonGrammar) root.__benchJsonGrammar = { tokens: {}, eos: {}, automata: {}, masks: {}, cursor: null };
  return root.__benchJsonGrammar;
}

/**
 * Reads every token piece of the tokenizer (ByteLevel alphabet reversed to raw bytes, special `<|..|>` markers
 * excluded) and builds the prefix trie, once per tokenizer path. `logitsSize` = number of output logits when the model
 * has more ids than the tokenizer (Qwen3: 151 936 vs 151 669); the surplus ids are always banned. `eosTokens` are the
 * only tokens allowed once the document is complete.
 */
export const prepareGrammarTokens = wrapAsync((tokenizerPath: string, logitsSize: number | null, eosTokens: string[]) => {
  'worklet';
  const store = grammarStore();
  if (!store.tokens[tokenizerPath]) {
    const tokenizer = nlp.loadTokenizer(tokenizerPath);
    try {
      const pieces: string[] = [];
      const size = tokenizer.getVocabSize();
      const decoder = widgetByteDecoder();
      for (let id = 0; id < size; id++) pieces.push(widgetTokenBytes(tokenizer.idToToken(id), decoder));
      const eos: number[] = [];
      for (const token of eosTokens) {
        try {
          const id = tokenizer.tokenToId(token);
          if (Number.isInteger(id) && id >= 0 && !eos.includes(id)) eos.push(id);
        } catch {
          /* not in this tokenizer */
        }
      }
      if (!eos.length) throw new Error(`json grammar: none of the end tokens ${JSON.stringify(eosTokens)} is in the tokenizer`);
      store.tokens[tokenizerPath] = createGrammarTokens(pieces, logitsSize ?? undefined);
      store.eos[tokenizerPath] = Int32Array.from(eos);
    } finally {
      tokenizer.dispose();
    }
  }
  const tokens = store.tokens[tokenizerPath];
  return {
    tokenizerVocab: tokens.pieces.length,
    logitsSize: tokens.vocabularySize ?? null,
    bannedAlways: tokens.invalid.length,
    trieNodes: tokens.trie.first.length,
    eosIds: Array.from(store.eos[tokenizerPath]),
  };
});

/** Compiles the schema's automaton once per key (key = the schema's JSON text). */
export const prepareSchemaGrammar = wrapAsync((schemaKey: string) => {
  'worklet';
  const store = grammarStore();
  let compiled = false;
  if (!store.automata[schemaKey]) {
    store.automata[schemaKey] = compileJsonSchema(JSON.parse(schemaKey));
    store.masks[schemaKey] = { entries: {}, count: 0 };
    compiled = true;
  }
  const automaton = store.automata[schemaKey];
  return { compiled, dfaStates: automaton.freeText.length, byteClasses: automaton.stride, cachedMasks: store.masks[schemaKey].count };
});

/**
 * The `constraints` callback for one `sendMessage` (`runKey` must be new for every call). Advances the scanner over
 * the tokens generated since the last call and returns the mask of the tokens that keep the output a prefix of a
 * document of the schema; once the document is complete only the end token is allowed, which ends the turn.
 */
export function jsonSchemaConstraints(tokenizerPath: string, schemaKey: string, runKey: string): llm.SamplingConstraintsCallback {
  return ({ generatedTokens }) => {
    'worklet';
    const store = grammarStore();
    const tokens = store.tokens[tokenizerPath];
    const automaton = store.automata[schemaKey];
    if (!tokens || !automaton) throw new Error('json grammar: tokens / schema were not prepared on this worklet runtime');
    const previous = store.cursor && store.cursor.run === runKey ? store.cursor.value : null;
    const reusable =
      previous != null &&
      generatedTokens.length >= previous.consumed &&
      (previous.consumed === 0 || generatedTokens[previous.consumed - 1] === previous.lastToken);
    let position: WidgetGenerationPosition = reusable
      ? previous!.position
      : { state: automaton.start, escaped: false, quoted: false, spaced: false, last: 0, unicodeRemaining: 0 };
    for (let index = reusable ? previous!.consumed : 0; index < generatedTokens.length; index++) {
      const piece = tokens.pieces[generatedTokens[index]];
      if (!piece) throw new Error(`json grammar: token ${generatedTokens[index]} is outside the grammar`);
      position = advanceWidgetGeneration(automaton, position, piece);
      if (position.state < 0) throw new Error('json grammar: generated text left the grammar');
    }
    store.cursor = {
      run: runKey,
      value: { position, consumed: generatedTokens.length, lastToken: generatedTokens.length ? generatedTokens[generatedTokens.length - 1] : -1 },
    };
    if (automaton.accepting[position.state] && !automaton.freeText[position.state]) return { allowedTokens: store.eos[tokenizerPath] };
    const key = `${position.state}:${position.escaped}:${position.unicodeRemaining ?? 0}:${position.quoted}:${position.spaced}:${position.last}`;
    const cache = store.masks[schemaKey];
    const cached = cache.entries[key];
    if (cached) return cached;
    const mask = widgetTokenMask(automaton, tokens, position.state, position);
    if (cache.count < MAX_CACHED_MASKS) {
      cache.entries[key] = mask;
      cache.count++;
    }
    return mask;
  };
}
