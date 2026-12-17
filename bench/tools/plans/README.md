# tools/plans (D0): measure-plan generator

`genplan.py` turns the frozen dataset manifests (`bench/data/datasets/manifests/`) and the downloaded data (`raw/`)
into run plans for `mode: measure`. Each input carries what the adapter needs (`text`, `uri`, `payload`), and its id
follows the C5 contract (`input.id = "<datasetKey>:<itemId>"`, `input.dataset = "<datasetKey>"`, item id exactly as in
the manifest; `tools/scoring/README.md`). The script is pure: it never touches a device. The driver runs its plans
unchanged. Python 3 stdlib only; audio decoding runs as a subprocess in the datasets venv (below).

```sh
python3 -I bench/tools/plans/genplan.py <task> --steps adapter=<id>,model=<id>[,backend=<b>] ... [options]
python3 -I bench/tools/plans/genplan.py --spec spec.json [options]
python3 -I bench/tools/plans/genplan.py --preset d1-pilot --platform ios|android [options]
```

The script prints the paths of the plans it wrote. They go to `--out` (default `/tmp/genplan-plans`), one file per
plan, `<planId>.json`, and are validated with `packages/schema/validate.js runplan`. Node comes from `devices.json`
`metro.nodeBin` or `PATH`; `--no-validate` skips the check.

## Options

| option | meaning |
|---|---|
| `--steps adapter=..,model=..[,backend=..]` | one value per step; every step gets the same inputs |
| `--spec f.json` | same format as `driver.py plan --spec`: `{task?, prefix?, settings?, steps: [{adapterId, modelId, backend?, loadOpts?, runOpts?}], items?, itemIds?, dataset?, split?, batch?, part?, maxNewTokens?, description?}`. Use it for `loadOpts` / `runOpts`. Command-line values win; `--steps` are added before the spec steps |
| `--items N` / `--item-ids a b ...` | first N items in manifest order (embed: N per part), or explicit ids in the given order. Default: all items |
| `--warmups`, `--repeats`, `--interleave yes\|no`, `--measure-memory yes\|no`, `--stop-on-error`, `--cooldown-ms` | `settings`. Defaults follow the protocol (plan section 1): 3 warm-ups, 20 repeats, interleaved, memory on, no stop on error |
| `--prefix` | planId prefix, default `measure-<date>-<task>`. `-HHMMSS` is always appended, like the driver does, so a planId is never reused (B13 p) |
| `--max-new-tokens` | override `payload.maxNewTokens` |
| `--no-system` | leave out `payload.system` (see "Prompt policy") |
| `--dataset`, `--split` | stt: `librispeech` (default) \| `fleurs` \| `librispeech-longform`, split `test-clean` \| `test-other`. ocr: `textocr` (default) \| `doclaynet` |
| `--batch 1\|32`, `--part corpus\|claims\|both` | embed (default 32, both) |
| `--chars-per-token` | engine prompt sizing (default 4.15) |
| `--no-stage` | do not decode audio; fail when a staged WAV is missing |

The plan `description` records the task, dataset key, item selection, input and step counts, and the system prompt
when inputs carry one.

## Tasks

| task | dataset key | input |
|---|---|---|
| `gsm8k` | `gsm8k` | `text` = question + `\n\n` + `GSM8K_INSTRUCTION`; `payload {system, maxNewTokens: 512}` |
| `ifeval` | `ifeval` (item id = IFEval `key`) | `text` = the raw prompt, nothing added; `payload {system, maxNewTokens: 512}` |
| `chat-latency` | `chat-latency` | `text` = prompt; `payload {system, maxNewTokens: 512}` |
| `bfcl` | `bfcl` | `text` = the user turn; `payload.tools` = the item's `function` list as `[{name, description, parameters}]`; `payload.maxNewTokens: 512` |
| `structured` | `structured-output` | `text` = `manifest.json` `prompt_template` filled with `{type}` / `{text}` (structured-output README); `payload {schema: schemas/<schema>.schema.json, maxNewTokens: 512}` |
| `stt` | `librispeech` / `fleurs` / `librispeech-longform` | `uri` = `data/<split dir>/<id>.wav` |
| `stt-live` | `librispeech-longform` (default) | `uri`, same as `stt` |
| `tts` | `ljspeech-text` | `text` = item `text` |
| `embed` | `scifact` | batch 32: `scifact:batch-<corpus\|claims>-<n>`, `payload {texts, ids}` with ids `doc-<id>` / `claim-<id>` as in the manifest. Batch 1: `scifact:<itemId>`, `text` + `payload {texts: [text], ids: [itemId]}` |
| `vlm` | `textvqa` | `text` = question + `\n` + `TEXTVQA_INSTRUCTION`; `uri` = image; `payload.maxNewTokens: 512` |
| `detection` | `coco` | `uri` = image (item id = COCO image id) |
| `faces` | `openimages-faces` | `uri` = image |
| `ocr` | `textocr` / `doclaynet` | `uri` = image (DocLayNet: page PNG staged as `.jpg`) |
| `classification` | `objectnet` | `uri` = PNG staged as `.jpg`, 2 px border cropped (item id `<folder>/<hash>`) |
| `engine` | `engine` (not scored) | `engine:prompt-128`, `engine:prompt-1024`; `payload.maxNewTokens: 256`, no system prompt |

