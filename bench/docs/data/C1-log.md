# C1 log: dataset manifests

Date: 2026-11-05. Scope: `bench/data/datasets/` (manifests, scripts, README) per work item C1 (`bench/docs/PLAN.md`).

## Result

All 14 datasets are **done**: manifest written, subset downloaded into `raw/`, and `verify.py all` passes. A second
full run (`download.py all` without `--rebuild`) re-derived every selection from the pinned sources and matched all
manifests (ids + sha256), so the selections are reproducible.

| Key | Items | Bytes in raw/ | Population (after filters) | Source pin |
|---|---|---|---|---|
| gsm8k | 100 | 0.5 MB | 1,319 | HF `openai/gsm8k@740312a` |
| ifeval | 100 | 0.2 MB | 541 | HF `google/IFEval@966cd89` |
| bfcl | 100 (50 simple + 50 multiple) | 0.8 MB | 600 | gorilla `c15b2a1` |
| chat-latency | 30 | <0.1 MB | own | `scripts/sources/chat_latency.py` |
| librispeech | 400 (200 + 200), 46 min audio | 50 MB | 5,559 | HF `openslr/librispeech_asr@71cacbf` |
| fleurs | 200, 34 min audio | 124 MB | 647 recordings / 350 sentences | HF `google/fleurs@70bb2e8` |
| ljspeech-text | 120 (100 short + 20 passages) | 3 MB | 2,182 short + 2,348 passage candidates | LJSpeech-1.1 tar.bz2 |
| scifact | 5,483 (5,183 docs + 300 claims) | 27 MB | full | S3 `release/latest/data.tar.gz` (sha in manifest) |
| textvqa | 200 questions, 197 images | 64 MB | 5,000 | TextVQA 0.5.1 val + official image zip |
| objectnet | 1,000 (113 classes, 8-9 each) | 3.6 GB | 18,574 | objectnet-1.0.zip |
| coco | 500 | 83 MB | 1,265 | COCO 2017 |
| openimages-faces | 300 | 75 MB | 2,954 | Open Images V5/V7 validation |
| textocr | 150 | 42 MB | 2,848 | TextOCR 0.1 val |
| doclaynet | 150 (25 per category) | 65 MB | 4,999 test pages | DocLayNet 1.0 |

Total `raw/` = 4.1 GB (under the 6 GB budget). Network transfer beyond what is kept: LibriSpeech parquet
350 MB + 333 MB and FLEURS `test.tar.gz` 290 MB (temp dir, deleted after extraction), TextOCR val json 40 MB
(deleted), COCO instances member (~25 MB compressed, read from the zip by Range), zip central directories
(DocLayNet ~14 + 26 MB, ObjectNet 7 MB, TextVQA 3 MB), DocLayNet candidate JSONs. The LJ Speech tarball stopped
after its first members.

Nothing is blocked. Nothing needed credentials.

## How each source is fetched

- HF files pinned by commit sha in the URL. TextVQA/TextOCR images, DocLayNet, COCO annotations and ObjectNet are
  read from the official zips with HTTP Range requests (`common.HttpRangeFile` + `zipfile`), one request per member,
  so a 197 GB (ObjectNet) or 30 GB (DocLayNet) archive is never downloaded.
- Archive member names go through `safe_member_name`; nothing is extracted with `extractall`; Python always runs
  with `-I`; scripts live outside `raw/`.

## Deviations from the plan / decisions to record

1. **ObjectNet is not manual.** The 197 GB zip at objectnet.dev supports Range and its password is published on the
   download page (to make users read the licence). 1,000 images fetched automatically. The script requires
   `OBJECTNET_ACCEPT_LICENSE=1`. Terms to respect: no training, keep the red border on published images. The 113-class
   mapping is in the manifest as torchvision ImageNet-1k indices (the ObjectNet file `imagenet_to_label_2012_v2` is in
   2012-id order, not PyTorch order; converted with `pytorch_to_imagenet_2012_id.json`). Two-to-many mappings exist
   (e.g. Alarm clock -> analog clock 409 / digital clock 530): a prediction counts if it is any mapped id.
   ObjectNet PNGs are ~3.8 MB each: 3.6 GB of the 4.1 GB.
