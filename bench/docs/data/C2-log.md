# C2 log: structured-output dataset

Date: 2026-11-10. Scope: work item C2 (`bench/docs/PLAN.md`), plan section 3.2. Everything lives in `bench/data/structured-output/`
(committed, 86 KB without `.venv`). Host-only; nothing was run on a device.

## Produced

| File | Content |
|---|---|
| `schemas/receipt.schema.json` | merchant, date, time, currency (enum of 9 ISO codes), items[] {name, quantity (integer), price}, total, payment_method (enum) |
| `schemas/contact.schema.json` | name, nickname, organization, job_title, email, phone, city, country (all strings) |
| `schemas/event.schema.json` | title, date, start_time, end_time, location, online (boolean), attendees[] (strings), category (enum of 8) |
| `items.jsonl` | 100 cases: `so-receipt-001..033`, `so-contact-001..033`, `so-event-001..034`; keys `id, type, schema, text, gold, trap` |
| `manifest.json` | dataset `structured-output`, created 2026-11-10, CC BY 4.0 "Software Mansion, 2026", per-item sha256 of canonical JSON (same convention as `bench/data/datasets`), schema and file hashes, counts, prompt template |
| `validate.py`, `requirements.txt` (`jsonschema==4.23.0`), `.gitignore` (`.venv/`) | dataset check and manifest writer |
| `README.md` | record format, schema rules, how the harness should run a case, **scoring contract for C5** |

Counts: 33 receipts / 33 contacts / 34 events; 20 trap items (receipt 7, contact 6, event 7) flagged in `trap` with
a one-line note (distractor dates, discount / tax / tip so the total must be read, reprint vs sale date, entry/exit
vs payment time, fax vs phone, a second named person, former employer, surname-first name, first name only,
doors-open / check-in / prep-deadline times, duration given but no end time, rescheduled date). Other variation in
the non-trap items: dates in words, US `MM/DD` (day > 12 only), `DD.MM`, `DD/MM`, ISO and `YYYY/MM/DD`; 12 h and
24 h times (`7.30pm`, `half past three`, `12 noon`, seconds); prices with $ € £ ¥, ISO codes before or after,
decimal commas (PLN, SEK); quantities as `x2`, `2 @`, `2 x ... =`, `2 pcs`; missing time / payment / email /
phone; nicknames; international phone formats. Numeric dates are never ambiguous (day > 12 or ISO). No world
knowledge is needed: the currency rule for a bare $ and every other convention is in the schema descriptions.

## Schema subset and the constraint that forced each rule

| Rule | Forced by |
|---|---|
| `additionalProperties: false` on every object | expo-ai (B11 finding 3: closed objects required, `bench/docs/tools/expo-ai.md`); also tightens llama.rn GBNF and LiteRT-LM LLGuidance |
| every property in `required` | expo-local-llm (own field map, every field required, `toLocalSchema`); Apple guided generation makes non-required properties optional (`isOptional` in `@react-native-ai/apple` `AppleLLMImpl.swift`) |
| `type` is one string, no `["string","null"]`, no `null` | `@react-native-ai/apple` `parseDynamicSchema` reads `type` as a String and throws "Unsupported schema type" otherwise; expo-ai: no null, no unions; expo-local-llm `validateSchema`: type must be one of six strings |
| missing value = `""` / `[]`; no optional numbers | consequence of the two rules above (all required + not nullable); the scorer treats `""`, `[]`, null and missing as the same |
| `enum` only on strings | expo-local-llm `validateSchema` ("enum is only valid on type 'string'"); Apple maps enums to `GenerationGuide.anyOf([String])` |
| no `format`, `pattern`, `oneOf`/`anyOf`, `$ref`, `minimum`/`maximum`, `minItems` | expo-ai rejects patterns / refs / unions and unknown keywords (ERR_SCHEMA_UNSUPPORTED); expo-local-llm and the expo-ai adapter's converter drop bounds; no keyword beyond the subset is accepted by all of them |
| no `title`, `$schema`, `$id` | expo-ai rejects unknown keywords; the schema id lives in the item (`schema`) and the manifest instead |
| formats via `description` (YYYY-MM-DD, HH:MM, "$ means USD", "line total", "mobile phone not fax", "\"\" for online-only location") | all tools pass `description` through (Apple / expo-ai / expo-local-llm as generation guides, RNE / llama.rn / litert-lm / rnai-llama / expo-ai-kit in the prompt) |
| `integer` for `quantity` | accepted by Apple, expo-ai, expo-local-llm, GBNF, LLGuidance, both jsonschema validators |

Checks run: `validate.py` (Draft 2020-12 and draft-04 metaschema checks, keyword whitelist, gold validity against
both drafts). Extra one-off check (not committed, `/tmp`): the three schemas pass expo-local-llm's own
`validateSchema` after the adapter's `toLocalSchema` conversion, and all 100 golds pass expo-local-llm
`validateStructuredOutput` and expo-ai's JS `parseResponse` (0 rejects; negative controls rejected). Note: expo-ai's JS
`parseResponse` accepts `type` arrays and objects without `additionalProperties`; its strict keyword checks are on
the session path, so the expo-ai constraints above come from the B11 doc, not from this check. A throwaway
reference scorer following the README contract gave F1 = 1.0 for every gold against itself and 0.667 for the
README worked example.

## validate.py output