`react-native-litert-lm/vlm` (Gemma 4 E2B) always gets a plan of its own (pre-measurement finding p). When it is
mixed with other steps, the generator writes it to a second plan with the suffix `-litert-vlm`.

## Prompt policy (constants at the top of `genplan.py`)

- `SYSTEM_PROMPT = "You are a helpful assistant. Answer concisely."`: one system prompt for the task-level LLM inputs
  (gsm8k, ifeval, chat-latency), as `payload.system` (plan 3.1, "same system prompt everywhere"). It is not sent with
  bfcl, structured, vlm or engine inputs. The tools, structured and vlm adapters have no system-prompt input, and on
  the engine level "answer concisely" would work against the 256-token generation. **Gap (2026-11-10), closed
  2026-11-16:** the `react-native-executorch/llm`, `react-native-litert-lm/llm` and `runanywhere/llm` adapters ignored
  `payload.system` (RNE answers ~10x longer than llama.rn). They now pass it through the package API (RNE
  `initialMessages` system message + `resetOnTurn`, LiteRT-LM `resetConversation(undefined, systemPrompt)`, RunAnywhere
  `LlmOptions.systemPrompt`) and record `params.systemPrompt` / `systemPromptMode`. Task-level results of these three
  from before that date ran without the system prompt. The `d1-pilot` preset never sends one.
- `GSM8K_INSTRUCTION = 'Solve the problem step by step. End your answer with a final line of the form "#### <number>".'`
  The C5 extractor reads `#### <number>` first (`scoring/tasks/gsm8k.py`).
- `TEXTVQA_INSTRUCTION = "Answer the question using a single word or phrase."` The TextVQA scorer takes `output.text`
  verbatim and expects the prompt to ask for a short answer.
- `maxNewTokens`: 512 on the task level (natural stop; plan 3.1, structured-output README); 256 on the engine level
  and in the D1 pilot. Greedy decoding and thinking off are adapter policies (`apps/rn/src/adapters/shared.ts`) and
  are not set by the plan.
