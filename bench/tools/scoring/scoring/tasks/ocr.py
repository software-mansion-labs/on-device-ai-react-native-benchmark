"""OCR character error rate (plan 3.7) on TextOCR (scene text) and DocLayNet (printed documents).

Expected output: `output.lines = [{"text": str, "box": [x1, y1, x2, y2] normalised, "score"}]` and/or
`output.text` (expo-ai-kit, RNE OCR). Normalisation (both sides): NFKC, case-fold, every whitespace run
(including newlines) -> one space, trim.
Two CERs, corpus-level (sum of character edits / sum of reference characters, jiwer):
- `cer` (primary): order-insensitive. Both sides are split into whitespace tokens, the tokens sorted, re-joined with
  one space. Insensitive to reading order (multi-column pages, scattered scene text), still penalises every wrong,
  missing or extra character. Recommended in C1 because DocLayNet's GT order is heuristic.
- `cerOrdered`: reading order. Prediction: `lines` sorted geometrically (rows by box centre, a new row when the
  centre drops by more than half the median box height; left to right inside a row), else `output.text` as is.
  TextOCR GT: legible words (`utf8_string != "."`) ordered with the same rule; DocLayNet GT: `gt/<id>.txt`
  (C1's heuristic reading order).
A failed item = empty prediction (CER 1 for that page).
"""
from __future__ import annotations

import json
import statistics

from ..common import Ctx, Result, Task, mean, ratio
from ..textnorm import char_errors, ocr_normalize


def reading_order(items: list[tuple[str, float, float, float, float]]) -> str:
    """items: (text, x1, y1, x2, y2) in any consistent units -> lines joined with newlines."""
    items = [it for it in items if it[0].strip()]
    if not items:
        return ""
    h = statistics.median([max(it[4] - it[2], 1e-9) for it in items])
    rows: list[list] = []
    for it in sorted(items, key=lambda it: (it[2] + it[4]) / 2):
        yc = (it[2] + it[4]) / 2
        if rows and yc - rows[-1][0] <= 0.5 * h:
            row = rows[-1]
            row[1].append(it)
            row[0] = sum((x[2] + x[4]) / 2 for x in row[1]) / len(row[1])
        else:
            rows.append([yc, [it]])
    return "\n".join(" ".join(x[0] for x in sorted(r[1], key=lambda x: x[1])) for r in rows)


def sorted_tokens(norm: str) -> str:
    return " ".join(sorted(norm.split()))


def prediction_text(output) -> tuple[str | None, str | None]:
    if not isinstance(output, dict):
        return (output, None) if isinstance(output, str) else (None, "no-output-object")
    lines = output.get("lines")
    if isinstance(lines, list) and lines:
        items = []
        for ln in lines:
            if not isinstance(ln, dict) or not isinstance(ln.get("text"), str):
                return None, "malformed-lines"
            b = ln.get("box")
            if not (isinstance(b, (list, tuple)) and len(b) == 4):
                items = None
                break
            items.append((ln["text"], *map(float, b)))
        if items is not None:
            return reading_order(items), None
        return "\n".join(ln["text"] for ln in lines), None
    if isinstance(output.get("text"), str):
        return output["text"], None
    if isinstance(lines, list):
        return "", None
    return None, "no-text"


class Ocr(Task):
    name = "ocr"
    families = ("vision",)
    datasets = ("textocr", "doclaynet")
    repeats = "all"
    metrics = {
        "cer": {"higherIsBetter": False, "primary": True, "unit": "fraction"},
        "cerOrdered": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
        "meanPageCer": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
        "failureRate": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        raw = ctx.dataset_root / "raw"
        gold = {}
        if dataset == "textocr":
            d = json.loads((raw / "textocr" / "annotations_subset.json").read_text())
            for img, ann_ids in d["imgToAnns"].items():
                words = []
                for a in ann_ids:
                    an = d["anns"][a]
                    t = an.get("utf8_string", "")
                    if t == "." or not t.strip():
                        continue
                    x, y, w, h = an["bbox"]
                    words.append((t, x, y, x + w, y + h))
                text = reading_order(words)
                if ocr_normalize(text):
                    gold[img] = {"ordered": text}
        else:
            m = json.loads((ctx.dataset_root / "manifests" / "doclaynet.json").read_text())
            for it in m["items"]:
                p = raw / "doclaynet" / "gt" / f"{it['id']}.txt"
                if p.is_file():
                    gold[it["id"]] = {"ordered": p.read_text()}
        for g in gold.values():
            g["norm"] = ocr_normalize(g["ordered"])
            g["sortedNorm"] = sorted_tokens(g["norm"])
        return gold

    def subsets(self, gold_item, dataset):
        return ["scene" if dataset == "textocr" else "document"]

    def failure_scores(self, gold):
        n = len(gold["sortedNorm"])
        return {"errors": n, "refChars": n, "errorsOrdered": len(gold["norm"]), "refCharsOrdered": len(gold["norm"]),
                "pageCer": 1.0}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        text, why = prediction_text(result.output)
        if text is None:
            return {**self.failure_scores(gold), "failure": "error" if result.error else why}
        hn = ocr_normalize(text)
        e, n = char_errors(gold["sortedNorm"], sorted_tokens(hn))
        eo, no = char_errors(gold["norm"], hn)
        return {"errors": e, "refChars": n, "errorsOrdered": eo, "refCharsOrdered": no, "pageCer": e / n,
                "hypChars": len(hn), "failure": None}

    def aggregate(self, rows):
        return {
            "cer": ratio(sum(r["errors"] for r in rows), sum(r["refChars"] for r in rows)),
            "cerOrdered": ratio(sum(r["errorsOrdered"] for r in rows), sum(r["refCharsOrdered"] for r in rows)),
            "meanPageCer": mean(r["pageCer"] for r in rows),
            "failureRate": mean(1.0 if r.get("failure") else 0.0 for r in rows),
        }
