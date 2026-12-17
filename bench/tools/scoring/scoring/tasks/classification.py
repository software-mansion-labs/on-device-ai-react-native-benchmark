"""ObjectNet top-1 / top-5 with the ObjectNet -> ImageNet-1k mapping (plan 3.7, engine level 2.4).

Gold: manifests/objectnet.json items (`imagenet_1k_ids` = torchvision indices of the item's ObjectNet class; a class
may map to several ImageNet classes, any of them counts). Two output modes:

1. ImageNet classifier: a ranked list under `output.top` | `predictions` | `classes` | `topk` (entries with
   `index` | `classIndex` | `imagenetId` (torchvision 0-999) and/or an ImageNet class name in `label`), or a bare
   `output.index`, or `output.scores` = {label: prob} (RNE classification shape). Names are mapped to torchvision
   indices with objectnet/mappings (full name, else the first comma-separated synonym if unique; case-insensitive).
   top1 = the highest-scoring prediction maps to the item's class; top5 the same over the first five (null if the
   output has fewer than 5). Standard ObjectNet protocol: prediction over all 1000 classes, no masking.
2. Vendor taxonomy (expo-ai-kit `output.labels` from Apple Vision / ML Kit): needs `--label-map <json>` =
   {"<vendor label>": ["<ObjectNet label>", ...]}. Only items whose ObjectNet class is a target of the map are
   scored (the plan's "classes that map unambiguously"); top1 = the top vendor label maps to the item's class,
   top1Mapped = the highest-scoring vendor label that is in the map does. Without a map these results are skipped
   with a note.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from ..common import Ctx, Result, Task, mean

LIST_KEYS = ("top", "predictions", "classes", "topk")
INDEX_KEYS = ("index", "classIndex", "imagenetId")


@lru_cache(maxsize=4)
def imagenet_name_index(mappings_dir: str) -> dict[str, int]:
    d = Path(mappings_dir)
    names = (d / "imagenet_to_label_2012_v2").read_text().splitlines()
    pt2id = json.loads((d / "pytorch_to_imagenet_2012_id.json").read_text())
    full, first = {}, {}
    for pt, i2012 in pt2id.items():
        n = names[int(i2012)].strip()
        full[n.casefold()] = int(pt)
        first.setdefault(n.split(",")[0].strip().casefold(), []).append(int(pt))
    out = {k: v[0] for k, v in first.items() if len(v) == 1}
    out.update(full)
    return out


def ranked_predictions(output, name_index: dict[str, int]) -> tuple[list[int] | None, str | None]:
    if not isinstance(output, dict):
        return None, "no-output-object"
    entries = None
    for k in LIST_KEYS:
        if isinstance(output.get(k), list):
            entries = output[k]
            break
    if entries is None and isinstance(output.get("scores"), dict):
        entries = [{"label": k, "score": v} for k, v in output["scores"].items()]
    if entries is None:
        for k in INDEX_KEYS:
            if isinstance(output.get(k), int):
                return [output[k]], None
        return None, "no-predictions"
    ranked = []
    for e in entries:
        if not isinstance(e, dict):
            return None, "malformed-entry"
        idx = next((e[k] for k in INDEX_KEYS if isinstance(e.get(k), int)), None)
        if idx is None and isinstance(e.get("label"), str):
            idx = name_index.get(e["label"].strip().casefold())
        score = e.get("score", e.get("prob", e.get("probability")))
        ranked.append((-(float(score)) if isinstance(score, (int, float)) else 0.0, len(ranked), idx))
    ranked.sort()
    return [i for _, _, i in ranked], None


class Classification(Task):
    name = "classification"
    families = ("vision",)
    datasets = ("objectnet",)
    metrics = {
        "top1": {"higherIsBetter": True, "primary": True, "unit": "fraction"},
        "top5": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "top1Mapped": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        m = json.loads((ctx.dataset_root / "manifests" / "objectnet.json").read_text())
        self._names = imagenet_name_index(str(ctx.dataset_root / "raw" / "objectnet" / "mappings"))
        lm = ctx.options.get("label_map")
        self._label_map = None
        if lm:
            raw = json.loads(Path(lm).read_text()) if not isinstance(lm, dict) else lm
            self._label_map = {k.casefold(): {x.casefold() for x in (v if isinstance(v, list) else [v])}
                               for k, v in raw.items()}
            self._mapped_classes = set().union(*self._label_map.values()) if self._label_map else set()
        return {it["id"]: {"ids": set(it["imagenet_1k_ids"]), "label": it["objectnet_label"]} for it in m["items"]}

    def failure_scores(self, gold):
        return {"top1": 0, "top5": 0}

    def _vendor(self, output, gold):
        labels = output.get("labels") if isinstance(output, dict) else None
        if not isinstance(labels, list) or not all(isinstance(e, dict) and isinstance(e.get("label"), str) for e in labels):
            return {"top1": 0, "top1Mapped": 0, "failure": "malformed-labels", "mode": "vendor"}
        ranked = sorted(labels, key=lambda e: -(e.get("score") or 0.0))
        tgt = gold["label"].casefold()
        top1 = int(bool(ranked) and tgt in self._label_map.get(ranked[0]["label"].casefold(), set()))
        mapped = [e for e in ranked if e["label"].casefold() in self._label_map]
        top1m = int(bool(mapped) and tgt in self._label_map[mapped[0]["label"].casefold()])
        return {"top1": top1, "top1Mapped": top1m, "pred": ranked[0]["label"] if ranked else None,
                "mode": "vendor", "failure": None}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        out = result.output
        if isinstance(out, dict) and "labels" in out and not any(k in out for k in LIST_KEYS + ("scores",) + INDEX_KEYS):
            if self._label_map is None:
                return {"failure": "vendor-labels-without-label-map", "top1": 0, "mode": "vendor-unmapped"}
            if gold["label"].casefold() not in self._mapped_classes:
                return {"skip": True, "failure": None, "top1": 0}
            return self._vendor(out, gold)
        preds, why = ranked_predictions(out, self._names)
        if preds is None:
            return {"top1": 0, "top5": 0, "failure": "error" if result.error else why, "mode": "imagenet"}
        top1 = int(bool(preds) and preds[0] in gold["ids"])
        top5 = int(any(p in gold["ids"] for p in preds[:5])) if len(preds) >= 5 else None
        return {"top1": top1, "top5": top5, "pred": preds[0] if preds else None, "mode": "imagenet",
                "unmappedNames": sum(1 for p in preds if p is None), "failure": None}

    def effective_gold(self, gold, rows):
        if self._label_map is not None and rows and all(r.get("mode") == "vendor" for r in rows):
            return {k: v for k, v in gold.items() if v["label"].casefold() in self._mapped_classes}
        return gold

    def score_system(self, results, gold, ctx, dataset):
        rows = super().score_system(results, gold, ctx, dataset)
        return [r for r in rows if not r.get("skip")]

    def aggregate(self, rows):
        t5 = [r["top5"] for r in rows if r.get("top5") is not None]
        tm = [r["top1Mapped"] for r in rows if r.get("top1Mapped") is not None]
        return {"top1": mean(r["top1"] for r in rows), "top5": mean(t5) if t5 else None,
                "top1Mapped": mean(tm) if tm else None}
