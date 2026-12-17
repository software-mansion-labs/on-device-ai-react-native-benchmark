import json
import os
import tarfile
from common import *

# Original AllenAI release (not the BEIR copy).
URL = "https://scifact.s3-us-west-2.amazonaws.com/release/latest/data.tar.gz"
WANT = {"data/corpus.jsonl": "corpus.jsonl", "data/claims_dev.jsonl": "claims_dev.jsonl"}


def build():
    key = "scifact"
    tgz = fetch_cached(URL, os.path.join(raw_dir(key, "source"), "data.tar.gz"))
    out = raw_dir(key)
    files = {}
    with tarfile.open(os.path.join(RAW, tgz["path"]), "r:gz") as tf:
        for m in tf.getmembers():
            name = safe_member_name(m.name)
            if name in WANT and m.isfile():
                files[WANT[name]] = write_bytes(os.path.join(out, WANT[name]), tf.extractfile(m).read())
    with open(os.path.join(out, "corpus.jsonl"), encoding="utf-8") as f:
        corpus = [json.loads(l) for l in f if l.strip()]
    with open(os.path.join(out, "claims_dev.jsonl"), encoding="utf-8") as f:
        claims = [json.loads(l) for l in f if l.strip()]
    items = []
    for d in corpus:
        rec = {"doc_id": d["doc_id"], "title": d["title"], "abstract": d["abstract"]}
        items.append({"id": "doc-%d" % d["doc_id"], "kind": "corpus", "doc_id": d["doc_id"],
                      "sha256": sha256_text(canonical_json(rec))})
    for c in claims:
        rec = {"id": c["id"], "claim": c["claim"], "evidence": c["evidence"], "cited_doc_ids": c["cited_doc_ids"]}
        items.append({"id": "claim-%d" % c["id"], "kind": "claim", "claim_id": c["id"],
                      "has_evidence": bool(c["evidence"]), "sha256": sha256_text(canonical_json(rec))})
    # write the per-item canonical records so verify.py can re-hash them
    recs = [{"id": "doc-%d" % d["doc_id"], "doc_id": d["doc_id"], "title": d["title"], "abstract": d["abstract"]}
            for d in corpus]
    recs += [{"id": "claim-%d" % c["id"], "claim_id": c["id"], "claim": c["claim"], "evidence": c["evidence"],
              "cited_doc_ids": c["cited_doc_ids"]} for c in claims]
    write_jsonl(os.path.join(out, "items.jsonl"), recs)
    # hashes must be over the items.jsonl record (verify.py re-hashes that); recompute
    byid = {r["id"]: r for r in recs}
    for it in items:
        it["sha256"] = sha256_text(canonical_json(byid[it["id"]]))
    tgz["kept"] = True
    return base_manifest(
        key, "SciFact (original allenai/scifact release)",
        {"url": URL, "repo": "https://github.com/allenai/scifact", "members": sorted(WANT),
         "note": "'latest' is the 2020-12/2021-01 release; pinned by the tarball sha256 in source_files"},
        {"corpus": {"spdx": "ODC-By-1.0"}, "claims": {"spdx": "CC-BY-4.0"},
         "url": "https://github.com/allenai/scifact/blob/master/LICENSE.md"},
        "SciFact, Wadden et al. 2020, 'Fact or Fiction: Verifying Scientific Claims', Allen Institute for AI. "
        "Corpus ODC-By 1.0, claims CC BY 4.0. BEIR copy (CC BY-SA 4.0) not used.",
        "Full corpus.jsonl (all abstracts) + full claims_dev.jsonl; no sampling. Item ids: doc-<doc_id>, claim-<id>. "
        "Convert to BEIR layout with scripts/scifact_to_beir.py.",
        len(corpus) + len(claims), len(corpus) + len(claims),
        counts={"corpus": len(corpus), "claims_dev": len(claims),
                "claims_with_evidence": sum(1 for c in claims if c["evidence"])},
        source_files=[tgz], derived_files=[files["corpus.jsonl"], files["claims_dev.jsonl"]], items=items)
