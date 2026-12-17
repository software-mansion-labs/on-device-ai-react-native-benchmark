#!/usr/bin/env python3
"""D4 (plan 4.1 `backendsReady`): backends recorded in measurement results, per tool x platform x family.

Usage: python3 -I bench/tools/devlevel/backends.py [--runs bench/results/runs] [--out <json>]
Counts results without `error`; `evidence` is the adapter's own label for how the backend was established.
"""
import argparse, collections, json, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", default=str(REPO / "bench/results/runs"))
    ap.add_argument("--out", default=str(REPO / "bench/data/developer-level/_snapshot/backends-observed.json"))
    a = ap.parse_args()
    ok = collections.Counter()
    err = collections.Counter()
    for f in Path(a.runs).glob("*/*/*.json"):
        plat = "ios" if f.parent.name.startswith("ios-") else "android" if f.parent.name.startswith("android-") else None
        if not plat:
            continue
        try:
            d = json.loads(f.read_text())
        except Exception:
            continue
        if not isinstance(d, dict) or "tool" not in d:
            continue
        b = d.get("backend") or {}
        key = (d["tool"], plat, d.get("family"), b.get("kind"), b.get("evidence"))
        (err if d.get("error") else ok)[key] += 1
    rows = [{"tool": k[0], "platform": k[1], "family": k[2], "backend": k[3], "evidence": k[4],
             "results": ok.get(k, 0), "errors": err.get(k, 0)} for k in sorted(set(ok) | set(err), key=str)]
    Path(a.out).write_text(json.dumps({"source": "bench/results/runs/*/<phone>/*.json", "rows": rows}, indent=1) + "\n")
    for r in rows:
        print(f"{r['tool']:28} {r['platform']:8} {str(r['family']):12} {str(r['backend']):14} {str(r['evidence']):10} "
              f"{r['results']:6} ok {r['errors']:4} err")
    return 0


if __name__ == "__main__":
    sys.exit(main())
