"""COCO val2017 detection mAP (plan 3.7 / engine level 2.4) with pycocotools.

Expected output: `output.detections = [{"label": str, "score": float, "box": [x1, y1, x2, y2]}]` with the box
normalised to [0, 1] of the full image (all vision adapters so far: RNE, ONNX Runtime, fast-tflite). Category: a
COCO category name (case-insensitive; YOLO / RF-DETR names are the COCO names), or `categoryId` (COCO id), or
`classId` (0-79 contiguous index in COCO id order). Unknown labels are dropped and counted (`unknownLabels`).
Boxes are scaled to pixels with the GT image size. A failed item = an image with no detections (all misses).
Metrics: mAP@[.5:.95] (primary), AP50, AP75, all areas, maxDets 100, computed by pycocotools on all scored images;
the bootstrap CI re-accumulates the same per-image match records (coco_ap.ap_from_records).
NB: adapters that pre-filter at a high score threshold get a lower mAP; measurement runs should keep score >= 0.001
(the COCO convention) and up to 100 detections per image (see README, requirements for C7).
"""
from __future__ import annotations

import json

from ..coco_ap import ap_from_records, evaluate_per_image
from ..common import Ctx, Result, Task


def parse_boxes(output, key: str) -> tuple[list[dict] | None, str | None]:
    if not isinstance(output, dict) or not isinstance(output.get(key), list):
        return None, f"no-{key}-list"
    out = []
    for d in output[key]:
        if not isinstance(d, dict):
            return None, "malformed-entry"
        b = d.get("box")
        if not (isinstance(b, (list, tuple)) and len(b) == 4 and all(isinstance(v, (int, float)) for v in b)):
            return None, "malformed-box"
        out.append(d)
    return out, None


class Detection(Task):
    name = "detection"
    families = ("vision",)
    datasets = ("coco",)
    repeats = "first"
    metrics = {
        "mAP": {"higherIsBetter": True, "primary": True, "unit": "fraction"},
        "AP50": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "AP75": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        d = json.loads((ctx.dataset_root / "raw" / "coco" / "instances_val2017_subset.json").read_text())
        self._gt = d
        cats = sorted(d["categories"], key=lambda c: c["id"])
        self._name2cat = {c["name"].casefold(): c["id"] for c in cats}
        self._idx2cat = {i: c["id"] for i, c in enumerate(cats)}
        self._cat_ids = {c["id"] for c in cats}
        return {str(im["id"]): im for im in d["images"]}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        dets, why = parse_boxes(result.output, "detections")
        if dets is None:
            return {"_dets": [], "nDet": 0, "failure": "error" if result.error else why}
        W, H = gold["width"], gold["height"]
        coco, unknown = [], 0
        for d in dets:
            cat = None
            if isinstance(d.get("categoryId"), int) and d["categoryId"] in self._cat_ids:
                cat = d["categoryId"]
            elif isinstance(d.get("classId"), int):
                cat = self._idx2cat.get(d["classId"])
            elif isinstance(d.get("label"), str):
                cat = self._name2cat.get(d["label"].strip().casefold())
            if cat is None:
                unknown += 1
                continue
            x1, y1, x2, y2 = (float(v) for v in d["box"])
            x1, x2 = sorted((x1, x2))
            y1, y2 = sorted((y1, y2))
            score = d.get("score")
            coco.append({"image_id": gold["id"], "category_id": cat,
                         "bbox": [x1 * W, y1 * H, (x2 - x1) * W, (y2 - y1) * H],
                         "score": float(score) if isinstance(score, (int, float)) else 1.0})
        return {"_dets": coco, "nDet": len(coco), "unknownLabels": unknown, "failure": None}

    def finalize(self, rows, gold, ctx, dataset):
        if not rows:
            return
        img_ids = [gold[r["id"]]["id"] for r in rows]
        keep = set(img_ids)
        gt = dict(self._gt)
        gt["images"] = [im for im in self._gt["images"] if im["id"] in keep]
        gt["annotations"] = [a for a in self._gt["annotations"] if a["image_id"] in keep]
        dets = [d for r in rows for d in r["_dets"]]
        for i, d in enumerate(dets):
            d["id"] = i + 1
        stats, per_image = evaluate_per_image(gt, dets, img_ids)
        for r in rows:
            r["_rec"] = per_image.get(gold[r["id"]]["id"], {})
        rows[0]["_pycocotools"] = stats  # exact full-set numbers; aggregate() reproduces them

    def aggregate(self, rows):
        return ap_from_records([r["_rec"] for r in rows])
