import ast
import csv
import json
from pathlib import Path

import numpy as np
import pytest

from benchreport import load, stats
from benchreport.build import build, check
from benchreport.charts import is_hollow, short_label
from benchreport.devlevel import load_dev_level, load_schema, validate
from benchreport.groups import build_groups, chart_units
from conftest import FIX, REPO_BENCH, result
from report import main


def args_for(runs, **kw):
    import argparse
    ns = dict(runs=[str(runs)], scores=None, phones=None, tasks=None, smoke=False,
              manifest=str(load.DEFAULT_MANIFEST), dev_level=str(FIX / "developer-level"),
              catalog=str(load.DEFAULT_SMOKE_CATALOG), out=None, no_charts=False)
    ns.update(kw)
    return argparse.Namespace(**ns)


def test_system_fields_match_scorer():
    src = (REPO_BENCH / "tools" / "scoring" / "scoring" / "common.py").read_text()
    tree = ast.parse(src)
    val = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign)
               and any(getattr(t, "id", None) == "SYSTEM_FIELDS" for t in n.targets))
    assert tuple(val) == load.SYSTEM_FIELDS


SHARED_SYSTEM_DEFS = ("SYSTEM_FIELDS", "UNKNOWN_BACKENDS", "requested_backend", "_backend_ctx", "backend_defaults",
                      "system_of", "system_key", "backend_label", "system_label")


def test_system_key_code_matches_scorer():
    """The whole system-key block (backend resolution included) is a verbatim copy of the scorer's."""
    def defs(path):
        src = path.read_text()
        out = {}
        for n in ast.parse(src).body:
            name = getattr(n, "name", None) or next((getattr(t, "id", None) for t in getattr(n, "targets", [])), None)
            if name in SHARED_SYSTEM_DEFS:
                out[name] = ast.get_source_segment(src, n)
        return out
    mine = defs(Path(load.__file__))
    theirs = defs(REPO_BENCH / "tools" / "scoring" / "scoring" / "common.py")
    assert set(mine) == set(SHARED_SYSTEM_DEFS) and mine == theirs


def _failed_like_device(d, run_seg=None):
    """An errored result the way the apps write it: backend.kind unknown, no requested, backend only in the runId."""
    d["backend"] = {"kind": "unknown", "evidence": "unknown"}
    d["error"] = {"message": "load failed", "phase": "load"}
    d["sanity"] = "fail"
    d["timing"] = {"e2eMs": 0.0}
    d.pop("output", None)
    if run_seg:
        d["runId"] = d["runId"].replace("__", f"__{run_seg}__", 1)
    return d


def _mixed_failures_dir(tmp_path):
    out = tmp_path / "mixed" / "ios-iphone-17"
    out.mkdir(parents=True)
    docs = []
    llama = "qwen3-1.7b-gguf-q4_0"
    for be in ("cpu", "metal"):
        for rep in range(3):
            d = result("llama", "gsm8k", "q1", rep, e2e=1000.0 + rep)
            d["backend"] = {"kind": be, "requested": be}
            d["runId"] = f"p__llama.rn_llm__{llama}.{be}__gsm8k_q1__r{rep}"
            docs.append(d)
        for rep in (3, 4):
            d = result("llama", "gsm8k", "q1", rep)
            d["runId"] = f"p__llama.rn_llm__{llama}.{be}__gsm8k_q1__r{rep}"
            docs.append(_failed_like_device(d))
    for rep in range(3):
        docs.append(result("rne", "gsm8k", "q1", rep, e2e=2000.0))     # kind xnnpack, no requested, no runId suffix
    docs.append(_failed_like_device(result("rne", "gsm8k", "q1", 3)))
    for d in docs:
        (out / (d["runId"].replace(":", "_").replace("/", "_") + ".json")).write_text(json.dumps(d))
    return out.parent


