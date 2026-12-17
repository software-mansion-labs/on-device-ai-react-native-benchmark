"""Structured output (plan 3.2): valid-JSON rate, schema-valid rate, field-level F1 against gold.

Implements the scoring contract in bench/data/structured-output/README.md (C2) exactly; summary:
- Expected output (all structured adapters so far): `{"raw": str, "json": object|null, "parse": str, ...}`;
  a bare string output is treated as `raw`, `output.text` is used when `raw` is absent.
- validJson (strict): `raw` with every `<think>...</think>` removed and stripped must `json.loads` to a dict. No
  fences, no prose, no repair in the scorer.
- pred = the strict parse if valid; else the adapter's own `json` if it is a dict (counted as `recovered`, i.e. the
  tool's extraction / repair, recorded in `output.parse`); else none (schema-valid 0, F1 0).
- schemaValid: `Draft202012Validator(schema).is_valid(pred)`, no coercion (the adapter's own `valid` is ignored).
- fieldF1: (path, value) multisets; empty values (null, missing, "" after normalisation, [], {}) give no pair;
  arrays of objects sorted by normalised (name, price, quantity); arrays of scalars as an unordered `key[]` multiset;
  string normalisation NFKC / strip / casefold / whitespace / one pair of quotes / one trailing "." / leading
  "the "; `phone` keeps digits and a leading "+", `email` only strip + casefold; numbers |p - g| <= 0.005; types must
  agree. F1 = 2TP / (P + G); macro mean over items (primary F1), micro F1 secondary.
"""
from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from ..common import Ctx, Result, Task, mean, ratio, read_jsonl, strip_think

NUM_TOL = 0.005
QUOTES = [('"', '"'), ("'", "'"), ("\u201c", "\u201d"), ("\u2018", "\u2019")]


def norm_str(s: str, key: str | None = None) -> str:
    if key == "email":
        return s.strip().casefold()
    s = unicodedata.normalize("NFKC", s).strip().casefold()
    s = re.sub(r"\s+", " ", s)
    for a, b in QUOTES:
        if len(s) >= 2 and s.startswith(a) and s.endswith(b):
            s = s[1:-1]
            break
    if s.endswith("."):
        s = s[:-1]
    if s.startswith("the "):
        s = s[4:]
    s = s.strip()
    if key == "phone":
        plus = s.startswith("+")
        s = ("+" if plus else "") + re.sub(r"\D", "", s)
    return s


def _leaf(v, key):
    """Normalised scalar, or None for an empty value."""
    if v is None:
        return None
    if isinstance(v, str):
        n = norm_str(v, key)
        return n if n else None
    return v


def _num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else 0


def _obj_sort_key(o):
    if not isinstance(o, dict):
        return ("", 0, 0)
    n = _leaf(o.get("name"), "name")
    return (n if isinstance(n, str) else "", _num(o.get("price")), _num(o.get("quantity")))


def flatten(obj, path: str = "", key: str | None = None) -> list[tuple[str, object]]:
    """Multiset of (path, normalised value) pairs, per the C2 contract."""
    out: list[tuple[str, object]] = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            out.extend(flatten(v, f"{path}.{k}" if path else k, k))
    elif isinstance(obj, list):
        if obj and all(isinstance(x, dict) for x in obj):
            for i, x in enumerate(sorted(obj, key=_obj_sort_key)):
                out.extend(flatten(x, f"{path}[{i}]", key))
        else:
            for x in obj:
                if isinstance(x, (dict, list)):
                    out.extend(flatten(x, f"{path}[]", key))
                else:
                    v = _leaf(x, key)
                    if v is not None:
                        out.append((f"{path}[]", v))
    else:
        v = _leaf(obj, key)
        if v is not None:
            out.append((path, v))
    return out


def values_equal(a, b) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return isinstance(a, bool) and isinstance(b, bool) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(float(a) - float(b)) <= NUM_TOL + 1e-12
    if isinstance(a, str) and isinstance(b, str):
        return a == b
    return False


def match_pairs(pred_pairs, gold_pairs) -> tuple[int, list[bool]]:
    """Greedy one-to-one matching per path. Returns (TP, matched flag per gold pair)."""
    by_path: dict[str, list[int]] = {}
    for i, (p, _) in enumerate(pred_pairs):
        by_path.setdefault(p, []).append(i)
    used = set()
    flags = []
    for gp, gv in gold_pairs:
        hit = False
        for i in by_path.get(gp, []):
            if i not in used and values_equal(pred_pairs[i][1], gv):
                used.add(i)
                hit = True
                break
        flags.append(hit)
    return sum(flags), flags


