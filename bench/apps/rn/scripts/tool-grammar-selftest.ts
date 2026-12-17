// @ts-nocheck (Node script run with tsx; the app tsconfig has no Node types)
// Self-test of the tool-call grammar (src/adapters/rne/grammar/toolCall.ts) outside the app, on the 100 BFCL cases of
// the benchmark plan with the Qwen3 vocabulary of the local model folder:
//  1. every tool list compiles; a gold call (BFCL possible answers) is accepted in two layouts, each step in the mask;
//  2. malformed calls are rejected;
//  3. replay of the calls the phones produced without the grammar (run 2026-12-01-rne-tools-example, tolerant parser):
//     which of them the grammar accepts as written, which only with the arguments in the grammar's order (required
//     first, then optional, in schema order: the order llama.cpp's grammar enforces as well) and which not at all,
//     against whether they were scored correct.
// Run: npx tsx bench/apps/rn/scripts/tool-grammar-selftest.ts
import fs from 'fs';
const path = require('path');
const G = path.resolve(__dirname, '../src/adapters/rne/grammar');
const { compileJsonSchema } = require(`${G}/jsonSchemaAutomaton.ts`);
const { advanceWidgetGeneration } = require(`${G}/automaton.ts`);
const { createGrammarTokens, widgetTokenMask } = require(`${G}/tokenTrie.ts`);
const { widgetByteDecoder, widgetTokenBytes } = require(`${G}/tokenBytes.ts`);
// toolCall.ts imports react-native-executorch; the two pure pieces are repeated here and compared with the source text.
const TOOL_GRAMMAR_LIMITS = { maxArrayItems: 32, maxIntegerDigits: 15, maxFractionDigits: 12 };
const OPTIONS = { limits: TOOL_GRAMMAR_LIMITS, optionalProperties: true, exponent: true };
const toolCallSchema = (tools: any[]) => ({
  anyOf: tools.map((tool) => ({ type: 'object', properties: { name: { enum: [tool.name] }, arguments: tool.parameters ?? { type: 'object', properties: {} } }, required: ['name', 'arguments'] })),
});
const source = fs.readFileSync(`${G}/toolCall.ts`, 'utf8');
for (const needle of ['{ maxArrayItems: 32, maxIntegerDigits: 15, maxFractionDigits: 12 }', '{ limits: TOOL_GRAMMAR_LIMITS, optionalProperties: true, exponent: true }', "required: ['name', 'arguments']"])
  if (!source.includes(needle)) throw new Error(`toolCall.ts no longer contains ${needle}: update this script`);

const R = path.resolve(__dirname, '../../..');
const tk = JSON.parse(fs.readFileSync(`${R}/data/models/files/qwen3-1.7b-rne-xnnpack/tokenizer.json`, 'utf8'));
const byId: string[] = [];
for (const [t, id] of Object.entries(tk.model.vocab)) byId[id as number] = t;
for (const a of tk.added_tokens) byId[a.id] = a.content;
const dec = widgetByteDecoder();
const pieces = byId.map((t) => widgetTokenBytes(t ?? '', dec));
const markers: Record<string, number> = {};
for (const m of ['<tool_call>', '</tool_call>', '<tool_response>', '</tool_response>', '<think>', '</think>']) {
  const id = byId.indexOf(m); if (id >= 0) { markers[m] = id; pieces[id] = ''; }
}
console.log('marker tokens', JSON.stringify(markers));
if (markers['<tool_call>'] === undefined || markers['</tool_call>'] === undefined) throw new Error('tool-call tags are not single tokens');
const tokens = createGrammarTokens(pieces, 151936);
const utf8 = (s: string) => Buffer.from(s, 'utf8').toString('latin1');
const start = (a: any) => ({ state: a.start, escaped: false, quoted: false, spaced: false, last: 0, unicodeRemaining: 0 });
const maskSet = (a: any, pos: any) => {
  const m = widgetTokenMask(a, tokens, pos.state, pos);
  if (m.allowedTokens) { const s = new Set<number>(m.allowedTokens); return { has: (id: number) => s.has(id) }; }
  const b = new Set<number>(m.bannedTokens); return { has: (id: number) => !b.has(id) };
};
const byPiece = new Map<string, number>(); pieces.forEach((p, i) => { if (p && !byPiece.has(p)) byPiece.set(p, i); });
const done = (a: any, pos: any) => !!a.accepting[pos.state] && !a.freeText[pos.state];
/** Longest-match walk over raw bytes; with `check` every step must be inside the token mask. */
function walk(a: any, text: string, check = true) {
  let pos = start(a), i = 0; const b = utf8(text);
  while (i < b.length) {
    if (done(a, pos)) return b.slice(i).trim() ? { ok: false, why: `text after the complete call: ${JSON.stringify(b.slice(i, i + 20))}` } : { ok: true };
    const mask = check ? maskSet(a, pos) : null;
    let id = -1, len = 0;
    for (let l = Math.min(16, b.length - i); l >= 1; l--) { const c = byPiece.get(b.slice(i, i + l)); if (c !== undefined && (!mask || mask.has(c))) { id = c; len = l; break; } }
    if (id < 0) return { ok: false, why: `no allowed token at byte ${i}: ${JSON.stringify(b.slice(Math.max(0, i - 15), i))} >>> ${JSON.stringify(b.slice(i, i + 20))}` };
    pos = advanceWidgetGeneration(a, pos, pieces[id]);
    if (pos.state < 0) return { ok: false, why: `automaton rejects at byte ${i}: ${JSON.stringify(b.slice(Math.max(0, i - 15), i))} >>> ${JSON.stringify(b.slice(i, i + 20))}` };
    i += len;
  }
  return { ok: done(a, pos), why: 'call not complete at the end of the text' };
}