def test_failed_results_stay_in_their_system(tmp_path):
    root = _mixed_failures_dir(tmp_path)
    results, _ = load.load_results([root])
    groups = build_groups(results, {})
    got = {(g.sys["adapterId"], g.sys["backend"]): (g.failed, g.attempts) for g in groups}
    assert got == {("llama.rn/llm", "cpu"): (2, 5), ("llama.rn/llm", "metal"): (2, 5),
                   ("react-native-executorch/llm", "xnnpack"): (1, 4)}
    assert all(g.sys["backendKind"] != "unknown" for g in groups)
    # the errored result alone (no other results to learn the default from) keeps the runId backend
    lone = load.system_of(_failed_like_device(result("llama", "gsm8k", "q1", 0), f"{'qwen3-1.7b-gguf-q4_0'}.metal"))
    assert lone["backend"] == "metal" and lone["backendRequested"] == "metal" and lone["backendKind"] == "unknown"
    assert load.backend_label({"backend": "gpu", "backendKind": "metal"}) == "gpu (metal)"
    assert load.backend_label({"backend": "cpu", "backendKind": "cpu"}) == "cpu"
    s = build(args_for(root, out=str(tmp_path / "rep"), no_charts=True))
    assert s["groups"] == 3
    dev = (Path(s["out"]) / "deviations.md").read_text()
    sec1 = dev.split("## 2.", 1)[0]
    assert "unknown" not in sec1 and "default" not in sec1
    assert "| iPhone 17 | llama.rn/llm | qwen3-1.7b-gguf-q4_0 | metal | 2 / 5 |" in sec1
    assert "| iPhone 17 | react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | xnnpack | 1 / 4 |" in sec1
    md = (Path(s["out"]) / "tables" / "results.md").read_text()
    assert "unknown" not in md and "| 40.0 |" in md                # 2 of 5 failed


def test_results_by_input(tmp_path):
    out = tmp_path / "chat" / "ios-iphone-17"
    out.mkdir(parents=True)
    for item, ttft in (("chat-01", 900.0), ("chat-02", 100.0)):
        for rep in range(4):
            d = result("llama", "chat-latency", item, rep, ttft=ttft + rep)
            (out / f"{item}-{rep}.json").write_text(json.dumps(d))
    s = build(args_for(out.parent, out=str(tmp_path / "rep"), no_charts=True))
    rows = list(csv.DictReader(open(Path(s["out"]) / "tables" / "results-by-input.csv")))
    assert [(r["input"], r["ttftMs_n"], float(r["ttftMs_median"])) for r in rows] == [("chat-01", "4", 901.5), ("chat-02", "4", 101.5)]
    md = (Path(s["out"]) / "tables" / "results.md").read_text()
    assert "Per input" in md and "| chat-01 | 4 | 0 |" in md


def test_memory_uses_max_of_peak_and_loaded():
    d = result("rne", "gsm8k", "q1", 1, memory={"baselineMb": 20.0, "loadedMb": 1000.0, "peakMb": 900.0})
    m = stats.derive(load.Result(d, Path("x")))
    assert m["memPeakMb"] == 980.0 and m["memPeakRawMb"] == 880.0 and m["memLoadedMb"] == 980.0
    d["memory"]["peakMb"] = 1200.0
    assert stats.derive(load.Result(d, Path("x")))["memPeakMb"] == 1180.0
    d["memory"] = {"baselineMb": 20.0, "loadedMb": 500.0}
    assert stats.derive(load.Result(d, Path("x")))["memPeakMb"] == 480.0