def field_prf(pred, gold):
    pp, gp = flatten(pred), flatten(gold)
    tp, gflags = match_pairs(pp, gp)
    P, G = len(pp), len(gp)
    if P == 0 and G == 0:
        f = 1.0
    else:
        f = 2 * tp / (P + G)
    per_field: dict[str, list[bool]] = {}
    for (path, _), ok in zip(gp, gflags):
        top = re.split(r"[.\[]", path, maxsplit=1)[0]
        per_field.setdefault(top, []).append(ok)
    return {"precision": ratio(tp, P) or 0.0, "recall": ratio(tp, G) or 0.0, "f1": f, "tp": tp, "nPred": P,
            "nGold": G, "fieldOk": {k: int(all(v)) for k, v in per_field.items()}}


@lru_cache(maxsize=None)
def _validator(path: str):
    from jsonschema import Draft202012Validator
    return Draft202012Validator(json.loads(Path(path).read_text()))


def raw_text(output) -> str | None:
    if isinstance(output, str):
        return output
    if isinstance(output, dict):
        if isinstance(output.get("raw"), str):
            return output["raw"]
        if isinstance(output.get("text"), str):
            return output["text"]
    return None


def strict_parse(raw: str | None):
    if raw is None:
        return None
    try:
        v = json.loads(strip_think(raw).strip())
    except (json.JSONDecodeError, ValueError):
        return None
    return v if isinstance(v, dict) else None


class Structured(Task):
    name = "structured"
    families = ("structured",)
    datasets = ("structured-output",)
    metrics = {
        "schemaValidRate": {"higherIsBetter": True, "primary": True, "unit": "fraction"},
        "validJsonRate": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "recoveredRate": {"higherIsBetter": None, "primary": False, "unit": "fraction"},
        "fieldF1": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "fieldF1Micro": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "fieldPrecision": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "fieldRecall": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "exactMatchRate": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        root = Path(ctx.structured_root)
        gold = {}
        for r in read_jsonl(root / "items.jsonl"):
            r = dict(r)
            r["_schemaPath"] = str(root / "schemas" / f"{r['schema']}.schema.json")
            gold[r["id"]] = r
        return gold

    def subsets(self, gold_item, dataset):
        return ["all", gold_item.get("type") or gold_item["schema"], "trap" if gold_item.get("trap") else "non-trap"]

    def failure_scores(self, gold):
        g = flatten(gold["gold"])
        return {"validJson": 0, "recovered": 0, "schemaValid": 0, "f1": 0.0, "precision": 0.0, "recall": 0.0,
                "exact": 0, "tp": 0, "nPred": 0, "nGold": len(g), "fieldOk": {}}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        out = result.output
        raw = raw_text(out)
        strict = strict_parse(raw)
        parse = out.get("parse") if isinstance(out, dict) else None
        if strict is not None:
            pred, recovered = strict, 0
        elif isinstance(out, dict) and isinstance(out.get("json"), dict):
            pred, recovered = out["json"], 1
        else:
            row = self.failure_scores(gold)
            row.update({"parse": parse, "failure": "error" if result.error and out is None else "no-json"})
            return row
        errors = sorted(_validator(gold["_schemaPath"]).iter_errors(pred), key=lambda e: list(e.path))
        f = field_prf(pred, gold["gold"])
        return {
            "validJson": int(strict is not None), "recovered": recovered, "schemaValid": int(not errors),
            **f, "exact": int(f["tp"] == f["nGold"] == f["nPred"]), "parse": parse,
            "schemaErrors": [e.message[:200] for e in errors[:5]], "failure": None,
        }

    def aggregate(self, rows):
        tp = sum(r["tp"] for r in rows)
        pg = sum(r["nPred"] + r["nGold"] for r in rows)
        out = {
            "schemaValidRate": mean(r["schemaValid"] for r in rows),
            "validJsonRate": mean(r["validJson"] for r in rows),
            "recoveredRate": mean(r["recovered"] for r in rows),
            "recoveredCount": sum(r["recovered"] for r in rows),
            "fieldF1": mean(r["f1"] for r in rows),
            "fieldF1Micro": 2 * tp / pg if pg else None,
            "fieldPrecision": mean(r["precision"] for r in rows),
            "fieldRecall": mean(r["recall"] for r in rows),
            "exactMatchRate": mean(r["exact"] for r in rows),
        }
        per: dict[str, list[int]] = {}
        for r in rows:
            for k, v in (r.get("fieldOk") or {}).items():
                per.setdefault(k, []).append(v)
        for k, v in sorted(per.items()):
            out[f"fieldAccuracy.{k}"] = sum(v) / len(v)
        return out

    def flags(self, entry):
        v = entry["metrics"]["schemaValidRate"]["value"]
        if entry["subset"] != "all" or v is None:
            return []
        return [{"id": "structured-reliable", "rule": "schema-valid rate >= 90 % (plan 3.2 / 6)", "threshold": 0.90,
                 "value": v, "pass": v >= 0.90}]
