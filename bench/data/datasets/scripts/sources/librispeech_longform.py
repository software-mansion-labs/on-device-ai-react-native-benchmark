"""C3: long-form recordings (3-5 min) built by joining consecutive LibriSpeech utterances of one chapter.

Same pinned HF parquet revision as the C1 `librispeech` dataset (REV/URL/SPLITS imported from it).
Population: every (split, speaker, chapter); utterances in utterance-id order; the recording is the
longest prefix of consecutive utterances (with GAP_S of digital silence between them) that is
<= MAX_S; the chapter is a candidate if that prefix is >= MIN_S.
"""
import io
import os
import wave

import pyarrow.parquet as pq
import soundfile as sf

from common import *
from sources.librispeech import REV, URL, SPLITS

SR = 16000
GAP_S = 0.5
MIN_S, MAX_S = 180, 300
N_PER_SPLIT = 5
GAP = int(GAP_S * SR)


def flac_samples(data):
    """(sample_rate, channels, total_samples) from the FLAC STREAMINFO block."""
    if data[:4] != b"fLaC":
        raise ValueError("not FLAC")
    si = data[8:8 + 34]
    sr = (si[10] << 12) | (si[11] << 4) | (si[12] >> 4)
    ch = ((si[12] >> 1) & 0x07) + 1
    total = ((si[13] & 0x0F) << 32) | (si[14] << 24) | (si[15] << 16) | (si[16] << 8) | si[17]
    return sr, ch, total


def plan_chapter(utts):
    """utts: list of (utt_id, n_samples) in id order -> number of utterances in the prefix and its length."""
    total, k = 0, 0
    for _, n in utts:
        nxt = total + (GAP if k else 0) + n
        if nxt > MAX_S * SR:
            break
        total, k = nxt, k + 1
    return k, total


def wav_bytes(pcm16):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm16)
    return buf.getvalue()


def secs(samples):
    return round(samples / SR, 7)  # 1/16000 s = 0.0000625 s, exact at 7 decimals