def test_chart_tied_quality_axis_labels_and_front(tmp_path):
    from benchreport import charts
    assert charts.y_limits([0.0, 0.0, 0.0], "fraction", True) == (-4.0, 104.0)
    lo, hi = charts.y_limits([0.0, 0.0], None, True)
    assert hi - lo >= 1.0
    lo, hi = charts.y_limits([0.05, 0.05], "wer", False)
    assert lo > hi and lo - hi >= 1.0                               # inverted, sane span
    # all tied: one front point, the step line still spans to the slowest x
    front = stats.pareto_front([(100, 0), (200, 0), (300, 0)])
    assert front == [0]
    assert charts.pareto_steps([100], [0.0], 300) == ([100, 300], [0.0, 0.0])
    # labels at the same height, close in x: staggered so no two boxes overlap
    anchors = [(100 + 3 * i, 50.0) for i in range(5)]
    offs = charts.label_offsets(anchors, [200.0] * 5)
    boxes = [(x + dx, y + dy, x + dx + 200, y + dy + 10) for (x, y), (dx, dy) in zip(anchors, offs)]
    assert not any(charts._overlap(a, b) for i, a in enumerate(boxes) for b in boxes[i + 1:])
    # a real chart with every accuracy at 0 renders with a 0-100 % axis
    import matplotlib.pyplot as plt
    root = _mixed_failures_dir(tmp_path)
    results, _ = load.load_results([root])
    groups = build_groups(results, {})
    sysd = [g.sys for g in groups]
    scores = {"schema": "bench-scores/1.0.0", "entries": [
        {"task": "gsm8k", "dataset": "gsm8k", "subset": "all", "system": s, "systemLabel": load.system_label(s),
         "primaryMetric": "accuracy", "flags": [],
         "metrics": {"accuracy": {"value": 0.0, "ci95": [0.0, 0.0], "higherIsBetter": True, "unit": "fraction"}}}
        for s in sysd]}
    units = chart_units(groups, scores)
    pts = units[(("ios", "iPhone 17", False), "gsm8k", "all")]
    assert all(p.quality is not None for p in pts)
    captured = {}
    orig = plt.close
    plt.close = lambda fig=None: captured.setdefault("fig", fig)
    try:
        files, missing = charts.render("t", "s", pts, "e2eMs", "e2e", charts.tool_colors(["llama.rn", "react-native-executorch"]),
                                       tmp_path / "c" / "gsm8k")
    finally:
        plt.close = orig
    ax = captured["fig"].axes[0]
    assert ax.get_ylim() == (-4.0, 104.0) and not missing and len(files) == 2
    assert any(len(l.get_xdata()) >= 2 and l.get_linestyle() == "--" for l in ax.get_lines())   # Pareto step drawn


def test_groups_key_stats_failures(runs):
    results, st = load.load_results([runs])
    assert st["warmupSkipped"] == 2 and st["notResult"] >= 2      # thermal.json, scores.json, baseline
    groups = build_groups(results, load.load_manifest(load.DEFAULT_MANIFEST))
    assert len(groups) == 4
    by = {g.sys["tool"]: g for g in groups}
    rne = by["react-native-executorch"]
    assert rne.key == (load.system_key(rne.sys), "gsm8k") and rne.task == "gsm8k"
    assert rne.attempts == 20 and rne.failed == 0 and rne.items == 2
    e2e = rne.stats["e2eMs"]
    vals = [1000.0 + (11 - r) * 10 for r in range(1, 11)] * 2
    assert e2e["n"] == 20 and e2e["median"] == pytest.approx(np.median(vals))
    assert e2e["p90"] == pytest.approx(np.percentile(vals, 90))
    assert e2e["iqr"] == pytest.approx(np.percentile(vals, 75) - np.percentile(vals, 25))
    lo, hi = e2e["ci95"]
    assert lo <= e2e["median"] <= hi
    # sustained = e2e(run 1) / e2e(run 10) = 1100 / 1010
    assert rne.sustained["value"] == pytest.approx(1100 / 1010) and rne.sustained["inputs"] == 2
    # memory minus baseline
    assert rne.stats["memLoadedMb"]["median"] == 1200 and rne.stats["memPeakMb"]["median"] == 1300
    from benchreport.build import md_table
    tab = md_table("gsm8k", chart_units(groups, None)[(rne.phone, "gsm8k", "all")])
    assert "sustained r1/r10" in tab[0] and "mem MB max(peak, loaded)" in tab[0]
    assert any("1.09 (2 inputs)" in row for row in tab)
    assert rne.size_class == "M"
    llama = by["llama.rn"]
    assert llama.attempts == 7 and llama.failed == 1 and llama.errors == 1
    assert llama.stats["e2eMs"]["n"] == 6                      # errored run not timed
    assert by["expo-ai"].size_class == "System"
    wh = by["whisper.rn"]
    assert wh.stats["rtf"]["median"] == pytest.approx(0.1)


