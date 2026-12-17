# structured-output (C2)

100 hand-written extraction cases for the `structured` family (plan section 3.2): 33 receipts, 33 contacts,
34 events. Own data, CC BY 4.0, attribution "Software Mansion, 2026". Every person, company, address, phone
number and email is fictional (emails use `.example` domains; UK numbers come from the Ofcom drama ranges, US
numbers use 555; other numbers are invented).

| File | Content |
|---|---|
| `schemas/{receipt,contact,event}.schema.json` | the three fixed JSON Schemas (one per type) |
| `items.jsonl` | one case per line, canonical JSON (`sort_keys`, compact, UTF-8) |
| `manifest.json` | counts, licence, sha256 of every record and schema, prompt template |
| `validate.py` | dataset check; `--write-manifest` rewrites the manifest (on purpose only) |

```sh
cd bench/data/structured-output
python3 -m venv .venv && .venv/bin/python -I -m pip install -r requirements.txt   # jsonschema
.venv/bin/python -I validate.py
```

## Record

```json
{"gold": {...}, "id": "so-receipt-001", "schema": "receipt", "text": "BLUE HERON CAFE\n...", "trap": "", "type": "receipt"}
```

- `schema`: schema id = file `schemas/<id>.schema.json` (always equal to `type`).
- `gold`: the single correct instance; validates against the schema (2020-12 and draft-04).
- `trap`: "" or a short note on the deliberate trap (distractor dates, totals that must be read not summed, fax vs
  phone, a second person in the text, ...). 20 of 100 items. Use it for breakdowns only, never in the prompt.

## Schema subset (why the schemas look like this)

The schemas use only `type` (one string), `description`, `properties`, `required`, `additionalProperties: false`,
`items`, and string `enum`. Every property of every object is `required`; nothing is nullable. A missing text value
is `""`, a missing list is `[]`; there are no optional numbers. Reasons per tool are in `bench/docs/data/C2-log.md`.
Do not add keywords without re-checking every structured adapter.

## How the harness should run a case

- Prompt (`PlanInput.text`): `manifest.json` `prompt_template` with `{type}` and `{text}` filled in:
  `Extract the {type} from the text below as JSON.\n\nText:\n{text}`. The adapters that append the schema to the
  prompt (RNE, llama.rn, `@react-native-ai/llama`, litert-lm, expo-ai-kit) keep doing so; the others get it only as
  the constrained-decoding schema.
- Schema (`payload.schema`): the parsed content of `schemas/<schema>.schema.json`, unchanged.
- `payload.maxNewTokens`: 512 (largest compact gold is 295 bytes; pretty-printed output and small tokenizers need
  headroom; a truncated answer must not be mistaken for a model error).
- Record per run whether the tool used constrained decoding or prompting + repair (the adapters already put this
  in `params.method`).

## Scoring contract (for `bench/tools/scoring`)

Input per run: the adapter output `raw` (string) and `json` (the value the tool's own pipeline produced, may be
null), plus the case's `gold` and schema. Three metrics per item, then aggregates.

### 1. Valid JSON (strict)

`text = raw` with every `<think>...</think>` block removed, then stripped of leading/trailing whitespace.
`valid_json = True` iff `json.loads(text)` (Python, strict: no comments, no trailing commas, no fences, no prose)
succeeds **and** returns a `dict`. Code fences or prose around the object make it invalid here.

The value scored in steps 2 and 3 (`pred`):
1. the strict parse result if `valid_json`;
2. otherwise the adapter's `json` if it is a `dict` (the tool's own extraction / repair); count these as
   `recovered` and report the count next to the rates;
3. otherwise none: schema-valid = false, F1 = 0.

### 2. Schema valid

`schema_valid = True` iff `pred` exists and `jsonschema.Draft202012Validator(schema).is_valid(pred)`. No coercion.

### 3. Field-level F1

Computed on `pred` whether or not it is schema-valid. Both `gold` and `pred` are flattened to a multiset of
`(path, value)` pairs:

- Object: for each key `k` (case-sensitive, not normalised), recurse with path `k` (root) or `parent.k`.
  Keys not in the schema still produce pairs (they lower precision).
- Array of objects (only `receipt.items`): normalise each element, sort the elements by the key
  `(name, price, quantity)` of the normalised values (missing parts sort as `""` / `0`), then recurse with path
  `items[0]`, `items[1]`, ... in that sorted order.
- Array of scalars (only `event.attendees`): every element becomes a pair with path `attendees[]` (order ignored,
  duplicates count).
- Scalar: one pair `(path, normalised value)`.
- Empty values produce **no** pair: `null`, a missing key, a string that is `""` after normalisation, `[]`, `{}`.
  So null, missing and `""` are the same. `false` and `0` are values and do produce pairs.

Normalisation of a string value (in this order): Unicode NFKC; strip; casefold; collapse every whitespace run to
one space; strip one pair of surrounding quotes (`"`, `'`, `“ ”`, `‘ ’`); strip one trailing `.`; remove a leading
`the `; strip again. Field-specific:
- `phone`: keep only digits and a leading `+` (`(555) 014-2290` -> `5550142290`, `+46 70 123 45 67` -> `+46701234567`).
- `email`: strip + casefold only.
- Dates and times (`date`, `time`, `start_time`, `end_time`) are compared as normalised strings, no date parsing:
  `7:02` does not match `07:02` and `2027-3-3` does not match `2027-03-03` (the format is part of the task).

Pair matching: a predicted pair matches a gold pair with the same path when
- both are strings: equal after normalisation;
- both are numbers (JSON numbers, `bool` excluded): `abs(p - g) <= 0.005` (so `6.7` = `6.70`, `1430` = `1430.0`);
- both are booleans: equal;
- different JSON types (e.g. `"12.50"` vs `12.5`, `"true"` vs `true`): no match.
Each gold pair is matched at most once (for `attendees[]` this is multiset intersection).

`TP` = matched pairs, `P` = predicted pairs, `G` = gold pairs.
`precision = TP/P`, `recall = TP/G`, `F1 = 2·TP/(P+G)`. If `P = G = 0`, F1 = 1 (does not occur: every gold has
pairs). Without `pred`, F1 = 0.

### Aggregates

Per tool x model x device (and per `type`, and trap vs non-trap):
- valid-JSON rate = mean of `valid_json`; recovered count;
- schema-valid rate = mean of `schema_valid`; "reliable" if >= 0.90 (plan 3.2);
- field F1 = macro mean of per-item F1 over all 100 items (micro F1 = summed TP / P / G, as a secondary number);
- per-field accuracy (share of items whose gold pair at that top-level key is matched) to show which fields fail.

### Worked example (so-contact-012)

gold `{"name":"Jamie","email":"jamie.ross@mailbox.example","phone":"555-0123", other fields ""}`
-> G = {(name, jamie), (email, jamie.ross@mailbox.example), (phone, 5550123)}.
pred `{"name":"Jamie Ross","email":"jamie.ross@mailbox.example","phone":"555 0123","city":"", ...}`
-> P = {(name, jamie ross), (email, ...), (phone, 5550123)}; TP = 2, F1 = 4/6 = 0.667.
