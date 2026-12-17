"""Face detection AP on Open Images V7 "Human face" boxes (plan 3.7), one class, COCO-style via pycocotools.

Expected output: `output.faces = [{"score": float | null, "box": [x1, y1, x2, y2] normalised}]` (expo-ai-kit,
MediaPipe face / facemesh, RNE BlazeFace / facemesh). `score: null` (Apple Vision face rectangles) and negative
scores (MediaPipe facemesh reports -1) are scored as 1.0: AP then collapses to one operating point; such
systems get the `scoreless` note. GT = every face box of the image (normalised Open Images coordinates; IoU is
invariant to the per-axis scale so no image size is needed), `IsGroupOf = 1` boxes are COCO `iscrowd` (matches to
them are ignored, neither TP nor FP), all other boxes (occluded, truncated, depiction) are positives.
Metrics: AP50 (primary, the Open Images convention), AP@[.5:.95], AP75; maxDets 100.
"""
from __future__ import annotations

import csv

from ..coco_ap import ap_from_records, evaluate_per_image
from ..common import Ctx, Result, Task
from .detection import parse_boxes

SCALE = 1000.0
FACE_LABEL = "/m/0dzct"


class Faces(Task):
    name = "faces"
    families = ("vision",)
    datasets = ("openimages-faces",)
    repeats = "first"
    metrics = {
        "AP50": {"higherIsBetter": True, "primary": True, "unit": "fraction"},
        "mAP": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "AP75": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "scorelessImageRate": {"higherIsBetter": None, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        gold: dict[str, dict] = {}
        with open(ctx.dataset_root / "raw" / "openimages-faces" / "face_boxes_subset.csv", newline="") as f:
            for r in csv.DictReader(f):
                if r["LabelName"] != FACE_LABEL:
                    continue
                g = gold.setdefault(r["ImageID"], {"num": len(gold) + 1, "boxes": []})
                g["boxes"].append({"x1": float(r["XMin"]), "x2": float(r["XMax"]), "y1": float(r["YMin"]),
                                   "y2": float(r["YMax"]), "group": r["IsGroupOf"] == "1"})
        self._gold = gold
        return gold

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        faces, why = parse_boxes(result.output, "faces")
        if faces is None:
            return {"_dets": [], "nDet": 0, "failure": "error" if result.error else why}
        dets, scoreless = [], 0
        for d in faces:
            x1, y1, x2, y2 = (float(v) for v in d["box"])
            x1, x2 = sorted((x1, x2))
            y1, y2 = sorted((y1, y2))
            s = d.get("score")
            if not isinstance(s, (int, float)) or s < 0:
                scoreless += 1
                s = 1.0
            dets.append({"image_id": gold["num"], "category_id": 1, "score": float(s),
                         "bbox": [x1 * SCALE, y1 * SCALE, (x2 - x1) * SCALE, (y2 - y1) * SCALE]})
        return {"_dets": dets, "nDet": len(dets), "scoreless": scoreless, "failure": None}

    def finalize(self, rows, gold, ctx, dataset):
        if not rows:
            return
        images, anns = [], []
        for r in rows:
            g = gold[r["id"]]
            images.append({"id": g["num"], "width": SCALE, "height": SCALE})
            for b in g["boxes"]:
                w, h = (b["x2"] - b["x1"]) * SCALE, (b["y2"] - b["y1"]) * SCALE
                anns.append({"id": len(anns) + 1, "image_id": g["num"], "category_id": 1, "iscrowd": int(b["group"]),
                             "bbox": [b["x1"] * SCALE, b["y1"] * SCALE, w, h], "area": w * h})
        gt = {"images": images, "annotations": anns, "categories": [{"id": 1, "name": "face"}]}
        dets = [d for r in rows for d in r["_dets"]]
        for i, d in enumerate(dets):
            d["id"] = i + 1
        stats, per_image = evaluate_per_image(gt, dets, [gold[r["id"]]["num"] for r in rows])
        for r in rows:
            r["_rec"] = per_image.get(gold[r["id"]]["num"], {})
        rows[0]["_pycocotools"] = stats

    def aggregate(self, rows):
        out = ap_from_records([r["_rec"] for r in rows])
        out["scorelessImageRate"] = sum(1 for r in rows if r.get("scoreless")) / len(rows) if rows else None
        return out

    def flags(self, entry):
        v = entry["metrics"].get("scorelessImageRate", {}).get("value")
        if v:
            entry["notes"].append("scoreless: some faces had no confidence (scored as 1.0); AP is a single operating point")
        return []