def test_words_per_second():
    r = load.Result(result("rne", "gsm8k", "q1", 1, e2e=1100.0, ttft=100.0, text="<think>x y</think>a b c d"), Path("x"))
    m = stats.derive(r)
    assert m["wps"] == pytest.approx(4 / 1.0) and m["wpsBasis"] == "e2e-ttft"
    d = result("rne", "gsm8k", "q1", 1, e2e=1000.0, ttft=None, text="a b")
    d["timing"]["decodeMs"] = 500.0
    m = stats.derive(load.Result(d, Path("x")))
    assert m["wps"] == pytest.approx(4.0) and m["wpsBasis"] == "decodeMs"


def test_bootstrap_deterministic_and_degenerate():
    v = {"a": [1.0, 2.0, 3.0], "b": [10.0, 11.0]}
    assert stats.bootstrap_median_ci(v) == stats.bootstrap_median_ci(v)
    assert stats.bootstrap_median_ci({"a": [5.0]}) is None
    lo, hi = stats.bootstrap_median_ci({"a": [1.0, 2.0, 3.0, 4.0]})
    assert 1.0 <= lo <= hi <= 4.0


def test_pareto_front():
    pts = [(100, 0.5), (200, 0.7), (150, 0.4), (300, 0.7), (50, 0.2), (100, 0.5)]
    front = stats.pareto_front(pts)
    # (150,0.4) dominated by (100,0.5); (300,0.7) by (200,0.7); duplicates of (100,0.5) dominate nothing strictly
    assert [pts[i] for i in front] == [(50, 0.2), (100, 0.5), (100, 0.5), (200, 0.7)]
    assert stats.pareto_front([(1, 1)]) == [0]


def test_size_classes():
    man = {"a": {"params": 0.5}, "b": {"params": 3.0}, "c": {"params": 5.1}, "d": {"files": [{"bytes": 2_000_000_000}]},
           "e": {"licence": "Apple system model"}}
    assert stats.size_class("a", {}, "cpu", man)[0] == "S"
    assert stats.size_class("b", {}, "cpu", man)[0] == "L"
    assert stats.size_class("c", {}, "cpu", man)[0] == ">L"
    assert stats.size_class("d", {}, "cpu", man)[0] == "L"
    assert stats.size_class("e", {}, "system", man)[0] == "System"
    assert stats.size_class("zz", {"bytes": 0}, "cpu", man)[0] == "unknown"


def test_quality_join_and_flags(runs):
    results, _ = load.load_results([runs])
    groups = build_groups(results, {})
    scores = load.load_scores(runs / "scores.json")
    units = chart_units(groups, scores)
    ph = ("ios", "iPhone 17", False)
    gsm = {p.group.sys["tool"]: p for p in units[(ph, "gsm8k", "all")]}
    assert gsm["react-native-executorch"].quality["value"] == 0.6 and not is_hollow(gsm["react-native-executorch"])
    assert gsm["llama.rn"].flag_ids == ["engine-quality"] and is_hollow(gsm["llama.rn"])
    assert "[!engine-quality]" in short_label(gsm["llama.rn"])
    assert gsm["expo-ai"].quality is None                      # latency-only strip, not dropped
    # stt-usable fails on test-clean: the system is marked in the test-other chart too, plus incomplete there
    other = units[(ph, "stt-librispeech", "test-other")][0]
    assert other.quality["higherIsBetter"] is False
    assert "stt-usable" in other.flag_ids and "incomplete" in short_label(other)


