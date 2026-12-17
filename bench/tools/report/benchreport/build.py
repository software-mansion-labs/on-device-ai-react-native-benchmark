"""`build` and `check`: assemble groups, charts, tables, developer-level tables, deviations and report.md."""
from __future__ import annotations

import csv
import datetime as _dt
import json
from pathlib import Path

from . import REPORT_VERSION
from .charts import render as render_chart
from .charts import tool_colors
from .devlevel import DEV_TIME_CAVEAT, load_dev_level, render_platform
from .deviations import render as render_deviations
from .groups import Group, Point, chart_units, finalize, fmt, fmt_quality, unmatched_entries
from .load import (dataset_of, display_label, load_driver_logs, load_manifest, load_results, load_scores, load_thermal_files, phone_label,
                   phone_slug)
from .stats import BOOTSTRAP_RESAMPLES, BOOTSTRAP_SEED, derive, describe
from .tasks import METRIC_LABELS, NO_CI_METRICS, QUALITY_BARS, RANGE_METRICS, X_METRICS, task_conf, task_for

CSV_METRICS = ("e2eMs", "ttftMs", "loadColdMs", "loadWarmMs", "engineMs", "prefillMs", "decodeMs", "firstAudioMs",
               "rtf", "tailLatencyMs", "wps", "prefillTokPerS", "decodeTokPerS", "tokensIn", "tokensOut",
               "memLoadedMb", "memPeakMb", "memPeakRawMb", "memDisposedMb")
BY_INPUT_METRICS = ("e2eMs", "ttftMs", "wps")   # per-input table default; a task may set its own `byInput`
# results-by-input.csv has one column set for every task (union of all per-input metrics)
BY_INPUT_CSV_METRICS = ("e2eMs", "ttftMs", "wps", "prefillTokPerS", "decodeTokPerS", "tokensIn", "tokensOut", "memPeakMb")

FORMULAS = [
    "Latency statistics use runs without `error` (a sanity fail is still timed); warm-ups (`repeat.warmup`) are dropped.",
    "Median, p90 (linear interpolation) and IQR = p75 - p25 over all timed runs of a group; 95 % CI of the median: "
    f"percentile bootstrap, {BOOTSTRAP_RESAMPLES} resamples, numpy default_rng seed {BOOTSTRAP_SEED}; the resampling "
    "unit is the input item when a group has >= 2 items (repeats of one input are correlated), else the run. "
    "No CI with fewer than 2 values.",
    "Failures % = runs with `error` or `sanity: fail` / all non-warm-up runs of the group.",
    "Words per second = whitespace words of the answer (`output.text`; structured `output.raw`; `<think>` removed) / "
    "generation time, generation time = e2eMs - ttftMs (harness clock) when ttftMs exists, else library decodeMs, "
    "else e2eMs; the basis is listed per group. Words, never tokens (plan 3).",
    "Token speeds (engine task only; tokens/s is fair there between rows of the same model, because those runtimes "
    "share the model and tokenizer, plan 2; across models the tokenizers differ): prefill tok/s = `tokens.in` / ttft s, else / library `prefillMs` when ttftMs is missing; decode tok/s = "
    "(`tokens.out` - 1) / (e2eMs - ttftMs) s, else / library `decodeMs` when ttftMs is missing (the first token belongs "
    "to the prefill); the basis is listed per group. Not computed when `tokens.source` is `estimate`, `tokens.in` is "
    "missing (prefill) or `tokens.out` < 2 (decode). `tokens in` / `tokens out` = recorded counts, median (min-max per "
    "input), so an output shorter than the planned 256 new tokens is visible; `< 256` marks an input where any run "
    "produced fewer.",
    "RTF = e2eMs / audio length (`input.durationMs`, else `output.audioDurationMs`; TTS: synthesised audio length).",
    "Sustained (column `sustained r1/r10`, CSV `sustained`) = e2e(run 1) / e2e(run 10) of one input with >= 10 "
    "timed repeats in `repeat.index` order, median over inputs (plan 1: speed of run 10 / run 1; < 1 = run 10 slower); "
    "shown when a group has such an input.",
    "Per input (latency-only tasks): the pooled row of a group mixes inputs; `tables/results.md` lists each input under "
    "the pooled table and `tables/results-by-input.csv` has every group x input, with the same statistics (one item: "
    "the CI resamples the runs). Charts stay pooled.",
    "Memory = loaded / peak / disposed minus `memory.baselineMb` of the same result (iOS phys_footprint, Android PSS). "
    "The `mem MB max(peak, loaded)` column (CSV `memPeakMb`) is max(peakMb, loadedMb) - baseline per result: the "
    "sampled `peakMb` is below `loadedMb` in many results (probe cadence misses the load spike; counted in "
    "deviations.md), so the raw peak understates memory; the raw value is CSV `memPeakRawMb`.",
    "Size class (plan 3): S <= 1B params (or <= 700 MB on disk), M <= 2.5B (<= 1.8 GB), L <= 4B (<= 3 GB), System = OS "
    "model; params from `bench/data/models/manifest.json`, file size when params are missing; > 4B is shown as `>L`.",
    "Quality = the scorer's primary metric with its bootstrap CI (`scores.json`); flags failing in any subset of the "
    "same scorer task mark the system in every chart of that task (hollow marker, `[!flag]` suffix).",
    "Pareto front: points not dominated in (lower latency, better quality), drawn as a step line; computed over all "
    "points including flagged ones.",
]


