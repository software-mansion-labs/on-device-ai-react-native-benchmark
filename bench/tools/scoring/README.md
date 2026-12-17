# bench/tools/scoring (C5)

Quality scorers for every task of `bench/docs/PLAN.md` sections 3 and 6. They read result JSONs
(`packages/schema/result.schema.json`), join them with gold by item id, score every item, aggregate, bootstrap a
95 % CI and write one JSON report. Quality bars from plan section 6 are reported as flags; nothing is dropped.
Log, decisions and test output: `bench/docs/data/C5-log.md`.

## Setup (Mac only, never on the phone)

```sh
cd bench/tools/scoring
uv venv --python 3.12 .venv                                  # or python3.12 -m venv .venv
VIRTUAL_ENV=$PWD/.venv uv pip install -r requirements.txt    # core scorers + pytest (~60 MB)
.venv/bin/python -I fetch_assets.py                          # nltk punkt_tab for IFEval (15 MB, .cache/)
.venv/bin/python -I -m pytest -q                             # offline; 33 tests
# TTS scorer only (torch, faster-whisper, UTMOSv2; ~1.2 GB venv + 4.5 GB weights in .cache/):
VIRTUAL_ENV=$PWD/.venv uv pip install -r requirements.txt -r requirements-tts.txt
.venv/bin/python -I fetch_assets.py tts                      # Whisper large-v3 (2.9 GB) + UTMOSv2 (1.6 GB incl. backbones)
```

`requirements.txt` / `requirements-tts.txt` are fully pinned (`uv pip compile` from the `.in` files, Python 3.12).
`.venv/` and `.cache/` are gitignored; all model downloads (Hugging Face, torch, UTMOSv2) are redirected into
`.cache/` (`HF_HOME`, `TORCH_HOME`, `UTMOSV2_CHACHE` set in `scoring/common.py`; override the root with
`BENCH_SCORING_CACHE`). Always run Python with `-I`.

## CLI

```sh
.venv/bin/python -I score.py <task> --results <dir|glob|file>... [--out report.json] [options]
.venv/bin/python -I score.py all --runs ../../results/runs/<date> [--tasks stt ocr ...] [--out ...]
```

| task | family | dataset keys (`input.dataset`) | primary metric | reference code |
|---|---|---|---|---|
| `gsm8k` | llm | `gsm8k` | `accuracy` (exact match) | own extraction, see `tasks/gsm8k.py` |
| `ifeval` | llm | `ifeval` | `promptStrict` | google-research `instruction_following_eval` @ e6890f8 (vendored) |
| `bfcl` | tools | `bfcl` | `accuracy` (AST) | gorilla `ast_checker.py` @ c15b2a1 (vendored) |
| `structured` | structured | `structured-output` | `schemaValidRate` | contract in `bench/data/structured-output/README.md` |
| `stt` | stt, stt-live | `librispeech`, `fleurs`, `librispeech-longform` | `wer` (corpus) | OpenAI Whisper `EnglishTextNormalizer` v20250625 (vendored) + jiwer 4.0.0 |
| `tts` | tts | `ljspeech-text` | `intelligibilityWer` | faster-whisper 1.2.1 large-v3 @ edaa852 + UTMOSv2 @ cc2700d |
| `retrieval` | embed | `scifact` | `ndcg@10` | pytrec-eval-terrier 0.5.11 |
| `textvqa` | vlm | `textvqa` | `accuracy` (soft VQA) | mmf `m4c_evaluators.py` @ 72f898e (vendored) |
| `classification` | vision | `objectnet` | `top1` | ObjectNet -> torchvision mapping from `manifests/objectnet.json` |
| `detection` | vision | `coco` | `mAP` (@[.5:.95]) | pycocotools 2.0.11 |
| `faces` | vision | `openimages-faces` | `AP50` | pycocotools 2.0.11 (one class) |
| `ocr` | vision | `textocr`, `doclaynet` | `cer` (order-insensitive) | jiwer 4.0.0 |

`all` dispatches each result by `family` + dataset key with the table above (`scoring/tasks/__init__.py`
`DISPATCH`); `chat-latency` and anything else not listed is counted under `unscored` and not scored.

Options: `--dataset-root` (default `bench/data/datasets`), `--structured-root` (default
`bench/data/structured-output`), `--repeats first|all` (override), `--no-items` (drop per-item rows),
`--qrels test|evidence` (SciFact), `--label-map <json>` (classification, vendor taxonomies),
`--whisper-model`, `--whisper-compute-type` (default `float32`), `--no-asr`, `--no-mos`, `--quiet`.
Default output: `<runs>/scores.json` for `all`, `<results dir>/scores-<task>.json` otherwise.

## What a measurement run must store (contract for C7 and the adapters)

