"""GSM8K exact match (plan 3.1).

Answer extraction from the model's final text, in priority order (first that matches wins):
  1. `#### <number>` (the GSM8K reference format), last occurrence
  2. `\\boxed{<number>}`, last occurrence
  3. `answer is <number>` / `answer: <number>` (case-insensitive), last occurrence
  4. the last number anywhere in the text
`<think>...</think>` is removed first. Numbers: `$`, `,` thousands separators and a trailing `.` are dropped and the
value compared as an exact decimal (`18.00` == `18`, `1,000` == `1000`, `0.5` != `.50001`).
"""
from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

from ..common import Ctx, Result, Task, mean, output_text, read_jsonl, strip_think

NUM = r"-?\$?\s?\d[\d,]*(?:\.\d+)?|-?\$?\.\d+"
PATTERNS = [
    ("hashes", re.compile(r"####\s*(" + NUM + ")")),
    ("boxed", re.compile(r"\\boxed\{\s*(" + NUM + r")\s*\}")),
    ("answer-is", re.compile(r"answer\s*(?:is|:)\s*[:=]?\s*\**\s*(" + NUM + ")", re.I)),
    ("last-number", re.compile("(" + NUM + ")")),
]


def to_decimal(s: str) -> Decimal | None:
    s = s.replace("$", "").replace(",", "").replace(" ", "").strip().rstrip(".")
    try:
        return Decimal(s)
    except (InvalidOperation, ValueError):
        return None


def extract_answer(text: str) -> tuple[str | None, str | None]:
    text = strip_think(text)
    for method, rx in PATTERNS:
        hits = rx.findall(text)
        if hits:
            return hits[-1].strip(), method   # NUM allows `$ 40` / ` 40`: the reported pred carries no whitespace
    return None, None


class Gsm8k(Task):
    name = "gsm8k"
    families = ("llm",)
    datasets = ("gsm8k",)
    metrics = {"accuracy": {"higherIsBetter": True, "primary": True, "unit": "fraction"}}

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        return {r["id"]: r["final_answer"] for r in read_jsonl(ctx.dataset_root / "raw" / "gsm8k" / "items.jsonl")}

    def failure_scores(self, gold):
        return {"correct": 0}

    def score_item(self, result: Result, gold: str, ctx: Ctx) -> dict:
        text = output_text(result.output)
        if text is None:
            return {"correct": 0, "failure": "error" if result.error else "no-text-output"}
        pred, method = extract_answer(text)
        g = to_decimal(gold)
        p = to_decimal(pred) if pred is not None else None
        ok = int(p is not None and g is not None and p == g)
        return {"correct": ok, "pred": pred, "gold": gold, "method": method, "failure": None}

    def aggregate(self, rows):
        return {"accuracy": mean(r["correct"] for r in rows)}

    def flags(self, entry):
        return []  # engine-level 3 pp bar is computed across systems in report.cross_system_flags
