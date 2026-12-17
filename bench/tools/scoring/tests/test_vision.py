import pytest

from conftest import DATASET_ROOT, metric
from scoring.tasks.classification import Classification
from scoring.tasks.detection import Detection
from scoring.tasks.faces import Faces
from scoring.tasks.ocr import Ocr

# ------------------------------------------------------------------ classification

def test_classification_gold_perturbed_malformed(runs):
    runs.add("vision", "objectnet", "alarm_clock/a", {"top": [{"index": 1, "score": 0.9}, {"index": 0, "score": 0.1}]}, adapter="gold/vision")
    runs.add("vision", "objectnet", "alarm_clock/b", {"scores": {"banana": 0.1, "Digital Clock": 0.8}}, adapter="gold/vision")
    runs.add("vision", "objectnet", "banana/c", {"index": 0}, adapter="gold/vision")
    runs.add("vision", "objectnet", "alarm_clock/a", {"top": [{"index": 1, "score": 0.9}]}, adapter="pert/vision")
    runs.add("vision", "objectnet", "alarm_clock/b", {"predictions": [{"label": "analog clock", "score": 0.5}]}, adapter="pert/vision")
    runs.add("vision", "objectnet", "banana/c", {"predictions": [
        {"label": "crane", "score": 0.5}, {"index": 3, "score": 0.2}, {"index": 0, "score": 0.15},
        {"index": 2, "score": 0.1}, {"index": 1, "score": 0.05}]}, adapter="pert/vision")
    runs.add("vision", "objectnet", "alarm_clock/a", {"detections": []}, adapter="bad/vision")
    runs.add("vision", "objectnet", "banana/c", {"top": ["banana"]}, adapter="bad/vision")
    e = runs.score(Classification())
    assert metric(e[("objectnet", "all", "gold/vision")], "top1") == 1.0
    p = e[("objectnet", "all", "pert/vision")]
    assert metric(p, "top1") == pytest.approx(2 / 3)
    assert metric(p, "top5") == 1.0   # only banana/c has 5 predictions, correct at rank 3
    b = e[("objectnet", "all", "bad/vision")]
    assert metric(b, "top1") == 0.0 and b["n"]["failed"] == 2


def test_classification_vendor_labels_need_map(runs, tmp_path):
    out = {"labels": [{"label": "Person", "score": 0.9}, {"label": "Clock", "score": 0.8}], "count": 2}
    runs.add("vision", "objectnet", "alarm_clock/a", out, adapter="kit/vision-labels")
    runs.add("vision", "objectnet", "banana/c", out, adapter="kit/vision-labels")
    e = runs.score(Classification(), label_map={"Clock": ["Alarm clock"]})
    k = e[("objectnet", "all", "kit/vision-labels")]
    assert k["n"]["gold"] == 2 and k["n"]["scored"] == 1          # only Alarm clock items are scoreable
    assert metric(k, "top1") == 0.0 and metric(k, "top1Mapped") == 1.0
    e = runs.score(Classification())
    assert e[("objectnet", "all", "kit/vision-labels")]["n"]["failed"] == 2


# ------------------------------------------------------------------ detection (image 1: 100x200, image 2: 200x100)
P1 = {"label": "person", "score": 0.9, "box": [0.10, 0.05, 0.30, 0.25]}     # gt [10,10,20,40]
P2 = {"label": "Person", "score": 0.8, "box": [0.50, 0.25, 0.80, 0.40]}     # gt [50,50,30,30]
D1 = {"classId": 1, "score": 0.7, "box": [0.50, 0.20, 0.75, 0.60]}          # gt [100,20,50,40], classId 1 = dog


def test_detection_gold_perturbed_malformed(runs):
    runs.add("vision", "coco", "1", {"detections": [P1, P2]}, adapter="gold/vision")
    runs.add("vision", "coco", "2", {"detections": [D1]}, adapter="gold/vision")
    runs.add("vision", "coco", "1", {"detections": [P1, {"label": "zebra-ish", "score": 0.99, "box": [0, 0, 1, 1]}]}, adapter="pert/vision")
    runs.add("vision", "coco", "2", {"detections": [D1]}, adapter="pert/vision")
    runs.add("vision", "coco", "1", {"detections": [{"label": "person", "box": [0, 0]}]}, adapter="bad/vision")
    runs.add("vision", "coco", "2", None, adapter="bad/vision", error="crash")
    e = runs.score(Detection())
    g = e[("coco", "all", "gold/vision")]
    assert metric(g, "mAP") == pytest.approx(1.0) and metric(g, "AP50") == pytest.approx(1.0)
    p = e[("coco", "all", "pert/vision")]
    # person: recall 0.5 at precision 1 -> 51 of 101 recall points; dog AP 1; unknown label dropped
    assert metric(p, "mAP") == pytest.approx((51 / 101 + 1) / 2)
    assert p["items"][0]["unknownLabels"] == 1
    b = e[("coco", "all", "bad/vision")]
    assert metric(b, "mAP") == 0.0 and b["n"]["failed"] == 2


