"""COCO-style AP with pycocotools, plus a resampling-friendly re-accumulation for the bootstrap.

`evaluate_per_image` runs pycocotools COCOeval.evaluate() once over all images and returns, per image, the
per-category match records for area range "all" and maxDets[-1] (100). `ap_from_records` re-implements
COCOeval.accumulate() for that slice (101-point interpolated precision, mean over categories with ground truth)
on any multiset of images, so bootstrap resamples (with duplicates) need no new COCOeval run. A test checks that
it reproduces pycocotools' `stats[0]` / `stats[1]` / `stats[2]` on the full set.
"""
from __future__ import annotations

import contextlib
import io

import numpy as np

IOU_THRS = np.linspace(0.5, 0.95, int(np.round((0.95 - 0.5) / 0.05)) + 1, endpoint=True)
REC_THRS = np.linspace(0.0, 1.00, int(np.round((1.00 - 0.0) / 0.01)) + 1, endpoint=True)


def evaluate_per_image(gt_dataset: dict, detections: list[dict], img_ids: list[int], max_dets: int = 100):
    """Returns (stats, per_image) where per_image[img_id] = {cat_id: record}; stats = pycocotools summary dict."""
    from pycocotools.coco import COCO
    from pycocotools.cocoeval import COCOeval

    with contextlib.redirect_stdout(io.StringIO()):
        gt = COCO()
        gt.dataset = gt_dataset
        gt.createIndex()
        if detections:
            dt = gt.loadRes([dict(d) for d in detections])
        else:
            dt = COCO()
            dt.dataset = {"images": gt_dataset["images"], "categories": gt_dataset["categories"], "annotations": []}
            dt.createIndex()
        ev = COCOeval(gt, dt, "bbox")
        ev.params.imgIds = sorted(img_ids)
        ev.params.maxDets = [1, 10, max_dets]
        ev.evaluate()
        ev.accumulate()
        ev.summarize()
    stats = {"mAP": float(ev.stats[0]), "AP50": float(ev.stats[1]), "AP75": float(ev.stats[2])}
    cat_ids = ev.params.catIds
    n_img = len(ev.params.imgIds)
    n_area = len(ev.params.areaRng)
    per_image: dict[int, dict[int, dict]] = {i: {} for i in ev.params.imgIds}
    for k, cat in enumerate(cat_ids):
        for i, img in enumerate(ev.params.imgIds):
            e = ev.evalImgs[k * n_area * n_img + 0 * n_img + i]  # area index 0 = "all"
            if e is None:
                continue
            per_image[img][cat] = {
                "dtScores": np.asarray(e["dtScores"][:max_dets], dtype=float),
                "dtMatches": np.asarray(e["dtMatches"][:, :max_dets]),
                "dtIgnore": np.asarray(e["dtIgnore"][:, :max_dets]),
                "gtIgnore": np.asarray(e["gtIgnore"]).astype(int),
            }
    return stats, per_image


def ap_from_records(per_image_list: list[dict[int, dict]]) -> dict[str, float | None]:
    """mAP@[.5:.95], AP50, AP75 over the given (possibly repeated) images' records."""
    by_cat: dict[int, list[dict]] = {}
    for rec in per_image_list:
        for cat, e in rec.items():
            by_cat.setdefault(cat, []).append(e)
    T, R = len(IOU_THRS), len(REC_THRS)
    precs = []
    for cat, E in by_cat.items():
        gt_ig = np.concatenate([e["gtIgnore"] for e in E]) if E else np.zeros(0)
        npig = int(np.count_nonzero(gt_ig == 0))
        if npig == 0:
            continue
        scores = np.concatenate([e["dtScores"] for e in E])
        inds = np.argsort(-scores, kind="mergesort")
        dtm = np.concatenate([e["dtMatches"] for e in E], axis=1)[:, inds]
        dtig = np.concatenate([e["dtIgnore"] for e in E], axis=1)[:, inds]
        tps = np.logical_and(dtm, np.logical_not(dtig))
        fps = np.logical_and(np.logical_not(dtm), np.logical_not(dtig))
        tp_sum = np.cumsum(tps, axis=1).astype(dtype=float)
        fp_sum = np.cumsum(fps, axis=1).astype(dtype=float)
        p = np.zeros((T, R))
        for t, (tp, fp) in enumerate(zip(tp_sum, fp_sum)):
            nd = len(tp)
            rc = tp / npig
            pr = (tp / (fp + tp + np.spacing(1))).tolist()
            q = np.zeros((R,))
            for i in range(nd - 1, 0, -1):
                if pr[i] > pr[i - 1]:
                    pr[i - 1] = pr[i]
            ri = np.searchsorted(rc, REC_THRS, side="left")
            for qi, pi in enumerate(ri):
                if pi < nd:
                    q[qi] = pr[pi]
            p[t] = q
        precs.append(p)
    if not precs:
        return {"mAP": None, "AP50": None, "AP75": None}
    P = np.stack(precs, axis=-1)  # T x R x K
    return {"mAP": float(np.mean(P)), "AP50": float(np.mean(P[0])), "AP75": float(np.mean(P[5]))}
