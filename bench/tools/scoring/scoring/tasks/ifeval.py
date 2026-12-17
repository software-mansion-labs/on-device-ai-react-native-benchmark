"""IFEval strict / loose accuracy with the official google-research code (vendored, see vendor/ifeval).

Response = the model's final text with `<think>...</think>` removed (input preparation, not a scoring change;
recorded per item as `thinkStripped`). Kwargs with value null are dropped before `build_description`, as in
lm-evaluation-harness, because the HF copy of the data carries null placeholders.
Metrics: prompt-level strict (primary; plan 3.1), instruction-level strict, and the loose variants.
"""
from __future__ import annotations


from ..common import CACHE_DIR, Ctx, Result, Task, mean, output_text, ratio, read_jsonl, strip_think

_READY = False


def _setup():
    global _READY
    if _READY:
        return
    import nltk
    nltk_dir = str(CACHE_DIR / "nltk_data")
    if nltk_dir not in nltk.data.path:
        nltk.data.path.insert(0, nltk_dir)
    try:
        nltk.data.find("tokenizers/punkt_tab/english/")
    except LookupError as e:
        raise RuntimeError("nltk punkt_tab missing: run `.venv/bin/python -I fetch_assets.py` once") from e
    import langdetect
    langdetect.DetectorFactory.seed = 0  # langdetect is randomised; fix it so scores are reproducible
    _READY = True


class IFEval(Task):
    name = "ifeval"
    families = ("llm",)
    datasets = ("ifeval",)
    metrics = {
        "promptStrict": {"higherIsBetter": True, "primary": True, "unit": "fraction"},
        "instructionStrict": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "promptLoose": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "instructionLoose": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        return {str(r["key"]): r for r in read_jsonl(ctx.dataset_root / "raw" / "ifeval" / "items.jsonl")}

    def failure_scores(self, gold):
        n = len(gold["instruction_id_list"])
        return {"promptStrict": 0, "promptLoose": 0, "instStrictOk": 0, "instLooseOk": 0, "instTotal": n}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        _setup()
        from ..vendor.ifeval import evaluation_lib as el

        text = output_text(result.output)
        if text is None:
            return {**self.failure_scores(gold), "failure": "error" if result.error else "no-text-output"}
        resp = strip_think(text)
        kwargs = [{k: v for k, v in (kw or {}).items() if v is not None} for kw in gold["kwargs"]]
        inp = el.InputExample(key=gold["key"], instruction_id_list=gold["instruction_id_list"],
                              prompt=gold["prompt"], kwargs=kwargs)
        strict = el.test_instruction_following_strict(inp, {gold["prompt"]: resp})
        loose = el.test_instruction_following_loose(inp, {gold["prompt"]: resp})
        return {
            "promptStrict": int(strict.follow_all_instructions),
            "promptLoose": int(loose.follow_all_instructions),
            "instStrictOk": sum(strict.follow_instruction_list),
            "instLooseOk": sum(loose.follow_instruction_list),
            "instTotal": len(strict.follow_instruction_list),
            "followStrict": strict.follow_instruction_list,
            "thinkStripped": resp != text,
            "failure": None,
        }

    def aggregate(self, rows):
        tot = sum(r["instTotal"] for r in rows)
        return {
            "promptStrict": mean(r["promptStrict"] for r in rows),
            "instructionStrict": ratio(sum(r["instStrictOk"] for r in rows), tot),
            "promptLoose": mean(r["promptLoose"] for r in rows),
            "instructionLoose": ratio(sum(r["instLooseOk"] for r in rows), tot),
        }