- BFCL tools: the gorilla types become JSON Schema types (`dict` -> `object`, `float` -> `number`, `tuple` -> `array`,
  `any` -> `string`, like upstream's `GORILLA_TO_OPENAPI`), and `properties` / `items` are converted recursively.
  Names stay as they are (`math.factorial` keeps its dot). No adapter renames them today, so none sets
  `toolNameEncoding`. Upstream's extra description notes (for example the Python-syntax hint) are not added.
- SciFact corpus text = `title + " " + " ".join(abstract)`, cut to 600 characters (`SCIFACT_DOC_CHARS`, pre-measurement
  finding e: EmbeddingGemma on LiteRT accepts at most 256 tokens). The cut happens in the plan, not in the adapter, so
  every embedder sees the same text. Claims are not truncated.

### Engine prompts (`--task engine`)

These prompts are built deterministically. The pool is the 30 chat-latency prompts followed by the 100 IFEval prompts,
both in manifest order and with whitespace collapsed. The prompt is a fixed header ("Below is a numbered list of user
requests."), then the numbered pool entries, then a fixed instruction to write a long essay of at least 600 words
about every request. That instruction makes generation reliably run past 256 tokens, the fallback the plan allows where
an API cannot ignore EOS. Whole entries are added while they bring the estimate (`ceil(chars / 4.15)`) closer to the
target. Measured with the Qwen3 `tokenizer.json` (tokenizers 0.23, 2026-11-10), the user text is **127** tokens
(target 128) and **989** tokens (target 1024; the next IFEval entry would overshoot by more). The chat template adds a
few tokens on top. Each result records the real count in `tokens.in`.

## Dataset files on the device

The absolute bench root differs per phone and app, so plans use paths relative to it: `uri` (or `payload.image`) =
`data/<manifest path>`, for example `data/coco/val2017/000000000785.jpg`. The harness (`runner.ts`
`resolveInputPaths`) resolves a relative path against `getBenchRoot()` before `decodeInput`. Relative means: no URI
scheme, no leading `/`, and at least one `/`, so a bare asset name stays as it is. Smoke inputs are never resolved. The
driver pushes the files there:

```sh
python3 -I bench/tools/driver/driver.py seed-data <target> <variant> <plan.json>
```

`seed-data` copies every referenced file from `bench/data/datasets/staged/` (when a staged copy exists) or `raw/` to
`<benchRoot>/data/<same path>`. Files that are already on the device with the same size are skipped. On Android it
refuses when free space is short, like `seed` does.

Images: the app's JS decoder reads baseline JPEG only, so PNG datasets (DocLayNet, ObjectNet) are re-encoded by
`stage_images.py` (Pillow in the datasets venv) to `staged/<same path>.jpg`: quality 95, 4:4:4, no resize, ObjectNet
without its 2 px red border. Plans carry the `.jpg` path and every system receives that file.

Audio: whisper.rn and the other STT adapters read 16 kHz mono PCM16 WAV. `stage_audio.py` (soundfile, run by
`bench/data/datasets/.venv/bin/python -I`) writes staged copies to `bench/data/datasets/staged/` (gitignored):

| dataset | raw | plan `uri` | staged |
|---|---|---|---|
| LibriSpeech | `librispeech/<split>/<id>.flac` | `data/librispeech/<split>/<id>.wav` | PCM16 WAV decoded from the FLAC |
| FLEURS | `fleurs/test/<id>.wav` (32-bit float) | `data/fleurs/test/<id>.wav` | PCM16 copy (float clipped to [-1, 1]) |
| LibriSpeech long-form | `librispeech-longform/<split>/<id>.wav` (already PCM16) | same | none, pushed from raw |

`genplan.py` stages the audio its plan needs (`--no-stage` turns that off), and `seed-data` stages anything still
missing. A source that is not 16 kHz is an error, because nothing here resamples. The shared logic lives in
`datafiles.py` (stdlib).

## D1 pilot

`--preset d1-pilot --platform ios|android` builds the Qwen3 1.7B engine pilot (plan section 5, step 5):

- steps: `react-native-executorch/llm` `qwen3-1.7b-rne-xnnpack-8da4w` (default XNNPACK); `llama.rn/llm`
  `qwen3-1.7b-gguf-q4_0` with `cpu` and the phone's GPU (`metal` on iOS, `opencl` on Android);
  `react-native-litert-lm/llm` `qwen3-1.7b-litertlm-wi4b32-rt018` with `cpu` and `gpu`;
- inputs: `chat-latency:chat-01..03` and `gsm8k:test-0037`, `payload.maxNewTokens` 256, no system prompt (see the gap
  above);
- settings: `{warmups: 3, repeats: 20, interleave: true, measureMemory: true, stopOnError: false}`.

Run it, after checking that all three models are seeded (`driver.py devices <target> --models`):

```sh
python3 -I bench/tools/plans/genplan.py --preset d1-pilot --platform ios --out bench/results/runs/<date>/plans
python3 -I bench/tools/driver/driver.py run iphone-17 main bench/results/runs/<date>/plans/measure-<date>-d1-pilot-ios-<HHMMSS>.json \
    --out bench/results/runs/<date>/iphone-17
python3 -I bench/tools/plans/genplan.py --preset d1-pilot --platform android --out bench/results/runs/<date>/plans
python3 -I bench/tools/driver/driver.py run galaxy-s23 main bench/results/runs/<date>/plans/measure-<date>-d1-pilot-android-<HHMMSS>.json \
    --out bench/results/runs/<date>/galaxy-s23
bench/tools/scoring/.venv/bin/python -I bench/tools/scoring/score.py all --runs bench/results/runs/<date>
bench/tools/report/.venv/bin/python -I bench/tools/report/report.py build --runs bench/results/runs/<date>
```

The `--out` folder is the target's `resultsDir` from `devices.json`. Both pilot plans are measure-only: they need no
`seed-data`.

## Verified (2026-11-10, iOS simulator + Android emulator)

The evidence is in `bench/results/runs/2026-11-10-genplan/`: plans in `plans/`, results per target, and
`scores.json`. Small plans (2 items, 0 warm-ups, 1 repeat) were run for gsm8k (`llama.rn/llm`) and bfcl (`llama.rn`,
`@react-native-ai/llama`, `react-native-litert-lm` tools on the simulator; `react-native-executorch` and `runanywhere`
tools on the emulator). Further plans covered structured (`llama.rn/structured`), stt LibriSpeech test-other and FLEURS
(`whisper.rn/stt`, after `seed-data`), embed SciFact batch 32, both parts (`react-native-litert-lm/embed`), detection
COCO (`onnxruntime-react-native/vision-yolo`, `onnx` app) and vlm TextVQA (`react-native-litert-lm/vlm`, own plan).
`score.py all` scored every task.