def build():
    key = "librispeech-longform"
    out = raw_dir(key)
    items, srcs, pop_detail = [], [], {}
    tsv = [tsv_line("id", "split", "duration_s", "utterances", "transcript")]
    for split, hf in SPLITS.items():
        tmp = tempdir()
        try:
            dest = os.path.join(tmp, "0000.parquet")
            url = URL % (REV, hf)
            log("GET", url)
            sha, nbytes = http_download(url, dest)
            srcs.append({"url": url, "sha256": sha, "bytes": nbytes, "kept": False,
                         "note": "downloaded to a temp dir, chapters extracted and joined, deleted"})
            t = pq.read_table(dest, columns=["id", "speaker_id", "chapter_id", "text", "audio"])
            ids = t.column("id").to_pylist()
            spk = t.column("speaker_id").to_pylist()
            chp = t.column("chapter_id").to_pylist()
            texts = t.column("text").to_pylist()
            audio = t.column("audio")
            row = {u: i for i, u in enumerate(ids)}
            chapters = {}
            for u in sorted(ids):
                i = row[u]
                s, c, _ = u.split("-")
                if (int(s), int(c)) != (spk[i], chp[i]):
                    raise RuntimeError("id/speaker/chapter mismatch at %s" % u)
                sr, ch, n = flac_samples(audio[i].as_py()["bytes"])
                if sr != SR or ch != 1:
                    raise RuntimeError("%s: %d Hz, %d ch" % (u, sr, ch))
                chapters.setdefault("%s-%s" % (s, c), []).append((u, n))
            plans = {cid: plan_chapter(u) for cid, u in chapters.items()}
            cands = sorted(cid for cid, (k, tot) in plans.items() if tot >= MIN_S * SR)
            full = [cid for cid in cands if plans[cid][0] == len(chapters[cid])]
            pop_detail[split] = {"chapters": len(chapters), "candidates": len(cands),
                                 "candidates_untruncated": len(full),
                                 "too_short": len(chapters) - len(cands)}
            log("[%s] %s: %d chapters, %d candidates" % (key, split, len(chapters), len(cands)))
            for cid in select(cands, N_PER_SPLIT):
                k, total = plans[cid]
                utts = chapters[cid][:k]
                pcm, segs, pos = [], [], 0
                for j, (u, n) in enumerate(utts):
                    i = row[u]
                    data, sr = sf.read(io.BytesIO(audio[i].as_py()["bytes"]), dtype="int16", always_2d=False)
                    if sr != SR or data.ndim != 1 or len(data) != n:
                        raise RuntimeError("%s: decode mismatch (%d Hz, shape %s, want %d)" % (u, sr, data.shape, n))
                    if j:
                        pcm.append(b"\x00\x00" * GAP)
                        pos += GAP
                    pcm.append(data.astype("<i2").tobytes())
                    segs.append({"utt_id": u, "start_sample": pos, "end_sample": pos + n,
                                 "start_s": secs(pos), "end_s": secs(pos + n), "text": texts[i]})
                    pos += n
                if pos != total:
                    raise RuntimeError("%s: length %d != planned %d" % (cid, pos, total))
                wav = wav_bytes(b"".join(pcm))
                rec = write_bytes(os.path.join(out, split, "%s.wav" % cid), wav)
                seg = write_jsonl(os.path.join(out, "segments", "%s.jsonl" % cid), segs)
                seg["role"] = "segments"
                transcript = " ".join(s["text"] for s in segs)
                s_id, c_id = cid.split("-")
                items.append(dict(
                    id=cid, split=split, speaker_id=int(s_id), chapter_id=int(c_id),
                    duration_s=secs(total), samples=total, utterances=k,
                    chapter_utterances=len(chapters[cid]), truncated=k < len(chapters[cid]),
                    words=len(transcript.split()), utt_ids=[u for u, _ in utts],
                    text_sha256=sha256_text(transcript), **rec, files=[seg]))
                tsv.append(tsv_line(cid, split, secs(total), k, transcript))
            del t, audio
        finally:
            rmtree(tmp)
    tr = write_text(os.path.join(out, "transcripts.tsv"), "".join(tsv))
    pop = sum(d["candidates"] for d in pop_detail.values())
    return base_manifest(
        key, "LibriSpeech long-form (3-5 min joined chapters), test-clean + test-other",
        {"hf_repo": "openslr/librispeech_asr", "revision": REV,
         "files": ["all/test.clean/0000.parquet", "all/test.other/0000.parquet"],
         "original": "https://www.openslr.org/12",
         "note": "same pinned parquet as the librispeech manifest; original LibriSpeech FLAC (16 kHz, 16-bit, mono) "
                 "decoded losslessly with soundfile/libsndfile and concatenated"},
        {"spdx": "CC-BY-4.0", "url": "https://www.openslr.org/12"},
        "LibriSpeech ASR corpus, Panayotov, Chen, Povey, Khudanpur, ICASSP 2015 (openslr.org/12), CC BY 4.0, "
        "derived from LibriVox public-domain audiobooks. Recordings here are concatenations of LibriSpeech "
        "utterances (modified: joined with silence gaps).",
        "Per split: chapters = (speaker, chapter) groups, utterances sorted by utterance id (speaker-chapter-utt). "
        "Joined length = sum of utterance samples + %.1f s digital silence (int16 zeros) between consecutive "
        "utterances (none before the first or after the last). Recording = longest prefix of the chapter's "
        "utterances with joined length <= %d s; the chapter is a candidate if that length is >= %d s (shorter "
        "chapters are not candidates; utterance-number gaps in the source are not filled). Seeded hash-rank "
        "sample of %d candidates per split over the chapter id 'speaker-chapter'. Written as "
        "raw/librispeech-longform/<split>/<speaker>-<chapter>.wav (RIFF PCM, 16 kHz, 16-bit, mono, 44-byte "
        "header); segments/<id>.jsonl = one canonical_json line per utterance (utt_id, start_sample, end_sample, "
        "start_s, end_s, text); transcripts.tsv transcript = utterance texts (original upper case) joined by "
        "single spaces; text_sha256 = sha256 of that UTF-8 transcript." % (GAP_S, MAX_S, MIN_S, N_PER_SPLIT),
        pop, N_PER_SPLIT * len(SPLITS),
        audio={"sample_rate": SR, "sample_width_bits": 16, "channels": 1, "container": "wav",
               "gap_s": GAP_S, "min_s": MIN_S, "max_s": MAX_S},
        population_detail=pop_detail,
        strata={s: N_PER_SPLIT for s in SPLITS}, source_files=srcs, derived_files=[tr], items=items)
