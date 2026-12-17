"""`index`: one table over every run directory, for readers (and agents) that should not open 100 000 result files.

Writes three files into the results directory:

- `summary.csv`: one row per run x system x dataset x subset, with the same grouping and statistics as the per-run
  report (`build`), medians only, and the quality score from the run's `scores.json`.
- `plans.csv`: one row per run x device x plan, computed from the raw result files, with the scores of
  `scores-by-plan.json` where a run has one.
- `index.json`: the list of runs (what each holds) and the description of every column.

The output has no timestamp, so `index --check` can compare it with a fresh build.
"""
from __future__ import annotations

import csv
import io
import json
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path
from types import SimpleNamespace

from .build import CSV_METRICS, collect
from .load import DEFAULT_MANIFEST, load_results, phone_label

INDEX_SCHEMA = "bench-index/1"
SUMMARY, PLANS, INDEX = "summary.csv", "plans.csv", "index.json"
ARTICLE_RUNS = "article-runs.json"
DEVICE_DIR = re.compile(r"^(ios|android)-")
LOWER_IS_BETTER = re.compile(r"wer|cer|error", re.IGNORECASE)

SUMMARY_COLUMNS = {
    "run": "Run directory under runs/",
    "runKind": "measure, checks (smoke and pilot plans before a run), failed (plans that did not complete or were replaced)",
    "inArticle": "True when the run is listed in article-runs.json (the runs the article takes its numbers from)",
    "phone": "Phone model and platform as recorded in the results",
    "platform": "ios or android",
    "task": "Report task (gsm8k, stt, retrieval, ...)",
    "dataset": "Dataset of the inputs",
    "subset": "Subset the quality score refers to; empty when the row has no quality score",
    "tool": "Library",
    "toolVersion": "Version of the library the result was measured on",
    "adapterId": "Adapter of the bench app (library/task family)",
    "variant": "Build variant of the app (main, onnx, native, ra)",
    "family": "Task family of the adapter",
    "modelId": "Model id, key of bench/data/models/manifest.json",
    "modelName": "Model name",
    "quant": "Quantization of the model file",
    "sizeClass": "Size class of the model (S, M, L, unknown)",
    "backend": "Backend that actually ran (recorded by the adapter)",
    "backendRequested": "Backend the plan asked for, when it differs or was explicit",
    "items": "Distinct inputs with at least one timed run",
    "attempts": "Timed runs (warm-ups excluded)",
    "failed": "Timed runs with an error or a failed sanity check",
    "failuresPct": "failed / attempts in percent",
    "<metric>": "Median over the timed runs without an error. Times in ms; wps = words per second; "
                "prefillTokPerS / decodeTokPerS = tokens per second; rtf = real-time factor; mem*Mb = memory above the "
                "baseline of the app with no model, in MB (memMetric names the OS metric)",
    "memMetric": "phys_footprint (iOS) or pss (Android)",
    "qualityMetric": "Primary quality metric of the task",
    "quality": "Value of the quality metric from scores.json; empty when the run has no score for this row",
    "quality_ci95_lo": "Lower bound of the bootstrap 95 % CI",
    "quality_ci95_hi": "Upper bound of the bootstrap 95 % CI",
    "qualityHigherIsBetter": "Direction of the quality metric",
    "qualityN": "Items scored",
    "qualitySource": "scores.json; scores-by-plan.json for a row that is a single plan in a run scored per plan; "
                     "`per plan: plans.csv` when the row pools plans with different options (no pooled score is given)",
    "flagsFailing": "Quality bars of bench/docs/PLAN.md section 6 the row fails",
    "plans": "Number of plans the row pools",
    "planVariants": "Number of distinct step settings (backend, load and run options) among those plans, read from the "
                    "plan files. Above 1 the row pools plans measured with different options: read plans.csv for each",
    "resultsDir": "Directory of the result files, relative to the results directory",
}
PLAN_COLUMNS = {
    "run": "Run directory under runs/",
    "runKind": "measure, checks, failed (see summary.csv)",
    "inArticle": "True when the run is listed in article-runs.json",
    "device": "Device directory inside the run",
    "subdir": "Sub-directory for results kept apart (for example the reason of a failed plan); empty otherwise",
    "planId": "Plan id; plans/<planId>.json in the run holds the plan when it was kept",
    "mode": "measure or smoke",
    "adapterId": "Adapter(s) the plan ran",
    "tool": "Library",
    "toolVersion": "Version of the library",
    "modelId": "Model id(s)",
    "backend": "Backend(s) that actually ran",
    "datasets": "Datasets of the inputs",
    "results": "Result files of the plan, warm-ups included",
    "warmups": "Warm-up runs among them",
    "errors": "Results with an error",
    "e2eMs": "Median end-to-end time of the timed runs without an error, ms",
    "ttftMs": "Median time to first token, ms",
    "loadColdMs": "Median cold load time, ms",
    "memPeakMb": "Median of max(peak, loaded) minus the app baseline, MB (the memPeakMb of summary.csv)",
    "thermalStart": "Thermal state the driver read before the plan",
    "thermalEnd": "Thermal state after the plan",
    "firstTs": "Timestamp of the first result",
    "lastTs": "Timestamp of the last result",
    "scores": "Scores of this plan from scores-by-plan.json: dataset/subset metric=value [ci95]; empty when the run has none",
    "description": "Description written into the plan file",
    "settings": "Plan settings (warm-ups, repeats) and its steps without the inputs (adapter, model, backend, load and "
                "run options), as JSON; empty when the plan file was not kept",
}