def test_build_writes_all_artefacts(runs):
    s = build(args_for(runs))
    out = Path(s["out"])
    assert out == runs / "report"
    charts = sorted(p.name for p in (out / "charts").iterdir())
    assert "ios-iphone-17__gsm8k__all.svg" in charts and "ios-iphone-17__gsm8k__all.png" in charts
    assert "ios-iphone-17__stt-librispeech__test-clean.png" in charts
    for f in ("report.md", "deviations.md", "summary.json", "tables/results.csv", "tables/results.md",
              "tables/developer-level-ios.md"):
        assert (out / f).is_file(), f
    rows = list(csv.DictReader(open(out / "tables" / "results.csv")))
    assert len(rows) == 3 + 2                                  # gsm8k x 3 systems, stt x 2 subsets
    rne = next(r for r in rows if r["tool"] == "react-native-executorch")
    assert float(rne["quality"]) == 0.6 and rne["sizeClass"] == "M" and rne["e2eMs_ci95_lo"]
    rep = (out / "report.md").read_text()
    assert "orientation only" in rep and "stt-usable" in rep and "Pareto" in rep
    dev = (out / "deviations.md").read_text()
    for needle in ("boom: native crash", "adapter-crash", "app-died", "blk1", "serious", "engine-quality",
                   "stt-usable", "expo-ai"):
        assert needle in dev, needle
    dl = (out / "tables" / "developer-level-ios.md").read_text()
    assert "react-native-executorch" in dl and "orientation only" in dl
    rep_txt = (out / "report.md").read_text()
    assert "broken.ios.json" in rep_txt                         # invalid dev-level file reported, not rendered
    # re-running does not read the report dir as input
    s2 = build(args_for(runs))
    assert s2["loadStats"]["results"] == s["loadStats"]["results"]


def test_no_dev_level_data(runs, tmp_path):
    s = build(args_for(runs, dev_level=str(tmp_path / "none"), out=str(tmp_path / "o")))
    assert "no developer-level data" in (Path(s["out"]) / "tables" / "developer-level-ios.md").read_text()


def test_filters_and_check(runs, capsys):
    s = build(args_for(runs, tasks=["stt"], out=str(runs / "o2")))
    assert s["groups"] == 1
    out = check(args_for(runs))
    assert "groups: 4" in out and "missing quality" in out and "expo-ai" in out
    assert main(["check", "--runs", str(runs)]) == 0


def test_devlevel_files_in_repo_validate():
    schema = load_schema()
    d = REPO_BENCH / "data" / "developer-level"
    for p in d.glob("*.json"):
        assert validate(json.loads(p.read_text()), schema) == [], p.name
    docs, problems = load_dev_level(d)
    assert problems == [] and {x["tool"] for x in docs} >= {"react-native-executorch"}
    bad = json.loads((d / "_template.json").read_text())
    bad["rubric"]["docs"]["score"] = 3
    assert any("rubric.docs.score" in e for e in validate(bad, schema))


SMOKE = REPO_BENCH / "results" / "smoke" / "ios-iphone-17"


@pytest.mark.skipif(not SMOKE.is_dir(), reason="no real smoke results")
def test_real_smoke_iphone(tmp_path):
    assert main(["build", "--runs", str(SMOKE), "--smoke", "--out", str(tmp_path / "r")]) == 0
    s = json.loads((tmp_path / "r" / "summary.json").read_text())
    assert s["groups"] > 50 and s["deviations"]["failedResults"] > 0
    assert any(f.endswith(".png") for f in s["files"])


