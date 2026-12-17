# C3 log: long-form LibriSpeech recordings

Date: 2026-11-10. Scope: `bench/data/datasets/` per work item C3 (`bench/docs/PLAN.md`) ("10 long-form recordings of 3-5 min from
LibriSpeech chapters; files + transcripts") and plan section 3.3 (long-form and memory; WER after Whisper English
normalisation; live mode plays the file as a simulated microphone stream).

## Result

**Done.** New dataset key `librispeech-longform`: 10 WAVs (5 test-clean + 5 test-other), 38.7 min of audio,
`transcripts.tsv`, per-utterance `segments/<id>.jsonl`, manifest `manifests/librispeech-longform.json`. Hooked into
`download.py all` / `verify.py all` (key added to `KEYS`; `verify.py` imports it). `raw/librispeech-longform/` = 71 MB.

| Id (speaker-chapter) | Split | Duration (s) | Utterances (of chapter) | Words | Words/s |
|---|---|---|---|---|---|
| 1221-135766 | test-clean | 184.1 | 16 (of 16) | 463 | 2.51 |
| 2961-961 | test-clean | 213.1 | 23 (of 23) | 516 | 2.42 |
| 4970-29093 | test-clean | 222.4 | 24 (of 24) | 600 | 2.70 |
| 61-70970 | test-clean | 223.6 | 41 (of 41) | 639 | 2.86 |
| 7021-85628 | test-clean | 201.7 | 28 (of 28) | 477 | 2.36 |
| 1688-142285 | test-other | 299.6 | 39 (of 96) | 697 | 2.33 |
| 1998-29455 | test-other | 225.5 | 40 (of 40) | 613 | 2.72 |
| 3528-168669 | test-other | 299.6 | 66 (of 131) | 695 | 2.32 |
| 367-130732 | test-other | 258.5 | 34 (of 34) | 762 | 2.95 |
| 8131-117017 | test-other | 191.4 | 33 (of 33) | 431 | 2.25 |

Population: test-clean 87 chapters -> 57 candidates (40 whole chapters fit, 17 truncated to a prefix, 30 too short);
test-other 90 -> 51 (31 whole, 20 truncated, 39 too short). 108 candidates in total (`population_detail` in the manifest).

Files under `raw/librispeech-longform/`:
- `<split>/<speaker>-<chapter>.wav`: RIFF PCM, 16 kHz, 16-bit, mono, 44-byte header (same format as
  `bench/data/smoke/librispeech-1188-133604-0022-16k.wav`).
- `transcripts.tsv`: `id, split, duration_s, utterances, transcript`; transcript = utterance texts joined by single
  spaces, original LibriSpeech upper case (WER reference after Whisper English normalisation).
- `segments/<id>.jsonl`: one `canonical_json` line per utterance: `utt_id`, `start_sample`, `end_sample`, `start_s`,
  `end_s` (exact, 7 decimals), `text`. For live mode: utterance end = `end_s` on the simulated microphone clock.

Manifest items carry `duration_s`, `samples`, `utterances`, `chapter_utterances`, `truncated`, `words`, `utt_ids`,
`text_sha256` (sha256 of the UTF-8 transcript), WAV `path`/`sha256`/`bytes` and `files[]` with the segments file
(`role: segments`, sha256 of file bytes). Transcript text is not stored in the manifest (same no-redistribution rule as C1).

## Decisions

1. **Gap 0.5 s of digital silence** (8,000 int16 zeros) between consecutive utterances, none before the first or after
   the last. LibriSpeech utterances are already trimmed segments of the chapter, so butting them together gives
   unnatural cuts; 0.5 s is a natural sentence pause and gives live mode a clear utterance end. The gap counts toward
   the 180-300 s limits. Stated in the manifest (`audio.gap_s`, `selection.method`).
2. **Prefix rule**: utterances sorted by utterance id; recording = longest prefix with joined length <= 300 s; chapter is
   a candidate if that length >= 180 s. Gaps in utterance numbering would not be filled; none of the 10 chosen
   prefixes has a gap (all run 0000..N contiguous). 2 of the 10 are truncated prefixes (both test-other, 299.6 s).