def _match(values: list[str], wanted: list[str] | None) -> bool:
    if not wanted:
        return True
    vals = [str(v).lower() for v in values if v is not None]
    return any(w.lower() in v for w in wanted for v in vals)


def collect(args) -> dict:
    runs = [Path(r) for r in args.runs]
    warmups: list = []
    results, load_stats = load_results(runs, warmups)
    on_phone = lambda r: _match([(r.data.get("phone") or {}).get("model"), (r.data.get("phone") or {}).get("platform")], args.phones)  # noqa: E731
    results = [r for r in results if on_phone(r)]
    # warm-ups never enter the statistics; deviations.md lists their errors and counts them in the gap checks
    warmups = [r for r in warmups if on_phone(r) and _match([task_for(r.data.get("family"), dataset_of(r.data)),
                                                             r.data.get("family")], args.tasks)]
    # `--scores` without a value (const "") means the default <first runs dir>/scores.json, also in smoke mode
    scores_path = Path(args.scores) if args.scores else (runs[0] / "scores.json")
    scores = None if args.smoke and args.scores is None else load_scores(scores_path if scores_path.is_file() else None)
    manifest = load_manifest(Path(args.manifest) if args.manifest else None)
    from .groups import build_groups
    groups = build_groups(results, manifest)
    groups = [g for g in groups if _match([g.task, g.sys.get("family"), task_conf(g.task).get("scorer")], args.tasks)]
    kept = {id(r) for g in groups for r in g.results}
    results = [r for r in results if id(r) in kept]
    units = chart_units(groups, scores)
    dev_docs, dev_problems = load_dev_level(Path(args.dev_level) if args.dev_level else None)
    catalog = None
    if args.smoke and args.catalog and Path(args.catalog).is_file():
        catalog = json.loads(Path(args.catalog).read_text())
    missing_q = []
    for (ph, task, subset), pts in units.items():
        if subset is not None:
            missing_q += [p.group for p in pts if p.quality is None and p.group not in missing_q]
    return {"runs": runs, "results": results, "loadStats": load_stats, "scores": scores,
            "scoresPath": scores_path if scores else None, "manifest": manifest, "groups": groups, "units": units,
            "devDocs": dev_docs, "devProblems": dev_problems, "catalog": catalog, "missingQuality": missing_q,
            "logs": load_driver_logs(runs), "thermal": load_thermal_files(runs), "warmups": warmups}


# ------------------------------------------------------------------------------------------------- tables

def _ci(st: dict) -> str:
    ci = st.get("ci95")
    return f"[{fmt(ci[0])}, {fmt(ci[1])}]" if ci else ""


