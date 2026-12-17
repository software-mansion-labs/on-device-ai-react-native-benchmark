#!/usr/bin/env python3
"""Re-hash raw/<key>/ against manifests/<key>.json.

Usage:  ../.venv/bin/python -I verify.py <key>|all
Checks every item file (path + files[]) and every text item (record in raw/<key>/items.jsonl,
re-serialised with canonical_json). Source files marked "kept": false are skipped.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import RAW, canonical_json, load_manifest, sha256_file, sha256_text  # noqa: E402
from download import KEYS  # noqa: E402


def verify(key):
    m = load_manifest(key)
    if m is None:
        return "no manifest", 0, 0
    if not m["items"]:
        return "manifest has no items (%s)" % m.get("status", "?"), 0, 0
    bad, ok = [], 0
    recs = None
    jl = os.path.join(RAW, key, "items.jsonl")
    if os.path.exists(jl):
        with open(jl, encoding="utf-8") as f:
            recs = {}
            for line in f:
                if line.strip():
                    r = json.loads(line)
                    recs[str(r["id"] if "id" in r else r["key"])] = r  # IFEval records use "key"

    def chk(path, want):
        p = os.path.join(RAW, path)
        if not os.path.exists(p):
            bad.append("missing " + path)
            return False
        if sha256_file(p) != want:
            bad.append("hash " + path)
            return False
        return True

    for it in m["items"]:
        good = True
        if "path" in it:
            good &= chk(it["path"], it["sha256"])
        elif it.get("sha256"):
            r = None if recs is None else recs.get(str(it["id"]))
            if r is None:
                bad.append("missing record " + str(it["id"]))
                good = False
            elif sha256_text(canonical_json(r)) != it["sha256"]:
                bad.append("hash record " + str(it["id"]))
                good = False
        for f in it.get("files", []):
            good &= chk(f["path"], f["sha256"])
        ok += bool(good)
    for f in m.get("source_files", []):
        if f.get("kept", True) and "path" in f:
            chk(f["path"], f["sha256"])
    for f in m.get("derived_files", []):
        chk(f["path"], f["sha256"])
    return ("OK" if not bad else "FAIL: " + "; ".join(bad[:5]) + (" ..." if len(bad) > 5 else "")), ok, len(m["items"])


def main(argv):
    if len(argv) != 1 or (argv[0] != "all" and argv[0] not in KEYS):
        print(__doc__)
        return 2
    rc = 0
    for k in (KEYS if argv[0] == "all" else [argv[0]]):
        status, ok, n = verify(k)
        print("%-20s %4d/%-4d %s" % (k, ok, n, status))
        rc |= not status.startswith("OK")
    return rc


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
