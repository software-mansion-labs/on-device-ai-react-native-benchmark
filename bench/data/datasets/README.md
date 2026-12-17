# Benchmark datasets (work items C1, C3)

Frozen, reproducible subsets for every dataset in `bench/docs/PLAN.md` section 3. The licence of each dataset is in its manifest and in the table below.
Only manifests and scripts are committed; the data itself goes to `raw/` (gitignored) and is never redistributed.

| Key | Used for (plan §) | Subset | Items | Licence | Raw size | Needs |
|---|---|---|---|---|---|---|
| `gsm8k` | 3.1 LLM | test, seeded sample | 100 | MIT | 0.5 MB | - |
| `ifeval` | 3.1 LLM | all prompts, seeded sample | 100 | Apache-2.0 | 0.2 MB | - |
| `chat-latency` | 3.1 LLM latency | 30 short chat prompts written by us | 30 | own | <0.1 MB | - |
| `bfcl` | 3.2 tool calling | v3 `simple` 400 + `multiple` 200; the first measurements use the 100-case subset `d3_100` (50 + 50) | 600 | Apache-2.0 | 0.8 MB | - |
| `librispeech` | 3.3 STT | test-clean 200 + test-other 200 | 400 | CC BY 4.0 | 50 MB | - |
| `librispeech-longform` | 3.3 STT long-form / live (C3) | 5 test-clean + 5 test-other chapters joined to 3-5 min WAVs | 10 | CC BY 4.0 | 71 MB | - |
| `fleurs` | 3.3 STT | en_us test, one recording per sentence | 200 | CC BY 4.0 | 124 MB | - |
| `ljspeech-text` | 3.4 TTS | 100 short sentences + 20 passages (60-100 words), text only | 120 | public domain (US) | 3 MB | - |
| `scifact` | 3.5 embeddings | full corpus (5,183) + claims_dev (300), original allenai release | 5,483 | corpus ODC-By 1.0, claims CC BY 4.0 | 27 MB | - |
| `textvqa` | 3.6 VLM | val questions (197 unique images) | 200 | ann. CC BY 4.0, images CC BY 2.0 | 64 MB | - |
| `objectnet` | 3.7 classification | 113 ImageNet-overlap classes, 8-9 per class | 1,000 | ObjectNet licence (CC BY 4.0 + no training + keep red border) | 3.6 GB | `OBJECTNET_ACCEPT_LICENSE=1` |
| `coco` | 3.7 detection | val2017, per-image licence ids 4/5/7 only | 500 | ann. CC BY 4.0, images CC BY / BY-SA 2.0 / no known restrictions | 83 MB | - |
| `openimages-faces` | 3.7 face | V7 validation, "Human face" boxes | 300 | ann. CC BY 4.0, images CC BY 2.0 | 75 MB | - |
| `textocr` | 3.7 OCR | val images with >= 3 legible words | 150 | CC BY 4.0 (images CC BY 2.0) | 42 MB | - |
| `doclaynet` | 3.7 OCR | test, English born-digital pages, 25 per category | 150 | CDLA-Permissive-1.0 | 65 MB | - |

Total `raw/` is about 4.2 GB, 3.6 GB of it ObjectNet PNGs.

## Layout

```
manifests/<key>.json      frozen selection: source + revision, licence, attribution, selection rule + seed, items with sha256
scripts/download.py       entry point: fetch one dataset (or all) into raw/<key>/ and check it against the manifest
scripts/verify.py         re-hash raw/<key>/ against the manifest
scripts/scifact_to_beir.py  original SciFact -> BEIR layout (corpus/queries/qrels)
scripts/common.py         helpers: seeded selection, hashing, HTTP Range zip reader
scripts/sources/<key>.py  per-dataset source pinning, selection and extraction
raw/<key>/                downloaded data (gitignored)
staged/<key>/             16 kHz PCM16 WAV copies of LibriSpeech FLAC / FLEURS float WAV for the device (gitignored; tools/plans)
```

## How to download

```sh
cd bench/data/datasets
python3 -m venv .venv && .venv/bin/python -I -m pip install -r requirements.txt   # pyarrow, soundfile (FLAC decode)
.venv/bin/python -I scripts/download.py gsm8k          # one dataset
OBJECTNET_ACCEPT_LICENSE=1 .venv/bin/python -I scripts/download.py all
.venv/bin/python -I scripts/verify.py all
.venv/bin/python -I scripts/scifact_to_beir.py raw/scifact raw/scifact/beir
```

`download.py` re-derives the selection from the pinned sources with the fixed seed and fails (without touching the
manifest) if the ids or hashes differ from the committed manifest. `--rebuild` rewrites the manifest; only do that on
purpose and record it. Always run Python with `-I`; the scripts never execute anything from `raw/`.