def csv_rows(units: dict) -> list[dict]:
    rows = []
    for (ph, task, subset), pts in sorted(units.items(), key=lambda kv: (kv[0][0], kv[0][1], str(kv[0][2]))):
        for p in pts:
            g = p.group
            s = g.sys
            row = {"phone": phone_label(ph), "platform": s.get("platform"), "task": task,
                   "dataset": g.dataset, "subset": subset or "", "tool": s.get("tool"),
                   "toolVersion": s.get("toolVersion"), "adapterId": s.get("adapterId"), "variant": s.get("variant"),
                   "family": s.get("family"), "modelId": s.get("modelId"), "modelName": s.get("modelName"),
                   "quant": s.get("quant"), "sizeClass": g.size_class, "sizeBasis": g.size_basis,
                   "licence": g.licence, "backend": s.get("backend"), "backendRequested": s.get("backendRequested"),
                   "isSimulator": s.get("isSimulator"), "items": g.items, "attempts": g.attempts,
                   "failed": g.failed, "errors": g.errors,
                   "failuresPct": round(100 * g.failure_rate, 2) if g.failure_rate is not None else None}
            for m in CSV_METRICS:
                st = g.stats[m]
                ci = st.get("ci95") or [None, None]
                row.update({f"{m}_n": st["n"], f"{m}_median": st["median"], f"{m}_ci95_lo": ci[0],
                            f"{m}_ci95_hi": ci[1], f"{m}_p90": st["p90"], f"{m}_iqr": st["iqr"]})
            row["wpsBasis"] = "/".join(g.wps_basis)
            row["prefillBasis"] = "/".join(g.prefill_basis)
            row["decodeBasis"] = "/".join(g.decode_basis)
            row["sustained"] = g.sustained.get("value")
            row["sustainedInputs"] = g.sustained.get("inputs")
            row["memMetric"] = g.mem_metric
            row["memStale"] = g.mem_stale
            q = p.quality or {}
            row.update({"qualityMetric": q.get("metric"), "quality": q.get("value"),
                        "quality_ci95_lo": (q.get("ci95") or [None, None])[0],
                        "quality_ci95_hi": (q.get("ci95") or [None, None])[1],
                        "qualityHigherIsBetter": q.get("higherIsBetter"),
                        "qualityN": (p.entry or {}).get("n", {}).get("scored") if p.entry else None,
                        "flagsFailing": ";".join(p.flag_ids) or "",
                        "systemLabel": g.label})
            rows.append(row)
    return rows


def md_table(task: str, pts: list[Point]) -> list[str]:
    conf = task_conf(task)
    x = conf["x"]
    has_q = any(p.quality for p in pts)
    has_wps = conf.get("wps", True) and any(p.group.stats["wps"]["n"] for p in pts)
    head = ["System", "Size", "n", "Fail %", f"{x} median [95 % CI]", "p90", "IQR", "load warm ms"]
    extra = [m for m in task_conf(task).get("extra", ()) if any(p.group.stats[m]["n"] for p in pts)]
    if x != "e2eMs":
        head.append("e2e ms")
    head += [f"{METRIC_LABELS.get(m, m)} median" for m in extra]
    if has_wps:
        head.append("words/s")
    has_sus = any(p.group.sustained.get("value") is not None for p in pts)
    if has_sus:
        head.append("sustained r1/r10")
    head += ["mem MB max(peak, loaded)"]
    if has_q:
        head += ["Quality [95 % CI]", "Flags"]
    L = ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    for p in sorted(pts, key=lambda p: (p.group.stats[x]["median"] is None, p.group.stats[x]["median"] or 0)):
        g, st = p.group, p.group.stats[x]
        cells = [display_label(g.sys).replace("|", "/"), g.size_class, str(st["n"]),
                 fmt(100 * g.failure_rate) if g.failure_rate is not None else "–",
                 f"{fmt(st['median'])} {_ci(st)}".strip(), fmt(st["p90"]), fmt(st["iqr"]),
                 fmt(g.stats["loadWarmMs"]["median"])]
        if x != "e2eMs":
            cells.append(fmt(g.stats["e2eMs"]["median"]))
        cells += [fmt(g.stats[m]["median"]) + _basis(g, m) for m in extra]
        if has_wps:
            cells.append(fmt(g.stats["wps"]["median"]) + (f" ({'/'.join(g.wps_basis)})" if g.wps_basis else ""))
        if has_sus:
            sus = g.sustained
            cells.append(f"{fmt(sus['value'])} ({sus['inputs']} input{'s' if sus['inputs'] != 1 else ''})"
                         if sus.get("value") is not None else "–")
        cells.append(fmt(g.stats["memPeakMb"]["median"]) + (" (stale)" if g.mem_stale else ""))
        if has_q:
            q = p.quality
            if q:
                ci = q.get("ci95")
                cells.append(f"{q['metric']} {fmt_quality(q['value'], q.get('unit'))}"
                             + (f" [{fmt_quality(ci[0], q.get('unit'))}, {fmt_quality(ci[1], q.get('unit'))}]" if ci else ""))
            else:
                cells.append("no quality entry")
            cells.append(", ".join(p.flag_ids) or "")
        L.append("| " + " | ".join(cells) + " |")
    return L


