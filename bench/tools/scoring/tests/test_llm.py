import pytest

from conftest import metric
from scoring.report import cross_system_flags
from scoring.tasks.gsm8k import Gsm8k, extract_answer
from scoring.tasks.ifeval import IFEval


# ------------------------------------------------------------------ GSM8K
def test_gsm8k_extraction():
    assert extract_answer("so 3*4 = 12\n#### 12")[0] == "12"
    assert extract_answer("The answer is $1,250.")[0] == "$1,250"
    assert extract_answer("<think>maybe 99</think>Final: \\boxed{7}")[0] == "7"
    assert extract_answer("no digits") == (None, None)
    assert extract_answer("it costs $ 40") == ("$ 40", "last-number")
    assert extract_answer("so the total is\n 40") == ("40", "last-number")      # no leading whitespace in pred


def test_gsm8k_gold_perturbed_malformed(runs):
    for iid, a in (("test-0001", "#### 12"), ("test-0002", "#### 1,250"), ("test-0003", "#### 3.5")):
        runs.add("llm", "gsm8k", iid, {"text": a}, adapter="gold/llm")
    runs.add("llm", "gsm8k", "test-0001", {"text": "3*4 = 12. The answer is 12."}, adapter="pert/llm")
    runs.add("llm", "gsm8k", "test-0002", {"text": "The answer is $1,250."}, adapter="pert/llm")
    runs.add("llm", "gsm8k", "test-0003", {"text": "Half of 7 is 3.4"}, adapter="pert/llm")
    runs.add("llm", "gsm8k", "test-0001", {"foo": 1}, adapter="bad/llm")
    runs.add("llm", "gsm8k", "test-0002", None, adapter="bad/llm", error="OOM")
    runs.add("llm", "gsm8k", "test-0003", 42, adapter="bad/llm")
    e = runs.score(Gsm8k())
    assert metric(e[("gsm8k", "all", "gold/llm")], "accuracy") == 1.0
    assert metric(e[("gsm8k", "all", "pert/llm")], "accuracy") == pytest.approx(2 / 3)
    bad = e[("gsm8k", "all", "bad/llm")]
    assert metric(bad, "accuracy") == 0.0 and bad["n"]["failed"] == 3


def test_engine_quality_flag(runs):
    for ad, ans in (("a/llm", "#### 12"), ("b/llm", "#### 11")):
        runs.add("llm", "gsm8k", "test-0001", {"text": ans}, adapter=ad)
    entries = list(runs.score(Gsm8k()).values())
    cross_system_flags(entries)
    f = {e["system"]["adapterId"]: next(x for x in e["flags"] if x["id"] == "engine-quality") for e in entries}
    assert f["a/llm"]["pass"] is True and f["b/llm"]["pass"] is False and f["b/llm"]["value"] == 1.0


# ------------------------------------------------------------------ IFEval
GOOD = {
    "1": "Here is my answer without any such punctuation.",
    "2": "<<a quiet title>>\nthis is a short answer written completely in lowercase english about a calm day in the park.",
    "3": "I like banana bread. It is tasty.",
}


def test_ifeval_gold_perturbed_malformed(runs):
    for k, v in GOOD.items():
        runs.add("llm", "ifeval", k, {"text": v}, adapter="gold/llm")
    runs.add("llm", "ifeval", "1", {"text": "Hello, world"}, adapter="pert/llm")
    runs.add("llm", "ifeval", "2", {"text": "<think>\n\n</think>" + GOOD["2"]}, adapter="pert/llm")
    runs.add("llm", "ifeval", "3", {"text": "Banana. Banana. Banana. Banana."}, adapter="pert/llm")
    runs.add("llm", "ifeval", "1", {"toolCalls": []}, adapter="bad/llm")
    runs.add("llm", "ifeval", "2", {"text": ""}, adapter="bad/llm")
    e = runs.score(IFEval())
    g = e[("ifeval", "all", "gold/llm")]
    assert metric(g, "promptStrict") == 1.0 and metric(g, "instructionStrict") == 1.0
    p = e[("ifeval", "all", "pert/llm")]
    assert metric(p, "promptStrict") == pytest.approx(1 / 3)
    assert metric(p, "instructionStrict") == pytest.approx(3 / 5)
    b = e[("ifeval", "all", "bad/llm")]
    assert metric(b, "promptStrict") == 0.0 and b["n"]["failed"] == 1   # empty text = scored, not failed
