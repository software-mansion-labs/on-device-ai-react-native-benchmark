# C5 log: scorers

Date: 2026-11-10. Scope: `bench/tools/scoring/` per work item C5 (`bench/docs/PLAN.md`) ("each scorer has a test on a sample with
gold"). Usage, the result-JSON contract and the exact `scores.json` format are in `bench/tools/scoring/README.md`.

## Result

12 scorers behind one CLI (`score.py <task>` and `score.py all --runs <dir>`), each with tests for (1) gold scored
against itself = perfect, (2) a hand-computed perturbation, (3) malformed / error outputs that do not crash and
count as failures. Plus oracle tests on the real downloaded data (gold turned into predictions scores perfectly on
every dataset), a check that the bootstrap re-accumulation reproduces pycocotools exactly, and a real Whisper
large-v3 + UTMOSv2 run. **32 tests pass** (31 offline in ~15 s; 1 `heavy` test uses the downloaded weights).

Environment: `bench/tools/scoring/.venv`, CPython 3.12.13 (uv-managed, same interpreter as
`bench/tools/export/.venv-litert`). Pins: `requirements.txt` (core, 32 packages, compiled with `uv pip compile`) and
`requirements-tts.txt` (70 packages incl. torch 2.15.0). `.venv` 1.3 GB, `.cache` 4.5 GB (both gitignored). Free disk
before: 68 GB, after: 63 GB.

## Per scorer

Common: join on `input.dataset` + `input.id` (`<datasetKey>:<itemId>`; see README for every key's id form); warm-ups
dropped; repeats of an item averaged (tts / retrieval / detection / faces: first repeat); a result with an error or
an unusable output stays in the denominator with the worst score; gold items with no result are `missing`
(flag `incomplete`, not counted as failures: decision below). Bootstrap: 1000 percentile resamples over items, seed 0
(numpy `default_rng`), corpus-level metrics recomputed per resample.

| Scorer | Reference code + pin | Normalisation / decisions | Output shape expected (smoke examples that confirmed it) |
|---|---|---|---|
| gsm8k | own (no official scorer for chat models) | `<think>` removed; first match of `#### N`, `\boxed{N}`, `answer is N`, else last number; `$`, `,`, trailing `.` dropped; exact `Decimal` equality | `output.text` (all 10 llm adapters; dummy emits a bare string, accepted) |
| ifeval | google-research `instruction_following_eval` @ `e6890f8` (2026-07-22, last commit on that path), vendored with Apache-2.0 LICENSE | one patch: `_get_sentence_tokenizer` uses `nltk.tokenize.PunktTokenizer("english")` (punkt_tab) because nltk 3.10 refuses the upstream pickle; kwargs `null` dropped; `<think>` removed; `langdetect` seeded 0 | `output.text` |
| bfcl | gorilla `ast_checker.py` @ `c15b2a1` (same as the dataset manifest), vendored, Apache-2.0; imports replaced by `_compat.py` (model-config stub, no Java/JS) | `toolCalls` -> `[{name: args}]` exactly like BFCL's FC decoders; `arguments` object or JSON string (`argumentsJson`); dotted names via `toolNameEncoding: "underscore"` -> upstream `underscore_to_dot` | `output.toolCalls[].{name, arguments}` (llama.rn, `@react-native-ai/llama`, RNE, litert-lm, RunAnywhere all identical; litert-lm / RunAnywhere also `argumentsJson` in `history` / `libraryToolCalls`) |
| structured | C2 contract in `bench/data/structured-output/README.md` (implemented exactly; C2's README appeared during this session, the scorer was rewritten to it) | strict `json.loads` of think-stripped `raw` -> validJson; else adapter `json` = `recovered`; jsonschema 4.26.0 Draft 2020-12; flattened multisets, empty = absent, phone / email rules, numbers ±0.005, F1 = 2TP/(P+G), macro + micro, per-field accuracy | `output.{raw, json, parse}` (all 8 structured adapters) |
| stt | OpenAI Whisper `EnglishTextNormalizer`, tag v20250625 (`31243ba`), vendored with MIT LICENSE (`basic.py`, `english.py`, `english.json` byte-identical) + jiwer 4.0.0 | normaliser on both sides; corpus WER; failure = all deletions. `whisper-normalizer` 1.0.0 from PyPI was rejected: it diverges from upstream (number handling) | `output.text` (all 7 stt and 3 stt-live adapters; `partials` ignored) |
| tts | faster-whisper 1.2.1 + `Systran/faster-whisper-large-v3` @ `edaa852` (float32 on CPU), UTMOSv2 @ `cc2700d` (MIT, pip from git) + checkpoint `sarulab-speech/UTMOSv2` @ `506474f` `fold0_s42` | beam 5, temperature 0, en, no VAD, **timestamps on** (see below); UTMOSv2 seeded per call, 16 kHz input; results cached by audio sha256 + backend id | `output.wavPath` (device path) + `sampleRate`; RunAnywhere writes `.pcm` + `format: "pcm"` |
| retrieval | pytrec-eval-terrier 0.5.11 (`ndcg_cut.10`, `recall.10`) | cosine, exhaustive ranking over docs with vectors, qrels `test.tsv` (339 pairs) default, `--qrels evidence` | needs full vectors: **no adapter stores them yet** (smoke: `dim`, `head` of 8 floats, cosines) |
| textvqa | mmf `m4c_evaluators.py` @ `72f898e` (EvalAIAnswerProcessor + TextVQAAccuracyEvaluator), vendored, BSD | official 10-choose-9 soft score; `<think>` removed; no first-line cut | `output.text` (all 5 vlm adapters) |
| classification | `manifests/objectnet.json` `imagenet_1k_ids` + `raw/objectnet/mappings` (names -> torchvision ids) | top-1 over all 1000 classes, any mapped id counts; top-5 if >= 5 predictions; vendor taxonomies only with `--label-map` | no ImageNet classifier in smoke yet; expo-ai-kit `output.labels[].{label, score}` (Apple / ML Kit taxonomy) |
| detection | pycocotools 2.0.11 | normalised xyxy -> pixel xywh with GT size; label = COCO name / `categoryId` / `classId`; mAP@[.5:.95] all areas, maxDets 100; bootstrap via own re-accumulation (tested equal to pycocotools) | `output.detections[].{label, score, box}` (RNE, ORT, fast-tflite YOLO + RF-DETR identical) |
| faces | pycocotools 2.0.11, one class | Open Images `IsGroupOf` -> `iscrowd`; null / negative score -> 1.0 + `scoreless` note; AP50 primary | `output.faces[].{score, box}` (expo-ai-kit score null, MediaPipe face, MediaPipe facemesh score -1, RNE BlazeFace / facemesh) |
| ocr | jiwer 4.0.0 character alignment | NFKC + casefold + whitespace collapse; primary CER on sorted tokens (order-insensitive, per C1's advice), secondary CER in reading order (geometric line sort for predictions and TextOCR words; DocLayNet `gt/<id>.txt` heuristic order) | `output.lines[].{text, box}` + `output.text` (expo-ai-kit, RNE OCR) |

Shape check on real outputs: all 340 passing smoke results with a family that has a scorer were relabelled to a
dataset item (copies in `/tmp`, not committed) and scored: every llm, structured, tools, stt, stt-live, vlm, detection
and faces output parsed with 0 failures; expo-ai-kit labels fail without a label map (by design). The one real gold
pairing (smoke utterance `1188-133604-0022` is in our LibriSpeech test-clean subset) gives WER 0 % for RNE,
sherpa-onnx, whisper.rn, expo-ai-kit, Apple; 3.4 % RNE live on iOS; 6.9-20.7 % MediaPipe (Whisper tiny /
Moonshine tiny).

## TTS: Whisper large-v3 and UTMOSv2 (no blocker)

Both installed and run for real. No phone TTS audio exists on the Mac (smoke JSONs keep only device paths), so the
end-to-end check used macOS `say` (Samantha) on one short sentence and one passage from `ljspeech-text`, laid out
like a pulled run (`tts-audio/` next to the JSONs): short 7.1 % WER ("Marshalsea" -> "Marshallsea"), passage
2.0 % ("assize" -> "a size"), UTMOSv2 2.65 / 2.60. Findings:
- With `without_timestamps=True` faster-whisper dropped a whole clause (11 deletions, 13 % WER) from the 32 s passage:
  without timestamp tokens it seeks by full 30 s windows. Timestamps are on now; passage WER 2 %.
- UTMOSv2 calls `wget` to fetch its checkpoint (not installed here) and defaults `predict` to `cuda:0`: the scorer
  downloads the checkpoint with `huggingface_hub` at a pinned revision and passes `device="cpu"`.
- UTMOSv2 uses random crops: seeded (random / numpy / torch = 0) on every call; same audio -> same score (tested).
- A first run put 821 MB of UTMOSv2 backbones (wav2vec2-base, timm) into `~/.cache/huggingface`; deleted, and
  `HF_HOME` / `TORCH_HOME` / `UTMOSV2_CHACHE` now point into `.cache/` before any import.
- Speed: model load ~10 s; 2 items incl. load 33 s wall on this Mac (float32 CPU). Expect hours for 120 items x all
  TTS systems; `--whisper-compute-type int8` is the fast option (not the reference); per-audio cache makes reruns free.
- Proper nouns of LJ Speech (Marshalsea, Newgate) cost ~1 word per short sentence on Whisper's side; the plan's
  5 % bar on 14-word sentences allows < 1 error, so many systems may get `tts-usable: false` (flag only).

## Test results

```
$ .venv/bin/python -I -m pytest -v -p no:warnings
collected 32 items
tests/test_common.py::test_split_input_id_conventions PASSED             [  3%]
tests/test_common.py::test_bootstrap_deterministic_and_brackets_mean PASSED [  6%]
tests/test_common.py::test_repeats_warmups_and_systems PASSED            [  9%]
tests/test_common.py::test_cli_all_writes_scores_json PASSED             [ 12%]
tests/test_llm.py::test_gsm8k_extraction PASSED                          [ 15%]
tests/test_llm.py::test_gsm8k_gold_perturbed_malformed PASSED            [ 18%]
tests/test_llm.py::test_engine_quality_flag PASSED                       [ 21%]
tests/test_llm.py::test_ifeval_gold_perturbed_malformed PASSED           [ 25%]
tests/test_real_data_oracle.py::test_oracle_gsm8k_textvqa_bfcl PASSED    [ 28%]
tests/test_real_data_oracle.py::test_oracle_stt PASSED                   [ 31%]
tests/test_real_data_oracle.py::test_oracle_detection_faces PASSED       [ 34%]
tests/test_real_data_oracle.py::test_oracle_ocr_classification PASSED    [ 37%]
tests/test_real_data_oracle.py::test_oracle_retrieval_and_structured PASSED [ 40%]
tests/test_retrieval_vqa.py::test_retrieval_gold_perturbed_malformed PASSED [ 43%]
tests/test_retrieval_vqa.py::test_retrieval_vectors_file PASSED          [ 46%]
tests/test_retrieval_vqa.py::test_textvqa_gold_perturbed_malformed PASSED [ 50%]
tests/test_speech.py::test_whisper_normaliser_is_upstream PASSED         [ 53%]
tests/test_speech.py::test_stt_gold_perturbed_malformed PASSED           [ 56%]
tests/test_speech.py::test_audio_decoding PASSED                         [ 59%]
tests/test_speech.py::test_tts_gold_perturbed_malformed PASSED           [ 62%]
tests/test_speech.py::test_tts_real_backends_on_macos_say PASSED         [ 65%]
tests/test_tools_structured.py::test_bfcl_gold_perturbed_malformed PASSED [ 68%]
tests/test_tools_structured.py::test_bfcl_underscore_name_encoding PASSED [ 71%]
tests/test_tools_structured.py::test_field_f1_by_hand PASSED             [ 75%]
tests/test_tools_structured.py::test_c2_readme_worked_example_and_normalisation PASSED [ 78%]
tests/test_tools_structured.py::test_structured_gold_perturbed_malformed PASSED [ 81%]
tests/test_vision.py::test_classification_gold_perturbed_malformed PASSED [ 84%]
tests/test_vision.py::test_classification_vendor_labels_need_map PASSED  [ 87%]
tests/test_vision.py::test_detection_gold_perturbed_malformed PASSED     [ 90%]
tests/test_vision.py::test_ap_reaccumulation_matches_pycocotools PASSED  [ 93%]
tests/test_vision.py::test_faces_gold_perturbed_malformed PASSED         [ 96%]
tests/test_vision.py::test_ocr_gold_perturbed_malformed PASSED           [100%]
============================= 32 passed in 31.97s ==============================
```

Hand-computed expectations in the tests, e.g.: GSM8K 2/3; IFEval prompt-strict 1/3, instruction-strict 3/5;
BFCL 0.5 (wrong int value); structured F1 0.75 (6 of 8 pairs) and the C2 README worked example 4/6; STT
1 / (10 + 5) corpus WER with `Mr.` / `twenty five` normalised away; TTS passage 1/10; nDCG@10 for ranks 2 and 3 =
(1/log2 3 + 1/2) / (1 + 1/log2 3); TextVQA 0.6 for 2 of 10 annotators; detection mAP (51/101 + 1) / 2 when half the
persons are missed; faces AP50 0.75 with a top-ranked false positive; OCR 1/14 for one wrong character. Oracle
tests: GSM8K / BFCL / ObjectNet / OCR / STT / structured exactly perfect on all items; COCO mAP and face AP50 > 0.99
(=1 up to float); TextVQA > 0.9 (majority answer, by construction of the soft score); SciFact synthetic perfect
vectors nDCG@10 > 0.99 on all 300 claims. Tests need `fetch_assets.py` once (nltk punkt_tab), then run offline.

## Requirements for the measurement runs (C7 / adapters)

1. Every plan input carries `dataset` and `id = "<datasetKey>:<itemId>"` (README lists each key's id form).
2. **embed**: export full vectors for all 5,183 docs and 300 claims (`output.vectors` + `ids`, or a pulled
   `vectorsPath` file). Today's adapters keep 8 floats; retrieval cannot be scored until this exists.
3. **tts**: pull `tts-audio/*.wav|pcm` from the app container into the run directory next to the JSONs (any depth;
   matched by file name, so names must stay unique: they contain adapter id + timestamp today).
4. **structured**: `raw` must be the model's answer text without chat-template tokens. llama.rn and
   `@react-native-ai/llama` capture `<|im_start|>assistant\n{...}` today, so their strict valid-JSON rate is 0 and every
   item counts as `recovered` (from `json`).
5. **tools / BFCL**: one model turn, no tool execution, every call in `toolCalls`; set `toolNameEncoding: "underscore"`
   where the SDK forces `a_b` names.
6. **detection**: score threshold <= 0.001, up to 100 boxes (COCO convention); smoke adapters filter higher, which
   lowers mAP.
7. **classification**: ImageNet classifiers must return the top >= 5 with torchvision index or ImageNet name;
   vendor-label tools need a label map (decision below).
8. **gsm8k**: the shared system prompt should ask for a final line `The answer is <number>` (the extractor also
   reads `####` / `\boxed{}`, else the last number).
9. **vlm / TextVQA**: ask for a short answer (verbose answers score 0 under the official metric).

## Decisions for the user

- Missing items (no result at all) are reported (`n.missing`, flag `incomplete`) but not scored as failures; errors
  and malformed outputs are failures. Alternative: count missing as failures.
- OCR primary = order-insensitive CER (sorted tokens); reading-order CER is secondary.
- Faces primary = AP50 (Open Images convention); AP@[.5:.95] also reported. Apple Vision faces have no score -> AP is a
  single operating point (noted per entry).
- expo-ai-kit classification (Apple / ML Kit labels) needs a hand-written `vendor label -> ObjectNet label` map;
  none exists yet. Also choose its headline: `top1` (top vendor label) or `top1Mapped` (best mapped label).
- Engine-level 3 pp bar groups systems by `model.name` + phone; works for "Qwen3 1.7B" across .pte / .gguf, but needs
  consistent model names in `data/models/manifest.json`.
- Whisper large-v3 runs in float32 (reference quality, slow); int8 available but not the default.

## Summary

- C5: quality scorers in `bench/tools/scoring` (Python 3.12 venv, pinned `requirements.txt` + `requirements-tts.txt`,
  CLI `score.py <task>` and `score.py all --runs <date>` -> `scores.json` with per-item rows, aggregates and bootstrap
  95 % CIs (1000 resamples, seed 0), plan-6 quality bars as flags): GSM8K exact match, IFEval strict (google-research
  code @ e6890f8, vendored, one nltk punkt_tab patch), BFCL AST (gorilla checker @ c15b2a1, vendored), structured
  output per the C2 contract (strict valid JSON, Draft 2020-12 schema-valid, field F1), WER with the OpenAI Whisper
  EnglishTextNormalizer (v20250625, vendored; the `whisper-normalizer` PyPI copy diverges), TTS intelligibility via
  faster-whisper large-v3 + UTMOSv2 (both running on the Mac; timestamps needed past 30 s, UTMOSv2 checkpoint fetched
  without wget), SciFact nDCG@10 / recall@10 (pytrec_eval), TextVQA soft accuracy (mmf evaluator), ObjectNet top-1
  with the ImageNet mapping, COCO mAP and Open Images face AP (pycocotools, bootstrap re-accumulation tested equal),
  OCR CER (order-insensitive + reading order); 32 tests incl. oracle runs on the real datasets; smoke outputs of all
  families parse; open: embed adapters must export full vectors, TTS audio must be pulled, llama.rn /
  `@react-native-ai/llama` `raw` carries the chat-template prefix, vendor-label map for expo-ai-kit classification.

## Adaptation log

- Wall time: ~40 min (11:35-12:15). Turns: ~95 tool calls. Network: GitHub raw / API for the vendored files,
  PyPI, Hugging Face (Whisper large-v3 2.9 GB, UTMOSv2 + backbones 1.6 GB).
- Blockers hit and solved: nltk 3.10 rejects IFEval's pickled Punkt (patched to punkt_tab); `whisper-normalizer`
  not identical to upstream (vendored upstream instead); UTMOSv2 needs `wget` and defaults to CUDA (own checkpoint
  download, `device="cpu"`); faster-whisper skipped a clause past 30 s without timestamps (enabled); UTMOSv2 wrote
  to `~/.cache/huggingface` (removed, redirected); `python -I` drops the script dir from `sys.path` (score.py inserts
  its own dir). No unresolved blocker; retrieval and real TTS scoring wait for adapter / driver output (above).
- Parallel work: C2's README arrived mid-session and the structured scorer was rewritten to its contract; C3's
  `librispeech-longform` (`transcripts.tsv` with `transcript`, `split`) is read as is, oracle WER 0 on its 10 items.
