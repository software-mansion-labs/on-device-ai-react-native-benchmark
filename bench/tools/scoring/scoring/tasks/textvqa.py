"""TextVQA accuracy (plan 3.6): the official soft VQA score with mmf's EvalAIAnswerProcessor (vendor/textvqa).

Per question: score(pred) = mean over the 10 leave-one-out subsets of min(1, #matching other answers / 3), after
the official answer normalisation (lower-case, punctuation, number words -> digits, articles, contractions).
Prediction = `output.text` with `<think>` removed and stripped; nothing else (no first-line cut), so verbose answers
are penalised as in the official evaluation; the prompt must ask for a short answer.
"""
from __future__ import annotations

from ..common import Ctx, Result, Task, mean, output_text, read_jsonl, strip_think


class TextVqa(Task):
    name = "textvqa"
    families = ("vlm",)
    datasets = ("textvqa",)
    metrics = {"accuracy": {"higherIsBetter": True, "primary": True, "unit": "fraction"}}

    def __init__(self):
        from ..vendor.textvqa.m4c_evaluators import TextVQAAccuracyEvaluator
        self._ev = TextVQAAccuracyEvaluator()

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        return {r["id"]: r["answers"] for r in read_jsonl(ctx.dataset_root / "raw" / "textvqa" / "items.jsonl")}

    def failure_scores(self, gold):
        return {"accuracy": 0.0}

    def score_item(self, result: Result, gold: list, ctx: Ctx) -> dict:
        text = output_text(result.output)
        if text is None:
            return {"accuracy": 0.0, "failure": "error" if result.error else "no-text-output"}
        pred = strip_think(text).strip()
        scores = self._ev._compute_answer_scores(gold)
        p = self._ev.answer_processor(pred)
        return {"accuracy": float(scores.get(p, 0.0)), "pred": pred, "predNorm": p, "failure": None}

    def aggregate(self, rows):
        return {"accuracy": mean(r["accuracy"] for r in rows)}