1. **Item id.** `input.dataset = "<datasetKey>"` and `input.id = "<datasetKey>:<itemId>"`, with `itemId` exactly as in
   the gold (`manifests/<key>.json` item id; GSM8K `test-0037`, IFEval `1001` (its `key`), BFCL `simple_0`, LibriSpeech
   `1089-134686-0001`, FLEURS `9327483361259434782`, long-form `1221-135766`, LJ Speech `LJ002-0247` /
   `LJ005-0259..LJ005-0264`, SciFact `doc-4983` / `claim-1`, TextVQA question id `34611`, ObjectNet
   `alarm_clock/069d2e7a1a6c47d`, COCO image id `785`, Open Images `006f87bf928f9ba3`, TextOCR `003679d4dc2e6856`,
   DocLayNet page hash, structured `so-receipt-001`). Either field alone is accepted; smoke ids (`smoke-...`) are ignored.
2. **Outputs** per family, as all current adapters already emit (variants tolerated in brackets):
   - llm / vlm / stt / stt-live: `output.text` (or a bare string). `<think>` blocks are removed by the scorer.
   - structured: `output.raw` (the model's text) and `output.json` (the tool's parsed object or null), `output.parse`.
     The raw text must be the model's answer only. llama.rn / `@react-native-ai/llama` put the chat template prefix
     `<|im_start|>assistant` into the text; since the pre-measurement fixes (2026-11-10) the adapters strip it (and
     empty `<think></think>` blocks) and keep the original in `output.rawUnstripped`. Older results still carry it
     (strictly invalid, counted as `recovered` via `json`).
   - tools: `output.toolCalls = [{name, arguments}]` (`arguments` object or JSON string; `argumentsJson`), calls of
     the first model turn only, no tool execution for BFCL; `output.toolNameEncoding = "underscore"` if the adapter
     renamed `a.b` to `a_b`.
   - tts: the WAV must be pulled from the phone (`<Documents|files>/bench/results/tts-audio/`) into
     `<run>/.../tts-audio/` next to the JSONs; `output.wavPath` (device path; resolved by basename) and
     `output.sampleRate`. Accepted: WAV/FLAC, `.pcm` with `format: "pcm"` (float32 or int16 LE mono),
     `output.wavBase64`. Smoke runs store only the device path; no audio is on the Mac yet.
   - embed: full vectors. Smoke outputs keep only `head` (8 floats) and are not scoreable. Store `output.vectors`
     (+ `output.ids` for batches), or `output.vectorsPath` to a pulled `.npy` / raw float32 file (+ `ids`, `dim`) in
     `<run>/.../vectors/`. Every corpus doc (5,183) and claim (300) needs a vector. Since 2026-11-10 every embed
     adapter writes `vectors/<runId>.f32` + `ids` (`payload.ids`, or the input id for one text) + `dim` in measure mode.
   - vision detection: `output.detections = [{label (COCO name) | categoryId | classId, score, box [x1,y1,x2,y2]
     normalised}]`, score threshold <= 0.001 and up to 100 boxes for a fair mAP. The RNE, ORT and fast-tflite detectors
     do this in measure mode since 2026-11-10 (`input.params.confidenceThreshold`, `maxDetections`); smoke runs filter
     at the models' usual thresholds.
   - vision faces: `output.faces = [{score | null, box}]`. vision OCR: `output.lines = [{text, box}]` and/or `output.text`.
   - vision classification: `output.top = [{index (torchvision 0-999) | label (ImageNet name), score}]`, top 5 or more
     (also `predictions`, `classes`, `topk`, `scores` {label: prob}, bare `index`). Vendor taxonomies
     (`output.labels`, expo-ai-kit) need `--label-map`.
3. **Repeats / warm-ups.** `repeat.warmup = true` results are ignored. Repeats of one item: scalar tasks average
   the item score over repeats (`n.itemsVaryingAcrossRepeats` counts disagreement); tts, retrieval, detection and
   faces use the first repeat only.
4. **Errors.** A result with `error` and no usable output is a failed item: it stays in the denominator with the
   worst score (0 accuracy, all words / characters deleted, no detections, F1 0).

## Report format (`scores.json`, schema `bench-scores/1.0.0`)

```jsonc
{
  "schema": "bench-scores/1.0.0", "scorerVersion": "1.0.0", "generatedAt": "2026-11-20T10:00:00+00:00",
  "command": ["score.py", "all", "--runs", "..."], "resultsRoots": ["..."], "datasetRoot": "...",
  "bootstrap": {"resamples": 1000, "seed": 0, "method": "percentile", "ci": 0.95, "unit": "item"},
  "references": {"ifeval": "google-research/...@e6890f8 ...", "...": "..."},
  "loadStats": {"files": 0, "notResult": 0, "unreadable": 0, "warmupSkipped": 0},
  "skipped": {"<task>": {"wrongFamily": 0, "noDataset": 0, "otherDataset": 0, "unknownItem": 0}},
  "unscored": {"no-dataset-in-input-id": 0, "not-scored:llm/chat-latency": 0},     // `all` only
  "entries": [ Entry, ... ]
}
```

