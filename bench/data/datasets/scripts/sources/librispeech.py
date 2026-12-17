import os
import pyarrow.parquet as pq
from common import *

REV = "71cacbfb7e2354c4226d01e70d77d5fca3d04ba1"
URL = "https://huggingface.co/datasets/openslr/librispeech_asr/resolve/%s/all/%s/0000.parquet"
SPLITS = {"test-clean": "test.clean", "test-other": "test.other"}
N = 200


def build():
    key = "librispeech"
    out = raw_dir(key)
    items, srcs, pop = [], [], 0
    tsv = [tsv_line("id", "split", "speaker_id", "chapter_id", "duration_s", "text")]
    for split, hf in SPLITS.items():
        tmp = tempdir()
        try:
            dest = os.path.join(tmp, "0000.parquet")
            url = URL % (REV, hf)
            log("GET", url)
            sha, n = http_download(url, dest)
            srcs.append({"url": url, "sha256": sha, "bytes": n, "kept": False,
                         "note": "downloaded to a temp dir, subset extracted, deleted"})
            t = pq.read_table(dest, columns=["id", "speaker_id", "chapter_id", "text", "audio"])
            ids = t.column("id").to_pylist()
            order = sorted(range(len(ids)), key=lambda i: ids[i])
            sorted_ids = [ids[i] for i in order]
            pop += len(ids)
            chosen = set(select(sorted_ids, N))
            idx = {ids[i]: i for i in range(len(ids))}
            for uid in sorted_ids:
                if uid not in chosen:
                    continue
                i = idx[uid]
                audio = t.column("audio")[i].as_py()
                data = audio["bytes"]
                spk, ch = t.column("speaker_id")[i].as_py(), t.column("chapter_id")[i].as_py()
                rec = write_bytes(os.path.join(out, split, "%s.flac" % uid), data)
                dur = flac_duration(data)
                text = t.column("text")[i].as_py()
                items.append(dict(id=uid, split=split, speaker_id=spk, chapter_id=ch,
                                  original_path="LibriSpeech/%s/%s/%s/%s.flac" % (split, spk, ch, uid),
                                  duration_s=dur, text_sha256=sha256_text(text), **rec))
                tsv.append(tsv_line(uid, split, spk, ch, dur, text))
            del t
        finally:
            rmtree(tmp)
    tr = write_text(os.path.join(out, "transcripts.tsv"), "".join(tsv))
    return base_manifest(
        key, "LibriSpeech ASR corpus, test-clean + test-other",
        {"hf_repo": "openslr/librispeech_asr", "revision": REV,
         "files": ["all/test.clean/0000.parquet", "all/test.other/0000.parquet"],
         "original": "https://www.openslr.org/12", "note": "HF parquet stores the original LibriSpeech FLAC bytes"},
        {"spdx": "CC-BY-4.0", "url": "https://www.openslr.org/12"},
        "LibriSpeech ASR corpus, Panayotov, Chen, Povey, Khudanpur, ICASSP 2015 (openslr.org/12), CC BY 4.0, "
        "derived from LibriVox public-domain audiobooks.",
        "Per split: utterance ids (speaker-chapter-utt) sorted, seeded hash-rank sample of 200. "
        "Files written as raw/librispeech/<split>/<id>.flac; transcripts (original upper-case) in transcripts.tsv; "
        "text_sha256 = sha256 of the UTF-8 transcript.",
        pop, N * len(SPLITS), strata={s: N for s in SPLITS}, source_files=srcs, derived_files=[tr], items=items)
