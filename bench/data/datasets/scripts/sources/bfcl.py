import json
import os
from common import *

# Last commit before the BFCL V4 release (#1019) renamed the v3 files.
COMMIT = "c15b2a151662cac9839c96d7dfb1493b5329c975"
BASE = ("https://raw.githubusercontent.com/ShishirPatil/gorilla/%s/"
        "berkeley-function-call-leaderboard/bfcl_eval/data/" % COMMIT)
CATS = {"simple": 400, "multiple": 200}
#: The 100 cases of manifest version 1 (2026-11-05), measured by every run up to 2026-12-01: the 50 lowest
#: hash ranks of each category. Kept as a named subset so those runs stay comparable.
D3_100 = {"simple": 50, "multiple": 50}


def _jsonl(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def build():
    key = "bfcl"
    srcs, items, recs, pop, d3 = [], [], [], 0, []
    for cat, n in CATS.items():
        q = fetch_cached(BASE + "BFCL_v3_%s.json" % cat, os.path.join(raw_dir(key, "source"), "BFCL_v3_%s.json" % cat))
        a = fetch_cached(BASE + "possible_answer/BFCL_v3_%s.json" % cat,
                         os.path.join(raw_dir(key, "source", "possible_answer"), "BFCL_v3_%s.json" % cat))
        srcs += [q, a]
        qs = _jsonl(os.path.join(RAW, q["path"]))
        ans = {r["id"]: r for r in _jsonl(os.path.join(RAW, a["path"]))}
        pop += len(qs)
        byid = {r["id"]: r for r in qs}
        d3 += select([r["id"] for r in qs], D3_100[cat])
        for cid in select([r["id"] for r in qs], n):
            rec = {"id": cid, "category": cat, "question": byid[cid]["question"],
                   "function": byid[cid]["function"], "ground_truth": ans[cid]["ground_truth"]}
            recs.append(rec)
            items.append(text_item(cid, rec, category=cat,
                                   functions=[f["name"] for f in byid[cid]["function"]]))
    write_jsonl(os.path.join(raw_dir(key), "items.jsonl"), recs)
    m = base_manifest(
        key, "Berkeley Function Calling Leaderboard v3 (simple + multiple)",
        {"repo": "https://github.com/ShishirPatil/gorilla", "commit": COMMIT,
         "path": "berkeley-function-call-leaderboard/bfcl_eval/data/BFCL_v3_{simple,multiple}.json (+ possible_answer/)"},
        {"spdx": "Apache-2.0", "url": "https://github.com/ShishirPatil/gorilla/blob/%s/LICENSE" % COMMIT},
        "Berkeley Function Calling Leaderboard (BFCL) v3, Patil et al., UC Berkeley Gorilla project, Apache-2.0.",
        "All of BFCL_v3_simple (400, Python only) and BFCL_v3_multiple (200). subsets.d3_100 is the sample of "
        "manifest version 1: 50 from each category, a seeded hash-rank sample over the category's native ids. "
        "Live categories excluded (licence terms unstated).",
        pop, sum(CATS.values()), strata=CATS, subsets={"d3_100": d3}, source_files=srcs, items=items)
    m["manifest_version"] = 2
    return m
