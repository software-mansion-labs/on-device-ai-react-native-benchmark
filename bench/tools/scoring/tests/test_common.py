import json

from conftest import DATASET_ROOT, metric
from scoring.common import Ctx, bootstrap_ci, load_results, mean, run_task, split_input_id
from scoring.tasks.gsm8k import Gsm8k


def test_split_input_id_conventions():
    assert split_input_id({"input": {"id": "gsm8k:test-0001", "dataset": "gsm8k"}}) == ("gsm8k", "test-0001")
    assert split_input_id({"input": {"id": "test-0001", "dataset": "gsm8k"}}) == ("gsm8k", "test-0001")
    assert split_input_id({"input": {"id": "objectnet:alarm_clock/a"}}) == ("objectnet", "alarm_clock/a")
    assert split_input_id({"input": {"id": "smoke-capital"}}) == (None, "smoke-capital")


def test_bootstrap_deterministic_and_brackets_mean():
    rows = [{"x": float(i % 2)} for i in range(50)]
    agg = lambda rs: {"x": mean(r["x"] for r in rs)}  # noqa: E731
    a = bootstrap_ci(rows, agg)
    b = bootstrap_ci(rows, agg)
    assert a == b
    lo, hi = a["x"]
    assert lo < 0.5 < hi and 0.3 < lo and hi < 0.7


def test_repeats_warmups_and_systems(runs):
    # warm-up ignored, two repeats averaged, second system separate, smoke id without dataset skipped
    runs.add("llm", "gsm8k", "test-0001", {"text": "#### 12"}, repeat={"index": 0, "warmup": True})
    runs.add("llm", "gsm8k", "test-0001", {"text": "#### 12"}, repeat={"index": 0, "warmup": False})
    runs.add("llm", "gsm8k", "test-0001", {"text": "#### 13"}, repeat={"index": 1, "warmup": False})
    runs.add("llm", "gsm8k", "test-0001", {"text": "#### 12"}, adapter="tool-y/llm")
    d = runs.add("llm", "gsm8k", "x", {"text": "Paris"})
    raw = json.loads(d.read_text())
    raw["input"] = {"id": "smoke-capital"}
    d.write_text(json.dumps(raw))
    e = runs.score(Gsm8k())
    x = e[("gsm8k", "all", "tool-x/fam")]
    assert metric(x, "accuracy") == 0.5
    assert x["n"]["repeatsMax"] == 2 and x["n"]["itemsVaryingAcrossRepeats"] == 1
    assert x["n"]["gold"] == 3 and x["n"]["missing"] == 2
    assert any(f["id"] == "incomplete" for f in x["flags"])
    assert metric(e[("gsm8k", "all", "tool-y/llm")], "accuracy") == 1.0


def test_cli_all_writes_scores_json(tmp_path):
    import score
    run = tmp_path / "runs" / "2026-11-20"
    run.mkdir(parents=True)
    from conftest import STRUCTURED_ROOT, result_json
    (run / "a.json").write_text(json.dumps(result_json("llm", "gsm8k", "test-0001", {"text": "#### 12"})))
    (run / "b.json").write_text(json.dumps(result_json("vlm", "textvqa", "1", {"text": "dumbledore"})))
    (run / "c.json").write_text(json.dumps(result_json("llm", "chat-latency", "chat-01", {"text": "hi"})))
    rc = score.main(["all", "--runs", str(run), "--dataset-root", str(DATASET_ROOT),
                     "--structured-root", str(STRUCTURED_ROOT), "--quiet"])
    assert rc == 0
    rep = json.loads((run / "scores.json").read_text())
    assert rep["schema"] == "bench-scores/1.0.0"
    assert {e["task"] for e in rep["entries"]} == {"gsm8k", "textvqa"}
    e = next(e for e in rep["entries"] if e["task"] == "gsm8k")
    assert e["primaryMetric"] == "accuracy" and e["metrics"]["accuracy"]["value"] == 1.0
    assert e["metrics"]["accuracy"]["ci95"] == [1.0, 1.0]
    assert e["items"][0]["id"] == "test-0001"


def test_failed_results_join_their_system(runs):
    """Errored results (backend.kind unknown, no requested) belong to the system named by the runId backend segment,
    or, with no segment (adapter default), to the backend the step's other results report; never to `unknown`."""
    for be in ("cpu", "metal"):
        p = runs.add("llm", "gsm8k", "test-0001", {"text": "#### 12"}, adapter="llama.rn/llm", model="q4",
                     backend=be)
        raw = json.loads(p.read_text())
        raw["backend"]["requested"] = be
        raw["runId"] = f"plan__llama.rn_llm__q4.{be}__gsm8k_test-0001__r0"
        p.write_text(json.dumps(raw))
        p = runs.add("llm", "gsm8k", "test-0002", None, adapter="llama.rn/llm", model="q4", backend="unknown",
                     error="load failed")
        raw = json.loads(p.read_text())
        raw["runId"] = f"plan__llama.rn_llm__q4.{be}__gsm8k_test-0002__r0"
        p.write_text(json.dumps(raw))
    runs.add("llm", "gsm8k", "test-0001", {"text": "#### 12"}, adapter="rne/llm", model="x", backend="xnnpack")
    runs.add("llm", "gsm8k", "test-0002", None, adapter="rne/llm", model="x", backend="unknown", error="OOM")
    results, _ = load_results([str(runs.root)])
    ctx = Ctx(dataset_root=DATASET_ROOT, structured_root=DATASET_ROOT, results_roots=[runs.root])
    entries, _ = run_task(Gsm8k(), results, ctx)
    got = {(e["system"]["adapterId"], e["system"]["backend"]): e["n"] for e in entries}
    assert set(got) == {("llama.rn/llm", "cpu"), ("llama.rn/llm", "metal"), ("rne/llm", "xnnpack")}
    assert all(n["failed"] == 1 and n["scored"] == 2 for n in got.values())
    assert all(e["system"]["backendKind"] != "unknown" for e in entries)