def _basis(g: Group, metric: str) -> str:
    basis = {"prefillTokPerS": g.prefill_basis, "decodeTokPerS": g.decode_basis}.get(metric)
    return f" ({'/'.join(basis)})" if basis else ""


def by_input(g: Group, metrics: tuple = BY_INPUT_CSV_METRICS) -> list[tuple[str, dict]]:
    """(item, {metric: describe()}) for every input of a group; latency from runs without `error`. Count metrics
    (RANGE_METRICS) also get `min` / `max`."""
    items: dict[str, list] = {}
    for r in g.results:
        items.setdefault(r.item, []).append(r)
    out = []
    for item in sorted(items):
        rs = items[item]
        der = [derive(r) for r in rs if not r.error]
        st = {}
        for m in metrics:
            vals = [d[m] for d in der if d.get(m) is not None]
            st[m] = describe({item: vals})
            if m in RANGE_METRICS:
                st[m]["min"], st[m]["max"] = (min(vals), max(vals)) if vals else (None, None)
        st["_attempts"], st["_failed"] = len(rs), sum(1 for r in rs if r.failed)
        out.append((item, st))
    return out


def _by_input_cell(m: str, st: dict, target_out: int | None = None) -> str:
    cell = fmt(st["median"])
    if m in RANGE_METRICS and st.get("min") is not None and st["min"] != st["max"]:
        cell = f"{cell} ({fmt(st['min'])}-{fmt(st['max'])})"
    if m == "tokensOut" and target_out and st.get("min") is not None and st["min"] < target_out:
        cell += f" < {target_out}"
    return cell if m in NO_CI_METRICS else f"{cell} {_ci(st)}".strip()


def by_input_md(pts: list[Point], task: str | None = None) -> list[str]:
    metrics = task_conf(task).get("byInput", BY_INPUT_METRICS) if task else BY_INPUT_METRICS
    target_out = task_conf(task).get("targetTokensOut") if task else None
    head = ["System", "Input", "n", "Fail %"] + [
        f"{METRIC_LABELS.get(m, m)} median" + ("" if m in NO_CI_METRICS else " [95 % CI]")
        + (" (min-max)" if m in RANGE_METRICS else "") for m in metrics]
    L = ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    for p in pts:
        for item, st in by_input(p.group, metrics + ("e2eMs",)):
            fail = fmt(100 * st["_failed"] / st["_attempts"]) if st["_attempts"] else "–"
            L.append("| " + " | ".join([display_label(p.group.sys).replace("|", "/"), item, str(st["e2eMs"]["n"]), fail]
                                       + [_by_input_cell(m, st[m], target_out) for m in metrics]) + " |")
    return L


def by_input_rows(units: dict) -> list[dict]:
    rows = []
    for (ph, task, subset), pts in sorted(units.items(), key=lambda kv: (kv[0][0], kv[0][1], str(kv[0][2]))):
        if task_conf(task).get("scorer"):
            continue
        for p in pts:
            for item, st in by_input(p.group):
                row = {"phone": phone_label(ph), "task": task, "dataset": p.group.dataset, "input": item,
                       "systemLabel": p.group.label, "display": display_label(p.group.sys),
                       "attempts": st["_attempts"], "failed": st["_failed"]}
                for m in BY_INPUT_CSV_METRICS:
                    ci = st[m].get("ci95") or [None, None]
                    row.update({f"{m}_n": st[m]["n"], f"{m}_median": st[m]["median"], f"{m}_ci95_lo": ci[0],
                                f"{m}_ci95_hi": ci[1], f"{m}_p90": st[m]["p90"], f"{m}_iqr": st[m]["iqr"]})
                    if m in RANGE_METRICS:
                        row.update({f"{m}_min": st[m]["min"], f"{m}_max": st[m]["max"]})
                rows.append(row)
    return rows


def quality_rule_note(task: str) -> list[str]:
    rule = task_conf(task).get("qualityRule")
    if not rule:
        return []
    bar = next((f"{a}: {b}" for a, b, c_ in QUALITY_BARS if c_ == rule), rule)
    return [f"Quality bar `{rule}` (plan 6, {bar}) is not evaluated here: these runs are speed only, the GSM8K / "
            "IFEval quality of the same model per runtime comes from the task level (gsm8k / ifeval sections).", ""]


