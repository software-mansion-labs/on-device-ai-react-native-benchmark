# 2026-12-03 Loci app, UI-timed (iPhone 17)

Loci 1.3.45 (10387), bundle `com.mwaldman.loci-ai`, App Store build, iPhone 17 (iOS 26.5.2) on cable. Loci is a closed
app with no SDK, so these results do not come from the bench harness: `bench/tools/phone-kit/analysis/loci.py` drives
the app through `argent run` and polls the accessibility tree about every 0.2 s. A file in `raw/` is one answer
(`schema: loci-ui-timing/2`): touch time of the send tap, the interval in which the first answer text appeared, the
interval in which "Stop generating" disappeared, every poll, and the answer text read back by scrolling.
`summarise.py <raw dir> <prefix>` prints the medians.

Not comparable one to one with harness results: time to first text and end are read from the screen (resolution about
+-0.25 s, text drawing included), words/s = words / (end - first text) on answers of 2 s or more, the phone was not
cooled between items, Loci adds its own system prompt, quantization and backend are not documented.

| Files | Settings | n | First text | Words/s |
|---|---|---|---|---|
| `gemma4-e2b-chat-*` | defaults (temperature 0.70, reply limit 1152 tok, heat Balanced) | 30 | 1.04 s | 33.8 (21 answers >= 2 s) |
| `gemma4-e2b-engine-prompt-128-r*` | defaults | 3 | 1.11 s | 30.9 |
| `gemma4-e2b-cap256-temp0-engine-*` | reply limit 256 tok, temperature 0, heat Balanced | 3 | 1.22 s | 31.6 |
| `gemma4-e2b-cap256-temp0-heatperf-*` | same, heat Performance | 3 | 1.23 s | 32.1 |
| `apple-fm-chat-*` | Apple Foundation as the default model | 30 | 1.42 s | 50.7 (15 answers >= 2 s) |

- Chat items are the 30 chat-latency prompts, one new chat each. The engine prompt is `engine:prompt-128` with line
  breaks replaced by spaces (the composer sends on return).
- With the 256-token limit and temperature 0 all six answers are identical (201 words, 1305 characters); if the limit
  cut them at 256 model tokens that is about 40 tokens/s. Loci's own stats line shows "6.8s · 458 tok" for them.
- Loci's speed hub counts 4 characters as a token: by that rule these runs give 50 to 52 "tok/s" (hub: 54).
- First answer after the model download (cold, `superseded-parser-bug/gemma-cold-first.json`): first text after 5.3 s.
- `raw/superseded-parser-bug/`: first pass; times are valid, word counts are not (answers with quotes were dropped).
  Its `apple-fm-during-download-*` files ran while the Gemma download was active.
- `raw/apple-cold-switch/`: Apple Foundation picked per chat while Gemma was the default (model switch every chat,
  first text after about 3 s).
- Settings found in the app: Advanced > Response Length (Concise / Standard / Detailed, custom 256 to 1333 tokens per
  model), Advanced > Heat Management (Performance / Balanced / Cool & Quiet), General > Temperature, Context Length
  (Short / Balanced / Long), Show response stats; Personalization > Custom Instructions. State left on the phone:
  reply limit 256, temperature 0, stats on, heat Performance, web search off, Gemma 4 E2B default.
