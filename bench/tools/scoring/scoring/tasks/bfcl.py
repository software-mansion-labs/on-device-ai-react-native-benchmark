"""BFCL v3 AST accuracy (plan 3.2) with the official gorilla checker at commit c15b2a1 (vendor/bfcl).

Model output expected: `output.toolCalls = [{"name": str, "arguments": object | JSON string}, ...]` (also accepted:
`argumentsJson` string, as react-native-litert-lm / RunAnywhere emit in `history` / `libraryToolCalls`). It is
converted to BFCL's decoded-AST form `[{name: {param: value}}]`, the same as BFCL's FC handlers do with
`json.loads(arguments)`. Only calls of the first model turn count: entries with `step`/`turn` > 0 are dropped.
Dotted function names: if the adapter had to rename "a.b" to "a_b" (some SDKs reject dots) it must say so with
`output.toolNameEncoding = "underscore"` (or `input.params.toolNameEncoding`); this selects upstream's
`underscore_to_dot` path. Language is Python for both categories (simple, multiple).
"""
from __future__ import annotations

import json

from ..common import Ctx, Result, Task, mean, read_jsonl


def decode_tool_calls(output) -> tuple[list[dict] | None, str | None]:
    if not isinstance(output, dict) or not isinstance(output.get("toolCalls"), list):
        return None, "no-toolCalls-list"
    calls = []
    for c in output["toolCalls"]:
        if not isinstance(c, dict) or not isinstance(c.get("name"), str):
            return None, "malformed-tool-call"
        if int(c.get("step", 0) or 0) > 0 or int(c.get("turn", 0) or 0) > 0:
            continue
        args = c.get("arguments", c.get("argumentsJson"))
        if args is None:
            args = {}
        if isinstance(args, str):
            try:
                args = json.loads(args) if args.strip() else {}
            except json.JSONDecodeError:
                return None, "arguments-not-json"
        if not isinstance(args, dict):
            return None, "arguments-not-object"
        calls.append({c["name"]: args})
    return calls, None


class Bfcl(Task):
    name = "bfcl"
    families = ("tools",)
    datasets = ("bfcl",)
    metrics = {"accuracy": {"higherIsBetter": True, "primary": True, "unit": "fraction"}}

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        return {r["id"]: r for r in read_jsonl(ctx.dataset_root / "raw" / "bfcl" / "items.jsonl")}

    def subsets(self, gold_item, dataset):
        return ["all", gold_item["category"]]

    def failure_scores(self, gold):
        return {"correct": 0}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        from ..vendor.bfcl.ast_checker import ast_checker

        calls, why = decode_tool_calls(result.output)
        if calls is None:
            return {"correct": 0, "failure": "error" if result.error else why}
        if not calls:
            return {"correct": 0, "errorType": "no-function-call", "failure": None, "calls": []}
        enc = (result.output or {}).get("toolNameEncoding") or ((result.data.get("input") or {}).get("params") or {}).get("toolNameEncoding")
        # pseudo model names without "_": upstream escapes "_" to "/" before the MODEL_CONFIG_MAPPING lookup
        model_name = "bench-underscore" if enc == "underscore" else "bench-dot"
        try:
            res = ast_checker(gold["function"], calls, gold["ground_truth"], "Python", gold["category"], model_name)
        except Exception as e:  # checker raises on unexpected value types (e.g. nested non-dict args)
            return {"correct": 0, "errorType": f"checker-exception:{type(e).__name__}", "failure": None, "calls": calls}
        return {"correct": int(bool(res.get("valid"))), "errorType": res.get("error_type"),
                "errors": res.get("error"), "calls": calls, "failure": None}

    def aggregate(self, rows):
        return {"accuracy": mean(r["correct"] for r in rows)}
