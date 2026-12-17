// @ts-nocheck (Node script run with tsx; the app tsconfig has no Node types)
// Self-test of the JSON Schema grammar (src/adapters/rne/grammar) outside the app: Qwen3 vocabulary from the local model
// folder, every gold answer of bench/data/structured-output in three layouts must be accepted with each step inside the
// token mask, malformed documents must be rejected. Run: npx tsx bench/apps/rn/scripts/grammar-selftest.ts
import fs from 'fs';
const path = require('path');
const G = path.resolve(__dirname, '../src/adapters/rne/grammar');
const { compileJsonSchema } = require(`${G}/jsonSchemaAutomaton.ts`);
const { advanceWidgetGeneration } = require(`${G}/automaton.ts`);
const { createGrammarTokens, widgetTokenMask } = require(`${G}/tokenTrie.ts`);
const { widgetByteDecoder, widgetTokenBytes } = require(`${G}/tokenBytes.ts`);
const R = path.resolve(__dirname, '../../../data');
const tk = JSON.parse(fs.readFileSync(`${R}/models/files/qwen3-1.7b-rne-xnnpack/tokenizer.json`, 'utf8'));
const byId: string[] = [];
for (const [t, id] of Object.entries(tk.model.vocab)) byId[id as number] = t;
for (const a of tk.added_tokens) byId[a.id] = a.content;
const dec = widgetByteDecoder();
let t0 = Date.now();
const pieces = byId.map((t) => widgetTokenBytes(t ?? '', dec));
const tokens = createGrammarTokens(pieces, 151936);
console.log('tokens', pieces.length, 'invalid', tokens.invalid.length, 'trie nodes', tokens.trie.first.length, 'ms', Date.now() - t0);
const utf8 = (s: string) => Buffer.from(s, 'utf8').toString('latin1');
const start = (a: any) => ({ state: a.start, escaped: false, quoted: false, spaced: false, last: 0, unicodeRemaining: 0 });
const maskSet = (a: any, pos: any) => {
  const m = widgetTokenMask(a, tokens, pos.state, pos);
  if (m.allowedTokens) return { has: (id: number) => m.allowedTokens.includes(id), n: m.allowedTokens.length };
  const b = new Set<number>(m.bannedTokens); return { has: (id: number) => !b.has(id), n: 151936 - b.size };
};
// longest-match tokenisation over raw bytes (not BPE, but every step must be inside the mask)
const byPiece = new Map<string, number>(); pieces.forEach((p, i) => { if (p && !byPiece.has(p)) byPiece.set(p, i); });
function walk(a: any, text: string, check = true) {
  let pos = start(a), i = 0, steps = 0; const b = utf8(text);
  while (i < b.length) {
    let id = -1, len = 0;
    for (let l = Math.min(16, b.length - i); l >= 1; l--) { const c = byPiece.get(b.slice(i, i + l)); if (c !== undefined) { id = c; len = l; break; } }
    if (id < 0) return { ok: false, why: `no token at ${i}` };
    if (check && !maskSet(a, pos).has(id)) {
      // fall back to shorter tokens that the mask allows (a real model picks among allowed ones)
      let found = false;
      for (let l = len - 1; l >= 1; l--) { const c = byPiece.get(b.slice(i, i + l)); if (c !== undefined && maskSet(a, pos).has(c)) { id = c; len = l; found = true; break; } }
      if (!found) return { ok: false, why: `mask rejects every token at byte ${i}: ${JSON.stringify(b.slice(i, i + 20))}` };
    }
    pos = advanceWidgetGeneration(a, pos, pieces[id]); if (pos.state < 0) return { ok: false, why: `automaton rejects at ${i} ${JSON.stringify(b.slice(Math.max(0, i - 10), i + 10))}` };
    i += len; steps++;
  }
  return { ok: !!a.accepting[pos.state] && !a.freeText[pos.state], why: 'not accepting at end', steps, pos };
}
const schemas: Record<string, any> = {}; const autos: Record<string, any> = {};
for (const n of ['receipt', 'contact', 'event']) {
  schemas[n] = JSON.parse(fs.readFileSync(`${R}/structured-output/schemas/${n}.schema.json`, 'utf8'));
  t0 = Date.now(); autos[n] = compileJsonSchema(schemas[n]);
  console.log(n, 'dfa states', autos[n].freeText.length, 'classes', autos[n].stride, 'compile ms', Date.now() - t0, 'start mask', maskSet(autos[n], start(autos[n])).n);
}
const order = (schema: any, v: any): any => schema.type === 'object' ? Object.fromEntries(Object.keys(schema.properties).map((k) => [k, order(schema.properties[k], v[k])])) : schema.type === 'array' ? v.map((x: any) => order(schema.items, x)) : v;
let ok = 0, n = 0, steps = 0; t0 = Date.now();
for (const line of fs.readFileSync(`${R}/structured-output/items.jsonl`, 'utf8').trim().split('\n')) {
  const it = JSON.parse(line); const a = autos[it.schema]; const g = order(schemas[it.schema], it.gold);
  for (const text of [JSON.stringify(g), JSON.stringify(g, null, 2), '\n' + JSON.stringify(g, null, 1).replace(/": /g, '" : ')]) {
    n++; const r = walk(a, text); if (r.ok) { ok++; steps += r.steps!; } else console.log('FAIL', it.id, r.why);
  }
}
console.log(`gold accepted ${ok}/${n}, ${steps} steps, ${Date.now() - t0} ms`);
// negative cases: must be rejected by the automaton (no mask check)
const c = autos.contact; const good = order(schemas.contact, { name: 'A', nickname: '', organization: '', job_title: '', email: '', phone: '', city: '', country: '' });
const bad = [
  JSON.stringify(good).replace('"nickname"', '"nick"'), JSON.stringify({ ...good, extra: 1 }), JSON.stringify(good).slice(0, -1), JSON.stringify(good) + '}', '```json\n' + JSON.stringify(good),
  JSON.stringify(good).replace('"A"', '"A\nB"'), JSON.stringify(good).replace('"A"', '"A\\q"'), JSON.stringify(good).replace('"A"', 'null'),
];
for (const b of bad) console.log('reject', !walk(c, b, false).ok, JSON.stringify(b.slice(0, 40)));
const r = autos.receipt; const rg = (o: any) => JSON.stringify(order(schemas.receipt, { merchant: 'M', date: 'd', time: '', currency: 'USD', items: [{ name: 'x', quantity: 1, price: 2.5 }], total: 2.5, payment_method: 'cash', ...o }));
for (const [label, text, want] of [['neg number', rg({ total: -3.25 }), true], ['zero', rg({ total: 0 }), true], ['leading zero', rg({}).replace('"total":2.5', '"total":02.5'), false], ['bad enum', rg({ currency: 'XXX' }), false], ['float quantity', rg({}).replace('"quantity":1', '"quantity":1.5'), false], ['space in number', rg({}).replace('"total":2.5', '"total":2 .5'), false], ['minus space', rg({}).replace('"total":2.5', '"total":- 2.5'), false], ['exp', rg({}).replace('"total":2.5', '"total":2e5'), false], ['empty items', rg({ items: [] }), true], ['unicode', rg({ merchant: 'Café Zażółć 東京 🍕 "q" \\ /' }), true], ['trailing comma', rg({}).replace('}]', '},]'), false]] as any)
  console.log(label, walk(r, text, want).ok === want ? 'OK' : 'WRONG', want);

if (ok !== n) process.exit(1);