def _num(v):
    if isinstance(v, bool) or v is None:
        return v
    if isinstance(v, float):
        return float(f"{v:.6g}")
    return v


def article_runs(results_dir: Path) -> set[str]:
    p = Path(results_dir) / ARTICLE_RUNS
    return set(json.loads(p.read_text()).get("runs") or []) if p.is_file() else set()


def count_runs(plans: list[dict]) -> dict:
    """Single inference runs = result files; one file is one input through one system (library and version, model,
    backend, phone). Warm-ups are result files too and are counted apart."""
    files = sum(r["results"] for r in plans)
    warm = sum(r["warmups"] for r in plans)
    return {"resultFiles": files, "warmups": warm, "timedRuns": files - warm, "withError": sum(r["errors"] for r in plans)}


def one_pass_per_system(summary: list[dict]) -> int:
    """Timed runs when every system x dataset is counted once: for each (phone, dataset, tool, adapter, model,
    backend) the latest run that measured it, and the subsets of a dataset counted once (they share the runs)."""
    per: dict[tuple, dict[str, int]] = {}
    for r in summary:
        key = (r["phone"], r["dataset"], r["tool"], r["adapterId"], r["modelId"], r["backend"])
        d = per.setdefault(key, {})
        d[r["run"]] = max(d.get(r["run"], 0), r["attempts"] or 0)
    return sum(v[max(v)] for v in per.values())


def run_kind(name: str) -> str:
    if name.endswith(("-checks", "-smoke")):
        return "checks"
    if name.endswith("-failed"):
        return "failed"
    return "measure"


def load_plans(run: Path) -> dict[str, dict]:
    """planId -> plan document, for the plan files kept in the run."""
    out = {}
    for p in sorted(run.rglob("plans/*.json")):
        try:
            d = json.loads(p.read_text())
        except Exception:
            continue
        if isinstance(d, dict) and isinstance(d.get("steps"), list) and d.get("planId"):
            out.setdefault(d["planId"], d)
    return out


def step_options(plan: dict | None, adapter: str | None = None, model: str | None = None) -> list[dict] | None:
    """The steps of a plan without their inputs (adapter, model, backend, load and run options); None = no plan file."""
    if plan is None:
        return None
    steps = [{k: v for k, v in st.items() if k != "inputs"} for st in plan["steps"] if isinstance(st, dict)]
    if adapter is not None:
        steps = [st for st in steps if st.get("adapterId") == adapter and (model is None or st.get("modelId") == model)]
    return steps