def test_ap_reaccumulation_matches_pycocotools():
    import json
    from scoring.coco_ap import ap_from_records, evaluate_per_image
    gt = json.loads((DATASET_ROOT / "raw/coco/instances_val2017_subset.json").read_text())
    dets = [
        {"image_id": 1, "category_id": 1, "bbox": [11, 12, 20, 38], "score": 0.6},
        {"image_id": 1, "category_id": 1, "bbox": [0, 0, 30, 30], "score": 0.95},
        {"image_id": 1, "category_id": 1, "bbox": [52, 50, 28, 33], "score": 0.4},
        {"image_id": 2, "category_id": 18, "bbox": [104, 22, 50, 40], "score": 0.3},
        {"image_id": 2, "category_id": 1, "bbox": [100, 20, 50, 40], "score": 0.5},
    ]
    stats, per_image = evaluate_per_image(gt, dets, [1, 2])
    mine = ap_from_records([per_image[1], per_image[2]])
    for k in ("mAP", "AP50", "AP75"):
        assert mine[k] == pytest.approx(stats[k], abs=1e-12), k


# ------------------------------------------------------------------ faces (gt: aaa 2 faces; bbb 1 face + 1 group box)
F_AAA = [{"score": 0.9, "box": [0.1, 0.1, 0.3, 0.4]}, {"score": 0.8, "box": [0.5, 0.5, 0.7, 0.8]}]
F_BBB = [{"score": 0.7, "box": [0.2, 0.2, 0.4, 0.5]}]


def test_faces_gold_perturbed_malformed(runs):
    runs.add("vision", "openimages-faces", "aaa", {"faces": F_AAA}, adapter="gold/vision")
    runs.add("vision", "openimages-faces", "bbb", {"faces": F_BBB + [{"score": 0.95, "box": [0.62, 0.15, 0.93, 0.85]}]}, adapter="gold/vision")
    runs.add("vision", "openimages-faces", "aaa", {"faces": F_AAA + [{"score": 0.99, "box": [0.85, 0.85, 0.95, 0.95]}]}, adapter="pert/vision")
    runs.add("vision", "openimages-faces", "bbb", {"faces": F_BBB}, adapter="pert/vision")
    runs.add("vision", "openimages-faces", "aaa", {"faces": [{"score": None, "box": [0.1, 0.1, 0.3, 0.4]}]}, adapter="kit/vision-faces")
    runs.add("vision", "openimages-faces", "bbb", {"faces": "none"}, adapter="kit/vision-faces")
    e = runs.score(Faces())
    g = e[("openimages-faces", "all", "gold/vision")]
    assert metric(g, "AP50") == pytest.approx(1.0) and metric(g, "mAP") == pytest.approx(1.0)  # group-box hit ignored
    p = e[("openimages-faces", "all", "pert/vision")]
    assert metric(p, "AP50") == pytest.approx(0.75)   # FP ranked first: interpolated precision 0.75 everywhere
    k = e[("openimages-faces", "all", "kit/vision-faces")]
    assert k["n"]["failed"] == 1 and metric(k, "scorelessImageRate") == 0.5
    assert any("scoreless" in n for n in k["notes"])
    # one TP out of 3 positives at precision 1 -> recall 1/3 -> 34 of 101 points
    assert metric(k, "AP50") == pytest.approx(34 / 101)


# ------------------------------------------------------------------ OCR

def test_ocr_gold_perturbed_malformed(runs):
    gold_lines = [{"text": "42", "box": [0, 0.4, 0.1, 0.6]}, {"text": "Hello World", "box": [0, 0, 0.55, 0.2]}]
    runs.add("vision", "textocr", "t1", {"lines": gold_lines}, adapter="gold/vision")
    runs.add("vision", "doclaynet", "d1", {"text": "Title Line\nSecond line here"}, adapter="gold/vision")
    pert_lines = [{"text": "42", "box": [0, 0.4, 0.1, 0.6]}, {"text": "HELL0 WORLD", "box": [0, 0, 0.55, 0.2]}]
    runs.add("vision", "textocr", "t1", {"lines": pert_lines}, adapter="pert/vision")
    runs.add("vision", "doclaynet", "d1", {"text": "Second line here Title Line"}, adapter="pert/vision")
    runs.add("vision", "textocr", "t1", {"lines": [{"box": [0, 0, 1, 1]}]}, adapter="bad/vision")
    runs.add("vision", "doclaynet", "d1", {"text": ""}, adapter="bad/vision")
    e = runs.score(Ocr())
    for ds, sub in (("textocr", "scene"), ("doclaynet", "document")):
        g = e[(ds, sub, "gold/vision")]
        assert metric(g, "cer") == 0.0 and metric(g, "cerOrdered") == 0.0, ds
    assert metric(e[("textocr", "scene", "pert/vision")], "cer") == pytest.approx(1 / len("42 hello world"))
    d = e[("doclaynet", "document", "pert/vision")]
    assert metric(d, "cer") == 0.0 and metric(d, "cerOrdered") > 0.3     # order-insensitive vs reading order
    assert metric(e[("textocr", "scene", "bad/vision")], "cer") == 1.0
    assert e[("textocr", "scene", "bad/vision")]["n"]["failed"] == 1
    assert metric(e[("doclaynet", "document", "bad/vision")], "cer") == 1.0
