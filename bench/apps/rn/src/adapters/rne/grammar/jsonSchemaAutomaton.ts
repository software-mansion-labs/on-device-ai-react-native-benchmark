// JSON Schema -> byte-level automaton for constrained decoding on react-native-executorch's
// `SamplingConfig.constraints` callback (STT/structured follow-up, 2026-11-30). The automaton, the token trie and the
// mask builder are the gallery's (automaton.ts, tokenTrie.ts); this file replaces the gallery's fixed widget grammar
// with a compiler for the schema subset of bench/data/structured-output (README "Schema subset").
import { compileWidgetAutomaton, type GrammarState, type WidgetAutomaton } from './automaton';

export type JsonSchema = {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  anyOf?: JsonSchema[];
  [key: string]: unknown;
};

/**
 * Bounds that keep the automaton acyclic (the gallery's minimiser needs that): arrays hold at most `maxArrayItems`
 * items, numbers are `-?(0|[1-9]\d{0,maxIntegerDigits-1})` plus, for `number`, an optional `.\d{1,maxFractionDigits}`
 * (no exponent). Strings are unbounded JSON strings (any text, JSON escapes, no raw control characters).
 */
export const GRAMMAR_LIMITS = { maxArrayItems: 32, maxIntegerDigits: 9, maxFractionDigits: 4 } as const;

export type GrammarLimits = { maxArrayItems: number; maxIntegerDigits: number; maxFractionDigits: number };

/**
 * Options of the tool-call grammar (grammar/toolCall.ts); the structured-output adapter passes none, so its automata
 * are unchanged. `optionalProperties`: an object emits its `required` properties in `properties` order, then any
 * subset of the others in order (what llama.cpp's JSON Schema grammar does); without `required` every property is
 * optional. `exponent`: a `number` may end in `[eE][+-]?\d{1,3}`.
 */
export type GrammarOptions = { limits?: GrammarLimits; optionalProperties?: boolean; exponent?: boolean };

type Rule =
  | { bytes: number[] }
  | { sequence: Rule[] }
  | { choices: Rule[] }
  | { object: { key: string; rule: Rule; required: boolean }[] }
  | { string: true }
  | { integer: true }
  | { number: true };

/**
 * Compiles a schema into the automaton. Supported: `type` object (every listed property is emitted, in `properties`
 * order; no additional properties), array (`items`), string, string / number / boolean `enum`, boolean, integer,
 * number, null. Whitespace between JSON tokens is accepted by the scanner (automaton.ts), not by the automaton.
 * With `options` (tool calls): `anyOf` and optional properties as well. Anything else ($ref, patterns, ...) throws.
 */