def summary_rows(run: Path, results_dir: Path, manifest: Path) -> list[dict]:
    args = SimpleNamespace(runs=[str(run)], phones=None, tasks=None, scores=None, smoke=False, manifest=str(manifest),
                           dev_level=None, catalog=None)
    c = collect(args)
    plans = load_plans(run)
    by_plan = scores_by_plan(run)
    rows = []
    for (ph, task, subset), pts in sorted(c["units"].items(), key=lambda kv: (kv[0][0], kv[0][1], str(kv[0][2]))):
        for p in pts:
            g, s = p.group, p.group.sys
            plan_ids = sorted({r.data.get("planId") or "" for r in g.results})
            variants = {json.dumps(step_options(plans.get(pid), s.get("adapterId"), s.get("modelId")), sort_keys=True)
                        for pid in plan_ids}
            dirs = sorted({str(r.path.parent.relative_to(results_dir)) for r in g.results})
            row = {"run": run.name, "runKind": run_kind(run.name), "phone": phone_label(ph), "platform": s.get("platform"),
                   "task": task, "dataset": g.dataset, "subset": subset or "", "tool": s.get("tool"),
                   "toolVersion": s.get("toolVersion"), "adapterId": s.get("adapterId"), "variant": s.get("variant"),
                   "family": s.get("family"), "modelId": s.get("modelId"), "modelName": s.get("modelName"),
                   "quant": s.get("quant"), "sizeClass": g.size_class, "backend": s.get("backend"),
                   "backendRequested": s.get("backendRequested"), "items": g.items, "attempts": g.attempts,
                   "failed": g.failed,
                   "failuresPct": round(100 * g.failure_rate, 2) if g.failure_rate is not None else None}
            for m in CSV_METRICS:
                row[m] = _num(g.stats[m]["median"])
            q = p.quality or {}
            ci = q.get("ci95") or [None, None]
            row.update({"memMetric": g.mem_metric, "qualityMetric": q.get("metric"), "quality": _num(q.get("value")),
                        "quality_ci95_lo": _num(ci[0]), "quality_ci95_hi": _num(ci[1]),
                        "qualityHigherIsBetter": q.get("higherIsBetter"),
                        "qualityN": (p.entry or {}).get("n", {}).get("scored") if p.entry else None,
                        "qualitySource": "scores.json" if q.get("value") is not None else "",
                        "flagsFailing": ";".join(p.flag_ids) or "", "plans": len(plan_ids),
                        "planVariants": len(variants), "resultsDir": ";".join(dirs)})
            if row["quality"] is None and len(plan_ids) == 1 and len(dirs) == 1:
                # a row that is one plan: take the score computed for that plan alone
                recs = [r for r in by_plan.get((Path(dirs[0]).name, plan_ids[0]), []) if r["subset"] == (subset or "all")]
                same = [r for r in recs if r["dataset"] == g.dataset]
                recs = same or recs
                if len(recs) == 1:
                    r = recs[0]
                    row.update({"qualityMetric": r["metric"], "quality": r["value"], "quality_ci95_lo": r["lo"],
                                "quality_ci95_hi": r["hi"], "qualityN": r["n"], "qualitySource": "scores-by-plan.json",
                                "qualityHigherIsBetter": not LOWER_IS_BETTER.search(r["metric"] or "")})
            if len(variants) > 1 and row["quality"] is not None:
                # scores.json pools the plans of a system; with different options per plan the pooled score is no result
                row.update({"quality": None, "quality_ci95_lo": None, "quality_ci95_hi": None, "qualityN": None,
                            "flagsFailing": "", "qualitySource": "per plan: plans.csv"})
            rows.append(row)
    return rows


def _peak_above_baseline(mem: dict) -> float | None:
    """max(peakMb, loadedMb) - baselineMb, the report's memPeakMb (the sampled peak can miss the load spike)."""
    vals = [v for v in (mem.get("peakMb"), mem.get("loadedMb")) if isinstance(v, (int, float))]
    base = mem.get("baselineMb")
    return max(vals) - base if vals and isinstance(base, (int, float)) else None


