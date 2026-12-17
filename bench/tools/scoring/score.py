#!/usr/bin/env python3
"""Bench scorers CLI (work item C5). Run with the scoring venv and -I:

  .venv/bin/python -I score.py <task> --results <dir|glob|file>... [--out report.json]
  .venv/bin/python -I score.py all --runs ../../results/runs/<date>            # -> <date>/scores.json

Tasks: gsm8k ifeval bfcl structured stt tts retrieval textvqa classification detection faces ocr. See README.md.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I drops the script dir from sys.path

from scoring.common import (DEFAULT_DATASET_ROOT, DEFAULT_STRUCTURED_ROOT, Ctx, canonical_dataset,  # noqa: E402
                            load_results, run_task, split_input_id)
from scoring.report import build_report, cross_system_flags, print_table, write_report  # noqa: E402
from scoring.tasks import DISPATCH, TASKS  # noqa: E402


def parse_args(argv):
    ap = argparse.ArgumentParser(prog="score.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("task", choices=sorted(TASKS) + ["all"])
    ap.add_argument("--results", nargs="+", default=[], help="result dirs (recursive), globs or files")
    ap.add_argument("--runs", help="for `all`: a run directory, e.g. bench/results/runs/2026-11-20")
    ap.add_argument("--dataset-root", default=str(DEFAULT_DATASET_ROOT))
    ap.add_argument("--structured-root", default=str(DEFAULT_STRUCTURED_ROOT))
    ap.add_argument("--out", help="report path (default: <runs>/scores.json for all, <results>/scores-<task>.json)")
    ap.add_argument("--tasks", nargs="+", help="for `all`: only these tasks")
    ap.add_argument("--repeats", choices=["first", "all"], help="override the task's repeat policy")
    ap.add_argument("--no-items", action="store_true", help="drop per-item rows from the report")
    ap.add_argument("--qrels", choices=["test", "evidence"], default="test", help="retrieval: SciFact qrels file")
    ap.add_argument("--label-map", help="classification: vendor label -> ObjectNet labels JSON")
    ap.add_argument("--whisper-model", default="large-v3")
    ap.add_argument("--whisper-compute-type", default="float32")
    ap.add_argument("--no-asr", action="store_true", help="tts: skip Whisper intelligibility")
    ap.add_argument("--no-mos", action="store_true", help="tts: skip UTMOSv2")
    ap.add_argument("--quiet", action="store_true")
    return ap.parse_args(argv)


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    a = parse_args(argv)
    roots = list(a.results) + ([a.runs] if a.runs else [])
    if not roots:
        print("error: give --results (or --runs for all)", file=sys.stderr)
        return 2
    opts = {"qrels": a.qrels, "whisper_model": a.whisper_model, "whisper_compute_type": a.whisper_compute_type}
    if a.label_map:
        opts["label_map"] = a.label_map
    if a.no_asr:
        opts["asr"] = None
    if a.no_mos:
        opts["mos"] = None
    ctx = Ctx(dataset_root=Path(a.dataset_root), structured_root=Path(a.structured_root),
              results_roots=[Path(r) for r in roots], repeats=a.repeats, options=opts)
    results, load_stats = load_results(roots)

    unscored: dict[str, int] = {}
    if a.task == "all":
        present = set()
        for r in results:
            ds, _ = split_input_id(r.data)
            if ds and (r.family, canonical_dataset(ds)) in DISPATCH:
                present.add(DISPATCH[(r.family, canonical_dataset(ds))])
            else:
                why = "no-dataset-in-input-id" if not ds else f"not-scored:{r.family}/{canonical_dataset(ds)}"
                unscored[why] = unscored.get(why, 0) + 1
        names = [t for t in TASKS if t in present and (not a.tasks or t in a.tasks)]
    else:
        names = [a.task]

    entries, skipped = [], {}
    for name in names:
        task = TASKS[name]()
        es, sk = run_task(task, results, ctx, keep_items=not a.no_items)
        entries.extend(es)
        skipped[name] = sk
    cross_system_flags(entries)

    if a.out:
        out = Path(a.out)
    elif a.task == "all":
        out = Path(a.runs or roots[0]) / "scores.json"
    else:
        base = Path(roots[0])
        out = (base if base.is_dir() else Path(".")) / f"scores-{a.task}.json"
    report = build_report(entries, ["score.py", *argv], roots, a.dataset_root, load_stats, skipped)
    report["unscored"] = unscored
    write_report(report, out)
    if not a.quiet:
        print_table(entries)
        print(f"\n{len(entries)} entries, {load_stats['files']} files read, report: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