3. **Selection**: C1 rule `rank(id) = sha256("20261105:" + id)`, id = `speaker-chapter`, 5 per split, listed in id order.
4. **WAV format**: LibriSpeech FLAC is already 16 kHz / 16-bit / mono, so the decode is lossless and no resampling or
   ffmpeg is needed; every utterance is checked to be 16 kHz mono and its decoded sample count must equal the FLAC
   STREAMINFO count. Decoder: `soundfile==0.13.1` (bundles libsndfile 1.2.2), added to `requirements.txt` (pulls
   cffi 2.0.0 + pycparser 2.23, unpinned like numpy in C1).
5. **Source reuse**: `sources/librispeech_longform.py` imports `REV`, `URL`, `SPLITS` from the C1
   `sources/librispeech.py` (same pinned parquet `openslr/librispeech_asr@71cacbf`, same sha256s) instead of
   refactoring it, so the C1 module and its output are untouched (`download.py librispeech` still: 400 items match).
   Parquet downloaded to a temp dir, used, deleted, as in C1.
6. **Hooks**: `download.py` `KEYS` +1 entry; `verify.py` key column widened from 17 to 20 characters (cosmetic);
   README row, attribution line (marked as a modified work under CC BY 4.0), scorer notes.

## Sanity checks

All 10: duration 184-300 s, `wave` reports 16000 Hz / 2 bytes / 1 channel, last segment `end_s` == WAV duration,
first segment `start_s` == 0, `transcripts.tsv` transcript starts with the first segment text and ends with the last,
segment `utt_id`s == manifest `utt_ids`. Words/s 2.25-2.95 (mean ~2.5), plausible for read speech.

## Reproducibility proof

```
$ .venv/bin/python -I scripts/download.py librispeech-longform --rebuild
[librispeech-longform] test-clean: 87 chapters, 57 candidates
[librispeech-longform] test-other: 90 chapters, 51 candidates
[librispeech-longform] manifest written: 10 items          (21 s)
$ .venv/bin/python -I scripts/download.py librispeech-longform
[librispeech-longform] OK: 10 items match manifest         (20 s, parquets re-downloaded, everything re-derived)
$ .venv/bin/python -I scripts/verify.py librispeech-longform
librispeech-longform   10/10   OK
```
Manifest unchanged by the second run (`diff` empty; it is only written with `--rebuild`).
`verify.py all`: all 15 keys OK. `download.py librispeech` (C1): 400 items match.

## Deviations from the plan

- None in substance. The plan says "joining LibriSpeech chapters"; each recording is one chapter (or its prefix), not
  several chapters joined, so speaker and topic stay constant within a recording. 30 of 87 (clean) and 39 of 90 (other) chapters are too
  short alone; joining chapters was not needed to reach 10.
- Durations cluster at 184-258 s for whole chapters and 299.6 s for the two truncated ones; mean 232 s.

## Summary

- C3: long-form STT dataset `librispeech-longform` in `bench/data/datasets/`: 10 recordings (5 test-clean + 5
  test-other, 38.7 min, 184-300 s each) built from the same pinned LibriSpeech parquet as C1 (`openslr/librispeech_asr@71cacbf`);
  one chapter per recording, utterances in id order joined with 0.5 s digital silence, longest prefix <= 300 s, chapters
  under 180 s excluded (108 candidates), seeded hash-rank pick over `speaker-chapter` (seed 20261105). Written as
  16 kHz 16-bit mono PCM WAV (lossless FLAC decode with `soundfile==0.13.1`, new pin in `requirements.txt`), plus
  `transcripts.tsv` (long-form WER reference) and per-utterance `segments/<id>.jsonl` with sample-exact start/end for
  live-mode latency. Manifest `manifests/librispeech-longform.json`; hooked into `download.py` / `verify.py all`;
  re-derived without `--rebuild` and verified 10/10; `docs/data/C3-log.md`.

## Adaptation log

- Wall time ~4 min (11:34-11:38), about 14 tool turns; build itself 21 s per run (2 x ~340 MB parquet download).
- Blockers: none. Only friction was a path bug in my throwaway sanity-check script (outside the repo, in /tmp).