def speed_units(pts: list[Point], manifest: dict) -> dict[str, list[Point]]:
    """Engine speed charts: input item -> points of per-input groups (pooled TTFT would mix prompt lengths), with
    the task's `speedChart` metric (decode tok/s, higher = better) on the y axis in place of quality. Groups with
    failed runs carry a `failed runs` flag (hollow marker)."""
    out: dict[str, list[Point]] = {}
    for p in pts:
        metric = task_conf(p.task).get("speedChart")
        items: dict[str, list] = {}
        for r in p.group.results:
            items.setdefault(r.item, []).append(r)
        for item, rs in sorted(items.items()):
            gi = Group(sys=p.group.sys, dataset=p.group.dataset, results=rs)
            finalize(gi, manifest)
            st = gi.stats[metric]
            q = ({"metric": METRIC_LABELS.get(metric, metric), "value": st["median"], "ci95": st["ci95"],
                  "higherIsBetter": True, "unit": None} if st["median"] is not None else None)
            flags = [{"id": f"{gi.failed}/{gi.attempts} failed runs", "pass": False}] if gi.failed else []
            out.setdefault(item, []).append(Point(gi, p.task, item, q, None, flags))
    return out


# ------------------------------------------------------------------------------------------------- build

def build(args) -> dict:
    c = collect(args)
    out = Path(args.out) if args.out else Path(args.runs[0]) / "report"
    (out / "charts").mkdir(parents=True, exist_ok=True)
    (out / "tables").mkdir(parents=True, exist_ok=True)
    groups, units = c["groups"], c["units"]
    task_tools: dict[str, set] = {}
    for g in groups:
        task_tools.setdefault(g.task, set()).add(str(g.sys.get("tool")))
    written: list[Path] = []

    # charts per task per phone (per scored subset)
    chart_index: dict[tuple, list[Path]] = {}
    unplotted: dict[tuple, list[Point]] = {}
    if not args.no_charts:
        for (ph, task, subset), pts in sorted(units.items(), key=lambda kv: (kv[0][0], kv[0][1], str(kv[0][2]))):
            conf = task_conf(task)
            x = conf["x"]
            colors = tool_colors(sorted(task_tools.get(task, set())))
            if conf.get("speedChart"):
                files, missing = [], []
                ylab = METRIC_LABELS.get(conf["speedChart"], conf["speedChart"])
                for item, ipts in speed_units(pts, c["manifest"]).items():
                    title = f"{conf['title']} / {item} | {phone_label(ph)}"
                    sub = (f"y: median {ylab} (up = faster), x: {X_METRICS.get(x, x)}; {len(ipts)} system(s); "
                           "no quality bar at this level" + ("; SMOKE, not measurements" if args.smoke else ""))
                    slug = f"{phone_slug(ph)}__{task.replace('/', '_')}__{item}"
                    f_, m_ = render_chart(title, sub, ipts, x, X_METRICS.get(x, x), colors, out / "charts" / slug,
                                          hollow_label="hollow = has failed runs", pareto_label="Pareto front (speed)")
                    files += f_
                    missing += [q for q in m_ if all(q.group.sys != z.group.sys for z in missing)]
                chart_index[(ph, task, subset)] = files
                unplotted[(ph, task, subset)] = missing
                written += files
                continue
            title = f"{conf['title']}{' / ' + subset if subset else ''} | {phone_label(ph)}"
            nq = sum(1 for p in pts if p.quality)
            sub = (f"x: {X_METRICS.get(x, x)}; {len(pts)} system(s), {nq} with quality"
                   + ("; SMOKE, not measurements" if args.smoke else ""))
            slug = f"{phone_slug(ph)}__{task.replace('/', '_')}{'__' + subset if subset else ''}"
            files, missing = render_chart(title, sub, pts, x, X_METRICS.get(x, x), colors, out / "charts" / slug)
            chart_index[(ph, task, subset)] = files
            unplotted[(ph, task, subset)] = missing
            written += files

    # tables
    rows = csv_rows(units)
    with open(out / "tables" / "results.csv", "w", newline="") as f:
        if rows:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
    written.append(out / "tables" / "results.csv")
    brows = by_input_rows(units)
    with open(out / "tables" / "results-by-input.csv", "w", newline="") as f:
        if brows:
            w = csv.DictWriter(f, fieldnames=list(brows[0].keys()))
            w.writeheader()
            w.writerows(brows)
    written.append(out / "tables" / "results-by-input.csv")
    md = ["# Results with 95 % CIs", ""]
    for (ph, task, subset), pts in sorted(units.items(), key=lambda kv: (kv[0][0], kv[0][1], str(kv[0][2]))):
        md += [f"## {phone_label(ph)}: {task_conf(task)['title']}{' / ' + subset if subset else ''}", ""]
        md += md_table(task, pts) + [""]
        if not task_conf(task).get("scorer"):
            md += ["Per input (the pooled medians above mix inputs, e.g. first-call overhead on the first prompt):", ""]
            md += by_input_md(sorted(pts, key=lambda p: display_label(p.group.sys)), task) + [""]
        md += quality_rule_note(task)
    (out / "tables" / "results.md").write_text("\n".join(md))
    written.append(out / "tables" / "results.md")

    platforms = sorted({g.sys.get("platform") for g in groups if g.sys.get("platform")} |
                       {d["platform"] for d in c["devDocs"]})
    for pf in platforms:
        p = out / "tables" / f"developer-level-{pf}.md"
        p.write_text(render_platform(pf, c["devDocs"]))
        written.append(p)

    dev_md, dev_summary = render_deviations(c["results"], groups, c["logs"], c["thermal"], c["catalog"], c["scores"],
                                            args.smoke, c["missingQuality"], warmups=c["warmups"], roots=c["runs"])
    (out / "deviations.md").write_text(dev_md)
    written.append(out / "deviations.md")

    report = render_report(args, c, out, chart_index, unplotted, platforms, dev_summary)
    (out / "report.md").write_text(report)
    written.append(out / "report.md")
    summary = {"reportVersion": REPORT_VERSION, "out": str(out), "groups": len(groups), "charts": len(chart_index),
               "files": [str(p.relative_to(out)) for p in written], "deviations": dev_summary,
               "loadStats": c["loadStats"]}
    (out / "summary.json").write_text(json.dumps(summary, indent=1))
    return summary


