import csv
import os
import re
import tarfile
import urllib.request
from common import *

URL = "https://data.keithito.com/data/speech/LJSpeech-1.1.tar.bz2"
MEMBER = "LJSpeech-1.1/metadata.csv"
N_SHORT, N_PASSAGE = 100, 20
SAFE = re.compile(r"^[A-Za-z0-9 ,.'?!;:-]+$")
END = (".", "?", "!")


def _stream_metadata():
    """Stream the 2.6 GB tar.bz2 and return only metadata.csv; audio is never written to disk."""
    log("GET (stream, metadata.csv only)", URL)
    req = urllib.request.Request(URL, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=300) as r:
        with tarfile.open(fileobj=r, mode="r|bz2") as tf:
            for m in tf:
                if safe_member_name(m.name) == MEMBER and m.isfile():
                    return tf.extractfile(m).read()
    raise RuntimeError("metadata.csv not found in archive")


def _words(s):
    return len(s.split())


def build():
    key = "ljspeech-text"
    out = raw_dir(key)
    meta_path = os.path.join(raw_dir(key, "source"), "metadata.csv")
    if not os.path.exists(meta_path):
        write_bytes(meta_path, _stream_metadata())
    src = {"url": URL, "member": MEMBER, "path": os.path.relpath(meta_path, RAW),
           "sha256": sha256_file(meta_path), "bytes": os.path.getsize(meta_path),
           "note": "archive streamed; only metadata.csv kept, audio discarded"}
    with open(meta_path, encoding="utf-8") as f:
        rows = list(csv.reader(f, delimiter="|", quoting=csv.QUOTE_NONE))
    rows = [(r[0], r[1], r[2]) for r in rows]  # id, raw text, normalized text
    # short sentences
    short = [r for r in rows
             if r[1] == r[2] and SAFE.match(r[2]) and 8 <= _words(r[2]) <= 20 and r[2][0].isupper()
             and r[2].endswith(END) and not re.search(r"[.?!] ", r[2][:-1])]
    short_by = {r[0]: r for r in short}
    chosen_short = select([r[0] for r in short], N_SHORT)
    # passages: greedy non-overlapping runs of consecutive clips in one chapter
    cands = {}
    by_book = {}
    for r in rows:
        by_book.setdefault(r[0].split("-")[0], []).append(r)
    for book, rs in sorted(by_book.items()):
        i = 0
        while i < len(rs):
            prev_ok = i == 0 or rs[i - 1][2].rstrip().endswith(END)
            if not (prev_ok and rs[i][2][:1].isupper()):
                i += 1
                continue
            j, words = i, 0
            ok = False
            while j < len(rs) and int(rs[j][0].split("-")[1]) == int(rs[i][0].split("-")[1]) + (j - i):
                words += _words(rs[j][2])
                if words > 100:
                    break
                if words >= 60 and rs[j][2].rstrip().endswith(END):
                    ok = True
                    break
                j += 1
            if ok and all(SAFE.match(x[2]) for x in rs[i:j + 1]):
                pid = "%s..%s" % (rs[i][0], rs[j][0])
                cands[pid] = rs[i:j + 1]
                i = j + 1
            else:
                i += 1
    chosen_pass = select(sorted(cands), N_PASSAGE)
    recs, items = [], []
    for cid in chosen_short:
        r = short_by[cid]
        rec = {"id": cid, "kind": "short", "clip_ids": [cid], "text": r[1], "normalized_text": r[2]}
        recs.append(rec)
        items.append(text_item(cid, rec, kind="short", clip_ids=[cid], words=_words(r[2])))
    for pid in chosen_pass:
        rs = cands[pid]
        rec = {"id": pid, "kind": "passage", "clip_ids": [x[0] for x in rs],
               "text": " ".join(x[1] for x in rs), "normalized_text": " ".join(x[2] for x in rs)}
        recs.append(rec)
        items.append(text_item(pid, rec, kind="passage", clip_ids=rec["clip_ids"], words=_words(rec["normalized_text"])))
    write_jsonl(os.path.join(out, "items.jsonl"), recs)
    return base_manifest(
        key, "LJ Speech 1.1 transcripts (text only)",
        {"url": URL, "member": MEMBER, "homepage": "https://keithito.com/LJ-Speech-Dataset/"},
        {"spdx": "LicenseRef-public-domain-US", "url": "https://keithito.com/LJ-Speech-Dataset/"},
        "LJ Speech Dataset, Keith Ito and Linda Johnson, 2017 (public domain; texts from US public-domain books).",
        "Short (100): clips whose raw text equals normalized text (no numbers/abbreviations to expand), only "
        "[A-Za-z0-9 ,.'?!;:-], 8-20 words, starts upper-case, ends with . ? or !, and no inner sentence break; "
        "seeded hash-rank sample over clip ids (%d candidates). Passages (20): within each book prefix (LJ001..), "
        "greedy non-overlapping runs of consecutive clips starting at a sentence start, closed at the first sentence "
        "end with 60-100 words total, same character filter; id = '<first clip>..<last clip>'; seeded hash-rank "
        "sample (%d candidates). TTS input = normalized_text." % (len(short), len(cands)),
        len(short) + len(cands), N_SHORT + N_PASSAGE,
        strata={"short": N_SHORT, "passage": N_PASSAGE}, source_files=[src], items=items)