How data is fetched without whole archives:
- Hugging Face files are pinned to a commit (`resolve/<sha>/...`). LibriSpeech parquet (350 MB per split) and the
  FLEURS `test.tar.gz` (290 MB) are downloaded to a temp dir, the subset extracted, the archive deleted.
- Big zips (TextVQA images 7 GB, DocLayNet core 30 GB + extra 8 GB, COCO annotations 250 MB, ObjectNet 197 GB) are
  read with HTTP Range requests: only the central directory and the selected members are transferred.
- LJ Speech: the 2.6 GB tar.bz2 is streamed and stopped at `metadata.csv` (an early member); no audio is stored.

## Selection rule (all datasets)

`rank(id) = sha256("20261105:" + id)` (hex); sort the population by rank, take the first n, list items in source
order. This is independent of Python's `random` and reproducible in any language. Per-dataset populations, strata
and filters are written in each manifest's `selection.method`. Ids are the source's own ids where they exist
(GSM8K has none: `test-<row index>` in the pinned parquet).

## Manual steps / gates

- **ObjectNet**: no form any more; the zip password is published on https://objectnet.dev/download.html so users read
  the licence. The script refuses to run until `OBJECTNET_ACCEPT_LICENSE=1` is set. Terms: never train on it, and any
  published ObjectNet image must keep its 1-pixel red border (crop it only for inference).
- Nothing else needs credentials.

## Attribution lines (use in the report)

- GSM8K: Cobbe et al. 2021, "Training Verifiers to Solve Math Word Problems", OpenAI, MIT.
- IFEval: Zhou et al. 2023, "Instruction-Following Evaluation for Large Language Models", Google, Apache-2.0.
- BFCL v3: Berkeley Function Calling Leaderboard, Patil et al., UC Berkeley Gorilla project, Apache-2.0.
- LibriSpeech: Panayotov, Chen, Povey, Khudanpur, ICASSP 2015, openslr.org/12, CC BY 4.0.
- LibriSpeech long-form: same attribution; our recordings concatenate LibriSpeech utterances with 0.5 s silence (modified work, CC BY 4.0).
- FLEURS: Conneau et al. 2022, Google, CC BY 4.0.
- LJ Speech: Keith Ito and Linda Johnson, 2017, public domain.
- SciFact: Wadden et al. 2020, "Fact or Fiction: Verifying Scientific Claims", AI2; corpus ODC-By 1.0, claims CC BY 4.0.
- TextVQA: Singh et al. 2019, "Towards VQA Models That Can Read", annotations CC BY 4.0; images Open Images / Flickr, CC BY 2.0.
- ObjectNet: Barbu et al. 2019, NeurIPS, objectnet.dev, ObjectNet licence.
- COCO: Lin et al. 2014, annotations CC BY 4.0 (COCO Consortium); images Flickr, per-image licence (`items[].license_id`, `flickr_url`).
- Open Images V7: Kuznetsova et al. 2020, Google; annotations CC BY 4.0; images CC BY 2.0, per-image author in the manifest.
- TextOCR: Singh et al. 2021, CC BY 4.0; images Open Images, CC BY 2.0.
- DocLayNet: Pfitzmann et al. 2022, IBM Research, CDLA-Permissive-1.0.

## Notes for scorers (C5)

- `scifact`: `qrels/test.tsv` = BEIR-compatible (all 300 dev claims, relevant = `cited_doc_ids`, 339 pairs; matches the
  BEIR SciFact test split). `qrels/evidence.tsv` = stricter (only claims with rationale evidence, 209 pairs).
- `doclaynet`: `gt/<hash>.txt` uses a heuristic reading order; `JSON/<hash>.json` keeps the raw PDF text cells with
  boxes for order-insensitive CER.
- `objectnet`: `class_mapping` in the manifest maps each of the 113 labels to torchvision ImageNet-1k indices.
- `coco`: `instances_val2017_subset.json` is a valid COCO file for pycocotools; `openimages-faces`:
  `face_boxes_subset.csv` keeps the Open Images columns (normalised coordinates).
- `librispeech` / `fleurs`: transcripts in `transcripts.tsv`; FLEURS WAVs are 32-bit float, 16 kHz mono.
- `librispeech-longform`: `<split>/<speaker>-<chapter>.wav` are 16 kHz 16-bit mono PCM, 180-300 s, utterances joined
  with 0.5 s digital silence; `transcripts.tsv` = reference for long-form WER (utterances joined by spaces, upper
  case); `segments/<id>.jsonl` = per-utterance `utt_id`, `start_sample`/`end_sample`, `start_s`/`end_s`, `text`
  for live-mode latency (end of utterance -> partial result).
