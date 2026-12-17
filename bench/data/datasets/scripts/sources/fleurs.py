import csv
import os
import tarfile
from common import *

REV = "70bb2e84b976b7e960aa89f1c648e09c59f894dd"
BASE = "https://huggingface.co/datasets/google/fleurs/resolve/%s/data/en_us/" % REV
N = 200


def build():
    key = "fleurs"
    out = raw_dir(key)
    tsv_src = fetch_cached(BASE + "test.tsv", os.path.join(raw_dir(key, "source"), "test.tsv"))
    with open(os.path.join(RAW, tsv_src["path"]), encoding="utf-8") as f:
        rows = list(csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE))
    # columns: sentence id, file name, raw transcription, normalized transcription, chars, num_samples, gender
    by_file = {r[1]: r for r in rows}
    # stream the audio tar once; keep only member names + bytes of files listed in test.tsv
    url = BASE + "audio/test.tar.gz"
    log("GET (stream)", url)
    tmp = tempdir()
    try:
        dest = os.path.join(tmp, "test.tar.gz")
        sha, nbytes = http_download(url, dest)
        present = {}
        with tarfile.open(dest, "r:gz") as tf:
            for m in tf.getmembers():
                if m.isfile():
                    base = os.path.basename(safe_member_name(m.name))
                    if base in by_file:
                        present[base] = m.name
            # one recording per sentence: lowest-rank file within each sentence id
            per_sentence = {}
            for fn in sorted(present):
                sid = by_file[fn][0]
                if sid not in per_sentence or rank(SEED, fn) < rank(SEED, per_sentence[sid]):
                    per_sentence[sid] = fn
            sids = sorted(per_sentence, key=int)
            chosen = select(sids, N)
            items = []
            tsv = [tsv_line("id", "sentence_id", "gender", "duration_s", "raw_transcription", "normalized_transcription")]
            for sid in chosen:
                fn = per_sentence[sid]
                r = by_file[fn]
                data = tf.extractfile(present[fn]).read()
                rec = write_bytes(os.path.join(out, "test", fn), data)
                dur = wav_duration(data)
                stem = fn[:-4]
                items.append(dict(id=stem, sentence_id=int(sid), file_name=fn, gender=r[6], duration_s=dur,
                                  text_sha256=sha256_text(r[2]), **rec))
                tsv.append(tsv_line(stem, sid, r[6], dur, r[2], r[3]))
    finally:
        rmtree(tmp)
    tr = write_text(os.path.join(out, "transcripts.tsv"), "".join(tsv))
    return base_manifest(
        key, "FLEURS en_us test",
        {"hf_repo": "google/fleurs", "revision": REV, "files": ["data/en_us/test.tsv", "data/en_us/audio/test.tar.gz"]},
        {"spdx": "CC-BY-4.0", "url": "https://huggingface.co/datasets/google/fleurs"},
        "FLEURS, Conneau et al. 2022, 'FLEURS: Few-shot Learning Evaluation of Universal Representations of "
        "Speech', Google, CC BY 4.0.",
        "Population = recordings listed in test.tsv and present in test.tar.gz (%d) grouped by FLEURS sentence id "
        "(%d sentences). One recording per sentence (lowest hash rank of the file name), then seeded hash-rank "
        "sample of 200 sentence ids, so no transcript repeats. id = wav file stem." % (len(present), len(sids)),
        len(present), N,
        source_files=[tsv_src, {"url": url, "sha256": sha, "bytes": nbytes, "kept": False,
                                "note": "downloaded to a temp dir, subset extracted, deleted"}],
        derived_files=[tr], items=items)