def _pilot_dir(tmp_path):
    """Partial measure run: an errored warm-up, a system with warm-ups only, a planned step with no result, a stalled
    plan, a session without plan-finished, a thermal.json without `end`."""
    root = tmp_path / "pilot"
    out = root / "ios-iphone-17"
    out.mkdir(parents=True)
    docs = []
    w = result("rne", "gsm8k", "q1", 0, warmup=True, e2e=0.0, error="std::bad_alloc")
    w["error"]["phase"] = "load"
    docs.append(w)
    ok = result("rne", "gsm8k", "q1", 1, e2e=1000.0, memory={"baselineMb": 20.0, "loadedMb": 1000.0, "peakMb": 900.0})
    ok["output"]["finishReason"] = "eos"
    docs.append(ok)
    for rep in range(2):    # llama.rn cpu: warm-ups only, no finishReason, no ttft
        d = result("llama", "gsm8k", "q1", rep, warmup=True, ttft=None)
        d["runId"] = f"p1__llama.rn_llm__qwen3-1.7b-gguf-q4_0.cpu__gsm8k_q1__r{rep}"
        docs.append(d)
    for d in docs:
        d["planId"] = "p1"
        (out / (d["runId"].replace(":", "_").replace("/", "_") + ".json")).write_text(json.dumps(d))
    inputs = [{"id": "gsm8k:q1", "dataset": "gsm8k", "text": "x"}]
    plan = {"schemaVersion": "1.0.0", "planId": "p1", "mode": "measure", "settings": {"warmups": 1, "repeats": 1},
            "steps": [{"adapterId": "react-native-executorch/llm", "modelId": "qwen3-1.7b-rne-xnnpack-8da4w", "inputs": inputs},
                      {"adapterId": "llama.rn/llm", "modelId": "qwen3-1.7b-gguf-q4_0", "backend": "cpu", "inputs": inputs},
                      {"adapterId": "react-native-litert-lm/llm", "modelId": "litert-x", "backend": "gpu",
                       "inputs": [{"id": f"gsm8k:q{i}", "dataset": "gsm8k", "text": "x"} for i in range(60)]}]}
    plan_path = tmp_path / "plans" / "p.json"
    plan_path.parent.mkdir()
    plan_path.write_text(json.dumps(plan))
    (out / "thermal" / "p1").mkdir(parents=True)
    (out / "thermal" / "p1" / "thermal.json").write_text(json.dumps({"planId": "p1", "start": {"state": "nominal"}}))
    logs = out / "driver-logs"
    logs.mkdir()
    argv = ["run", "iphone-17", "main", str(plan_path), "--out", str(out)]
    ev1 = [{"event": "session", "command": "run", "argv": argv, "target": "iphone-17"},
           {"event": "stalled", "target": "iphone-17", "planId": "p1", "idleS": 901.0, "results": 4, "expected": 124},
           {"event": "plan-finished", "target": "iphone-17", "planId": "p1", "status": "stalled", "results": 4, "expected": 124}]
    ev2 = [{"event": "session", "command": "run", "argv": argv, "target": "iphone-17"}]
    (logs / "driver-log-a.jsonl").write_text("\n".join(json.dumps(e) for e in ev1) + "\n")
    (logs / "driver-log-b.jsonl").write_text("\n".join(json.dumps(e) for e in ev2) + "\n")
    return root


def test_deviations_warmup_errors_gaps_and_steps(tmp_path):
    import re
    root = _pilot_dir(tmp_path)
    s = build(args_for(root, out=str(tmp_path / "rep"), no_charts=True))
    dev = (Path(s["out"]) / "deviations.md").read_text()
    # item 1: the errored warm-up is counted and listed, but kept out of the statistics
    assert "## 1. Failed results (1 of 4 results incl. 3 warm-ups; 1 of the failures are warm-ups" in dev
    assert re.search(r"\| iPhone 17 \| react-native-executorch/llm \| .* \| r0 \| warm-up \| load \| std::bad_alloc \|", dev)
    assert s["deviations"]["failedResults"] == 1 and s["deviations"]["failedWarmups"] == 1
    rows = list(csv.DictReader(open(Path(s["out"]) / "tables" / "results.csv")))
    assert [r["tool"] for r in rows] == ["react-native-executorch"]   # llama.rn has warm-ups only: no group
    # item 3: plan status with the logged results / expected, session without plan-finished
    assert "| stalled | 4 / 124 |" in dev and "Results / expected (driver log)" in dev
    assert "no `plan-finished`" in dev
    # item 4: generated, consecutive numbering
    nums = [int(n) for n in re.findall(r"^## (\d+)\.", dev, re.M)]
    assert nums == list(range(1, len(nums) + 1)) and len(nums) == 6
    # item 5: (adapter, model, backend, input) tuples, capped at 50 rows
    assert "| llama.rn/llm | qwen3-1.7b-gguf-q4_0 | cpu | gsm8k:q1 | 2 / 2 |" not in dev
    assert "| react-native-executorch/llm | qwen3-1.7b-rne-xnnpack-8da4w | xnnpack | gsm8k:q1 | 2 / 2 |" not in dev
    assert "| react-native-litert-lm/llm | litert-x | gpu | gsm8k:q0 | 0 / 2 |" in dev
    assert "+10 more" in dev and s["deviations"]["stepsNotRun"] == 60
    # item 2: measurement gaps
    gaps = dev.split("Measurement gaps", 1)[1]
    assert "| no measured repeat | iPhone 17 · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · cpu | 0 of 2 |" in gaps
    assert "iPhone 17 · react-native-litert-lm/llm · litert-x · gpu | 0 of 0 | planned, no result file at all" in gaps
    assert "| thermal.json without `end` | p1 |" in gaps
    assert "| `finishReason` null | iPhone 17 · llama.rn/llm · qwen3-1.7b-gguf-q4_0 · cpu | 2 of 2" in gaps
    assert "| `ttftMs` null | iPhone 17 · llama.rn/llm" in gaps
    assert "| `memory.disposedMb` missing | iPhone 17 · react-native-executorch/llm" in gaps
    assert "| `peakMb` < `loadedMb` | iPhone 17 · react-native-executorch/llm · qwen3-1.7b-rne-xnnpack-8da4w · xnnpack | 1 of 1 " \
           "measured results with a memory block (warm-ups excluded)" in gaps
    assert "`finishReason` null | iPhone 17 · react-native-executorch" not in gaps