One **Entry** per task x dataset x subset x system. System key (`scoring/common.py` `SYSTEM_FIELDS` ...
`system_label`; `bench/tools/report/benchreport/load.py` holds a verbatim copy, a report test checks it): fields
copied from the result JSON, except
`backend` = the requested backend (`backend.requested`, else the `<modelId>.<backend>` segment of `runId`), else
`backend.kind`; an errored result (`backend.kind: "unknown"`, no `requested`) of a default-backend step takes the
kind the step's other results (warm-ups included, same adapter x variant x model x phone) report, e.g. `xnnpack` for
RNE. `backendRequested` = the requested backend or null (adapter default). So failures count against their real
system instead of forming an `unknown` one. `backendKind` = the engine actually reported (e.g. `metal` for a litert-lm
`gpu` request); informational, not part of the 13-field key. Labels print `<backend> (<backendKind>)` when they
differ (`gpu (metal)`).

```jsonc
{
  "task": "stt", "dataset": "librispeech", "subset": "test-clean",
  "system": {                      // the grouping key (13 fields, SYSTEM_FIELDS) + backendKind; see below
    "adapterId": "whisper.rn/stt", "tool": "whisper.rn", "toolVersion": "0.5.5", "variant": "main", "family": "stt",
    "modelId": "whisper-base.en-ggml", "modelName": "Whisper base.en", "quant": "q5_1",
    "backend": "metal", "backendRequested": null, "backendKind": "metal", "platform": "ios",
    "phoneModel": "iPhone 17", "isSimulator": false
  },
  "systemLabel": "whisper.rn/stt | whisper-base.en-ggml | metal | iPhone 17",
  "planIds": ["..."],
  "n": {"gold": 200, "scored": 200, "failed": 0, "missing": 0, "coverage": 1.0, "repeatsMax": 1,
        "itemsVaryingAcrossRepeats": 0},
  "primaryMetric": "wer",
  "metrics": {"wer": {"value": 0.052, "ci95": [0.043, 0.062], "higherIsBetter": false, "primary": true,
                      "unit": "fraction"}, "...": {}},
  "flags": [{"id": "stt-usable", "rule": "WER <= 10 % on LibriSpeech test-clean (plan 6)", "threshold": 0.1,
             "value": 0.052, "pass": true}],
  "notes": [],
  "items": [{"id": "1089-134686-0001", "runIds": ["..."], "repeats": 1, "failure": null, "...task-specific": 0}]
}
```

- `metrics.*.value` is a float in the stated `unit` (`fraction` = 0..1; UTMOSv2 `MOS 1-5`), or null when not
  computable; `ci95` is `[lo, hi]` or null. `higherIsBetter: null` = diagnostic. Extra undeclared diagnostics may
  appear (e.g. structured `fieldAccuracy.<field>`, `recoveredCount`).
- `n.gold` is the subset size; `missing > 0` adds the flag `incomplete`. `failed` = scored items whose result had
  an error or unusable output.
- `flags[].id` values: `incomplete`, `engine-quality` (gsm8k / ifeval: within 3 pp of the best system with the same
  `modelName` on the same phone; `value` = gap, `best`, `comparedSystems`), `stt-usable` (librispeech/test-clean,
  WER <= 0.10), `tts-usable` (ljspeech-text/short, WER <= 0.05), `structured-reliable` (structured-output/all,
  schema-valid >= 0.90), `corpus-incomplete` (retrieval). `pass: false` marks a result, never removes it.
- Subsets: gsm8k / ifeval / textvqa / classification / detection / faces / retrieval `all`; bfcl `all`, `simple`,
  `multiple`; structured `all`, `receipt`, `contact`, `event`, `trap`, `non-trap`; stt `test-clean`, `test-other`
  (librispeech), `test` (fleurs), `all` + split (longform); tts `all`, `short`, `passage`; ocr `scene` (textocr),
  `document` (doclaynet).

Metrics per task: gsm8k `accuracy`; ifeval `promptStrict`, `instructionStrict`, `promptLoose`, `instructionLoose`;
bfcl `accuracy`; structured `schemaValidRate`, `validJsonRate`, `recoveredRate`, `fieldF1` (macro),
`fieldF1Micro`, `fieldPrecision`, `fieldRecall`, `exactMatchRate`; stt `wer`, `meanUtteranceWer`, `failureRate`;
tts `intelligibilityWer`, `utmosv2`, `meanUtteranceWer`, `failureRate`; retrieval `ndcg@10`, `recall@10`,
`corpusCoverage`; textvqa `accuracy`; classification `top1`, `top5`, `top1Mapped`; detection `mAP`, `AP50`, `AP75`;
faces `AP50`, `mAP`, `AP75`, `scorelessImageRate`; ocr `cer`, `cerOrdered`, `meanPageCer`, `failureRate`.

## Layout

```
score.py              CLI          fetch_assets.py   one-time downloads into .cache/
scoring/common.py     loading, id join, repeats, bootstrap, entry shape
scoring/report.py     report JSON, cross-system engine-quality flag, stdout table
scoring/textnorm.py   Whisper normaliser, word / char edit counts
scoring/coco_ap.py    pycocotools wrapper + bootstrap re-accumulation
scoring/tasks/*.py    one module per task (docstring = exact rules)
scoring/vendor/       ifeval, bfcl, whisper_normalizers, textvqa: upstream files + LICENSE, pin in each header
tests/                pytest; fixtures/ are synthetic; test_real_data_oracle.py runs gold-as-prediction on raw/
```