def render_report(args, c, out: Path, chart_index, unplotted, platforms, dev_summary) -> str:
    groups, units = c["groups"], c["units"]
    phones = sorted({g.phone for g in groups})
    ls = c["loadStats"]
    L = [f"# Benchmark report{' (SMOKE)' if args.smoke else ''}", "",
         f"Generated {_dt.datetime.now().astimezone().isoformat(timespec='seconds')} by `bench/tools/report` "
         f"{REPORT_VERSION}. Input: {', '.join(f'`{r}`' for r in c['runs'])}. "
         f"{ls['results']} results ({ls['warmupSkipped']} warm-ups skipped, {ls['notResult']} non-result JSONs, "
         f"{ls['unreadable']} unreadable) in {len(groups)} groups (system x dataset). "
         + (f"Quality: `{c['scoresPath']}`." if c["scores"] else "Quality: none (no `scores.json`)."), ""]
    if args.smoke:
        L += ["> Smoke runs: single runs of built-in smoke inputs, no quality scores, no CIs for n = 1. They show that "
              "a path works and which fields are filled; they are not measurements. Simulator and emulator numbers "
              "are never results.", ""]
    L += ["## Quality bars (plan section 6)", "", "| Level | Rule | Flag id |", "|---|---|---|"]
    L += [f"| {a} | {b} | {('`' + c_ + '`') if c_ else '–'} |" for a, b, c_ in QUALITY_BARS]
    L += ["", "## Deviations", "",
          f"{dev_summary['failedResults']} failed results in {dev_summary['failedSystems']} systems (adapter x model x backend x phone), "
          f"{dev_summary['badPlans']} plans not finished normally, {dev_summary['driverEvents']} driver "
          f"incidents, {dev_summary['gateWaits']} thermal gate waits, {dev_summary['qualityFlags']} quality bars not "
          "met. Full list: [deviations.md](deviations.md).", ""]
    L += ["## Developer level (plan section 4)", "", "> " + DEV_TIME_CAVEAT, ""]
    for pf in platforms:
        n = sum(1 for d in c["devDocs"] if d["platform"] == pf)
        L.append(f"- {pf}: [tables/developer-level-{pf}.md](tables/developer-level-{pf}.md) "
                 + (f"({n} tool(s))" if n else "(no developer-level data)"))
    seen_tools = {(g.sys.get("tool"), g.sys.get("platform")) for g in groups}
    have = {(d["tool"], d["platform"]) for d in c["devDocs"]}
    miss = sorted(f"{t}.{p}" for t, p in seen_tools - have if t and p)
    if miss:
        L.append(f"- Tools with results but no developer-level file: {', '.join(miss)}")
    for prob in c["devProblems"]:
        L.append(f"- Invalid developer-level file skipped: {prob}")
    L += ["", f"Full results table: [tables/results.md](tables/results.md), [tables/results.csv](tables/results.csv).", ""]
    for ph in phones:
        L += [f"## {phone_label(ph)}", ""]
        for (p2, task, subset), pts in sorted(units.items(), key=lambda kv: (kv[0][1], str(kv[0][2]))):
            if p2 != ph:
                continue
            conf = task_conf(task)
            yax = (f"; y axis: `{conf['scorer']}` primary metric" if conf.get("scorer") else
                   f"; y axis: median {METRIC_LABELS.get(conf['speedChart'], conf['speedChart'])}, one chart per input "
                   "(speed only)" if conf.get("speedChart") else "; latency only")
            L += [f"### {conf['title']}{' / ' + subset if subset else ''}", "",
                  f"x axis: {X_METRICS.get(conf['x'], conf['x'])}" + yax, ""]
            files = chart_index.get((ph, task, subset)) or []
            png = [f for f in files if f.suffix == ".png"]
            for f_ in png:
                alt = subset or (f_.stem.rsplit("__", 1)[-1] if conf.get("speedChart") else "")
                L += [f"![{task} {alt}](charts/{f_.name}) ([svg](charts/{f_.with_suffix('.svg').name}))", ""]
            if not png and not args.no_charts:
                L += ["No chart: no group has a value for the x metric.", ""]
            miss = unplotted.get((ph, task, subset)) or []
            if miss:
                L += ["Not plotted (no " + conf["x"] + "): " + "; ".join(display_label(p.group.sys) for p in miss), ""]
            L += md_table(task, pts) + [""]
            if conf.get("byInput"):
                L += ["Per input (the pooled row above mixes inputs):", ""]
                L += by_input_md(sorted(pts, key=lambda p: display_label(p.group.sys)), task) + [""]
            L += quality_rule_note(task)
    um = unmatched_entries(groups, c["scores"])
    if um:
        L += ["## Quality entries without latency results", ""]
        L += [f"- {e.get('task')} {e.get('dataset')}/{e.get('subset')}: {e.get('systemLabel')}" for e in um] + [""]
    L += ["## Formulas", ""] + [f"- {f}" for f in FORMULAS] + [""]
    return "\n".join(L)