```
$ .venv/bin/python -I validate.py
items: 100  receipt: 33  contact: 33  event: 34
trap items: 20 (receipt 7, contact 6, event 7)
unique ids: 100  unique texts: 100
gold JSON bytes: min 125  max 295  mean 200
schema schemas/receipt.schema.json: 1745 bytes sha256 656c2afc1fb37afd
schema schemas/contact.schema.json: 1148 bytes sha256 94b0ef6691809354
schema schemas/event.schema.json: 1935 bytes sha256 45deb00238b028c5
directory size (without .venv): 86498 bytes
WARN so-receipt-002: items sum 10.16 != total 10.97 (expected only for trap/tax/tip receipts)
WARN so-receipt-007: items sum 21.49 != total 19.34 (expected only for trap/tax/tip receipts)
WARN so-receipt-011: items sum 50.5 != total 63.92 (expected only for trap/tax/tip receipts)
WARN so-receipt-023: items sum 23.4 != total 15.68 (expected only for trap/tax/tip receipts)
WARN so-receipt-026: items sum 16.75 != total 18.13 (expected only for trap/tax/tip receipts)
OK
```

The five warnings are expected: receipts with a tax / tip / discount line, where the total must be read, not summed.
All other receipts have item sums equal to the total.

## Manual review

All 100 cases were re-read as a reviewer after generation (text next to gold). Changes:
- before the first build (authoring pass, 2): car-service booking reworded to a plain 08:00-17:00 slot (drop-off /
  pick-up times made end time debatable); "CityPark Garage - Level B" split so the merchant name is unambiguous.
- review pass (5 changes on 5 items + 1 schema description):
  1. so-receipt-015: "CORNER MART 24/7" -> "CORNER MART" / "Open 24/7" (unclear whether "24/7" is part of the name).
  2. so-receipt-020: flagged as trap (warranty end date and serial number are distractors).
  3. so-event-026: "with Jonas and Petra" -> "Guests: Jonas, Petra" (attendees must be explicitly listed).
  4. so-contact-013: phone changed to the Ofcom drama range (+44 161 496 0177) so no real number is used.
  5. `event.location` description: `""` for online-only events (Zoom / Teams / Meet / a website is not a
     location); affected so-event-003, -011, -016, -025 whose gold was already `""`.
- Scoring rule added because of the review: a leading "the " is removed in string normalisation ("the Fjordline
  Gazette" vs "Fjordline Gazette", "the Atrium").
Items considered and kept: so-contact-021 (shared inbox email `info@...` is the only email given, so it is the
contact's), so-event-008 / -018 (arrival = end time, stated in the schema), so-contact-025 (Scotland as the
country, as written), so-contact-012 / -030 (first name only; the surname must not be guessed from the email).

## Open questions (need a decision)

1. **Nested objects on Apple Foundation Models**: `@react-native-ai/apple` names every object schema `""`
   (`title` is the only name source, and `title` is banned by expo-ai). Receipts are the only schema with an
   array of objects; the smoke test only covered a flat object. Verify receipts on the iPhone 17 before the
   measurement run; if it fails, either allow `title` (then strip it in the expo-ai / expo-local-llm converters)
   or flatten `items`.
2. **Flutter tools** in plan 3.2 (flutter_edge_ai, llamadart, nobodywho, Llamatik) have no tool docs yet; the subset
   is derived from the RN tools only. The subset is small enough that GBNF- or prompt-based tools should accept it.
3. **Prompt and token budget**: the README proposes one prompt template and `maxNewTokens` 512 (current adapter
   defaults are 128 / 256, too small for 5-item receipts in pretty-printed JSON). Harness/plan wiring is outside C2.
4. **Strict valid-JSON**: the contract counts fenced / prose-wrapped JSON as invalid JSON and reports the tool's own
   extraction as `recovered`. Confirm this is the intended reading of "valid JSON rate" for prompt+repair tools.
5. Date/time formats are compared strictly (`7:02` != `07:02`). Lenient alternative: parse times; decide in C5 if
   the strict rule hides too much signal.

## Summary

- C2: structured-output dataset in `bench/data/structured-output`: 100 own, fictional, manually reviewed extraction
  cases (33 receipts, 33 contacts, 34 events; 20 deliberate traps such as distractor dates, totals that must be read
  not summed, fax vs phone, a second named person) with three fixed JSON Schemas and one gold JSON per case. The
  schemas use the subset every structured adapter accepts (one `type` string, `properties`, `required` on every
  field, `additionalProperties: false`, `items`, string `enum`, `description`; nothing nullable, missing = `""` /
  `[]`), forced by expo-ai (closed objects, no unions), expo-local-llm (all fields required, string enums) and
  `@react-native-ai/apple` (single type string). `validate.py` (jsonschema 4.23.0 venv) checks golds against draft
  2020-12 and draft-04, ids, counts and duplicates and writes `manifest.json` (CC BY 4.0, Software Mansion 2026,
  sha256 per record); `README.md` holds the scoring contract for C5 (strict JSON parse, schema validation,
  field-level F1 over normalised (path, value) pairs, 0.005 number tolerance, items sorted by name/price/quantity).

## Adaptation log

| Item | Wall time | Turns | Blockers |
|---|---|---|---|
| C2 (2026-11-10, one subagent) | ~0.3 h (11:34-11:50) | ~30 tool calls | none; expo-ai's JS validator turned out lenient, so its constraints are taken from the B11 doc and not re-verified |
