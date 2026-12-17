"""Oracle runs on the real downloaded datasets (bench/data/datasets/raw): gold turned into predictions must score
perfectly. Checks the loaders against the real file layouts. Skipped when raw/ is absent (fresh clone)."""
import csv
import json

import pytest

from conftest import Runs, metric
from scoring.common import DEFAULT_DATASET_ROOT, Ctx, load_results, read_jsonl, read_tsv, run_task
from scoring.tasks import TASKS

RAW = DEFAULT_DATASET_ROOT / "raw"


def need(*parts):
    p = RAW.joinpath(*parts)
    if not p.exists():
        pytest.skip(f"{p} not downloaded")
    return p


def _unwrap(v):
    """BFCL possible answers nest option lists inside dict values; take the first non-empty option everywhere."""
    if isinstance(v, dict):
        return {k: _pick(vals) for k, vals in v.items() if any(x != "" for x in vals)}
    if isinstance(v, list):
        return [_unwrap(x) for x in v]
    return v


def _pick(vals):
    return _unwrap(next(v for v in vals if v != ""))


def score(runs, task, **opts):
    results, _ = load_results([str(runs.root)])
    ctx = Ctx(results_roots=[runs.root], options=opts)
    entries, _ = run_task(TASKS[task](), results, ctx, keep_items=True)
    return {(e["dataset"], e["subset"]): e for e in entries}


@pytest.fixture
def oruns(tmp_path):
    return Runs(tmp_path)


def test_oracle_gsm8k_textvqa_bfcl(oruns):
    for r in read_jsonl(need("gsm8k", "items.jsonl")):
        oruns.add("llm", "gsm8k", r["id"], {"text": r["answer"]})
    for r in read_jsonl(need("textvqa", "items.jsonl")):
        best = max(set(r["answers"]), key=r["answers"].count)
        oruns.add("vlm", "textvqa", r["id"], {"text": best})
    for r in read_jsonl(need("bfcl", "items.jsonl")):
        (name, params), = r["ground_truth"][0].items()
        # simple_363 upstream: the answer key is `find_closest`, the declared function `restaurant_search.find_closest`;
        # the checker matches the declared name, so the oracle answers with it.
        declared = [f["name"] for f in r["function"]]
        if name not in declared:
            name, = [d for d in declared if d.endswith("." + name)]
        args = _unwrap(params)
        oruns.add("tools", "bfcl", r["id"], {"toolCalls": [{"name": name, "arguments": args}]})
    g = score(oruns, "gsm8k")[("gsm8k", "all")]
    assert metric(g, "accuracy") == 1.0 and g["n"]["scored"] == 100
    t = score(oruns, "textvqa")[("textvqa", "all")]
    assert t["n"]["scored"] == 200 and metric(t, "accuracy") > 0.9
    b = score(oruns, "bfcl")
    assert b[("bfcl", "all")]["n"]["scored"] == 600
    assert metric(b[("bfcl", "all")], "accuracy") == 1.0, [i for i in b[("bfcl", "all")]["items"] if not i["correct"]][:3]


def test_oracle_stt(oruns):
    for r in read_tsv(need("librispeech", "transcripts.tsv")):
        oruns.add("stt", "librispeech", r["id"], {"text": r["text"].lower()})
    for r in read_tsv(need("fleurs", "transcripts.tsv")):
        oruns.add("stt", "fleurs", r["id"], {"text": r["raw_transcription"]})
    lf = RAW / "librispeech-longform" / "transcripts.tsv"
    if lf.exists():
        for r in read_tsv(lf):
            oruns.add("stt", "librispeech-longform", r["id"], {"text": r["transcript"]})
    e = score(oruns, "stt")
    assert e[("librispeech", "test-clean")]["n"]["scored"] == 200 and e[("librispeech", "test-other")]["n"]["scored"] == 200
    for k, v in e.items():
        assert metric(v, "wer") == 0.0, k