def check(args) -> str:
    c = collect(args)
    groups, units = c["groups"], c["units"]
    ls = c["loadStats"]
    L = [f"inputs: {', '.join(map(str, c['runs']))}",
         f"files {ls['files']}, results {ls['results']}, warm-ups skipped {ls['warmupSkipped']}, "
         f"non-result {ls['notResult']}, unreadable {ls['unreadable']}",
         f"scores: {c['scoresPath'] or 'none'}", f"groups: {len(groups)}", ""]
    for g in groups:
        x = task_conf(g.task)["x"]
        L.append(f"  {phone_label(g.phone):38} {g.task:24} n={g.stats[x]['n']:<3} fail={g.failed}/{g.attempts:<3} "
                 f"{g.size_class:7} {g.label}")
    if c["missingQuality"]:
        L += ["", f"missing quality ({len(c['missingQuality'])} groups of scored tasks):"]
        L += [f"  {g.task} {g.label}" for g in c["missingQuality"]]
    seen = {(g.sys.get("tool"), g.sys.get("platform")) for g in groups}
    have = {(d["tool"], d["platform"]) for d in c["devDocs"]}
    miss = sorted(f"{t}.{p}.json" for t, p in seen - have if t and p)
    L += ["", f"developer-level files: {len(c['devDocs'])} valid" + (f", missing for: {', '.join(miss)}" if miss else "")]
    L += [f"  invalid: {p}" for p in c["devProblems"]]
    charts = sum((len({r.item for p in pts for r in p.group.results}) if task_conf(t).get("speedChart") else 1)
                 for (ph, t, s), pts in units.items()
                 if any(p.group.stats[task_conf(t)['x']]["median"] is not None for p in pts))
    L += [f"charts that build would write: {charts} (x2: svg + png)", f"driver logs: {len(c['logs'])}, thermal.json: {len(c['thermal'])}"]
    return "\n".join(L)