def _median(values: list) -> float | None:
    v = [x for x in values if isinstance(x, (int, float)) and not isinstance(x, bool)]
    return _num(float(statistics.median(v))) if v else None


def scores_by_plan(run: Path) -> dict[tuple, list[dict]]:
    """(device, planId) -> primary scores of that plan from scores-by-plan.json."""
    p = run / "scores-by-plan.json"
    if not p.is_file():
        return {}
    doc = json.loads(p.read_text())
    out: dict[tuple, list[dict]] = {}
    for rec in (doc.get("plans") if isinstance(doc, dict) else doc) or []:
        recs = []
        for sc in rec.get("scores") or []:
            m = (sc.get("metrics") or {}).get(sc.get("primaryMetric")) or {}
            if m.get("value") is None:
                continue
            ci = m.get("ci95") or [None, None]
            recs.append({"dataset": sc.get("dataset"), "subset": sc.get("subset"), "metric": sc.get("primaryMetric"),
                         "value": _num(m["value"]), "lo": _num(ci[0]), "hi": _num(ci[1]),
                         "n": (sc.get("n") or {}).get("scored")})
        out[(rec.get("device"), rec.get("planId"))] = recs
    return out


def _score_text(recs: list[dict]) -> str:
    return "; ".join(f"{r['dataset']}/{r['subset']} {r['metric']}={r['value']}"
                     + (f" [{r['lo']}, {r['hi']}]" if r["lo"] is not None else "") for r in recs)


def plan_rows(run: Path) -> list[dict]:
    warm: list = []
    results, _ = load_results([run], warm)
    by: dict[tuple, list] = defaultdict(list)
    for r in results + warm:
        rel = r.path.relative_to(run).parts
        device = next((x for x in rel[:-1] if DEVICE_DIR.match(x)), "")
        sub = "/".join(x for x in rel[:-1] if x != device)
        by[(device, sub, r.data.get("planId") or "")].append(r)
    scores = scores_by_plan(run)
    plans = load_plans(run)
    rows = []
    for (device, sub, plan), rs in sorted(by.items()):
        datas = [r.data for r in rs]
        ok = [r.data for r in rs if not r.warmup and not r.error]
        t = lambda k: _median([(d.get("timing") or {}).get(k) for d in ok])  # noqa: E731
        base = run / device if not sub else run / sub / device
        th = {}
        for cand in (run / device / "thermal" / plan / "thermal.json", base / "thermal" / plan / "thermal.json"):
            if cand.is_file():
                try:
                    th = json.loads(cand.read_text())
                except Exception:
                    th = {}
                break
        ts = sorted(d.get("ts") for d in datas if d.get("ts"))
        uniq = lambda vals: ";".join(sorted({str(v) for v in vals if v}))  # noqa: E731
        rows.append({
            "run": run.name, "runKind": run_kind(run.name), "device": device, "subdir": sub, "planId": plan,
            "mode": uniq(d.get("mode") for d in datas), "adapterId": uniq(d.get("adapterId") for d in datas),
            "tool": uniq(d.get("tool") for d in datas), "toolVersion": uniq(d.get("toolVersion") for d in datas),
            "modelId": uniq((d.get("model") or {}).get("id") for d in datas),
            "backend": uniq((d.get("backend") or {}).get("kind") for d in datas),
            "datasets": uniq((d.get("input") or {}).get("dataset") for d in datas),
            "results": len(rs), "warmups": sum(1 for r in rs if r.warmup), "errors": sum(1 for r in rs if r.error),
            "e2eMs": t("e2eMs"), "ttftMs": t("ttftMs"), "loadColdMs": t("loadColdMs"),
            "memPeakMb": _median([_peak_above_baseline(d.get("memory") or {}) for d in ok]),
            "thermalStart": (th.get("start") or {}).get("state") if isinstance(th.get("start"), dict) else None,
            "thermalEnd": (th.get("end") or {}).get("state") if isinstance(th.get("end"), dict) else None,
            "firstTs": ts[0] if ts else None, "lastTs": ts[-1] if ts else None,
            "scores": _score_text(scores.get((device, plan), [])),
            "description": (plans.get(plan) or {}).get("description"),
            "settings": json.dumps({"plan": (plans.get(plan) or {}).get("settings"), "steps": step_options(plans.get(plan))},
                                   sort_keys=True) if plan in plans else "",
        })
    return rows