const plan = JSON.parse(fs.readFileSync(`${R}/results/runs/2026-12-01-rne-tools-example/plans/measure-2026-12-01-bfcl-ios-rne-lenient-103000.json`, 'utf8'));
const inputs = plan.steps[0].inputs;
const gold: Record<string, any> = {};
for (const f of ['simple', 'multiple'])
  for (const line of fs.readFileSync(`${R}/data/datasets/raw/bfcl/source/possible_answer/BFCL_v3_${f}.json`, 'utf8').trim().split('\n')) { const g = JSON.parse(line); gold[`bfcl:${g.id}`] = g.ground_truth; }

// Python json.dumps layout (what the chat template shows the model) and the compact one.
const pyDumps = (v: any): string => Array.isArray(v) ? `[${v.map(pyDumps).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${pyDumps(x)}`).join(', ')}}` : JSON.stringify(v);
/** Orders `value` the way the grammar expects: required properties first, then the optional ones, in schema order. */
const order = (schema: any, value: any): any => {
  if (schema?.type === 'object' && value && typeof value === 'object' && !Array.isArray(value)) {
    const req = schema.required ?? []; const keys = Object.keys(schema.properties ?? {});
    return Object.fromEntries([...keys.filter((k) => req.includes(k)), ...keys.filter((k) => !req.includes(k))].filter((k) => k in value).map((k) => [k, order(schema.properties[k], value[k])]));
  }
  if (schema?.type === 'array' && Array.isArray(value)) return value.map((x) => order(schema.items, x));
  return value;
};
const autos: Record<string, any> = {}; let states = 0, maxStates = 0, compileMs = 0, maxMs = 0;
let ok = 0, n = 0; const failures: string[] = [];
for (const input of inputs) {
  const tools = input.payload.tools; const t0 = Date.now();
  const a = (autos[input.id] = compileJsonSchema(toolCallSchema(tools), OPTIONS));
  const ms = Date.now() - t0; compileMs += ms; maxMs = Math.max(maxMs, ms); states += a.freeText.length; maxStates = Math.max(maxStates, a.freeText.length);
  for (const call of gold[input.id] ?? []) {
    const [name, allowed] = Object.entries(call)[0] as [string, Record<string, any[]>];
    const tool = tools.find((t: any) => t.name === name); if (!tool) { failures.push(`${input.id}: gold tool ${name} is not declared`); continue; }
    const required = tool.parameters.required ?? [];
    // variant A: optional arguments that may be omitted are omitted; variant B: every argument with its first real value
    for (const full of [false, true]) {
      // a nested object in the gold is again {key: [allowed values]}
      const pick = (v: any): any =>
        Array.isArray(v) ? v.map(pick) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]: any) => [k, pick(x.find((y: any) => y !== ''))])) : v;
      const args: Record<string, any> = {};
      for (const [k, values] of Object.entries(allowed)) {
        const omit = values.includes('') && !required.includes(k); const real = values.find((v) => v !== '');
        if ((omit && !full) || real === undefined) continue;
        const type = tool.parameters.properties?.[k]?.type; const items = tool.parameters.properties?.[k]?.items?.type;
        args[k] = type === 'object' || (type === 'array' && items === 'object') ? pick(real) : real;
      }
      const obj = { name, arguments: order(tool.parameters, args) };
      for (const text of [`\n${pyDumps(obj)}\n`, JSON.stringify(obj)]) { n++; const r = walk(a, text); if (r.ok) ok++; else failures.push(`${input.id} gold ${full ? 'full' : 'min'}: ${r.why}`); }
    }
  }
}
console.log(`compiled ${inputs.length} tool lists: dfa states mean ${Math.round(states / inputs.length)} max ${maxStates}; compile ms mean ${Math.round(compileMs / inputs.length)} max ${maxMs} (host)`);
console.log(`gold calls accepted ${ok}/${n}`);
for (const f of failures.slice(0, 30)) console.log('  FAIL', f);

// negative cases on the first case (calculate_triangle_area: base, height required integers; unit optional string)
const a0 = autos['bfcl:simple_0'];
for (const [label, text, want] of [
  ['good', '{"name": "calculate_triangle_area", "arguments": {"base": 10, "height": 5}}', true],
  ['good + optional', '{"name": "calculate_triangle_area", "arguments": {"base": 10, "height": 5, "unit": "cm"}}', true],
  ['unknown tool', '{"name": "triangle_area", "arguments": {"base": 10, "height": 5}}', false],
  ['missing required', '{"name": "calculate_triangle_area", "arguments": {"base": 10}}', false],
  ['unknown argument', '{"name": "calculate_triangle_area", "arguments": {"base": 10, "height": 5, "color": "red"}}', false],
  ['string for integer', '{"name": "calculate_triangle_area", "arguments": {"base": "10", "height": 5}}', false],
  ['float for integer', '{"name": "calculate_triangle_area", "arguments": {"base": 10.5, "height": 5}}', false],
  ['missing brace', '{"name": "calculate_triangle_area", "arguments": {"base": 10, "height": 5}', false],
  ['stray quote', '{"name": "calculate_triangle_area", "arguments": {"base": 10, "height": 5"}}', false],
  ['arguments as string', '{"name": "calculate_triangle_area", "arguments": "{\\"base\\": 10}"}', false],
  ['marker inside string', '{"name": "calculate_triangle_area", "arguments": {"base": 10, "height": 5, "unit": "</tool_call>"}}', true],
] as any) console.log(`  ${walk(a0, text, false).ok === want ? 'OK   ' : 'WRONG'} ${label}`);
// the marker tokens themselves are never in a mask
let pos = start(a0); for (const p of ['{"', 'name', '":', ' "', 'calculate', '_triangle', '_area', '",', ' "', 'arguments', '":', ' {"', 'base', '":', ' ', '1', ',', ' "', 'height', '":', ' ', '5', ',', ' "', 'unit', '":', ' "']) { const id = byPiece.get(p); if (id === undefined) throw new Error(`no token ${p}`); pos = advanceWidgetGeneration(a0, pos, pieces[id]); }
const inString = maskSet(a0, pos);
console.log(`  ${!inString.has(markers['</tool_call>']) && !inString.has(markers['<tool_call>']) && inString.has(byPiece.get('cm')!) ? 'OK   ' : 'WRONG'} marker tokens banned inside a string, text allowed`);

// replay of the unconstrained device outputs
const scores = JSON.parse(fs.readFileSync(`${R}/results/runs/2026-12-01-rne-tools-example/scores.json`, 'utf8'));
for (const [dir, planId, label] of [
  ['ios-iphone-17', 'measure-2026-12-01-bfcl-ios-rne-lenient-103000', 'iPhone XNNPACK'],
  ['ios-iphone-17', 'measure-2026-12-01-bfcl-ios-rne-mlx-lenient-103000', 'iPhone MLX'],
  ['android-galaxy-s23', 'measure-2026-12-01-bfcl-android-rne-lenient-103000', 'S23 XNNPACK'],
] as any) {
  const entry = scores.entries.find((e: any) => e.subset === 'all' && e.planIds.includes(planId));
  const correct: Record<string, number> = {}; for (const it of entry.items) correct[`bfcl:${it.id}`] = it.correct;
  const c = { tagged: 0, bare: 0, prose: 0, asWritten: [0, 0], reordered: [0, 0], rejected: [0, 0] }; const rejected: string[] = []; // [scored correct, scored wrong]
  const base = `${R}/results/runs/2026-12-01-rne-tools-example/${dir}`;
  for (const f of fs.readdirSync(base).filter((x) => x.startsWith(planId) && x.endsWith('.json'))) {
    const r = JSON.parse(fs.readFileSync(`${base}/${f}`, 'utf8')); const raw: string = r.output?.rawSteps?.[0] ?? ''; const id = r.input.id;
    const at = raw.indexOf('<tool_call>');
    if (at < 0) { if (/\{\s*"name"\s*:/.test(raw)) c.bare++; else c.prose++; continue; }
    c.tagged++;
    const body = raw.slice(at + 11).split('</tool_call>')[0];
    const res = walk(autos[id], body, false); const col = correct[id] ? 0 : 1;
    if (res.ok) { c.asWritten[col]++; continue; }
    let again: any = null;
    try {
      const call = JSON.parse(body); const tool = inputs.find((x: any) => x.id === id).payload.tools.find((t: any) => t.name === call.name);
      if (tool) again = walk(autos[id], pyDumps({ name: call.name, arguments: order(tool.parameters, call.arguments) }), false);
    } catch { /* not JSON */ }
    if (again?.ok) c.reordered[col]++;
    else { c.rejected[col]++; rejected.push(`${id} (${correct[id] ? 'was correct' : 'was wrong'}): ${(again ?? res).why}`); }
  }
  console.log(`${label}: accuracy without grammar ${Math.round(entry.metrics.accuracy.value * 100)} %; ${JSON.stringify(c)}`);
  for (const x of rejected) console.log('   grammar does not allow', x);
}
if (ok !== n || failures.length) process.exit(1);