export function compileJsonSchema(schema: JsonSchema, options?: GrammarOptions): WidgetAutomaton {
  'worklet';
  const limits: GrammarLimits = options?.limits ?? GRAMMAR_LIMITS;
  const optionalProperties = options?.optionalProperties === true;
  const exponent = options?.exponent === true;
  const utf8 = (text: string): number[] => {
    const out: number[] = [];
    for (let index = 0; index < text.length; index++) {
      let code = text.charCodeAt(index);
      if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
        code = 0x10000 + ((code - 0xd800) << 10) + (text.charCodeAt(++index) - 0xdc00);
      }
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
      else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    }
    return out;
  };
  const literal = (text: string): Rule => ({ bytes: utf8(text) });
  const toRule = (node: JsonSchema, path: string): Rule => {
    if (!node || typeof node !== 'object') throw new Error(`json grammar: no schema at ${path}`);
    if (Array.isArray(node.anyOf)) {
      if (!node.anyOf.length) throw new Error(`json grammar: empty anyOf at ${path}`);
      return { choices: node.anyOf.map((option, index) => toRule(option, `${path}|${index}`)) };
    }
    if (Array.isArray(node.enum)) {
      if (!node.enum.length) throw new Error(`json grammar: empty enum at ${path}`);
      return { choices: node.enum.map((value) => literal(JSON.stringify(value))) };
    }
    switch (node.type) {
      case 'string':
        return { string: true };
      case 'boolean':
        return { choices: [literal('true'), literal('false')] };
      case 'integer':
        return { integer: true };
      case 'number':
        return { number: true };
      case 'null':
        return literal('null');
      case 'array': {
        if (!node.items) throw new Error(`json grammar: array without items at ${path}`);
        const item = toRule(node.items, `${path}[]`);
        const tail = (remaining: number): Rule =>
          remaining === 0 ? literal(']') : { choices: [literal(']'), { sequence: [literal(','), item, tail(remaining - 1)] }] };
        return { sequence: [literal('['), { choices: [literal(']'), { sequence: [item, tail(limits.maxArrayItems - 1)] }] }] };
      }
      case 'object': {
        const keys = Object.keys(node.properties ?? {});
        if (optionalProperties) {
          const required = Array.isArray(node.required) ? node.required : [];
          return {
            object: keys.map((key) => ({ key, rule: toRule(node.properties![key], `${path}.${key}`), required: required.includes(key) })),
          };
        }
        const parts: Rule[] = [literal('{')];
        keys.forEach((key, index) => {
          parts.push(literal(`${index ? ',' : ''}${JSON.stringify(key)}:`));
          parts.push(toRule(node.properties![key], `${path}.${key}`));
        });
        parts.push(literal('}'));
        return { sequence: parts };
      }
      default:
        throw new Error(`json grammar: unsupported schema at ${path} (type ${JSON.stringify(node.type)})`);
    }
  };

  const states: GrammarState[] = [];
  const state = () => {
    states.push({ edges: [], epsilon: [] });
    return states.length - 1;
  };
  const edge = (from: number, to: number, min: number, max = min) => states[from].edges.push({ min, max, to });
  /** `-?(0|[1-9]\d*)` with a bounded digit count, from `from` to `to`. */
  const integerPart = (from: number, to: number) => {
    const unsigned = state();
    states[from].epsilon.push(unsigned);
    edge(from, unsigned, 45);
    edge(unsigned, to, 48);
    let cursor = state();
    edge(unsigned, cursor, 49, 57);
    for (let digits = 1; ; digits++) {
      states[cursor].epsilon.push(to);
      if (digits === limits.maxIntegerDigits) break;
      const next = state();
      edge(cursor, next, 48, 57);
      cursor = next;
    }
  };
  const build = (rule: Rule, start: number, end: number) => {
    if ('bytes' in rule) {
      let cursor = start;
      for (let index = 0; index < rule.bytes.length; index++) {
        const next = index === rule.bytes.length - 1 ? end : state();
        edge(cursor, next, rule.bytes[index]);
        cursor = next;
      }
    } else if ('sequence' in rule) {
      let cursor = start;
      rule.sequence.forEach((part, index) => {
        const next = index === rule.sequence.length - 1 ? end : state();
        build(part, cursor, next);
        cursor = next;
      });
    } else if ('choices' in rule) {
      rule.choices.forEach((part) => {
        const branch = state();
        states[start].epsilon.push(branch);
        build(part, branch, end);
      });
    } else if ('object' in rule) {
      // '{', the required members in order, then each optional member emitted or skipped, in order, then '}'.
      const member = (entry: { key: string; rule: Rule }, comma: boolean): Rule => ({
        sequence: [literal(`${comma ? ',' : ''}${JSON.stringify(entry.key)}:`), entry.rule],
      });
      let cursor = state();
      edge(start, cursor, 123);
      let emitted = false;
      for (const entry of rule.object) {
        if (!entry.required) continue;
        const next = state();
        build(member(entry, emitted), cursor, next);
        cursor = next;
        emitted = true;
      }
      // `empty`: no member written yet (only while there was no required member); `filled`: at least one written.
      let empty = emitted ? -1 : cursor;
      let filled = emitted ? cursor : -1;
      for (const entry of rule.object) {
        if (entry.required) continue;
        const nextFilled = state();
        if (filled >= 0) {
          states[filled].epsilon.push(nextFilled);
          build(member(entry, true), filled, nextFilled);
        }
        if (empty >= 0) {
          const nextEmpty = state();
          states[empty].epsilon.push(nextEmpty);
          build(member(entry, false), empty, nextFilled);
          empty = nextEmpty;
        }
        filled = nextFilled;
      }
      if (filled >= 0) edge(filled, end, 125);
      if (empty >= 0) edge(empty, end, 125);
    } else if ('string' in rule) {
      const cursor = state();
      states[cursor].freeText = true;
      edge(start, cursor, 34);
      edge(cursor, end, 34);
    } else if ('integer' in rule) {
      integerPart(start, end);
    } else {
      // With `exponent` the mantissa ends in `mantissa`, from where the number may stop or take an exponent.
      const mantissa = exponent ? state() : end;
      const whole = state();
      integerPart(start, whole);
      states[whole].epsilon.push(mantissa);
      let cursor = state();
      edge(whole, cursor, 46);
      for (let digits = 0; digits < limits.maxFractionDigits; digits++) {
        const next = state();
        edge(cursor, next, 48, 57);
        states[next].epsilon.push(mantissa);
        cursor = next;
      }
      if (exponent) {
        states[mantissa].epsilon.push(end);
        const signed = state();
        edge(mantissa, signed, 69);
        edge(mantissa, signed, 101);
        let digit = state();
        states[signed].epsilon.push(digit);
        edge(signed, digit, 43);
        edge(signed, digit, 45);
        for (let digits = 0; digits < 3; digits++) {
          const next = state();
          edge(digit, next, 48, 57);
          states[next].epsilon.push(end);
          digit = next;
        }
      }
    }
  };
  const start = state();
  const end = state();
  build(toRule(schema, '$'), start, end);
  const closures = states.map((_, index) => {
    const result = [index];
    for (let cursor = 0; cursor < result.length; cursor++)
      for (const next of states[result[cursor]].epsilon) if (!result.includes(next)) result.push(next);
    return result;
  });
  return compileWidgetAutomaton(states, closures, start, end);
}
