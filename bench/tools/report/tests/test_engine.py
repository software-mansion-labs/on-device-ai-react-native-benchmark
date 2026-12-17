"""Engine level (plan 2): token speeds, the engine task, per-input table and speed charts."""
import csv
import json
from pathlib import Path

import pytest

from benchreport import load, stats
from benchreport.build import build, check
from benchreport.groups import build_groups, chart_units
from benchreport.tasks import task_for
from conftest import result
from test_report import args_for


def _derive(d):
    return stats.derive(load.Result(d, Path("x")))


def engine_result(sysname, item, rep, ttft, e2e, tin, tout, source="library", warmup=False, error=None, **timing):
    d = result(sysname, "engine", item, rep, warmup=warmup, e2e=e2e, ttft=ttft, error=error,
               memory={"baselineMb": 20.0, "loadedMb": 1220.0, "peakMb": 1300.0, "metric": "phys_footprint"})
    d["tokens"] = {"in": tin, "out": tout, "source": source}
    d["timing"].update(timing)
    return d


def test_token_speeds_harness_basis():
    m = _derive(engine_result("llama", "prompt-128", 1, ttft=200.0, e2e=5300.0, tin=130, tout=256))
    assert m["prefillTokPerS"] == pytest.approx(130 / 0.2) and m["prefillBasis"] == "ttftMs"
    assert m["decodeTokPerS"] == pytest.approx(255 / 5.1) and m["decodeBasis"] == "e2e-ttft"
    assert (m["tokensIn"], m["tokensOut"]) == (130.0, 256.0)


def test_token_speeds_library_fallback():
    d = engine_result("llama", "prompt-1024", 1, ttft=None, e2e=9000.0, tin=1000, tout=101,
                      prefillMs=2000.0, decodeMs=5000.0)
    m = _derive(d)
    assert m["prefillTokPerS"] == pytest.approx(500.0) and m["prefillBasis"] == "prefillMs"
    assert m["decodeTokPerS"] == pytest.approx(20.0) and m["decodeBasis"] == "decodeMs"
    # ttftMs present: the harness basis wins over the library times
    d["timing"]["ttftMs"] = 1000.0
    m = _derive(d)
    assert m["prefillBasis"] == "ttftMs" and m["decodeBasis"] == "e2e-ttft"
    assert m["decodeTokPerS"] == pytest.approx(100 / 8.0)


def test_token_speeds_null_cases():
    m = _derive(engine_result("llama", "prompt-128", 1, ttft=200.0, e2e=5300.0, tin=130, tout=256, source="estimate"))
    assert all(m[k] is None for k in ("prefillTokPerS", "decodeTokPerS", "prefillBasis", "decodeBasis",
                                      "tokensIn", "tokensOut"))
    m = _derive(engine_result("llama", "prompt-128", 1, ttft=0.5, e2e=5300.0, tin=None, tout=1))  # litert-lm: no in
    assert m["prefillTokPerS"] is None and m["decodeTokPerS"] is None and m["tokensOut"] == 1.0
    m = _derive(engine_result("llama", "prompt-128", 1, ttft=0.5, e2e=5300.0, tin=128, tout=256))
    assert m["prefillTokPerS"] is None                     # ttft < 1 ms and present: no fallback
    m = _derive(engine_result("llama", "prompt-128", 1, ttft=5000.0, e2e=5000.5, tin=128, tout=256))
    assert m["decodeTokPerS"] is None                      # generation time < 1 ms
    d = engine_result("whisper", "prompt-128", 1, ttft=None, e2e=500.0, tin=10, tout=10)
    assert _derive(d)["decodeTokPerS"] is None and _derive(d)["tokensIn"] is None   # stt: no token speeds
    d = result("llama", "gsm8k", "q1", 1)                  # no tokens block at all
    assert _derive(d)["prefillTokPerS"] is None and _derive(d)["tokensOut"] is None


def _engine_dir(tmp_path):
    out = tmp_path / "eng" / "ios-iphone-17"
    out.mkdir(parents=True)
    docs = []
    for item, tin, ttft in (("prompt-128", 130, 100.0), ("prompt-1024", 1030, 800.0)):
        docs.append(engine_result("llama", item, 0, ttft=9999.0, e2e=99999.0, tin=tin, tout=256, warmup=True))
        for rep in range(1, 4):
            docs.append(engine_result("llama", item, rep, ttft=ttft + rep, e2e=ttft + rep + 5100.0, tin=tin, tout=256))
            docs.append(engine_result("rne", item, rep, ttft=2 * ttft, e2e=2 * ttft + 10200.0, tin=tin,
                                      tout=256 if rep < 3 else 200))
    docs.append(engine_result("rne", "prompt-1024", 4, ttft=0.0, e2e=0.0, tin=None, tout=None, error="oom"))
    for d in docs:
        (out / (d["runId"].replace(":", "_").replace("/", "_") + ".json")).write_text(json.dumps(d))
    return out.parent


def test_engine_task_grouping(tmp_path):
    assert task_for("llm", "engine") == "engine" and task_for("vlm", "engine") == "vlm/engine"
    results, _ = load.load_results([_engine_dir(tmp_path)])
    groups = build_groups(results, {})
    assert {g.task for g in groups} == {"engine"} and len(groups) == 2
    g = next(g for g in groups if g.sys["tool"] == "llama.rn")
    assert g.items == 2 and g.stats["decodeTokPerS"]["n"] == 6 and g.decode_basis == ["e2e-ttft"]
    assert g.stats["decodeTokPerS"]["median"] == pytest.approx(255 / 5.1)
    assert g.prefill_basis == ["ttftMs"] and g.stats["tokensOut"]["median"] == 256.0
    units = chart_units(groups, None)
    assert list(units) == [(groups[0].phone, "engine", None)]


def test_engine_report_tables_and_charts(tmp_path):
    root = _engine_dir(tmp_path)
    s = build(args_for(root, out=str(tmp_path / "rep")))
    out = Path(s["out"])
    charts = sorted(p.name for p in (out / "charts").iterdir())
    assert charts == ["ios-iphone-17__engine__prompt-1024.png", "ios-iphone-17__engine__prompt-1024.svg",
                      "ios-iphone-17__engine__prompt-128.png", "ios-iphone-17__engine__prompt-128.svg"]
    md = (out / "tables" / "results.md").read_text()
    assert "prefill tok/s median" in md and "decode tok/s median" in md and "words/s" not in md
    assert "Quality bar `engine-quality`" in md
    # per input: the shortfall (200 of 256 tokens in one RNE run) is visible as min-max
    row = next(l for l in md.splitlines() if l.startswith("| react-native-executorch") and "| prompt-1024 |" in l)
    assert "| 256 (200-256) < 256 |" in row and "| 25.0 |" in row                # 1 of 4 attempts failed
    rows = list(csv.DictReader(open(out / "tables" / "results-by-input.csv")))
    r128 = next(r for r in rows if r["input"] == "prompt-128" and r["display"].startswith("llama.rn"))
    assert float(r128["prefillTokPerS_median"]) == pytest.approx(130 / 0.102)
    assert r128["tokensOut_min"] == r128["tokensOut_max"] == "256.0"
    res = list(csv.DictReader(open(out / "tables" / "results.csv")))
    assert all(r["task"] == "engine" and r["decodeBasis"] == "e2e-ttft" for r in res)
    rep = (out / "report.md").read_text()
    assert "charts/ios-iphone-17__engine__prompt-128.png" in rep and "Per input" in rep and "engine-quality" in rep
    assert "charts that build would write: 2" in check(args_for(root))
