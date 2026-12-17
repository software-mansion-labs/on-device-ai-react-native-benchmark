"""Speech-to-text WER (plan 3.3) for LibriSpeech test-clean / test-other, FLEURS en_us and long-form LibriSpeech.

Hypothesis = `output.text` (families stt and stt-live; partials are ignored). Reference: LibriSpeech `text`,
FLEURS `raw_transcription`, long-form `transcript` (C3). Both sides go through the Whisper EnglishTextNormalizer,
then jiwer word alignment. Corpus WER = sum(S+D+I) / sum(reference words) per subset (primary); mean utterance
WER is a diagnostic. A failed / empty item counts as all deletions (WER 1 for that utterance).
"""
from __future__ import annotations

from ..common import Ctx, Result, Task, mean, output_text, ratio, read_tsv
from ..textnorm import whisper_normalize, word_errors

SOURCES = {
    "librispeech": ("librispeech/transcripts.tsv", "id", "text", "split"),
    "fleurs": ("fleurs/transcripts.tsv", "id", "raw_transcription", None),
    "librispeech-longform": ("librispeech-longform/transcripts.tsv", "id", "transcript", "split"),
}


class Stt(Task):
    name = "stt"
    families = ("stt", "stt-live")
    datasets = tuple(SOURCES)
    metrics = {
        "wer": {"higherIsBetter": False, "primary": True, "unit": "fraction"},
        "meanUtteranceWer": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
        "failureRate": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        rel, idk, textk, splitk = SOURCES[dataset]
        gold = {}
        for r in read_tsv(ctx.dataset_root / "raw" / rel):
            ref = whisper_normalize(r[textk])
            gold[r[idk]] = {"ref": r[textk], "refNorm": ref,
                            "subset": (r.get(splitk) if splitk else "test") or "all", "dataset": dataset}
        return gold

    def subsets(self, gold_item, dataset):
        if dataset == "librispeech":
            return [gold_item["subset"]]
        if dataset == "librispeech-longform":
            return ["all", gold_item["subset"]]
        return ["test"]

    def failure_scores(self, gold):
        n = len(gold["refNorm"].split())
        return {"errors": n, "refWords": n, "uttWer": 1.0}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        text = output_text(result.output)
        if text is None:
            return {**self.failure_scores(gold), "failure": "error" if result.error else "no-text-output"}
        hyp = whisper_normalize(text)
        err, n, det = word_errors(gold["refNorm"], hyp)
        return {"errors": err, "refWords": n, "uttWer": err / n, **det, "hypNorm": hyp, "failure": None}

    def aggregate(self, rows):
        return {
            "wer": ratio(sum(r["errors"] for r in rows), sum(r["refWords"] for r in rows)),
            "meanUtteranceWer": mean(r["uttWer"] for r in rows),
            "failureRate": mean(1.0 if r.get("failure") else 0.0 for r in rows),
        }

    def flags(self, entry):
        if entry["dataset"] != "librispeech" or entry["subset"] != "test-clean":
            return []
        v = entry["metrics"]["wer"]["value"]
        return [{"id": "stt-usable", "rule": "WER <= 10 % on LibriSpeech test-clean (plan 6)", "threshold": 0.10,
                 "value": v, "pass": v is not None and v <= 0.10}]
