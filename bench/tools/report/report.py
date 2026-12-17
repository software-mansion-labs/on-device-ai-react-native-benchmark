"""C6 report generator. Run with `python -I report.py build|check --runs <dir> ...` (see README.md)."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from benchreport.build import build, check  # noqa: E402
from benchreport.load import DEFAULT_DEV_LEVEL_DIR, DEFAULT_MANIFEST, DEFAULT_SMOKE_CATALOG  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="report.py", description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("build", "check"):
        p = sub.add_parser(name)
        p.add_argument("--runs", nargs="+", required=True, help="results dir(s), e.g. bench/results/runs/<date>")
        p.add_argument("--scores", nargs="?", const="", help="scores.json (default <first runs dir>/scores.json; ignored "
                       "with --smoke unless given; `--scores` without a path = that default, also with --smoke)")
        p.add_argument("--phones", nargs="*", help="keep phones whose model or platform contains any of these")
        p.add_argument("--tasks", nargs="*", help="keep report tasks / families / scorer tasks containing any of these")
        p.add_argument("--smoke", action="store_true", help="smoke dirs: no quality, latency-only charts, catalog coverage")
        p.add_argument("--manifest", default=str(DEFAULT_MANIFEST), help="model manifest (size class, licence)")
        p.add_argument("--dev-level", default=str(DEFAULT_DEV_LEVEL_DIR), help="developer-level JSON dir")
        p.add_argument("--catalog", default=str(DEFAULT_SMOKE_CATALOG), help="smoke-catalog.json (smoke mode)")
        if name == "build":
            p.add_argument("--out", help="output dir (default <first runs dir>/report)")
            p.add_argument("--no-charts", action="store_true")
    p = sub.add_parser("index", help="summary.csv, plans.csv and index.json over every run directory")
    p.add_argument("--results", default=str(DEFAULT_MANIFEST.parents[2] / "results"), help="results dir (holds runs/)")
    p.add_argument("--manifest", default=str(DEFAULT_MANIFEST), help="model manifest (size class)")
    p.add_argument("--check", action="store_true", help="write nothing; exit 1 when the index files are out of date")
    args = ap.parse_args(argv)
    if args.cmd == "index":
        from benchreport import index
        if args.check:
            stale = index.check(Path(args.results), Path(args.manifest))
            print("index up to date" if not stale else "index out of date: " + ", ".join(stale))
            return 1 if stale else 0
        s = index.write(Path(args.results), Path(args.manifest))
        print(f"wrote {len(s['files'])} files to {args.results}: {s['runs']} runs, {s['summaryRows']} summary rows, "
              f"{s['planRows']} plan rows, {s['timedResults']} timed results")
        return 0
    if args.cmd == "check":
        print(check(args))
        return 0
    s = build(args)
    print(f"wrote {len(s['files'])} files to {s['out']}: {s['groups']} groups, {s['charts']} chart units; "
          f"deviations {s['deviations']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