def test_oracle_detection_faces(oruns):
    gt = json.loads(need("coco", "instances_val2017_subset.json").read_text())
    cats = {c["id"]: c["name"] for c in gt["categories"]}
    size = {im["id"]: (im["width"], im["height"]) for im in gt["images"]}
    dets = {im["id"]: [] for im in gt["images"]}
    for a in gt["annotations"]:
        if a.get("iscrowd"):
            continue
        W, H = size[a["image_id"]]
        x, y, w, h = a["bbox"]
        dets[a["image_id"]].append({"label": cats[a["category_id"]], "score": 1.0, "box": [x / W, y / H, (x + w) / W, (y + h) / H]})
    for img, d in dets.items():
        oruns.add("vision", "coco", str(img), {"detections": d})
    faces = {}
    with open(need("openimages-faces", "face_boxes_subset.csv"), newline="") as f:
        for r in csv.DictReader(f):
            if r["IsGroupOf"] == "1":
                continue
            faces.setdefault(r["ImageID"], []).append(
                {"score": 1.0, "box": [float(r["XMin"]), float(r["YMin"]), float(r["XMax"]), float(r["YMax"])]})
    for img, d in faces.items():
        oruns.add("vision", "openimages-faces", img, {"faces": d})
    d = score(oruns, "detection")[("coco", "all")]
    assert d["n"]["scored"] == 500 and metric(d, "mAP") > 0.99
    f = score(oruns, "faces")[("openimages-faces", "all")]
    assert f["n"]["scored"] >= 290 and metric(f, "AP50") > 0.99


def test_oracle_ocr_classification(oruns):
    ann = json.loads(need("textocr", "annotations_subset.json").read_text())
    for img, ids in ann["imgToAnns"].items():
        lines = []
        for a in ids:
            an = ann["anns"][a]
            if an["utf8_string"] == ".":
                continue
            x, y, w, h = an["bbox"]
            lines.append({"text": an["utf8_string"], "box": [x, y, x + w, y + h]})
        oruns.add("vision", "textocr", img, {"lines": lines})
    for p in sorted(need("doclaynet", "gt").glob("*.txt")):
        oruns.add("vision", "doclaynet", p.stem, {"text": p.read_text()})
    m = json.loads((DEFAULT_DATASET_ROOT / "manifests" / "objectnet.json").read_text())
    for it in m["items"]:
        oruns.add("vision", "objectnet", it["id"], {"top": [{"index": it["imagenet_1k_ids"][0], "score": 1.0}]})
    e = score(oruns, "ocr")
    assert metric(e[("textocr", "scene")], "cer") == 0.0 and e[("textocr", "scene")]["n"]["scored"] == 150
    assert metric(e[("doclaynet", "document")], "cer") == 0.0 and e[("doclaynet", "document")]["n"]["scored"] == 150
    c = score(oruns, "classification")[("objectnet", "all")]
    assert c["n"]["scored"] == 1000 and metric(c, "top1") == 1.0


def test_oracle_retrieval_and_structured(oruns):
    beir = need("scifact", "beir")
    qrels = {}
    for r in read_tsv(beir / "qrels" / "test.tsv"):
        qrels.setdefault(r["query-id"], set()).add(r["corpus-id"])
    docs = [json.loads(line)["_id"] for line in open(beir / "corpus.jsonl")]
    import numpy as np
    dim = len(qrels) + 1
    qi = {q: i for i, q in enumerate(sorted(qrels))}
    doc_q = {}
    for q, ds in qrels.items():
        for d in ds:
            doc_q.setdefault(d, []).append(q)
    V = np.zeros((len(docs), dim), dtype=np.float32)
    for j, d in enumerate(docs):
        for q in doc_q.get(d, []):
            V[j, qi[q]] = 1.0
        V[j, -1] = 0.01
    oruns.add("embed", "scifact", "corpus", {"ids": [f"doc-{d}" for d in docs], "vectors": V.tolist()})
    Q = np.zeros((len(qi), dim), dtype=np.float32)
    for q, i in qi.items():
        Q[i, i] = 1.0
    oruns.add("embed", "scifact", "claims", {"ids": [f"claim-{q}" for q in qi], "vectors": Q.tolist()})
    r = score(oruns, "retrieval")[("scifact", "all")]
    assert metric(r, "corpusCoverage") == 1.0 and metric(r, "recall@10") == 1.0 and metric(r, "ndcg@10") > 0.99
    from scoring.common import DEFAULT_STRUCTURED_ROOT
    items = DEFAULT_STRUCTURED_ROOT / "items.jsonl"
    if not items.exists():
        pytest.skip("structured-output items not written yet (C2)")
    for it in read_jsonl(items):
        oruns.add("structured", "structured-output", it["id"], {"raw": json.dumps(it["gold"]), "json": it["gold"], "parse": "native"})
    s = score(oruns, "structured")[("structured-output", "all")]
    assert s["n"]["scored"] == s["n"]["gold"] and metric(s, "schemaValidRate") == 1.0 and metric(s, "fieldF1") == 1.0
