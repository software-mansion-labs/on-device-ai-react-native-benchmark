import pytest

from conftest import metric
from scoring.tasks.bfcl import Bfcl
from scoring.tasks.structured import Structured, field_prf, norm_str

GOLD_CALLS = {
    "simple_0": [{"name": "calc.area", "arguments": {"width": 3, "height": 4, "unit": "cm"}}],
    "multiple_0": [{"name": "get_weather", "arguments": '{"city": "Paris", "unit": "celsius"}'}],
}


def test_bfcl_gold_perturbed_malformed(runs):
    for k, v in GOLD_CALLS.items():
        runs.add("tools", "bfcl", k, {"toolCalls": v, "text": ""}, adapter="gold/tools")
    runs.add("tools", "bfcl", "simple_0", {"toolCalls": [{"name": "calc.area", "arguments": {"width": 5, "height": 4}}]},
             adapter="pert/tools")
    runs.add("tools", "bfcl", "multiple_0", {"toolCalls": [{"name": "get_weather", "arguments": {"city": "Paris, France"}}]},
             adapter="pert/tools")
    runs.add("tools", "bfcl", "simple_0", {"text": "I cannot call tools"}, adapter="bad/tools")
    runs.add("tools", "bfcl", "multiple_0", {"toolCalls": [{"name": "get_weather", "arguments": "{city: Paris"}]},
             adapter="bad/tools")
    e = runs.score(Bfcl())
    assert metric(e[("bfcl", "all", "gold/tools")], "accuracy") == 1.0
    assert metric(e[("bfcl", "simple", "gold/tools")], "accuracy") == 1.0
    p = e[("bfcl", "all", "pert/tools")]
    assert metric(p, "accuracy") == 0.5
    assert p["items"][0]["errorType"].startswith("value_error") or p["items"][1]["errorType"].startswith("value_error")
    b = e[("bfcl", "all", "bad/tools")]
    assert metric(b, "accuracy") == 0.0 and b["n"]["failed"] == 2


def test_bfcl_underscore_name_encoding(runs):
    call = [{"name": "calc_area", "arguments": {"width": 3, "height": 4}}]
    runs.add("tools", "bfcl", "simple_0", {"toolCalls": call, "toolNameEncoding": "underscore"}, adapter="u/tools")
    runs.add("tools", "bfcl", "simple_0", {"toolCalls": call}, adapter="d/tools")
    e = runs.score(Bfcl())
    assert metric(e[("bfcl", "all", "u/tools")], "accuracy") == 1.0
    assert metric(e[("bfcl", "all", "d/tools")], "accuracy") == 0.0


G1 = {"name": "Anna Nowak", "phone": "+48 600 100 200", "tags": ["b", "a"],
      "items": [{"name": "Tea", "price": 3.5}, {"name": "Cake", "price": 4.0}]}
G2 = {"name": "Jan Kowalski", "phone": "", "tags": [], "items": []}


def test_field_f1_by_hand():
    pred = {"name": "anna  NOWAK ", "phone": "+48 600 100 201", "tags": ["a", "b"],
            "items": [{"name": "Tea", "price": 3.504}, {"name": "Cake", "price": 4.1}]}
    f = field_prf(pred, G1)
    assert (f["tp"], f["nPred"], f["nGold"]) == (6, 8, 8) and f["f1"] == pytest.approx(0.75)
    assert f["fieldOk"] == {"name": 1, "phone": 0, "tags": 1, "items": 0}
    # null, missing and "" give no pair; an extra field costs precision only
    f = field_prf({"name": "Jan Kowalski", "phone": "", "nickname": None, "extra": "x"}, G2)
    assert f["precision"] == 0.5 and f["recall"] == 1.0 and f["f1"] == pytest.approx(2 / 3)


def test_c2_readme_worked_example_and_normalisation():
    gold = {"name": "Jamie", "email": "jamie.ross@mailbox.example", "phone": "555-0123", "city": "", "country": ""}
    pred = {"name": "Jamie Ross", "email": "jamie.ross@mailbox.example", "phone": "555 0123", "city": ""}
    assert field_prf(pred, gold)["f1"] == pytest.approx(4 / 6)
    assert norm_str("  \u201cThe Blue  Heron.\u201d ") == "blue heron"
    assert norm_str("(555) 014-2290", "phone") == "5550142290"
    assert norm_str("+46 70 123 45 67", "phone") == "+46701234567"
    assert norm_str(" Jamie.Ross@Mailbox.EXAMPLE ", "email") == "jamie.ross@mailbox.example"
    assert field_prf({"t": "7:02"}, {"t": "07:02"})["f1"] == 0.0           # no date / time parsing
    assert field_prf({"x": "12.50"}, {"x": 12.5})["f1"] == 0.0             # types must agree
    assert field_prf({"x": 6.7, "b": False}, {"x": 6.70001, "b": False})["f1"] == 1.0
    assert field_prf({"a": ["Bo", "Al", "Al"]}, {"a": ["Al", "Bo"]})["tp"] == 2   # multiset


def test_structured_gold_perturbed_malformed(runs):
    import json
    runs.add("structured", "structured-output", "so-contact-001", {"raw": json.dumps(G1), "json": G1, "parse": "native"},
             adapter="gold/structured")
    runs.add("structured", "structured-output", "so-contact-002", {"raw": "<think>\n</think>\n" + json.dumps(G2), "json": G2},
             adapter="gold/structured")
    pert = {"name": "anna  NOWAK ", "phone": "+48 600 100 201", "tags": ["a", "b"],
            "items": [{"name": "Tea", "price": 3.504}, {"name": "Cake", "price": 4.1}]}
    runs.add("structured", "structured-output", "so-contact-001",
             {"raw": "```json\n" + json.dumps(pert) + "\n```", "json": pert, "parse": "extracted"}, adapter="pert/structured")
    runs.add("structured", "structured-output", "so-contact-002", json.dumps({**G2, "phone": None}),
             adapter="pert/structured")   # bare string output, strict parse; schema-invalid (phone null)
    runs.add("structured", "structured-output", "so-contact-001", {"raw": "{not json", "json": None, "parse": "failed"},
             adapter="bad/structured")
    runs.add("structured", "structured-output", "so-contact-002", ["unexpected"], adapter="bad/structured")
    e = runs.score(Structured())
    g = e[("structured-output", "all", "gold/structured")]
    for m in ("validJsonRate", "schemaValidRate", "fieldF1", "fieldF1Micro", "exactMatchRate"):
        assert metric(g, m) == 1.0, m
    assert metric(g, "recoveredRate") == 0.0
    assert g["flags"][0]["id"] == "structured-reliable" and g["flags"][0]["pass"]
    p = e[("structured-output", "all", "pert/structured")]
    assert metric(p, "validJsonRate") == 0.5 and metric(p, "recoveredRate") == 0.5   # fenced JSON is not strict JSON
    assert metric(p, "schemaValidRate") == 0.5
    assert metric(p, "fieldF1") == pytest.approx((0.75 + 1.0) / 2)
    assert metric(p, "fieldF1Micro") == pytest.approx(2 * 7 / (9 + 9))
    assert metric(p, "fieldAccuracy.phone") == 0.0 and metric(p, "fieldAccuracy.name") == 1.0
    assert metric(e[("structured-output", "trap", "pert/structured")], "fieldF1") == 1.0
    b = e[("structured-output", "all", "bad/structured")]
    assert metric(b, "validJsonRate") == 0.0 and metric(b, "fieldF1") == 0.0 and b["n"]["failed"] == 2
    assert not b["flags"][0]["pass"]