2. **BFCL** is pinned to commit `c15b2a1` (last before the V4 release renamed the files to `BFCL_v4_*`). Split
   50 simple / 50 multiple (not proportional 67/33), so function selection gets equal weight.
3. **GSM8K** has no native ids: `test-<row index>` in the pinned parquet.
4. **SciFact qrels**: the BEIR SciFact test split is built from `cited_doc_ids` (339 pairs over 300 claims; our
   conversion reproduces 339). The script writes that as `qrels/test.tsv` (default, comparable with published
   numbers) and a stricter `qrels/evidence.tsv` (209 pairs, only claims with rationale evidence). The plan's phrase
   "300 claims with evidence" is inexact: only 188 of the 300 dev claims have evidence.
5. **LibriSpeech** comes from the HF parquet (it contains the original LibriSpeech FLAC bytes, same ids), not the
   openslr tarballs. Same data, pinned by commit.
6. **FLEURS**: test.tsv has several speakers per sentence; we keep one recording per sentence (200 different
   sentences). The WAVs are 32-bit float 16 kHz mono; apps may need conversion to int16.
7. **LJ Speech passages** do not exist as single clips (clips are at most ~30 words). A passage = consecutive clips of
   one chapter starting at a sentence start and ending at the first sentence end with 60-100 words. Short sentences
   are restricted to clips where raw text == normalized text (no numbers or abbreviations), 8-20 words. TTS input is
   `normalized_text`.
8. **COCO licences**: kept ids 4 (CC BY 2.0), 5 (CC BY-SA 2.0), 7 (no known copyright restrictions), 8 (US Government
   Work, 0 images in val2017). Dropped 1-3 (NonCommercial) and 6 (CC BY-ND 2.0: commercial use is allowed, but
   published box overlays are derivatives). val2017 counts per id: 1:1431, 2:630, 3:1414, 4:857, 5:417, 6:246, 7:5.
   Population after filter (and >= 1 non-crowd box): 1,265.
9. **Open Images faces**: images from the CVDF S3 mirror (`open-images-dataset/validation/<id>.jpg`); none of the
   300 match the Flickr `OriginalMD5` (the mirror stores re-encoded copies). Boxes are normalised, so they still
   apply. Filter: licence exactly CC BY 2.0, Rotation 0, >= 1 face box that is not IsGroupOf. Validation split only.
10. **TextVQA**: 200 questions sampled directly (3 images carry 2 questions each, 197 images). Images are the TextVQA
    zip copies (sizes match the annotation width/height).
11. **TextOCR**: population limited to val images with >= 3 legible words.
12. **DocLayNet**: test split, precedence 0, docs named `*OCR*` excluded (scanned pages with an OCR text layer),
    English filter (>= 50 words, >= 98% ASCII letters, >= 8% English stop words, <= 2% words longer than 15
    letters, which drops PDFs whose text layer lost spaces, seen in patents). Ground truth = PDF text cells grouped
    into lines in a heuristic reading order; `$_{x}$`/`$^{x}$` markup reduced to `x`. Two-column and table pages
    can still be ordered imperfectly, so C5 should use an order-insensitive CER or the raw cells
    (`JSON/<hash>.json`). Scientific pages contain formulas whose PDF text is noisy.
13. **Text datasets are not stored in the manifests** (only ids + hashes), because the plan says datasets are not
    redistributed. The exception is `chat-latency`, which is our own text.

## Issues hit while building

- DocLayNet first pass took 9.5 min with sequential Range reads; worker threads re-opened the zips each batch (each
  open reads a 14-26 MB central directory). Fixed with a fixed pool of 6 zip handles: 4 min.
- `verify.py` initially assumed an `id` field; IFEval records use `key`. Fixed.