def test_deviations_empty_gaps_and_scores_flag(runs, tmp_path):
    from benchreport.deviations import measurement_gaps, render
    assert measurement_gaps([], [], {}, []) == []
    md, _ = render([], [], {}, {}, None, None, False, [])
    assert "## 6. Measurement gaps\n\nNone." in md and "## 5." in md
    # `--scores` without a path = <runs>/scores.json
    assert main(["build", "--runs", str(runs), "--scores", "--no-charts", "--out", str(tmp_path / "r")]) == 0
    assert "Quality: `" in (tmp_path / "r" / "report.md").read_text()


def test_requested_backend_default_sentence_means_adapter_default():
    # runanywhere writes a sentence into backend.requested; the step had no backend, so the system backend is the kind
    d = {"backend": {"kind": "cpu", "requested": "default (no accelerator option in the RN load ABI)"},
         "model": {"id": "m"}, "runId": "p__a__m__i__r0"}
    assert load.requested_backend(d) is None
    assert load.system_of(d)["backend"] == "cpu"
    assert load.requested_backend({"backend": {"kind": "cpu", "requested": "gpu"}}) == "gpu"
    assert load.requested_backend({"backend": {"kind": "cpu", "requested": "default"}}) is None


def test_index_tables_and_check(runs, capsys):
    import csv as _csv
    from benchreport import index
    from report import main as report_cli
    results_dir = runs.parents[1]
    plan = {"schemaVersion": "1.0.0", "planId": "plan-test", "mode": "measure", "description": "fixture plan",
            "settings": {"warmups": 1, "repeats": 2},
            "steps": [{"adapterId": "llama.rn/llm", "modelId": "qwen3-1.7b-gguf-q4_0", "backend": "cpu", "inputs": [{"id": "x"}]}]}
    (runs / "plans").mkdir(exist_ok=True)
    (runs / "plans" / "plan-test.json").write_text(json.dumps(plan))
    assert report_cli(["index", "--results", str(results_dir)]) == 0
    summary = list(_csv.DictReader(open(results_dir / "summary.csv")))
    plans = list(_csv.DictReader(open(results_dir / "plans.csv")))
    doc = json.loads((results_dir / "index.json").read_text())
    assert doc["schema"] == index.INDEX_SCHEMA and doc["counts"]["summaryRows"] == len(summary) > 0
    assert {r["run"] for r in summary} == {runs.name} and all(r["resultsDir"].startswith("runs/") for r in summary)
    assert set(summary[0]) - {"e2eMs", "memPeakMb"} and "e2eMs" in summary[0] and "planVariants" in summary[0]
    assert len(plans) == 1 and plans[0]["planId"] == "plan-test" and plans[0]["description"] == "fixture plan"
    assert int(plans[0]["results"]) >= int(plans[0]["warmups"]) > 0 and '"inputs"' not in plans[0]["settings"]
    assert doc["runs"][0]["run"] == runs.name and doc["runs"][0]["plans"] == 1
    assert report_cli(["index", "--results", str(results_dir), "--check"]) == 0
    (results_dir / "summary.csv").write_text("stale\n")
    assert report_cli(["index", "--results", str(results_dir), "--check"]) == 1
    assert "summary.csv" in capsys.readouterr().out
