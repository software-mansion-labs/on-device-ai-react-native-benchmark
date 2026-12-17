#!/usr/bin/env python3
"""Convert the original SciFact files to BEIR layout (corpus.jsonl, queries.jsonl, qrels/test.tsv).

Usage: python3 -I scifact_to_beir.py <raw/scifact dir> <out dir>

qrels/test.tsv       BEIR-compatible: every dev claim, relevant = cited_doc_ids (score 1). This is how the
                     BEIR SciFact test split was built (300 queries); use it for nDCG@10 / recall@10.
qrels/evidence.tsv   stricter variant: only claims with rationale evidence, relevant = evidence doc ids.
"""
import json
import os
import sys


def main(src, out):
    os.makedirs(os.path.join(out, "qrels"), exist_ok=True)
    with open(os.path.join(src, "corpus.jsonl"), encoding="utf-8") as f, \
            open(os.path.join(out, "corpus.jsonl"), "w", encoding="utf-8") as g:
        n_docs = 0
        for line in f:
            if line.strip():
                d = json.loads(line)
                g.write(json.dumps({"_id": str(d["doc_id"]), "title": d["title"],
                                    "text": " ".join(s.strip() for s in d["abstract"])}, ensure_ascii=False) + "\n")
                n_docs += 1
    with open(os.path.join(src, "claims_dev.jsonl"), encoding="utf-8") as f:
        claims = [json.loads(l) for l in f if l.strip()]
    with open(os.path.join(out, "queries.jsonl"), "w", encoding="utf-8") as g:
        for c in claims:
            g.write(json.dumps({"_id": str(c["id"]), "text": c["claim"]}, ensure_ascii=False) + "\n")
    n_cited = n_ev = 0
    with open(os.path.join(out, "qrels", "test.tsv"), "w") as g:
        g.write("query-id\tcorpus-id\tscore\n")
        for c in claims:
            for d in sorted(set(c["cited_doc_ids"])):
                g.write("%s\t%s\t1\n" % (c["id"], d))
                n_cited += 1
    with open(os.path.join(out, "qrels", "evidence.tsv"), "w") as g:
        g.write("query-id\tcorpus-id\tscore\n")
        for c in claims:
            for d in sorted(c["evidence"], key=int):
                g.write("%s\t%s\t1\n" % (c["id"], d))
                n_ev += 1
    print("docs=%d queries=%d qrels(cited)=%d qrels(evidence)=%d" % (n_docs, len(claims), n_cited, n_ev))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    main(sys.argv[1], sys.argv[2])