def _csv(rows: list[dict], columns: list[str]) -> str:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=columns, lineterminator="\n")
    w.writeheader()
    for r in rows:
        w.writerow({k: ("" if r.get(k) is None else r.get(k)) for k in columns})
    return buf.getvalue()


def make(results_dir: Path, manifest: Path = DEFAULT_MANIFEST) -> dict[str, str]:
    """The three files as text, keyed by file name."""
    results_dir = Path(results_dir).resolve()
    runs_root = results_dir / "runs"
    in_article = article_runs(results_dir)
    summary, plans, runs = [], [], []
    for run in sorted(p for p in runs_root.iterdir() if p.is_dir()):
        pr = plan_rows(run)
        sr = summary_rows(run, results_dir, manifest) if pr else []
        for r in sr + pr:
            r["inArticle"] = run.name in in_article
        summary += sr
        plans += pr
        per_device = Counter()
        for r in pr:
            per_device[r["device"]] += r["results"] - r["warmups"]
        runs.append({
            "run": run.name, "kind": run_kind(run.name), "inArticle": run.name in in_article, "resultsPerDevice": dict(sorted(per_device.items())),
            "plans": len(pr), "summaryRows": len(sr),
            "tools": sorted({f"{t}@{r['toolVersion']}" for r in pr for t in r["tool"].split(";") if t}),
            "hasScores": (run / "scores.json").is_file(), "hasScoresByPlan": (run / "scores-by-plan.json").is_file(),
            "hasReport": (run / "report" / "report.md").is_file(), "hasReadme": (run / "README.md").is_file(),
        })
    metric_cols = list(CSV_METRICS)
    scols = [c for c in SUMMARY_COLUMNS if c != "<metric>"]
    i = scols.index("memMetric")
    scols = scols[:i] + metric_cols + scols[i:]
    index = {
        "schema": INDEX_SCHEMA,
        "files": {SUMMARY: "one row per run x system x dataset x subset", PLANS: "one row per run x device x plan"},
        "counts": {"runs": len(runs), "summaryRows": len(summary), "planRows": len(plans),
                   "timedResults": sum(sum(r["resultsPerDevice"].values()) for r in runs)},
        "inferenceRuns": {
            "definition": "One inference run is one result file: one input through one system (library and version, "
                          "model, backend, phone). timedRuns leaves out the warm-up runs. onePassPerSystem (article "
                          "runs only) counts every system x dataset once, by its latest run; the difference to "
                          "timedRuns are repeats of the same system: reruns on a cool phone, re-exported model "
                          "files, the first pass.",
            "allRuns": count_runs(plans),
            "articleRuns": {**count_runs([r for r in plans if r["inArticle"]]),
                            "onePassPerSystem": one_pass_per_system([r for r in summary if r["inArticle"]])},
        },
        "summaryColumns": SUMMARY_COLUMNS, "metricColumns": metric_cols, "planColumns": PLAN_COLUMNS, "runs": runs,
    }
    return {SUMMARY: _csv(summary, scols), PLANS: _csv(plans, list(PLAN_COLUMNS)),
            INDEX: json.dumps(index, indent=1) + "\n"}


def write(results_dir: Path, manifest: Path = DEFAULT_MANIFEST) -> dict:
    files = make(results_dir, manifest)
    for name, text in files.items():
        (Path(results_dir) / name).write_text(text)
    return {"files": [str(Path(results_dir) / n) for n in files], **json.loads(files[INDEX])["counts"]}


def check(results_dir: Path, manifest: Path = DEFAULT_MANIFEST) -> list[str]:
    """Names of the index files that differ from a fresh build (empty = up to date)."""
    files = make(results_dir, manifest)
    stale = []
    for name, text in files.items():
        p = Path(results_dir) / name
        if not p.is_file() or p.read_text() != text:
            stale.append(name)
    return stale
